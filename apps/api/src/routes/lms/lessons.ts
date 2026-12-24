import { Router } from 'express';
import { recordViews } from './views';
import { prisma } from '@edex/db';
import { lessonCreateSchema, lessonUpdateSchema, uz } from '@edex/shared';
import { audit } from '../../lib/audit';
import { notFound, param } from '../../lib/http';
import { sweepLater } from '../../services/storage';
import { notifyGroupStudents } from '../../services/notify';
import { receiveVideo, videoLink } from '../../services/lesson-video';
import { nextPosition, staffOnly } from './access';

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
  const data = await receiveVideo(req, res, lesson.title);
  const updated = await prisma.$transaction(async (tx) => {
    const stored = await tx.storedFile.create({ data });
    const l = await tx.lesson.update({ where: { id: lesson.id }, data: { videoFileId: stored.id }, select: lessonSelect });
    await audit(tx, req.auth!.userId, 'lesson.video', 'Lesson', lesson.id, { size: data.size });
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
  res.json(await videoLink(lesson.videoFileId, req.auth!.userId));
});
