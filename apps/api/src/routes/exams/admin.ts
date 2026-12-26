import ExcelJS from 'exceljs';
import { aiEnabled } from '../../services/exams/ai-config';
import { Router, type Request } from 'express';
import { prisma } from '@edex/db';
import { addMonths, currentMonth, monthQuerySchema, monthRange, questionLimitSchema, questionRuleSchema, retakeGrantSchema, uz } from '@edex/shared';
import { audit } from '../../lib/audit';
import { HttpError } from '../../lib/http';
import { personSelect } from '../../lib/selects';
import { ensureMonthSlots, examRosters, summarySelect } from '../../services/exams/core';
import { computeResultsOf } from '../../services/exams/results';
import { cancelRetake, grantRetake } from '../../services/exams/retakes';
import { daysLeftInMonth } from '../../services/exams/rules';
import { examResults } from '../../services/exams/views';

/** /admin/exams — oylik nazorat. Admin imtihonni tahrirlamaydi: ko'radi, qayta topshirish ochadi, eksport qiladi. */
export const adminExamsRouter = Router();
const uid = (req: Request) => req.auth!.userId;

async function monthRows(month: string) {
  if (month === currentMonth()) await ensureMonthSlots(month);
  const exams = await prisma.monthlyExam.findMany({
    where: { month },
    select: { ...summarySelect, groupId: true, results: { select: { finalPercent: true, absent: true } }, _count: { select: { submissions: { where: { approvedAt: null } } } } },
    orderBy: { group: { name: 'asc' } },
  });
  const warn = month === currentMonth() && daysLeftInMonth(new Date()) <= 3;
  const [rosters, computed] = await Promise.all([
    examRosters(exams.map((e) => ({ groupId: e.groupId, startsAt: e.startsAt, month }))),
    computeResultsOf(exams.filter((e) => e.status !== 'FINISHED').map((e) => e.id)),
  ]);
  return exams.map(({ results, _count, groupId: _groupId, ...e }, i) => {
    const rows = computed.get(e.id) ?? results;
    const taken = rows.filter((r) => !r.absent && r.finalPercent !== null);
    return {
      ...e,
      participants: taken.length,
      rosterSize: rosters[i].length,
      average: taken.length ? Math.round(taken.reduce((s, r) => s + r.finalPercent!, 0) / taken.length) : null,
      unapproved: _count.submissions,
      overdue: warn && ['NOT_CREATED', 'DRAFT'].includes(e.status),
    };
  });
}

adminExamsRouter.get('/', async (req, res) => {
  const { month = currentMonth() } = monthQuerySchema.parse(req.query);
  res.json(await monthRows(month));
});

const xlsx = (res: { set: (h: Record<string, string>) => void }, name: string) =>
  res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${name}"` });

const pct = (v: number | null | undefined) => (v === null || v === undefined ? '' : v);

adminExamsRouter.get('/export', async (req, res) => {
  const { month = currentMonth() } = monthQuerySchema.parse(req.query);
  const rows = await monthRows(month);
  const resultsOf = await computeResultsOf(rows.map((r) => r.id));
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(month);
  ws.addRow([uz.exam.group, uz.exam.course, uz.exam.teacher, uz.exam.type, uz.exam.state, uz.exam.student, uz.exam.testPart, uz.exam.projectPart, uz.exam.final]);
  ws.getRow(1).font = { bold: true };
  for (const r of rows) {
    const results = resultsOf.get(r.id) ?? [];
    const teacher = r.group.teacher ? `${r.group.teacher.lastName} ${r.group.teacher.firstName}` : '';
    for (const s of results)
      ws.addRow([
        r.group.name,
        r.group.course?.name ?? '',
        teacher,
        uz.exam.kind[r.kind],
        uz.exam.status[r.status],
        `${s.student.lastName} ${s.student.firstName}`,
        pct(s.testPercent),
        pct(s.projectPercent),
        s.absent ? uz.exam.absent : pct(s.finalPercent),
      ]);
  }
  ws.columns.forEach((c) => (c.width = 22));
  xlsx(res, `oylik-imtihonlar-${month}.xlsx`);
  res.send(Buffer.from(await wb.xlsx.writeBuffer()));
});

adminExamsRouter.get('/ai-costs', async (req, res) => {
  const { month = currentMonth() } = monthQuerySchema.parse(req.query);
  const { start, end } = monthRange(month);
  const jobs = await prisma.aiReviewJob.findMany({
    where: { createdAt: { gte: start, lt: end } },
    select: { kind: true, examId: true, inputTokens: true, outputTokens: true, costMicroUsd: true },
  });
  const sum = (xs: typeof jobs) => ({
    calls: xs.length,
    inputTokens: xs.reduce((s, j) => s + j.inputTokens, 0),
    outputTokens: xs.reduce((s, j) => s + j.outputTokens, 0),
    costUsd: xs.reduce((s, j) => s + j.costMicroUsd, 0) / 1_000_000,
  });
  const examIds = [...new Set(jobs.filter((j) => j.examId).map((j) => j.examId!))];
  const exams = await prisma.monthlyExam.findMany({ where: { id: { in: examIds } }, select: { id: true, group: { select: { name: true } } } });
  res.json({
    month,
    total: sum(jobs),
    exams: sum(jobs.filter((j) => j.kind === 'EXAM_PROJECT')),
    homework: sum(jobs.filter((j) => j.kind === 'HOMEWORK')),
    advice: sum(jobs.filter((j) => j.kind === 'PLAN_ADVICE')),
    questions: sum(jobs.filter((j) => j.kind === 'EXAM_QUESTIONS')),
    enrich: sum(jobs.filter((j) => j.kind === 'PLAN_ENRICH')),
    byExam: exams.map((e) => ({ examId: e.id, group: e.group.name, ...sum(jobs.filter((j) => j.examId === e.id)) })),
    previousMonth: addMonths(month, -1),
    aiEnabled: aiEnabled(),
  });
});

// ----- Savol soni chegarasi -----
adminExamsRouter.get('/limits', async (_req, res) => {
  const [settings, rules] = await Promise.all([
    prisma.examSettings.findUnique({ where: { id: 1 } }),
    prisma.questionLimitRule.findMany({ include: { teacher: { select: personSelect }, course: { select: { id: true, name: true } } }, orderBy: { createdAt: 'asc' } }),
  ]);
  res.json({ defaultMinQuestions: settings?.defaultMinQuestions ?? 10, defaultMaxQuestions: settings?.defaultMaxQuestions ?? null, rules });
});

adminExamsRouter.put('/limits', async (req, res) => {
  const d = questionLimitSchema.parse(req.body);
  if (d.defaultMaxQuestions !== null && d.defaultMaxQuestions < d.defaultMinQuestions) throw new HttpError(400, uz.errors.maxLessThanMin);
  await prisma.examSettings.upsert({ where: { id: 1 }, create: { id: 1, ...d }, update: d });
  await audit(prisma, uid(req), 'exam.limits.update', 'ExamSettings', '1', d);
  res.status(204).end();
});

adminExamsRouter.post('/limits/rules', async (req, res) => {
  const d = questionRuleSchema.parse(req.body);
  const rule = await prisma.questionLimitRule.create({
    data: { teacherId: d.teacherId ?? null, courseId: d.courseId ?? null, minQuestions: d.minQuestions, maxQuestions: d.maxQuestions ?? null },
  });
  await audit(prisma, uid(req), 'exam.limits.rule.create', 'QuestionLimitRule', rule.id, d);
  res.status(201).json(rule);
});

adminExamsRouter.delete('/limits/rules/:rid', async (req, res) => {
  await prisma.questionLimitRule.delete({ where: { id: String(req.params.rid) } });
  await audit(prisma, uid(req), 'exam.limits.rule.delete', 'QuestionLimitRule', String(req.params.rid));
  res.status(204).end();
});

// ----- Bitta imtihon -----
adminExamsRouter.get('/:id/results', async (req, res) => {
  res.json(await examResults(String(req.params.id), uid(req)));
});

adminExamsRouter.get('/:id/export', async (req, res) => {
  const id = String(req.params.id);
  const { exam, students } = await examResults(id, uid(req));
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(exam.group.name);
  ws.addRow([uz.exam.student, uz.exam.state, uz.exam.testPart, uz.exam.projectPart, uz.exam.final]);
  ws.getRow(1).font = { bold: true };
  for (const s of students)
    ws.addRow([
      `${s.student.lastName} ${s.student.firstName}`,
      s.attempt?.finishReason ? uz.exam.finishReason[s.attempt.finishReason] : s.result?.absent ? uz.exam.absent : '',
      pct(s.result?.testPercent),
      pct(s.result?.projectPercent),
      s.result?.absent ? uz.exam.absent : pct(s.result?.finalPercent),
    ]);
  ws.columns.forEach((c) => (c.width = 24));
  xlsx(res, `${exam.group.name}-${exam.month}.xlsx`);
  res.send(Buffer.from(await wb.xlsx.writeBuffer()));
});

adminExamsRouter.post('/:id/retakes', async (req, res) => {
  const id = String(req.params.id);
  const d = retakeGrantSchema.parse(req.body);
  await grantRetake(id, d.studentId, new Date(d.startsAt), req.auth!);
  res.json(await examResults(id, uid(req)));
});

adminExamsRouter.delete('/:id/retakes/:rid', async (req, res) => {
  const id = String(req.params.id);
  await cancelRetake(id, String(req.params.rid), uid(req));
  res.json(await examResults(id, uid(req)));
});
