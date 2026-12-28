import { Router, type Request } from 'express';
import { prisma, Prisma } from '@edex/db';
import { dateOf, extraLessonSchema, lessonEditSchema, lessonReportSchema, lessonVideoPickSchema, patchOf, planEnrichSchema, planImportSchema, planPinSchema, planReorderSchema, todayTashkent, uz, type LessonVideoSource, type PlanTerm } from '@edex/shared';
import { audit } from '../../lib/audit';
import { dayParam, HttpError, notFound, param } from '../../lib/http';
import { aiEnabled } from '../../services/exams/ai-config';
import { lessonAdvice, nextLessonMinutes } from '../../services/plan/advice';
import { enrichForCourse } from '../../services/plan/enrich';
import { groupPlan, lessonTexts, reportInclude, toReport, toRow, toText } from '../../services/plan/core';
import { receiveVideo, videoLink } from '../../services/lesson-video';
import { teacherGroupsWhere } from '../../services/assistants';
import { sweepLater } from '../../services/storage';
import { parsePlanFile, sendPlanTemplate } from '../../services/plan/import';
import { memberOnly, staffOnly } from './access';
import { markViewed } from './views';
import { alertError } from '../../lib/alert';
import { withAiQuota } from '../../services/ai-quota';
import { aiErrorText } from '../../services/openai';
import { movesSelect } from '../../lib/selects';

/**
 * /groups/:gid/plan — staff: butun reja sanalari va hisobotlar bilan; o'quvchi: faqat o'tilgan va bugungi darslar.
 * Ro'yxatda konspekt va terminlar yo'q, dars ochilganda `/:itemId` dan olinadi.
 * Hisobot, qo'shimcha darslar va reja darsini o'zgartirish — faqat staff (guruh ustozi yoki admin), boshqa guruhlarga ta'sir qilmaydi.
 */
export const planRouter = Router({ mergeParams: true });

planRouter.get('/', async (req, res) => {
  res.json(await groupPlan(param(req, 'gid'), { onlyPassed: req.groupAccess !== 'staff' }));
});

/** Guruh rejasi uchun Excel shablon (`/:itemId` dan oldin turishi shart) */
planRouter.get('/template.xlsx', staffOnly, (_req, res) => sendPlanTemplate(res));

/** Dars konspekti va terminlari: staff — istalgan dars, o'quvchi — faqat o'tilgan va bugungi (kelajakdagisi 404). */
planRouter.get('/:itemId', async (req, res) => {
  const staff = req.groupAccess === 'staff';
  const groupId = param(req, 'gid');
  const plan = await groupPlan(groupId, { onlyPassed: !staff });
  const item = plan.items.find((x) => x.id === param(req, 'itemId') && (staff || x.state !== 'upcoming'));
  const text = item && (await lessonTexts([groupId], [item.id]))(groupId, item.id);
  if (!text) throw notFound();
  // o'quvchi matnli darsni ochdi — ustoz "ko'rdi" deb ko'radi (videoli dars — `/watched`)
  if (!staff && !item.videoFile) await markViewed(groupId, req.auth!.userId, 'LESSON', [item.id]);
  res.json(text);
});

/** Videosi bor dars: staff — istalgani, o'quvchi — faqat o'tilgan va bugungi darslar (`onlyPassed`). */
async function videoItem(req: Request) {
  const plan = await groupPlan(param(req, 'gid'), { onlyPassed: req.groupAccess !== 'staff' });
  const item = plan.items.find((x) => x.id === param(req, 'itemId'));
  if (!item?.videoFile) throw notFound();
  return { id: item.id, fileId: item.videoFile.id };
}

planRouter.get('/:itemId/video-url', async (req, res) => {
  res.json(await videoLink((await videoItem(req)).fileId, req.auth!.userId));
});

/** O'quvchi videoni ijro etdi. Dars sahifasini ochishning o'zi «ko'rdi» emas. */
planRouter.post('/:itemId/watched', memberOnly, async (req, res) => {
  await markViewed(param(req, 'gid'), req.auth!.userId, 'LESSON', [(await videoItem(req)).id]);
  res.status(204).end();
});

/** Video faqat o'tilgan (yoki bugungi) darsga yuklanadi. */
async function assertPassed(groupId: string, itemId: string) {
  const item = (await groupPlan(groupId)).items.find((x) => x.id === itemId);
  if (!item) throw notFound();
  if (item.state === 'upcoming') throw new HttpError(409, uz.plan.videoAfterLesson);
}
/** Yangi video — «ko'rdi» belgilari noldan (avval matnni o'qigan yoki eski videoni ko'rganlar ham ko'rsin). */
const resetViews = (tx: Prisma.TransactionClient, groupId: string, itemId: string) => tx.contentView.deleteMany({ where: { kind: 'LESSON', groupId, itemId } });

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

// ---------- «Hozir shu mavzudamiz» ----------
planRouter.put('/current', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const { itemId } = planPinSchema.parse(req.body);
  const plan = await groupPlan(groupId);
  if (!plan.items.some((x) => x.id === itemId)) throw new HttpError(400, uz.plan.itemNotInPlan);
  if (!plan.nextDate) throw new HttpError(409, uz.plan.pinNoLesson);
  const date = new Date(plan.nextDate);
  await prisma.$transaction(async (tx) => {
    // jadval o'zgarib keyinroqqa tushib qolgan eski belgi yangisini bosib ketmasin
    await tx.groupPlanPin.deleteMany({ where: { groupId, date: { gte: date } } });
    const p = await tx.groupPlanPin.create({ data: { groupId, date, itemId, authorId: req.auth!.userId } });
    await audit(tx, req.auth!.userId, 'plan.pin', 'GroupPlanPin', p.id, { groupId, itemId, date: plan.nextDate });
  });
  res.status(204).end();
});

/** Oxirgi belgini bekor qilish: reja avvalgi tartibiga qaytadi */
planRouter.delete('/current', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  await prisma.$transaction(async (tx) => {
    const last = await tx.groupPlanPin.findFirst({ where: { groupId }, orderBy: { date: 'desc' } });
    if (!last) throw notFound();
    await tx.groupPlanPin.delete({ where: { id: last.id } });
    await audit(tx, req.auth!.userId, 'plan.unpin', 'GroupPlanPin', last.id, { groupId, itemId: last.itemId, date: dateOf(last.date) });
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
  const text = i < 0 ? undefined : (await lessonTexts([groupId], [report.itemId]))(groupId, report.itemId);
  const topic = { title: plan.items[i]?.title ?? report.itemTitle, content: text?.content ?? '', terms: text?.terms ?? [] };
  const next = report.status === 'PARTIAL' ? plan.items[i + 1] : plan.items.find((x, j) => j > i);
  const [slots, holidays] = await Promise.all([
    prisma.scheduleSlot.findMany({ where: { groupId }, select: { weekday: true, startTime: true, endTime: true, moves: movesSelect } }),
    prisma.holiday.findMany({ where: { date: { gt: date } }, select: { date: true } }),
  ]);
  const advice = await withAiQuota(req.auth!.userId, 'PLAN_ADVICE', report.id, () => lessonAdvice({
    reportId: report.id,
    course: plan.course?.name ?? '',
    topic,
    status: report.status,
    note: report.note,
    leftover: report.leftover,
    next: next?.title ?? null,
    minutes: nextLessonMinutes(slots, dateOf(date), new Set(holidays.map((h) => dateOf(h.date)))),
  })).catch((e) => {
    if (e instanceof HttpError) throw e;
    alertError('plan advice', e);
    throw new HttpError(502, aiErrorText(e));
  });
  const row = await prisma.groupLessonReport.update({ where: { id: report.id }, data: { advice }, include: reportInclude });
  res.json(toReport(row));
});

const json = (terms: unknown) => terms as Prisma.InputJsonValue;

// ---------- Kurs rejasidagi darsni shu guruh uchun o'zgartirish ----------
/** Guruh kursining reja darsi (boshqa kursniki — 404). */
async function courseLesson(groupId: string, id: string) {
  const l = await prisma.planLesson.findFirst({ where: { id, course: { groups: { some: { id: groupId } } } } });
  if (!l) throw notFound();
  return l;
}
const sameTerms = (a: PlanTerm[], b: PlanTerm[]) => a.length === b.length && a.every((x, i) => x.term === b[i].term && x.definition === b[i].definition);

/** Faqat rejadan farq qilgan maydonlar saqlanadi — qolganlari admin o'zgartirsa yangilanib boradi. Farq qolmasa yozuv o'chadi. */
planRouter.put('/lessons/:id', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const lesson = await courseLesson(groupId, param(req, 'id'));
  const d = lessonEditSchema.parse(req.body);
  const title = d.title === lesson.title ? null : d.title;
  const content = d.content === lesson.content ? null : d.content;
  const terms = sameTerms(d.terms, toText(lesson).terms) ? null : d.terms;
  const key = { groupId_lessonId: { groupId, lessonId: lesson.id } };
  await prisma.$transaction(async (tx) => {
    const old = await tx.groupLessonEdit.findUnique({ where: key, select: { videoFileId: true } });
    if (title === null && content === null && terms === null && !old?.videoFileId) {
      await tx.groupLessonEdit.deleteMany({ where: { groupId, lessonId: lesson.id } });
    } else {
      const data = { title, content, terms: terms ? json(terms) : Prisma.DbNull, authorId: req.auth!.userId };
      await tx.groupLessonEdit.upsert({ where: key, create: { ...data, groupId, lessonId: lesson.id }, update: data });
    }
    await audit(tx, req.auth!.userId, 'plan.lesson.edit', 'PlanLesson', lesson.id, { groupId, title: d.title });
  });
  res.status(204).end();
});

/** Matnni kurs rejasidagi holatga qaytarish; dars videosi qoladi. */
planRouter.delete('/lessons/:id', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const lessonId = param(req, 'id');
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.groupLessonEdit.updateMany({ where: { groupId, lessonId }, data: { title: null, content: null, terms: Prisma.DbNull } });
    if (!count) throw notFound();
    await tx.groupLessonEdit.deleteMany({ where: { groupId, lessonId, videoFileId: null } });
    await audit(tx, req.auth!.userId, 'plan.lesson.reset', 'PlanLesson', lessonId, { groupId });
  });
  res.status(204).end();
});

async function setVideo(tx: Prisma.TransactionClient, groupId: string, lessonId: string, videoFileId: string, authorId: string) {
  const set = { videoFileId, authorId };
  await tx.groupLessonEdit.upsert({ where: { groupId_lessonId: { groupId, lessonId } }, create: { ...set, groupId, lessonId }, update: set });
  await resetViews(tx, groupId, lessonId);
}

/** Shu reja darsining boshqa guruhlardagi videolari: ustozga faqat o'z (va yordamchi bo'lgan) guruhlariniki, adminga hammasi. */
const otherVideos = (req: Request, groupId: string, lessonId: string): Prisma.GroupLessonEditWhereInput => ({
  lessonId,
  groupId: { not: groupId },
  videoFileId: { not: null },
  ...(req.auth!.role === 'ADMIN' ? {} : { group: teacherGroupsWhere(req.auth!.userId) }),
});

planRouter.get('/lessons/:id/videos', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const lesson = await courseLesson(groupId, param(req, 'id'));
  const [mine, rows] = await Promise.all([
    prisma.groupLessonEdit.findUnique({ where: { groupId_lessonId: { groupId, lessonId: lesson.id } }, select: { videoFileId: true } }),
    prisma.groupLessonEdit.findMany({
      where: otherVideos(req, groupId, lesson.id),
      select: { group: { select: { name: true } }, videoFile: { select: { id: true, originalName: true, size: true, createdAt: true } } },
      orderBy: [{ videoFile: { createdAt: 'desc' } }, { id: 'asc' }],
    }),
  ]);
  // bitta video bir nechta guruhda bo'lsa — bitta qator
  const out = new Map<string, LessonVideoSource>();
  for (const { group, videoFile: f } of rows) {
    if (!f || f.id === mine?.videoFileId) continue;
    const { createdAt, ...file } = f;
    const row = out.get(f.id) ?? { ...file, uploadedAt: createdAt.toISOString(), groups: [] };
    row.groups.push(group.name);
    out.set(f.id, row);
  }
  res.json([...out.values()]);
});

/** Boshqa guruhdagi videoni shu guruhga ham biriktirish: fayl bitta qoladi, nusxa olinmaydi. */
planRouter.put('/lessons/:id/video', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const { fileId } = lessonVideoPickSchema.parse(req.body);
  const lesson = await courseLesson(groupId, param(req, 'id'));
  await assertPassed(groupId, lesson.id);
  await prisma.$transaction(async (tx) => {
    const from = await tx.groupLessonEdit.findFirst({ where: { ...otherVideos(req, groupId, lesson.id), videoFileId: fileId }, select: { groupId: true } });
    if (!from) throw notFound();
    await setVideo(tx, groupId, lesson.id, fileId, req.auth!.userId);
    await audit(tx, req.auth!.userId, 'plan.lesson.videoPick', 'PlanLesson', lesson.id, { groupId, fromGroupId: from.groupId, fileId });
  });
  sweepLater(); // eski video boshqa guruhda ishlatilmasa o'chadi
  res.status(204).end();
});

/** O'tilgan darsning videosi: faqat shu guruh ko'radi. */
planRouter.post('/lessons/:id/video', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const lesson = await courseLesson(groupId, param(req, 'id'));
  await assertPassed(groupId, lesson.id);
  const data = await receiveVideo(req, res, lesson.title);
  await prisma.$transaction(async (tx) => {
    const file = await tx.storedFile.create({ data });
    await setVideo(tx, groupId, lesson.id, file.id, req.auth!.userId);
    await audit(tx, req.auth!.userId, 'plan.lesson.video', 'PlanLesson', lesson.id, { groupId, size: data.size });
  });
  sweepLater(); // eski video
  res.status(204).end();
});

planRouter.delete('/lessons/:id/video', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const lessonId = param(req, 'id');
  await prisma.$transaction(async (tx) => {
    await tx.groupLessonEdit.updateMany({ where: { groupId, lessonId }, data: { videoFileId: null } });
    // matni o'zgartirilmagan bo'lsa yozuv kerak emas
    await tx.groupLessonEdit.deleteMany({ where: { groupId, lessonId, title: null, content: null, terms: { equals: Prisma.DbNull } } });
    await audit(tx, req.auth!.userId, 'plan.lesson.videoRemove', 'PlanLesson', lessonId, { groupId });
  });
  sweepLater();
  res.status(204).end();
});

// ---------- Qo'shimcha darslar (faqat shu guruh); kursda reja bo'lmasa — guruhning o'z rejasi ----------
const nextExtra = async (tx: Prisma.TransactionClient, groupId: string) =>
  ((await tx.groupExtraLesson.aggregate({ where: { groupId }, _max: { position: true } }))._max.position ?? 0) + 1;

/** Fayldan guruh rejasi: faqat kursda reja yo'q bo'lsa. */
async function assertNoCoursePlan(groupId: string) {
  if (await prisma.planLesson.findFirst({ where: { course: { groups: { some: { id: groupId } } } }, select: { id: true } })) throw new HttpError(409, uz.plan.ownPlanOnlyWithoutCourse);
}

planRouter.post('/parse', staffOnly, async (req, res) => {
  await assertNoCoursePlan(param(req, 'gid'));
  res.json(await parsePlanFile(req, res));
});

/** Darslar mavjudlarining oxiriga qo'shiladi. */
planRouter.post('/extras/import', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const lessons = planImportSchema.parse(req.body);
  await assertNoCoursePlan(groupId);
  await prisma.$transaction(async (tx) => {
    const first = await nextExtra(tx, groupId);
    await tx.groupExtraLesson.createMany({
      data: lessons.map((l, i) => ({ title: l.title, content: l.content, terms: json(l.terms), groupId, position: first + i, authorId: req.auth!.userId })),
    });
    await audit(tx, req.auth!.userId, 'plan.extra.import', 'Group', groupId, { lessons: lessons.length });
  });
  res.status(204).end();
});

/** Guruh rejasidagi darslar tartibi: berilgan id'lar shu ketma-ketlikda. */
planRouter.post('/extras/reorder', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const { ids } = planReorderSchema.parse(req.body);
  const n = await prisma.$executeRaw`UPDATE "GroupExtraLesson" e SET position = v.i FROM unnest(${ids}::text[]) WITH ORDINALITY AS v(id, i) WHERE e.id = v.id AND e."groupId" = ${groupId}`;
  if (!n) throw notFound();
  res.status(204).end();
});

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
    const e = await tx.groupExtraLesson.create({ data: { ...data, terms: json(data.terms), groupId, position: await nextExtra(tx, groupId), authorId: req.auth!.userId } });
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
    const e = await tx.groupExtraLesson.update({ where: { id }, data: { ...data, terms: data.terms ? json(data.terms) : undefined } });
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
  await assertPassed(groupId, id);
  const { title } = await prisma.groupExtraLesson.findUniqueOrThrow({ where: { id }, select: { title: true } });
  const data = await receiveVideo(req, res, title);
  await prisma.$transaction(async (tx) => {
    const file = await tx.storedFile.create({ data });
    await tx.groupExtraLesson.update({ where: { id }, data: { videoFileId: file.id } });
    await resetViews(tx, groupId, id);
    await audit(tx, req.auth!.userId, 'plan.extra.video', 'GroupExtraLesson', id, { groupId, size: data.size });
  });
  sweepLater(); // eski video
  res.status(204).end();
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
