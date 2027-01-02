import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { Router } from 'express';
import { prisma } from '@edex/db';
import {
  addDays,
  dateOf,
  festivalOn,
  listQuerySchema,
  notificationReadSchema,
  notificationSettingsSchema,
  passwordChangeSchema,
  profileUpdateSchema,
  pushDeviceRemoveSchema,
  pushDeviceSchema,
  todayTashkent,
  uz,
  type FestivalToday,
} from '@edex/shared';
import { audit } from '../lib/audit';
import { HttpError, notFound, paged } from '../lib/http';
import { hashPassword, verifyPassword } from '../lib/password';
import { authUserSelect } from '../lib/selects';
import { signMedia } from '../lib/tokens';
import { assertKind, MB, MIME, receiveFile } from '../lib/upload';
import { aiQuota } from '../services/ai-quota';
import { hayitDates } from '../services/checkin';
import { savePassword } from '../services/passwords';
import { todayTopics } from '../services/plan/core';
import { storage, sweepLater } from '../services/storage';

/** /me — har bir foydalanuvchi o'z profili: rasm, ijtimoiy sahifalar (ustoz), parol. */
export const meRouter = Router();

export const avatarPath = (fileId: string | null | undefined, uid: string) =>
  fileId ? `/media/${signMedia({ fid: fileId, uid }, 24 * 3600)}` : null;

meRouter.get('/', async (req, res) => {
  const uid = req.auth!.userId;
  const u = await prisma.user.findUnique({
    where: { id: uid },
    select: {
      ...authUserSelect,
      avatarFileId: true,
      teacherProfile: { select: { telegram: true, instagram: true } },
      studentProfile: { select: { birthDate: true } },
    },
  });
  if (!u) throw notFound();
  const { avatarFileId, teacherProfile, studentProfile, ...user } = u;
  res.json({
    user,
    avatarPath: avatarPath(avatarFileId, uid),
    birthDate: studentProfile?.birthDate ?? null,
    telegram: teacherProfile?.telegram ?? null,
    instagram: teacherProfile?.instagram ?? null,
  });
});

meRouter.patch('/', async (req, res) => {
  if (req.auth!.role !== 'TEACHER') throw new HttpError(403, uz.errors.forbidden);
  const d = profileUpdateSchema.parse(req.body);
  await prisma.teacherProfile.upsert({
    where: { userId: req.auth!.userId },
    create: { userId: req.auth!.userId, telegram: d.telegram, instagram: d.instagram },
    update: { telegram: d.telegram, instagram: d.instagram },
  });
  res.status(204).end();
});

meRouter.post('/avatar', async (req, res) => {
  const uid = req.auth!.userId;
  const file = await receiveFile(req, res, 5 * MB);
  const kind = await assertKind(file, ['jpg', 'png'], uz.face.invalidPhoto);
  const key = `avatars/${randomUUID()}.${kind}`;
  try {
    await storage.put(file.path, key);
  } finally {
    await rm(file.path, { force: true });
  }
  const stored = await prisma.storedFile.create({
    data: { key, originalName: file.originalname, mime: MIME[kind], size: file.size, uploadedById: uid },
  });
  await prisma.user.update({ where: { id: uid }, data: { avatarFileId: stored.id } });
  sweepLater();
  res.status(201).json({ avatarPath: avatarPath(stored.id, uid) });
});

/** Shu haftadagi AI so'rovlari qoldig'i */
meRouter.get('/ai-quota', async (req, res) => {
  res.json(await aiQuota(req.auth!.userId));
});

/** Parolni o'zi almashtiradi: joriy sessiyadan boshqa hammasi yopiladi. */
meRouter.post('/password', async (req, res) => {
  const d = passwordChangeSchema.parse(req.body);
  const uid = req.auth!.userId;
  const user = await prisma.user.findUniqueOrThrow({ where: { id: uid }, select: { passwordHash: true } });
  if (!(await verifyPassword(d.currentPassword, user.passwordHash))) throw new HttpError(400, uz.profile.wrongPassword);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: uid }, data: { passwordHash: await hashPassword(d.newPassword) } });
    if (req.auth!.role !== 'ADMIN') await savePassword(tx, uid, d.newPassword);
    await tx.session.updateMany({ where: { userId: uid, revokedAt: null, id: { not: req.auth!.sessionId } }, data: { revokedAt: new Date() } });
    await audit(tx, uid, 'user.changePassword', 'User', uid);
  });
  res.status(204).end();
});

// ----- Push qurilmalari va bildirishnomalar -----
/** Ilova kirganda chaqiradi. Token boshqa foydalanuvchida bo'lsa (qurilma almashgan) — shu foydalanuvchiga o'tadi. */
meRouter.post('/push-devices', async (req, res) => {
  const d = pushDeviceSchema.parse(req.body);
  await prisma.pushDevice.upsert({
    where: { token: d.token },
    create: { ...d, userId: req.auth!.userId },
    update: { ...d, userId: req.auth!.userId, lastSeenAt: new Date() },
  });
  res.status(204).end();
});

/** Chiqishda: bu qurilmaga endi push kelmasin. */
meRouter.delete('/push-devices', async (req, res) => {
  const { token } = pushDeviceRemoveSchema.parse(req.body);
  await prisma.pushDevice.deleteMany({ where: { token, userId: req.auth!.userId } });
  res.status(204).end();
});

/** Bugungi mavzular (ustoz — o'z guruhlari, o'quvchi — guruhlari). */
/** Dam olish kunlari (o'tgan haftadan boshlab): ilova va web jadvalida dars ko'rsatilmasin */
meRouter.get('/holidays', async (_req, res) => {
  const rows = await prisma.holiday.findMany({ where: { date: { gte: new Date(addDays(todayTashkent(), -7)) } }, select: { date: true }, orderBy: { date: 'asc' } });
  res.json(rows.map((h) => dateOf(h.date)));
});

/** Bugungi bayram bezagi: sanani server hal qiladi (hayit — admin kiritgan kun, soat — Tashkent), matnini direktor o'zgartirishi mumkin */
meRouter.get('/festival', async (_req, res) => {
  const id = festivalOn(todayTashkent(), await hayitDates());
  const message = id && (await prisma.festivalText.findUnique({ where: { id }, select: { title: true, text: true } }));
  res.json({ id, message } satisfies FestivalToday);
});

meRouter.get('/today-topics', async (req, res) => {
  res.json(await todayTopics(req.auth!.userId, req.auth!.role));
});

meRouter.get('/notifications', async (req, res) => {
  const userId = req.auth!.userId;
  const [list, unread] = await Promise.all([
    paged(
      listQuerySchema.parse(req.query),
      (p) =>
        prisma.notification.findMany({
          where: { userId },
          select: { id: true, kind: true, title: true, body: true, data: true, readAt: true, createdAt: true },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          ...p,
        }),
      () => prisma.notification.count({ where: { userId } }),
    ),
    prisma.notification.count({ where: { userId, readAt: null } }),
  ]);
  res.json({ ...list, unread });
});

meRouter.post('/notifications/read', async (req, res) => {
  const { ids } = notificationReadSchema.parse(req.body);
  await prisma.notification.updateMany({
    where: { userId: req.auth!.userId, readAt: null, ...(ids && { id: { in: ids } }) },
    data: { readAt: new Date() },
  });
  res.status(204).end();
});

meRouter.get('/notification-settings', async (req, res) => {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: req.auth!.userId }, select: { mutedNotifications: true } });
  res.json({ muted: u.mutedNotifications });
});

meRouter.put('/notification-settings', async (req, res) => {
  if (req.auth!.role === 'STUDENT') throw new HttpError(403, uz.notify.locked);
  const { muted } = notificationSettingsSchema.parse(req.body);
  await prisma.user.update({ where: { id: req.auth!.userId }, data: { mutedNotifications: [...new Set(muted)] } });
  res.status(204).end();
});
