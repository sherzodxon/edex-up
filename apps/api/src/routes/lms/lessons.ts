import { rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { recordViews } from './views';
import { prisma } from '@edex/db';
import { lessonCreateSchema, lessonUpdateSchema, uz } from '@edex/shared';
import { audit } from '../../lib/audit';
import { HttpError, notFound, param } from '../../lib/http';
import { signMedia } from '../../lib/tokens';
import { assertKind, MB, MIME, receiveFile } from '../../lib/upload';
import { storage, sweepLater } from '../../services/storage';
import { notifyGroupStudents } from '../../services/notify';
import { bunny, BUNNY_PREFIX, videoDriver } from '../../services/video';
import { nextPosition, staffOnly } from './access';

const MAX_VIDEO_MB = Number(process.env.MAX_VIDEO_MB ?? 1024);
const VIDEO_URL_TTL_SEC = 3 * 60 * 60;

export const lessonsRouter = Router({ mergeParams: true });

const lessonSelect = {
  id: true,
  title: true,
  body: true,
  position: true,
  videoFile: { select: { id: true, originalName: true, size: true } },
} as const;

async function findLesson(id: string, groupId: string) {
  const lesson = await prisma.lesson.findFirst({ where: { id, groupId } });
  if (!lesson) throw notFound();
  return lesson;
}

lessonsRouter.get('/', async (req, res) => {
  res.json(
    await prisma.lesson.findMany({
      where: { groupId: param(req, 'gid') },
      select: lessonSelect,
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    }),
  );
});

lessonsRouter.post('/', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const d = lessonCreateSchema.parse(req.body);
  const count = await prisma.lesson.count({ where: { groupId } });
  const lesson = await prisma.$transaction(async (tx) => {
    const l = await tx.lesson.create({ data: { ...d, groupId, position: nextPosition(count, d.position) }, select: lessonSelect });
    await audit(tx, req.auth!.userId, 'lesson.create', 'Lesson', l.id, { groupId });
    return l;
  });
  const g = await prisma.group.findUnique({ where: { id: groupId }, select: { name: true } });
  notifyGroupStudents(groupId, { kind: 'LESSON', title: uz.notify.newLessonTitle(g?.name ?? ''), body: lesson.title, data: { screen: 'group', id: groupId } });
  res.status(201).json(lesson);
});

lessonsRouter.patch('/:id', staffOnly, async (req, res) => {
  const d = lessonUpdateSchema.parse(req.body);
  await findLesson(param(req, 'id'), param(req, 'gid'));
  const lesson = await prisma.$transaction(async (tx) => {
    const l = await tx.lesson.update({ where: { id: param(req, 'id') }, data: d, select: lessonSelect });
    await audit(tx, req.auth!.userId, 'lesson.update', 'Lesson', l.id, { fields: Object.keys(d) });
    return l;
  });
  res.json(lesson);
});

lessonsRouter.delete('/:id', staffOnly, async (req, res) => {
  await findLesson(param(req, 'id'), param(req, 'gid'));
  await prisma.$transaction(async (tx) => {
    await tx.lesson.delete({ where: { id: param(req, 'id') } });
    await audit(tx, req.auth!.userId, 'lesson.delete', 'Lesson', param(req, 'id'));
  });
  sweepLater();
  res.status(204).end();
});

lessonsRouter.post('/:id/video', staffOnly, async (req, res) => {
  const lesson = await findLesson(param(req, 'id'), param(req, 'gid'));
  const file = await receiveFile(req, res, MAX_VIDEO_MB * MB);
  const kind = await assertKind(file, ['mp4', 'webm'], uz.errors.invalidVideo);
  let key = `videos/${randomUUID()}.${kind}`;
  try {
    if (videoDriver === 'bunny') key = await bunny().upload(file.path, lesson.title);
    else await storage.put(file.path, key, MIME[kind]);
  } finally {
    await rm(file.path, { force: true });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const stored = await tx.storedFile.create({
      data: { key, originalName: file.originalname, mime: MIME[kind], size: file.size, uploadedById: req.auth!.userId },
    });
    const l = await tx.lesson.update({ where: { id: lesson.id }, data: { videoFileId: stored.id }, select: lessonSelect });
    await audit(tx, req.auth!.userId, 'lesson.video', 'Lesson', lesson.id, { size: file.size });
    return l;
  });
  sweepLater(); // eski video
  res.json(updated);
});

lessonsRouter.delete('/:id/video', staffOnly, async (req, res) => {
  await findLesson(param(req, 'id'), param(req, 'gid'));
  await prisma.$transaction(async (tx) => {
    await tx.lesson.update({ where: { id: param(req, 'id') }, data: { videoFileId: null } });
    await audit(tx, req.auth!.userId, 'lesson.videoRemove', 'Lesson', param(req, 'id'));
  });
  sweepLater();
  res.status(204).end();
});

/** Faqat guruh a'zosi/ustozi oladi; havola 3 soat ishlaydi, inline (yuklab olish emas). */
lessonsRouter.get('/:id/video-url', async (req, res) => {
  const lesson = await findLesson(param(req, 'id'), param(req, 'gid'));
  if (!lesson.videoFileId) throw notFound();
  // o'quvchi videoni ochdi — ustoz "ko'rdi" deb ko'radi
  if (req.groupAccess === 'member') await recordViews(param(req, 'gid'), req.auth!.userId, 'LESSON', [lesson.id]);
  const file = await prisma.storedFile.findUniqueOrThrow({ where: { id: lesson.videoFileId }, select: { key: true } });
  if (file.key.startsWith(BUNNY_PREFIX)) {
    // HLS (Bunny Stream): `url` to'liq manzil, `path` yo'q
    const p = await bunny().playback(file.key, VIDEO_URL_TTL_SEC);
    if (p.state === 'processing') throw new HttpError(409, uz.errors.videoProcessing);
    if (p.state === 'failed') throw new HttpError(409, uz.errors.videoFailed);
    res.json({ url: p.url, hls: true });
    return;
  }
  res.json({ path: `/media/${signMedia({ fid: lesson.videoFileId, uid: req.auth!.userId }, VIDEO_URL_TTL_SEC)}` });
});
