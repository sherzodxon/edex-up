import { readFile, rm } from 'node:fs/promises';
import { Router } from 'express';
import { prisma, type Prisma } from '@edex/db';
import {
  addMonths,
  currentMonth,
  dateOf,
  holidaySchema,
  monthQuerySchema,
  parsePlanMarkdown,
  planImportSchema,
  planLessonSchema,
  planReorderSchema,
  uz,
  type CoursePlan,
  type HolidayRow,
} from '@edex/shared';
import { audit } from '../../lib/audit';
import { HttpError, notFound, param } from '../../lib/http';
import { MB, receiveFile } from '../../lib/upload';
import { planOrder, toRow } from '../../services/plan/core';
import { buildPlanTemplate, readPlanWorkbook } from '../../services/plan/excel';

/** Kurs rejasi (bitta kurs — bitta reja) va dam olish kunlari. Faqat admin. */
export const planAdminRouter = Router();

const json = (terms: unknown) => terms as Prisma.InputJsonValue;

planAdminRouter.get('/courses/:id/plan', async (req, res) => {
  const course = await prisma.course.findUnique({ where: { id: param(req, 'id') }, select: { id: true, name: true, type: true } });
  if (!course) throw notFound();
  const lessons = await prisma.planLesson.findMany({ where: { courseId: course.id }, orderBy: planOrder });
  const body: CoursePlan = { course, lessons: lessons.map(toRow) };
  res.json(body);
});

planAdminRouter.post('/courses/:id/plan/lessons', async (req, res) => {
  const courseId = param(req, 'id');
  const data = planLessonSchema.parse(req.body);
  if (!(await prisma.course.findUnique({ where: { id: courseId }, select: { id: true } }))) throw notFound();
  const last = await prisma.planLesson.aggregate({ where: { courseId }, _max: { position: true } });
  const row = await prisma.$transaction(async (tx) => {
    const l = await tx.planLesson.create({ data: { ...data, terms: json(data.terms), courseId, position: (last._max.position ?? 0) + 1 } });
    await audit(tx, req.auth!.userId, 'plan.create', 'PlanLesson', l.id, { courseId, title: l.title });
    return l;
  });
  res.status(201).json(toRow(row));
});

planAdminRouter.patch('/plan-lessons/:id', async (req, res) => {
  const id = param(req, 'id');
  const data = planLessonSchema.partial().parse(req.body);
  const row = await prisma.$transaction(async (tx) => {
    const l = await tx.planLesson.update({ where: { id }, data: { ...data, terms: data.terms ? json(data.terms) : undefined } }).catch(() => {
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
  res.status(204).end();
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

/** Rejani to'liq almashtirish (import tasdiqlangach). */
planAdminRouter.put('/courses/:id/plan', async (req, res) => {
  const courseId = param(req, 'id');
  const lessons = planImportSchema.parse(req.body);
  if (!(await prisma.course.findUnique({ where: { id: courseId }, select: { id: true } }))) throw notFound();
  await prisma.$transaction(async (tx) => {
    await tx.planLesson.deleteMany({ where: { courseId } });
    await tx.planLesson.createMany({ data: lessons.map((l, i) => ({ ...l, terms: json(l.terms), courseId, position: i + 1 })) });
    await audit(tx, req.auth!.userId, 'plan.replace', 'Course', courseId, { lessons: lessons.length });
  });
  res.status(204).end();
});

planAdminRouter.get('/plan/template.xlsx', async (_req, res) => {
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="kurs-rejasi-shablon.xlsx"');
  res.send(await buildPlanTemplate());
});

// ---------- Dam olish kunlari ----------
const dayParam = (req: { params: object }) => {
  const d = param(req, 'date');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(new Date(d).getTime())) throw new HttpError(400, uz.errors.validation);
  return new Date(d);
};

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
