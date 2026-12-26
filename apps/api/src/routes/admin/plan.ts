import { readFile, rm } from 'node:fs/promises';
import { Router } from 'express';
import { prisma, type Prisma } from '@edex/db';
import {
  addMonths,
  carryVideos,
  currentMonth,
  dateOf,
  holidaySchema,
  monthQuerySchema,
  parsePlanMarkdown,
  patchOf,
  planEnrichSchema,
  planImportSchema,
  planLessonSchema,
  planReorderSchema,
  uz,
  type CoursePlan,
  type HolidayRow,
  type PlanActivity,
  type PlanMonitor,
} from '@edex/shared';
import { audit } from '../../lib/audit';
import { dayParam, HttpError, notFound, param } from '../../lib/http';
import { MB, receiveFile } from '../../lib/upload';
import { receiveVideo, videoLink } from '../../services/lesson-video';
import { aiEnabled } from '../../services/exams/ai-config';
import { enrichForCourse } from '../../services/plan/enrich';
import { groupPlans, planOrder, toRow, videoInclude } from '../../services/plan/core';
import { buildPlanTemplate, readPlanWorkbook } from '../../services/plan/excel';
import { sweepLater } from '../../services/storage';
import { alertError } from '../../lib/alert';
import { aiErrorText } from '../../services/openai';

/** Kurs rejasi (bitta kurs — bitta reja) va dam olish kunlari. Faqat admin. */
export const planAdminRouter = Router();

const json = (terms: unknown) => terms as Prisma.InputJsonValue;

planAdminRouter.get('/courses/:id/plan', async (req, res) => {
  const course = await prisma.course.findUnique({ where: { id: param(req, 'id') }, select: { id: true, name: true, type: true } });
  if (!course) throw notFound();
  const lessons = await prisma.planLesson.findMany({ where: { courseId: course.id }, orderBy: planOrder, include: videoInclude });
  const body: CoursePlan = { course, lessons: lessons.map(toRow), aiEnabled: aiEnabled() };
  res.json(body);
});

planAdminRouter.post('/courses/:id/plan/lessons', async (req, res) => {
  const courseId = param(req, 'id');
  const data = planLessonSchema.parse(req.body);
  if (!(await prisma.course.findUnique({ where: { id: courseId }, select: { id: true } }))) throw notFound();
  const last = await prisma.planLesson.aggregate({ where: { courseId }, _max: { position: true } });
  const row = await prisma.$transaction(async (tx) => {
    const l = await tx.planLesson.create({ data: { ...data, terms: json(data.terms), courseId, position: (last._max.position ?? 0) + 1 }, include: videoInclude });
    await audit(tx, req.auth!.userId, 'plan.create', 'PlanLesson', l.id, { courseId, title: l.title });
    return l;
  });
  res.status(201).json(toRow(row));
});

planAdminRouter.patch('/plan-lessons/:id', async (req, res) => {
  const id = param(req, 'id');
  const data = patchOf(planLessonSchema).parse(req.body);
  const row = await prisma.$transaction(async (tx) => {
    const l = await tx.planLesson.update({ where: { id }, data: { ...data, terms: data.terms ? json(data.terms) : undefined }, include: videoInclude }).catch(() => {
      throw notFound();
    });
    await audit(tx, req.auth!.userId, 'plan.update', 'PlanLesson', id, { fields: Object.keys(data) });
    return l;
  });
  res.json(toRow(row));
});

planAdminRouter.delete('/plan-lessons/:id', async (req, res) => {
  const id = param(req, 'id');
  await prisma.$transaction(async (tx) => {
    const l = await tx.planLesson.delete({ where: { id } }).catch(() => {
      throw notFound();
    });
    await audit(tx, req.auth!.userId, 'plan.delete', 'PlanLesson', id, { courseId: l.courseId, title: l.title });
  });
  sweepLater();
  res.status(204).end();
});

/** Dars videosi — kursning barcha guruhlari o'z dars kunida ko'radi (`/groups/:gid/plan/:itemId/video-url`). */
planAdminRouter.post('/plan-lessons/:id/video', async (req, res) => {
  const id = param(req, 'id');
  const lesson = await prisma.planLesson.findUnique({ where: { id }, select: { title: true } });
  if (!lesson) throw notFound();
  const data = await receiveVideo(req, res, lesson.title);
  const row = await prisma.$transaction(async (tx) => {
    const file = await tx.storedFile.create({ data });
    const l = await tx.planLesson.update({ where: { id }, data: { videoFileId: file.id }, include: videoInclude });
    await audit(tx, req.auth!.userId, 'plan.video', 'PlanLesson', id, { size: data.size });
    return l;
  });
  sweepLater(); // eski video
  res.json(toRow(row));
});

planAdminRouter.delete('/plan-lessons/:id/video', async (req, res) => {
  const id = param(req, 'id');
  await prisma.$transaction(async (tx) => {
    await tx.planLesson.update({ where: { id }, data: { videoFileId: null } }).catch(() => {
      throw notFound();
    });
    await audit(tx, req.auth!.userId, 'plan.videoRemove', 'PlanLesson', id);
  });
  sweepLater();
  res.status(204).end();
});

planAdminRouter.get('/plan-lessons/:id/video-url', async (req, res) => {
  const lesson = await prisma.planLesson.findUnique({ where: { id: param(req, 'id') }, select: { videoFileId: true } });
  if (!lesson?.videoFileId) throw notFound();
  res.json(await videoLink(lesson.videoFileId, req.auth!.userId));
});

/** Konspektni AI bilan boyitish: natija saqlanmaydi, admin ko'rib chiqib saqlaydi. Kalitsiz 409. */
planAdminRouter.post('/courses/:id/plan/enrich', async (req, res) => {
  if (!aiEnabled()) throw new HttpError(409, uz.plan.enrichOff);
  const id = param(req, 'id');
  const draft = planEnrichSchema.parse(req.body);
  if (!(await prisma.course.findUnique({ where: { id }, select: { id: true } }))) throw notFound();
  res.json(
    await enrichForCourse(id, id, draft).catch((e) => {
      alertError('plan enrich', e);
      throw new HttpError(502, aiErrorText(e));
    }),
  );
});

/** Tartib: berilgan id'lar shu ketma-ketlikda (odatda bitta oy ichida). */
planAdminRouter.post('/courses/:id/plan/reorder', async (req, res) => {
  const courseId = param(req, 'id');
  const { ids } = planReorderSchema.parse(req.body);
  const rows = await prisma.planLesson.findMany({ where: { id: { in: ids }, courseId }, select: { id: true, position: true } });
  if (rows.length !== ids.length) throw new HttpError(400, uz.errors.notFound);
  const slots = rows.map((r) => r.position).sort((a, b) => a - b); // mavjud o'rinlar qayta taqsimlanadi
  await prisma.$transaction(ids.map((id, i) => prisma.planLesson.update({ where: { id }, data: { position: slots[i] } })));
  res.status(204).end();
});

/** Fayl (.md / .xlsx) → darslar ro'yxati (hech narsa saqlanmaydi). */
planAdminRouter.post('/plan/parse', async (req, res) => {
  const file = await receiveFile(req, res, 2 * MB);
  try {
    const name = file.originalname.toLowerCase();
    const buf = await readFile(file.path);
    const lessons = /\.(md|markdown|txt)$/.test(name)
      ? parsePlanMarkdown(buf.toString('utf8'))
      : name.endsWith('.xlsx')
        ? await readPlanWorkbook(buf).catch((e: Error) => {
            throw new HttpError(400, e.message);
          })
        : (() => {
            throw new HttpError(400, uz.plan.importBadFile);
          })();
    if (!lessons.length) throw new HttpError(400, uz.plan.importEmpty);
    res.json(planImportSchema.parse(lessons));
  } finally {
    await rm(file.path, { force: true });
  }
});

/** Rejani to'liq almashtirish (import tasdiqlangach). Videolar mavzu nomi bo'yicha saqlanadi (`carryVideos`). */
planAdminRouter.put('/courses/:id/plan', async (req, res) => {
  const courseId = param(req, 'id');
  const lessons = planImportSchema.parse(req.body);
  if (!(await prisma.course.findUnique({ where: { id: courseId }, select: { id: true } }))) throw notFound();
  await prisma.$transaction(async (tx) => {
    const old = await tx.planLesson.findMany({ where: { courseId }, orderBy: planOrder, select: { title: true, videoFileId: true } });
    const { videoIds } = carryVideos(old, lessons);
    await tx.planLesson.deleteMany({ where: { courseId } });
    await tx.planLesson.createMany({ data: lessons.map((l, i) => ({ ...l, terms: json(l.terms), courseId, position: i + 1, videoFileId: videoIds[i] })) });
    await audit(tx, req.auth!.userId, 'plan.replace', 'Course', courseId, { lessons: lessons.length });
  });
  sweepLater();
  res.status(204).end();
});

planAdminRouter.get('/plan/template.xlsx', async (_req, res) => {
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="kurs-rejasi-shablon.xlsx"');
  res.send(await buildPlanTemplate());
});

// ---------- Dam olish kunlari ----------
planAdminRouter.get('/holidays', async (req, res) => {
  const month = monthQuerySchema.parse(req.query).month ?? currentMonth();
  const rows = await prisma.holiday.findMany({
    where: { date: { gte: new Date(`${month}-01`), lt: new Date(`${addMonths(month, 1)}-01`) } },
    orderBy: { date: 'asc' },
  });
  res.json(rows.map((h): HolidayRow => ({ date: dateOf(h.date), title: h.title })));
});

planAdminRouter.put('/holidays/:date', async (req, res) => {
  const date = dayParam(req);
  const { title } = holidaySchema.parse(req.body);
  await prisma.$transaction(async (tx) => {
    await tx.holiday.upsert({ where: { date }, create: { date, title }, update: { title } });
    await audit(tx, req.auth!.userId, 'holiday.set', 'Holiday', param(req, 'date'), { title });
  });
  res.status(204).end();
});

planAdminRouter.delete('/holidays/:date', async (req, res) => {
  const date = dayParam(req);
  await prisma.$transaction(async (tx) => {
    await tx.holiday.deleteMany({ where: { date } });
    await audit(tx, req.auth!.userId, 'holiday.delete', 'Holiday', param(req, 'date'));
  });
  res.status(204).end();
});

/** Reja nazorati: faol guruhlar qayerda, ustoz hisobotlari va qo'shimcha darslar. */
planAdminRouter.get('/plan/monitor', async (_req, res) => {
  const groups = await prisma.group.findMany({
    where: { status: 'ACTIVE', courseId: { not: null } },
    select: { id: true, name: true, course: { select: { name: true } }, teacher: { select: { firstName: true, lastName: true } } },
    orderBy: { name: 'asc' },
  });
  const person = (p: { firstName: string; lastName: string } | null) => (p ? `${p.firstName} ${p.lastName}` : null);
  const plans = await groupPlans(groups.map((g) => g.id), { titlesOnly: true });
  const rows = groups.map((g) => {
    const plan = plans.get(g.id)!;
    const reports = plan.items.flatMap((x) => x.reports);
    return {
      groupId: g.id,
      groupName: g.name,
      courseName: g.course?.name ?? '',
      teacherName: person(g.teacher),
      total: plan.total,
      done: plan.done,
      partial: plan.items.filter((x) => x.state === 'partial').length,
      extras: plan.items.filter((x) => x.kind === 'extra').length,
      reports: reports.length,
      lastReport: reports.map((r) => r.date).sort().at(-1) ?? null,
      todayTitle: plan.items.find((x) => x.state === 'today')?.title ?? null,
    };
  });
  const author = { select: { firstName: true, lastName: true } };
  const grp = { select: { id: true, name: true } };
  const [reps, extras] = await Promise.all([
    prisma.groupLessonReport.findMany({ orderBy: { updatedAt: 'desc' }, take: 30, include: { author, group: grp } }),
    prisma.groupExtraLesson.findMany({ orderBy: { createdAt: 'desc' }, take: 30, include: { author, group: grp } }),
  ]);
  const activity: PlanActivity[] = [
    ...reps.map((r) => ({
      kind: 'report' as const,
      at: r.updatedAt.toISOString(),
      groupId: r.group.id,
      groupName: r.group.name,
      authorName: person(r.author),
      title: r.itemTitle,
      status: r.status,
      text: [r.note, r.leftover].filter(Boolean).join(' · '),
    })),
    ...extras.map((e) => ({
      kind: 'extra' as const,
      at: e.createdAt.toISOString(),
      groupId: e.group.id,
      groupName: e.group.name,
      authorName: person(e.author),
      title: e.title,
      status: null,
      text: '',
    })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 40);
  const body: PlanMonitor = { groups: rows, activity };
  res.json(body);
});
