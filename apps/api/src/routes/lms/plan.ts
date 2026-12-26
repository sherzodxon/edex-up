import { Router } from 'express';
import { prisma, type Prisma } from '@edex/db';
import { dateOf, extraLessonSchema, lessonReportSchema, patchOf, planEnrichSchema, todayTashkent, uz } from '@edex/shared';
import { audit } from '../../lib/audit';
import { dayParam, HttpError, notFound, param } from '../../lib/http';
import { aiEnabled } from '../../services/exams/ai-config';
import { lessonAdvice, nextLessonMinutes } from '../../services/plan/advice';
import { enrichForCourse } from '../../services/plan/enrich';
import { groupPlan, lessonTexts, reportInclude, toReport, toRow, videoInclude } from '../../services/plan/core';
import { receiveVideo, videoLink } from '../../services/lesson-video';
import { sweepLater } from '../../services/storage';
import { staffOnly } from './access';
import { alertError } from '../../lib/alert';
import { withAiQuota } from '../../services/ai-quota';
import { aiErrorText } from '../../services/openai';
import { movesSelect } from '../../lib/selects';

/**
 * /groups/:gid/plan — staff: butun reja sanalari va hisobotlar bilan; o'quvchi: faqat o'tilgan va bugungi darslar.
 * Ro'yxatda konspekt va terminlar yo'q, dars ochilganda `/:itemId` dan olinadi.
 * Hisobot va qo'shimcha darslar — faqat staff (guruh ustozi yoki admin), boshqa guruhlarga ta'sir qilmaydi.
 */
export const planRouter = Router({ mergeParams: true });

planRouter.get('/', async (req, res) => {
  res.json(await groupPlan(param(req, 'gid'), { onlyPassed: req.groupAccess !== 'staff' }));
});

/** Dars konspekti va terminlari: staff — istalgan dars, o'quvchi — faqat o'tilgan va bugungi (kelajakdagisi 404). */
planRouter.get('/:itemId', async (req, res) => {
  const staff = req.groupAccess === 'staff';
  const plan = await groupPlan(param(req, 'gid'), { onlyPassed: !staff });
  const item = plan.items.find((x) => x.id === param(req, 'itemId') && (staff || x.state !== 'upcoming'));
  const text = item && (await lessonTexts([item.id])).get(item.id);
  if (!text) throw notFound();
  res.json(text);
});

/** Dars videosi: staff — istalgan dars, o'quvchi — faqat o'tilgan va bugungi darslar (`onlyPassed`). */
planRouter.get('/:itemId/video-url', async (req, res) => {
  const plan = await groupPlan(param(req, 'gid'), { onlyPassed: req.groupAccess !== 'staff' });
  const video = plan.items.find((x) => x.id === param(req, 'itemId'))?.videoFile;
  if (!video) throw notFound();
  res.json(await videoLink(video.id, req.auth!.userId));
});

// ---------- Dars hisoboti ----------
planRouter.put('/reports/:date', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const date = dayParam(req);
  const day = dateOf(date);
  const data = lessonReportSchema.parse(req.body);
  const plan = await groupPlan(groupId);
  const g = await prisma.group.findUniqueOrThrow({ where: { id: groupId }, select: { startDate: true } });
  if (day > todayTashkent() || day < dateOf(g.startDate)) throw new HttpError(400, uz.plan.reportNeedsDate);
  const item = plan.items.find((x) => x.id === data.itemId);
  if (!item) throw new HttpError(400, uz.plan.itemNotInPlan);
  const fields = { itemId: item.id, itemTitle: item.title, status: data.status, note: data.note, leftover: data.status === 'PARTIAL' ? data.leftover : '' };
  const row = await prisma.$transaction(async (tx) => {
    const r = await tx.groupLessonReport.upsert({
      where: { groupId_date: { groupId, date } },
      create: { ...fields, groupId, date, authorId: req.auth!.userId },
      update: { ...fields, advice: null, authorId: req.auth!.userId },
      include: reportInclude,
    });
    await audit(tx, req.auth!.userId, 'plan.report', 'GroupLessonReport', r.id, { groupId, date: day, status: data.status, itemId: item.id });
    return r;
  });
  res.json(toReport(row));
});

planRouter.delete('/reports/:date', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const date = dayParam(req);
  await prisma.$transaction(async (tx) => {
    const r = await tx.groupLessonReport.delete({ where: { groupId_date: { groupId, date } } }).catch(() => {
      throw notFound();
    });
    await audit(tx, req.auth!.userId, 'plan.report.delete', 'GroupLessonReport', r.id, { groupId, date: dateOf(date) });
  });
  res.status(204).end();
});

/** Maslahat: AI kaliti bo'lsa — hisobot asosida keyingi dars uchun tavsiya. Kalitsiz 409. */
planRouter.post('/reports/:date/advice', staffOnly, async (req, res) => {
  if (!aiEnabled()) throw new HttpError(409, uz.plan.aiOff);
  const groupId = param(req, 'gid');
  const date = dayParam(req);
  const report = await prisma.groupLessonReport.findUnique({ where: { groupId_date: { groupId, date } } });
  if (!report) throw notFound();
  const plan = await groupPlan(groupId);
  const i = plan.items.findIndex((x) => x.id === report.itemId);
  // dars rejadan o'chirilgan bo'lsa — faqat hisobotdagi nomi
  const text = i < 0 ? undefined : (await lessonTexts([report.itemId])).get(report.itemId);
  const topic = { title: plan.items[i]?.title ?? report.itemTitle, content: text?.content ?? '', terms: text?.terms ?? [] };
  const next = report.status === 'PARTIAL' ? plan.items[i + 1] : plan.items.find((x, j) => j > i);
  const slots = await prisma.scheduleSlot.findMany({ where: { groupId }, select: { weekday: true, startTime: true, endTime: true, moves: movesSelect } });
  const advice = await withAiQuota(req.auth!.userId, 'PLAN_ADVICE', report.id, () => lessonAdvice({
    reportId: report.id,
    course: plan.course?.name ?? '',
    topic,
    status: report.status,
    note: report.note,
    leftover: report.leftover,
    next: next?.title ?? null,
    minutes: nextLessonMinutes(slots, dateOf(date)),
  })).catch((e) => {
    if (e instanceof HttpError) throw e;
    alertError('plan advice', e);
    throw new HttpError(502, aiErrorText(e));
  });
  const row = await prisma.groupLessonReport.update({ where: { id: report.id }, data: { advice }, include: reportInclude });
  res.json(toReport(row));
});

// ---------- Qo'shimcha darslar (faqat shu guruh) ----------
const json = (terms: unknown) => terms as Prisma.InputJsonValue;

async function checkAnchor(groupId: string, afterLessonId: string | null | undefined) {
  if (!afterLessonId) return;
  const g = await prisma.group.findUniqueOrThrow({ where: { id: groupId }, select: { courseId: true } });
  const l = await prisma.planLesson.findUnique({ where: { id: afterLessonId }, select: { courseId: true } });
  if (!l || l.courseId !== g.courseId) throw new HttpError(400, uz.plan.itemNotInPlan);
}

planRouter.post('/extras', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const data = extraLessonSchema.parse(req.body);
  await checkAnchor(groupId, data.afterLessonId);
  const row = await prisma.$transaction(async (tx) => {
    const e = await tx.groupExtraLesson.create({ data: { ...data, terms: json(data.terms), groupId, authorId: req.auth!.userId }, include: videoInclude });
    await audit(tx, req.auth!.userId, 'plan.extra.create', 'GroupExtraLesson', e.id, { groupId, title: e.title });
    return e;
  });
  res.status(201).json(toRow({ ...row, month: 0, position: 0 }));
});

/** Qo'shimcha dars konspektini AI bilan boyitish (saqlanmaydi). Kalitsiz 409. */
planRouter.post('/enrich', staffOnly, async (req, res) => {
  if (!aiEnabled()) throw new HttpError(409, uz.plan.enrichOff);
  const groupId = param(req, 'gid');
  const draft = planEnrichSchema.parse(req.body);
  const { courseId } = await prisma.group.findUniqueOrThrow({ where: { id: groupId }, select: { courseId: true } });
  if (!courseId) throw new HttpError(400, uz.plan.emptyCourse);
  res.json(
    await withAiQuota(req.auth!.userId, 'PLAN_ENRICH', groupId, () => enrichForCourse(courseId, groupId, draft)).catch((e) => {
      if (e instanceof HttpError) throw e;
      alertError('plan enrich', e);
      throw new HttpError(502, aiErrorText(e));
    }),
  );
});

async function ownExtra(groupId: string, id: string) {
  const e = await prisma.groupExtraLesson.findUnique({ where: { id }, select: { groupId: true } });
  if (!e || e.groupId !== groupId) throw notFound();
}

planRouter.patch('/extras/:id', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const id = param(req, 'id');
  const data = patchOf(extraLessonSchema).parse(req.body);
  await ownExtra(groupId, id);
  await checkAnchor(groupId, data.afterLessonId);
  const row = await prisma.$transaction(async (tx) => {
    const e = await tx.groupExtraLesson.update({ where: { id }, data: { ...data, terms: data.terms ? json(data.terms) : undefined }, include: videoInclude });
    await audit(tx, req.auth!.userId, 'plan.extra.update', 'GroupExtraLesson', id, { groupId, fields: Object.keys(data) });
    return e;
  });
  res.json(toRow({ ...row, month: 0, position: 0 }));
});

planRouter.delete('/extras/:id', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const id = param(req, 'id');
  await ownExtra(groupId, id);
  await prisma.$transaction(async (tx) => {
    const e = await tx.groupExtraLesson.delete({ where: { id } });
    await audit(tx, req.auth!.userId, 'plan.extra.delete', 'GroupExtraLesson', id, { groupId, title: e.title });
  });
  sweepLater();
  res.status(204).end();
});

planRouter.post('/extras/:id/video', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const id = param(req, 'id');
  await ownExtra(groupId, id);
  const { title } = await prisma.groupExtraLesson.findUniqueOrThrow({ where: { id }, select: { title: true } });
  const data = await receiveVideo(req, res, title);
  const row = await prisma.$transaction(async (tx) => {
    const file = await tx.storedFile.create({ data });
    const e = await tx.groupExtraLesson.update({ where: { id }, data: { videoFileId: file.id }, include: videoInclude });
    await audit(tx, req.auth!.userId, 'plan.extra.video', 'GroupExtraLesson', id, { groupId, size: data.size });
    return e;
  });
  sweepLater(); // eski video
  res.json(toRow({ ...row, month: 0, position: 0 }));
});

planRouter.delete('/extras/:id/video', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const id = param(req, 'id');
  await ownExtra(groupId, id);
  await prisma.$transaction(async (tx) => {
    await tx.groupExtraLesson.update({ where: { id }, data: { videoFileId: null } });
    await audit(tx, req.auth!.userId, 'plan.extra.videoRemove', 'GroupExtraLesson', id, { groupId });
  });
  sweepLater();
  res.status(204).end();
});
