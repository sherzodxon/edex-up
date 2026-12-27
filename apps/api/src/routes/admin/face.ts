import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { Router } from 'express';
import { z } from 'zod';
import { prisma, type Prisma } from '@edex/db';
import { listQuerySchema, patchOf, uz } from '@edex/shared';
import { audit } from '../../lib/audit';
import { HttpError, notFound, paged } from '../../lib/http';
import { personSelect } from '../../lib/selects';
import { hashRefresh, newRefreshSecret, signMedia } from '../../lib/tokens';
import { assertKind, MB, MIME, receiveFile } from '../../lib/upload';
import { seal } from '../../lib/secret-box';
import { processFaceEvent, syncLater, syncStudentFace } from '../../services/face';
import { deviceInfo, targetOf } from '../../services/face/hikvision';
import { storage, sweepLater } from '../../services/storage';
import { assertUserRole } from '../../services/users';

/** Admin: Face ID terminallari, qaydlar jurnali, o'quvchi yuz rasmlari. */
export const faceAdminRouter = Router();

const deviceSchema = z.object({
  name: z.string().trim().min(1, uz.errors.required),
  location: z.string().trim().nullish(),
  /** http(s)://<statik IP>:<port> */
  host: z
    .string()
    .trim()
    .regex(/^https?:\/\/[^\s/]+(:\d+)?\/?$/, uz.face.hostFormat)
    .nullish()
    .or(z.literal('').transform(() => null)),
  isapiUser: z.string().trim().max(64).nullish(),
  /** Faqat yoziladi; bazada shifrlangan. Bo'sh — o'zgarmaydi. */
  isapiPassword: z.string().max(128).nullish(),
  isActive: z.boolean().default(true),
});
const deviceSelect = {
  id: true,
  name: true,
  location: true,
  host: true,
  isapiUser: true,
  isapiPasswordEnc: true,
  model: true,
  firmware: true,
  isActive: true,
  lastSeenAt: true,
  createdAt: true,
} as const;

/** Parol klientga qaytmaydi — faqat bor/yo'qligi. */
const publicDevice = <T extends { isapiPasswordEnc: string | null }>({ isapiPasswordEnc, ...d }: T) => ({ ...d, hasPassword: !!isapiPasswordEnc });

function deviceData<T extends { isapiPassword?: string | null }>(d: T): Omit<T, 'isapiPassword'> & { isapiPasswordEnc?: string } {
  const { isapiPassword, ...rest } = d;
  return { ...rest, ...(isapiPassword ? { isapiPasswordEnc: seal(isapiPassword) } : {}) };
}

/** Kalit faqat shu javobda ko'rsatiladi (bazada HMAC). */
const issueKey = (id: string) => {
  const secret = newRefreshSecret();
  return { secretHash: hashRefresh(secret), deviceKey: `${id}.${secret}` };
};

async function syncAllFaces() {
  const students = await prisma.studentProfile.findMany({ where: { facePhotoId: { not: null } }, select: { userId: true } });
  for (const s of students) await syncStudentFace(s.userId);
  return students.length;
}

// ----- Terminallar -----
faceAdminRouter.get('/devices', async (_req, res) => {
  const items = (await prisma.faceDevice.findMany({ select: deviceSelect, orderBy: { createdAt: 'asc' } })).map(publicDevice);
  res.json({ items, total: items.length, page: 1, pageSize: items.length || 1 });
});

faceAdminRouter.post('/devices', async (req, res) => {
  const d = deviceSchema.parse(req.body);
  const id = randomUUID().replace(/-/g, '').slice(0, 24);
  const { secretHash, deviceKey } = issueKey(id);
  const device = publicDevice(await prisma.faceDevice.create({ data: { ...deviceData(d), id, secretHash }, select: deviceSelect }));
  await audit(prisma, req.auth!.userId, 'faceDevice.create', 'FaceDevice', id, { name: d.name, host: d.host ?? null });
  syncAllFaces().catch((e) => console.error('syncAllFaces', e));
  // CrudPage `password` maydonini "bir marta ko'rsatish" oynasida chiqaradi
  res.status(201).json({ ...device, password: deviceKey });
});

faceAdminRouter.patch('/devices/:id', async (req, res) => {
  const d = patchOf(deviceSchema).parse(req.body);
  const device = publicDevice(await prisma.faceDevice.update({ where: { id: String(req.params.id) }, data: deviceData(d), select: deviceSelect }));
  const { isapiPassword, ...logged } = d;
  await audit(prisma, req.auth!.userId, 'faceDevice.update', 'FaceDevice', device.id, { ...logged, passwordChanged: !!isapiPassword });
  res.json(device);
});

/** Ulanishni tekshirish: ISAPI deviceInfo → model va proshivka saqlanadi. */
faceAdminRouter.post('/devices/:id/test', async (req, res) => {
  const device = await prisma.faceDevice.findUnique({ where: { id: String(req.params.id) } });
  if (!device) throw notFound();
  try {
    const info = await deviceInfo(targetOf(device));
    await prisma.faceDevice.update({ where: { id: device.id }, data: { model: info.model, firmware: info.firmware, lastSeenAt: new Date() } });
    res.json({ ok: true, ...info });
  } catch (e) {
    throw new HttpError(502, uz.face.testFailed((e as Error).message));
  }
});

faceAdminRouter.delete('/devices/:id', async (req, res) => {
  await prisma.faceDevice.delete({ where: { id: String(req.params.id) } });
  await audit(prisma, req.auth!.userId, 'faceDevice.delete', 'FaceDevice', String(req.params.id));
  res.status(204).end();
});

faceAdminRouter.post('/devices/:id/rotate-key', async (req, res) => {
  const id = String(req.params.id);
  const { secretHash, deviceKey } = issueKey(id);
  await prisma.faceDevice.update({ where: { id }, data: { secretHash } });
  await audit(prisma, req.auth!.userId, 'faceDevice.rotateKey', 'FaceDevice', id);
  res.json({ deviceKey });
});

/** Sinov: haqiqiy terminalsiz qayd yuborish (jurnalda "sinov" deb belgilanadi). */
faceAdminRouter.post('/devices/:id/simulate', async (req, res) => {
  const { studentId, occurredAt } = z
    .object({ studentId: z.string().min(1, uz.errors.required), occurredAt: z.string().datetime({ offset: true }).optional() })
    .parse(req.body);
  const device = await prisma.faceDevice.findUnique({ where: { id: String(req.params.id) } });
  if (!device) throw notFound();
  const event = await processFaceEvent({
    deviceId: device.id,
    personId: studentId,
    occurredAt: occurredAt ? new Date(occurredAt) : new Date(),
    simulated: true,
  });
  res.json({ result: event.result, groups: event.groups });
});

faceAdminRouter.post('/sync', async (_req, res) => {
  res.json({ students: await syncAllFaces() });
});

// ----- Qaydlar jurnali -----
faceAdminRouter.get('/events', async (req, res) => {
  const q = listQuerySchema
    .extend({ result: z.enum(['MARKED', 'ALREADY', 'NO_LESSON', 'UNKNOWN']).optional(), deviceId: z.string().optional() })
    .parse(req.query);
  const where: Prisma.FaceEventWhereInput = {
    ...(q.result && { result: q.result }),
    ...(q.deviceId && { deviceId: q.deviceId }),
    ...(q.q && { student: { OR: [{ firstName: { contains: q.q, mode: 'insensitive' } }, { lastName: { contains: q.q, mode: 'insensitive' } }] } }),
  };
  res.json(
    await paged(
      q,
      (p) =>
        prisma.faceEvent.findMany({
          where,
          select: {
            id: true,
            personId: true,
            occurredAt: true,
            result: true,
            groups: true,
            simulated: true,
            device: { select: { name: true } },
            student: { select: personSelect },
          },
          orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
          ...p,
        }),
      () => prisma.faceEvent.count({ where }),
    ),
  );
});

// ----- O'quvchi yuz rasmi -----
const MAX_PHOTO_MB = 5;

faceAdminRouter.get('/students/:id', async (req, res) => {
  const id = String(req.params.id);
  await assertUserRole(id, 'STUDENT');
  const [profile, enrollments] = await Promise.all([
    prisma.studentProfile.findUnique({ where: { userId: id }, select: { facePhotoId: true } }),
    prisma.faceEnrollment.findMany({
      where: { studentId: id },
      select: { status: true, error: true, updatedAt: true, device: { select: { id: true, name: true } } },
    }),
  ]);
  res.json({
    photoPath: profile?.facePhotoId ? `/media/${signMedia({ fid: profile.facePhotoId, uid: req.auth!.userId }, 600)}` : null,
    enrollments,
  });
});

faceAdminRouter.post('/students/:id/photo', async (req, res) => {
  const id = String(req.params.id);
  await assertUserRole(id, 'STUDENT');
  const file = await receiveFile(req, res, MAX_PHOTO_MB * MB);
  const kind = await assertKind(file, ['jpg', 'png'], uz.face.invalidPhoto);
  const key = `faces/${randomUUID()}.${kind}`;
  try {
    await storage.put(file.path, key);
  } finally {
    await rm(file.path, { force: true });
  }
  await prisma.$transaction(async (tx) => {
    const stored = await tx.storedFile.create({
      data: { key, originalName: file.originalname, mime: MIME[kind], size: file.size, uploadedById: req.auth!.userId },
    });
    await tx.studentProfile.upsert({ where: { userId: id }, create: { userId: id, facePhotoId: stored.id }, update: { facePhotoId: stored.id } });
    await audit(tx, req.auth!.userId, 'face.photo', 'User', id);
  });
  sweepLater(); // eski rasm
  syncLater(id);
  res.status(201).json({ ok: true });
});

faceAdminRouter.delete('/students/:id/photo', async (req, res) => {
  const id = String(req.params.id);
  const r = await prisma.studentProfile.updateMany({ where: { userId: id, facePhotoId: { not: null } }, data: { facePhotoId: null } });
  if (!r.count) throw new HttpError(404, uz.errors.notFound);
  await audit(prisma, req.auth!.userId, 'face.photoRemove', 'User', id);
  sweepLater();
  syncLater(id); // terminallardan ham o'chiriladi
  res.status(204).end();
});
