import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { Router, type Request } from 'express';
import { prisma, type Prisma } from '@edex/db';
import {
  criteriaSaveSchema,
  currentMonth,
  examGenerateSchema,
  examQuestionSchema,
  examUpdateSchema,
  formatDateTimeTashkent,
  monthQuerySchema,
  offlinePointsSchema,
  reorderSchema,
  retakeGrantSchema,
  reviewApproveSchema,
  uz,
  vocabKey,
  vocabQuestions,
  type ExamPlanTopic,
} from '@edex/shared';
import { fromText, OPTION_COUNT, plainText, readQuestion, termQuestions, type GeneratedQuestion, type RichContent } from '@edex/shared/exam';
import { z } from 'zod';
import { audit } from '../../lib/audit';
import { HttpError, notFound } from '../../lib/http';
import { signMedia } from '../../lib/tokens';
import { assertKind, MB, MIME, receiveFile } from '../../lib/upload';
import { enqueueProjectReview } from '../../services/exams/ai-worker';
import { aiEnabled } from '../../services/exams/ai-config';
import { aiQuestions } from '../../services/exams/ai-questions';
import { allows, permsOf, teacherGroupsWhere } from '../../services/assistants';
import { assertEditable, assertExamAccess, ensureMonthSlots, examDetail, examRoster, questionLimit, summarySelect } from '../../services/exams/core';
import { buildWorkbook, previewWorkbook } from '../../services/exams/excel';
import { finalizeExam } from '../../services/exams/results';
import { grantRetake } from '../../services/exams/retakes';
import { countError, projectPercent, timesError } from '../../services/exams/rules';
import { examResults } from '../../services/exams/views';
import { notifyLater } from '../../services/notify';
import { groupPlan, lessonTexts } from '../../services/plan/core';
import { storage, sweepLater } from '../../services/storage';
import { alertError } from '../../lib/alert';
import { withAiQuota } from '../../services/ai-quota';
import { aiErrorText } from '../../services/openai';

/** /teacher/exams — ustoz o'z guruhlarining oylik imtihonlari. Admin faqat ko'radi (routes/exams/admin.ts). */
export const teacherExamsRouter = Router();
const me = (req: Request) => req.auth!;
const pid = (req: Request, k = 'id') => String(req.params[k]);

teacherExamsRouter.get('/', async (req, res) => {
  const { month = currentMonth() } = monthQuerySchema.parse(req.query);
  if (month === currentMonth()) await ensureMonthSlots(month);
  if (!allows(await permsOf(me(req).userId), 'EXAMS')) return void res.json([]);
  res.json(
    await prisma.monthlyExam.findMany({
      where: { month, group: teacherGroupsWhere(me(req).userId) },
      select: summarySelect,
      orderBy: { group: { name: 'asc' } },
    }),
  );
});

teacherExamsRouter.get('/criteria-templates', async (req, res) => {
  res.json(await prisma.criteriaTemplate.findMany({ where: { teacherId: me(req).userId }, orderBy: { createdAt: 'desc' } }));
});

teacherExamsRouter.get('/:id', async (req, res) => {
  await assertExamAccess(pid(req), me(req));
  res.json(await examDetail(pid(req), me(req).userId));
});

teacherExamsRouter.patch('/:id', async (req, res) => {
  const id = pid(req);
  const e = await assertEditable(id, me(req));
  const d = examUpdateSchema.parse(req.body);
  const startsAt = d.startsAt === undefined ? e.startsAt : d.startsAt ? new Date(d.startsAt) : null;
  const endsAt = d.endsAt === undefined ? e.endsAt : d.endsAt ? new Date(d.endsAt) : null;
  if (startsAt && endsAt) {
    const err = timesError(e.month, startsAt, endsAt);
    if (err) throw new HttpError(400, uz.exam[err]);
  }
  await prisma.monthlyExam.update({ where: { id }, data: { ...d, startsAt, endsAt } });
  await audit(prisma, me(req).userId, 'exam.update', 'MonthlyExam', id, { fields: Object.keys(d) });
  res.json(await examDetail(id, me(req).userId));
});

/** Rejalashtirish: hamma qism to'liq bo'lishi shart. */
teacherExamsRouter.post('/:id/schedule', async (req, res) => {
  const id = pid(req);
  await assertEditable(id, me(req));
  const e = await prisma.monthlyExam.findUniqueOrThrow({
    where: { id },
    include: { group: { select: { name: true, teacherId: true, courseId: true } }, _count: { select: { questions: true, criteria: true } } },
  });
  if (e.kind === 'OFFLINE') {
    if (!e.offlineScale) throw new HttpError(400, uz.exam.needScale);
  } else {
    if (!e.startsAt || !e.endsAt) throw new HttpError(400, uz.exam.needTimes);
    const err = timesError(e.month, e.startsAt, e.endsAt);
    if (err) throw new HttpError(400, uz.exam[err]);
  }
  if (e.kind === 'TEST' || e.kind === 'MIXED') {
    const limit = await questionLimit(e.group.teacherId, e.group.courseId);
    const c = countError(limit, e._count.questions);
    if (c) throw new HttpError(400, 'min' in c ? uz.exam.tooFew(c.min, e._count.questions) : uz.exam.tooMany(c.max, e._count.questions));
  }
  if (e.kind === 'PROJECT' || e.kind === 'MIXED') {
    if (!e.projectTask?.trim()) throw new HttpError(400, uz.exam.needTask);
    if (!e._count.criteria) throw new HttpError(400, uz.exam.needCriteria);
    if (!e.mockupFileId && !e.referenceFileId) throw new HttpError(400, uz.exam.needTemplate);
  }
  await prisma.monthlyExam.update({ where: { id }, data: { status: e.kind === 'OFFLINE' ? 'GRADING' : 'SCHEDULED' } });
  await audit(prisma, me(req).userId, 'exam.schedule', 'MonthlyExam', id);
  if (e.kind !== 'OFFLINE') {
    const roster = await examRoster(e);
    notifyLater(
      roster.map((s) => s.id),
      { kind: 'EXAM', title: uz.exam.notifyScheduledTitle(e.group.name), body: uz.exam.notifyScheduledBody(formatDateTimeTashkent(e.startsAt!)), data: { screen: 'exam', id } },
    );
  }
  res.json(await examDetail(id, me(req).userId));
});

teacherExamsRouter.post('/:id/unschedule', async (req, res) => {
  const id = pid(req);
  const e = await assertEditable(id, me(req));
  if (e.status === 'SCHEDULED') await prisma.monthlyExam.update({ where: { id }, data: { status: 'DRAFT' } });
  res.json(await examDetail(id, me(req).userId));
});

// ---------- Savollar ----------
function parseQuestion(body: unknown) {
  const d = examQuestionSchema.parse(body);
  const read = readQuestion(d.content, d.options);
  if ('error' in read) throw new HttpError(400, read.error.message);
  const q = read.question;
  return {
    draft: q,
    imageFileId: d.imageFileId ?? null,
    saveToBank: !!d.saveToBank,
    data: { content: q.content as Prisma.InputJsonValue, text: q.text, imageFileId: d.imageFileId ?? null },
    options: q.options.map((o, i) => ({ position: i, content: o.content as Prisma.InputJsonValue, text: o.text, isCorrect: o.isCorrect })),
  };
}
type ParsedQuestion = ReturnType<typeof parseQuestion> & { topic?: string };

/** Savollar soni qancha bo'lsa ham ikkita so'rov: bittalab yozilsa ko'p savolda tranzaksiya vaqti (5 s) tugab qolardi. */
async function insertQuestions(tx: Prisma.TransactionClient, examId: string, questions: ParsedQuestion[], from: number) {
  const rows = questions.map((q) => ({ id: randomUUID(), q }));
  await tx.examQuestion.createMany({ data: rows.map(({ id, q }, i) => ({ id, examId, position: from + i, topic: q.topic ?? null, ...q.data })) });
  await tx.examOption.createMany({ data: rows.flatMap(({ id, q }) => q.options.map((o) => ({ questionId: id, ...o }))) });
}

async function saveToBank(teacherId: string, examId: string, q: { draft: { content: unknown; text: string; options: { content: unknown; text: string; isCorrect: boolean }[] }; imageFileId: string | null }) {
  const exam = await prisma.monthlyExam.findUnique({ where: { id: examId }, select: { group: { select: { courseId: true } } } });
  await prisma.bankQuestion.create({
    data: {
      teacherId,
      courseId: exam?.group.courseId ?? null,
      content: q.draft.content as Prisma.InputJsonValue,
      text: q.draft.text,
      imageFileId: q.imageFileId,
      options: q.draft.options as unknown as Prisma.InputJsonValue,
    },
  });
}

teacherExamsRouter.post('/:id/questions', async (req, res) => {
  const id = pid(req);
  await assertEditable(id, me(req));
  const count = await prisma.examQuestion.count({ where: { examId: id } });
  const w = parseQuestion(req.body);
  await prisma.$transaction((tx) => insertQuestions(tx, id, [w], count));
  if (w.saveToBank) await saveToBank(me(req).userId, id, w);
  res.status(201).json(await examDetail(id, me(req).userId));
});

teacherExamsRouter.put('/:id/questions/:qid', async (req, res) => {
  const id = pid(req);
  await assertEditable(id, me(req));
  const q = await prisma.examQuestion.findFirst({ where: { id: pid(req, 'qid'), examId: id } });
  if (!q) throw notFound();
  const w = parseQuestion(req.body);
  await prisma.$transaction([
    prisma.examOption.deleteMany({ where: { questionId: q.id } }),
    prisma.examQuestion.update({ where: { id: q.id }, data: { ...w.data, options: { create: w.options } } }),
  ]);
  if (w.saveToBank) await saveToBank(me(req).userId, id, w);
  sweepLater();
  res.json(await examDetail(id, me(req).userId));
});

teacherExamsRouter.delete('/:id/questions/:qid', async (req, res) => {
  const id = pid(req);
  await assertEditable(id, me(req));
  await prisma.examQuestion.deleteMany({ where: { id: pid(req, 'qid'), examId: id } });
  sweepLater();
  res.json(await examDetail(id, me(req).userId));
});

teacherExamsRouter.post('/:id/questions/reorder', async (req, res) => {
  const id = pid(req);
  await assertEditable(id, me(req));
  const { ids } = reorderSchema.parse(req.body);
  await prisma.$transaction(ids.map((qid, i) => prisma.examQuestion.updateMany({ where: { id: qid, examId: id }, data: { position: i } })));
  res.json(await examDetail(id, me(req).userId));
});

/** Bankdan qo'shish: savol nusxa ko'chiriladi (bankdagisi o'zgarsa imtihon o'zgarmaydi). */
teacherExamsRouter.post('/:id/questions/from-bank', async (req, res) => {
  const id = pid(req);
  await assertEditable(id, me(req));
  const { ids } = z.object({ ids: z.array(z.string().min(1)).min(1).max(500) }).parse(req.body);
  const bank = await prisma.bankQuestion.findMany({ where: { id: { in: ids }, teacherId: me(req).userId } });
  const parsed = bank.map((b) => parseQuestion({ content: b.content, options: b.options, imageFileId: b.imageFileId }));
  const count = await prisma.examQuestion.count({ where: { examId: id } });
  await prisma.$transaction((tx) => insertQuestions(tx, id, parsed, count));
  res.json(await examDetail(id, me(req).userId));
});

// ---------- Kurs rejasidan (o'tilgan mavzular) ----------
async function coveredTopics(groupId: string) {
  const plan = await groupPlan(groupId);
  const textOf = await lessonTexts([groupId], plan.items.map((x) => x.id));
  const items = plan.items.map((x) => ({ ...x, content: '', terms: [], ...textOf(groupId, x.id) }));
  return { course: plan.course, items, covered: items.filter((x) => x.state !== 'upcoming') };
}

/** Til guruhi: lug'ati yoki tayyor testi bor unit mavzulari. Qaysi biri o'tilganini ustoz tanlaydi. */
const unitTopics = (groupId: string) =>
  prisma.topic.findMany({
    where: { unit: { groupId }, OR: [{ vocab: { some: {} } }, { questions: { some: {} } }] },
    select: {
      id: true,
      title: true,
      unit: { select: { title: true } },
      vocab: { select: { word: true, translation: true } },
      questions: { select: { text: true, options: true, correctIndex: true } },
    },
    orderBy: [{ unit: { position: 'asc' } }, { position: 'asc' }, { id: 'asc' }],
  });
const unitTitle = (x: { title: string; unit: { title: string } }) => `${x.unit.title} · ${x.title}`;

/** Unit mavzularidan imtihon savollari: avval ustozning tayyor testi, keyin lug'atdan yangilari. */
function unitQuestions(all: Awaited<ReturnType<typeof unitTopics>>, chosen: Set<string>, max: number): GeneratedQuestion[] {
  const pool = all.flatMap((x) => x.vocab);
  const topics = all.filter((x) => chosen.has(x.id)).map((x) => {
    const own = x.questions.filter((q) => q.options.length === OPTION_COUNT && new Set(q.options.map(vocabKey)).size === OPTION_COUNT);
    return { title: unitTitle(x), list: [...own, ...vocabQuestions(x.vocab, pool, max, own.map((q) => q.text))] };
  });
  // mavzulardan navbat bilan: chegara kichik bo'lsa ham hammasi qamraladi
  const out: GeneratedQuestion[] = [];
  for (let i = 0; out.length < max && topics.some((x) => i < x.list.length); i++)
    for (const { title, list } of topics) {
      const q = list[i];
      if (q && out.length < max) out.push({ topic: title, content: fromText(q.text), options: q.options.map((o, j) => ({ content: fromText(o), isCorrect: j === q.correctIndex })) });
    }
  return out;
}

/** Guruhda haqiqatda o'tilgan mavzular (bugungigacha). inMonth — imtihon oyida o'tilganlari (standart tanlov). */
teacherExamsRouter.get('/:id/plan-topics', async (req, res) => {
  const e = await assertExamAccess(pid(req), me(req));
  const [{ covered }, units] = await Promise.all([coveredTopics(e.groupId), unitTopics(e.groupId)]);
  const rows: ExamPlanTopic[] = covered.map((x) => ({
    id: x.id,
    title: x.title,
    kind: x.kind,
    dates: x.dates,
    terms: x.terms.filter((t) => t.definition.trim()).length,
    hasContent: !!x.content.trim(),
    inMonth: x.dates.some((d) => d.startsWith(e.month)),
  }));
  res.json([...rows, ...units.map((x): ExamPlanTopic => ({ id: x.id, title: unitTitle(x), kind: 'unit', dates: [], terms: x.vocab.length, hasContent: false, inMonth: false }))]);
});

/**
 * Tanlangan o'tilgan mavzulardan savollar qo'shadi: terminlardan (AI'siz) yoki konspektdan (AI, ≤30 ta). O'tilmagan mavzu tanlab bo'lmaydi.
 * Chalg'ituvchilar butun kurs (guruh) terminlaridan. Savol soni chegarasidan oshmaydi.
 */
teacherExamsRouter.post('/:id/questions/generate', async (req, res) => {
  const id = pid(req);
  const e = await assertEditable(id, me(req));
  const d = examGenerateSchema.parse(req.body);
  const { course, items, covered } = await coveredTopics(e.groupId);
  const byId = new Map(covered.map((x) => [x.id, x]));
  const units = await unitTopics(e.groupId);
  const unitIds = new Set(units.map((x) => x.id).filter((x) => d.topicIds.includes(x)));
  const chosen = d.topicIds.filter((t) => !unitIds.has(t)).map((t) => byId.get(t));
  // AI konspektdan tuzadi, unitlarda konspekt yo'q
  if (chosen.some((x) => !x) || (d.mode === 'AI' && unitIds.size)) throw new HttpError(400, uz.plan.itemNotInPlan);
  if (d.mode === 'AI' && !aiEnabled()) throw new HttpError(409, uz.exam.genAiOff);
  const topics = chosen.map((x) => ({
    title: x!.title,
    content: x!.content,
    terms: x!.terms,
    // qisman o'tilgan mavzuning qolgan qismidan savol tuzilmaydi
    leftover: x!.state === 'partial' ? [...x!.reports].sort((a, b) => a.date.localeCompare(b.date)).at(-1)?.leftover : undefined,
  }));

  const g = await prisma.group.findUniqueOrThrow({ where: { id: e.groupId }, select: { teacherId: true, courseId: true } });
  const limit = await questionLimit(g.teacherId, g.courseId);
  const existing = await prisma.examQuestion.findMany({ where: { examId: id }, select: { text: true, content: true }, orderBy: { position: 'asc' } });
  const roomFor = (count: number) => (limit.max === null ? d.max : Math.min(d.max, limit.max - count));
  const room = roomFor(existing.length);
  if (room <= 0) throw new HttpError(400, uz.exam.tooMany(limit.max ?? 0, existing.length));
  // takror bosilganda bir xil savol ikki marta tushmasin
  const has = new Set(existing.map((q) => q.text));
  const made =
    d.mode === 'AI'
      ? await withAiQuota(me(req).userId, 'EXAM_QUESTIONS', id, () => aiQuestions({ examId: id, course: course?.name ?? '', topics, max: room, existing: existing.map((q) => ({ text: q.text, content: q.content as RichContent })) })).catch((err) => {
          if (err instanceof HttpError) throw err;
          alertError('exam questions', err);
          throw new HttpError(502, aiErrorText(err));
        })
      : [...termQuestions(topics, items.flatMap((x) => x.terms), room + has.size), ...unitQuestions(units, unitIds, room + has.size)].filter((q) => !has.has(plainText(q.content))).slice(0, room);
  if (!made.length) throw new HttpError(400, d.mode === 'AI' ? uz.exam.genAiEmpty : uz.exam.genEmpty);
  // AI javobini kutguncha imtihon rejalashtirilgan yoki savol qo'shilgan bo'lishi mumkin
  if (d.mode === 'AI') await assertEditable(id, me(req));
  const parsed = made.map((q) => ({ ...parseQuestion(q), topic: q.topic }));
  const qs = await prisma.$transaction(async (tx) => {
    const count = await tx.examQuestion.count({ where: { examId: id } });
    const fit = parsed.slice(0, Math.max(0, roomFor(count)));
    await insertQuestions(tx, id, fit, count);
    return fit;
  });
  const used = new Set(qs.map((q) => q.topic));
  const titles = [...topics.map((t) => t.title), ...units.filter((x) => unitIds.has(x.id)).map(unitTitle)];
  await audit(prisma, me(req).userId, 'exam.generate', 'MonthlyExam', id, { mode: d.mode, topics: titles, added: qs.length });
  // ExamGenerateResult (sanalar JSON'da satrga aylanadi)
  res.json({ exam: await examDetail(id, me(req).userId), added: qs.length, skippedTopics: titles.filter((t) => !used.has(t)) });
});

/** Savol rasmi: avval yuklanadi, keyin savolga imageFileId bilan biriktiriladi. */
teacherExamsRouter.post('/:id/question-image', async (req, res) => {
  await assertEditable(pid(req), me(req));
  const file = await receiveFile(req, res, 5 * MB);
  const kind = await assertKind(file, ['jpg', 'png'], uz.face.invalidPhoto);
  const key = `exam-images/${randomUUID()}.${kind}`;
  try {
    await storage.put(file.path, key);
  } finally {
    await rm(file.path, { force: true });
  }
  const f = await prisma.storedFile.create({ data: { key, originalName: file.originalname, mime: MIME[kind], size: file.size, uploadedById: me(req).userId } });
  res.status(201).json({ fileId: f.id, path: `/media/${signMedia({ fid: f.id, uid: me(req).userId }, 6 * 3600)}` });
});

// ---------- Excel ----------
teacherExamsRouter.get('/:id/excel/export', async (req, res) => {
  await assertExamAccess(pid(req), me(req));
  const questions = await prisma.examQuestion.findMany({ where: { examId: pid(req) }, orderBy: { position: 'asc' }, include: { options: { orderBy: { position: 'asc' } } } });
  res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="savollar.xlsx"' });
  res.send(await buildWorkbook(questions));
});

/** Preview: hech narsa saqlanmaydi; har qator o'quvchi ko'radigandek, xatolar qator bo'yicha. */
teacherExamsRouter.post('/excel/preview', async (req, res) => {
  const file = await receiveFile(req, res, 5 * MB);
  try {
    const buf = await storage.readTmp(file.path);
    res.json(await previewWorkbook(buf));
  } catch (e) {
    throw new HttpError(400, e instanceof Error ? e.message : uz.exam.excelBadFile);
  } finally {
    await rm(file.path, { force: true });
  }
});

/** Commit: tanlangan savollar QAYTA tekshiriladi — preview'ga ishonilmaydi. */
teacherExamsRouter.post('/:id/excel/commit', async (req, res) => {
  const id = pid(req);
  await assertEditable(id, me(req));
  const { questions } = z.object({ questions: z.array(z.unknown()).min(1).max(500) }).parse(req.body);
  const parsed = questions.map(parseQuestion);
  const count = await prisma.examQuestion.count({ where: { examId: id } });
  await prisma.$transaction((tx) => insertQuestions(tx, id, parsed, count));
  res.json(await examDetail(id, me(req).userId));
});

// ---------- Loyiha ----------
teacherExamsRouter.put('/:id/criteria', async (req, res) => {
  const id = pid(req);
  await assertEditable(id, me(req));
  const d = criteriaSaveSchema.parse(req.body);
  await prisma.$transaction(async (tx) => {
    await tx.examCriterion.deleteMany({ where: { examId: id } });
    await tx.examCriterion.createMany({ data: d.criteria.map((c, i) => ({ examId: id, position: i, name: c.name, description: c.description ?? null, maxPoints: c.maxPoints })) });
    if (d.saveAsTemplate) await tx.criteriaTemplate.create({ data: { teacherId: me(req).userId, name: d.saveAsTemplate, criteria: d.criteria } });
  });
  res.json(await examDetail(id, me(req).userId));
});

const SLOTS = { mockup: 'mockupFileId', reference: 'referenceFileId', starter: 'starterFileId' } as const;

teacherExamsRouter.post('/:id/files/:slot', async (req, res) => {
  const id = pid(req);
  const slot = pid(req, 'slot') as keyof typeof SLOTS;
  if (!SLOTS[slot]) throw notFound();
  const e = await assertEditable(id, me(req));
  const file = await receiveFile(req, res, (slot === 'mockup' ? 10 : 50) * MB);
  const kind = await assertKind(file, slot === 'mockup' ? ['jpg', 'png'] : ['zip'], slot === 'mockup' ? uz.face.invalidPhoto : uz.errors.invalidZip);
  const key = `exam-files/${e.id}/${slot}-${randomUUID()}.${kind}`;
  try {
    await storage.put(file.path, key);
  } finally {
    await rm(file.path, { force: true });
  }
  const f = await prisma.storedFile.create({ data: { key, originalName: file.originalname, mime: MIME[kind], size: file.size, uploadedById: me(req).userId } });
  await prisma.monthlyExam.update({ where: { id }, data: { [SLOTS[slot]]: f.id } });
  sweepLater();
  res.json(await examDetail(id, me(req).userId));
});

teacherExamsRouter.delete('/:id/files/:slot', async (req, res) => {
  const id = pid(req);
  const slot = pid(req, 'slot') as keyof typeof SLOTS;
  if (!SLOTS[slot]) throw notFound();
  await assertEditable(id, me(req));
  await prisma.monthlyExam.update({ where: { id }, data: { [SLOTS[slot]]: null } });
  sweepLater();
  res.json(await examDetail(id, me(req).userId));
});

// ---------- Natijalar va tekshirish ----------
teacherExamsRouter.get('/:id/results', async (req, res) => {
  await assertExamAccess(pid(req), me(req));
  res.json(await examResults(pid(req), me(req).userId));
});

/** Qoidabuzarlik bilan yopilgan testni qayta ochish: ustoz — bir marta, keyingisi admin. */
teacherExamsRouter.post('/:id/retakes', async (req, res) => {
  await assertExamAccess(pid(req), me(req));
  const d = retakeGrantSchema.parse(req.body);
  await grantRetake(pid(req), d.studentId, new Date(d.startsAt), me(req));
  res.json(await examResults(pid(req), me(req).userId));
});

teacherExamsRouter.get('/:id/submissions/:sid/file-url', async (req, res) => {
  await assertExamAccess(pid(req), me(req));
  const s = await prisma.projectSubmission.findFirst({ where: { id: pid(req, 'sid'), examId: pid(req) } });
  if (!s?.fileId) throw notFound();
  res.json({ path: `/media/${signMedia({ fid: s.fileId, uid: me(req).userId, dl: true }, 300)}` });
});

/** AI bahosi yakuniy emas: ustoz ballarni ko'radi, o'zgartiradi va tasdiqlaydi. Faqat shu natijaga ta'sir qiladi. */
teacherExamsRouter.post('/:id/submissions/:sid/approve', async (req, res) => {
  const id = pid(req);
  if (me(req).role === 'ADMIN') throw new HttpError(403, uz.exam.adminReadOnly);
  const e = await assertExamAccess(id, me(req));
  if (e.status === 'FINISHED') throw new HttpError(409, uz.exam.errFinished);
  const d = reviewApproveSchema.parse(req.body);
  const criteria = await prisma.examCriterion.findMany({ where: { examId: id } });
  for (const c of criteria) {
    const v = d.scores[c.id];
    if (v === undefined || v < 0 || v > c.maxPoints) throw new HttpError(400, uz.exam.errScoreRange(c.name, c.maxPoints));
  }
  const s = await prisma.projectSubmission.findFirst({ where: { id: pid(req, 'sid'), examId: id } });
  if (!s) throw notFound();
  await prisma.projectSubmission.update({
    where: { id: s.id },
    data: { teacherScores: d.scores, teacherComment: d.comment ?? null, approvedAt: new Date(), approvedById: me(req).userId, score: projectPercent(criteria, d.scores) },
  });
  await audit(prisma, me(req).userId, 'exam.review.approve', 'ProjectSubmission', s.id, { scores: d.scores });
  res.json(await examResults(id, me(req).userId));
});

teacherExamsRouter.post('/:id/submissions/:sid/retry-ai', async (req, res) => {
  const id = pid(req);
  const e = await assertExamAccess(id, me(req));
  if (!e.aiReview || !aiEnabled()) throw new HttpError(409, uz.exam.aiStatus.FAILED);
  const s = await prisma.projectSubmission.findFirst({ where: { id: pid(req, 'sid'), examId: id, approvedAt: null, fileId: { not: null } } });
  if (!s) throw notFound();
  await withAiQuota(me(req).userId, 'EXAM_PROJECT', s.id, () => enqueueProjectReview(s.id, id));
  res.json(await examResults(id, me(req).userId));
});

/** OFFLINE: ustoz ballni shkala bo'yicha kiritadi; foizga aylanadi. */
teacherExamsRouter.put('/:id/offline', async (req, res) => {
  const id = pid(req);
  if (me(req).role === 'ADMIN') throw new HttpError(403, uz.exam.adminReadOnly);
  const e = await assertExamAccess(id, me(req));
  if (e.kind !== 'OFFLINE' || !e.offlineScale) throw new HttpError(400, uz.exam.needScale);
  if (e.status === 'FINISHED') throw new HttpError(409, uz.exam.errFinished);
  const d = offlinePointsSchema.parse(req.body);
  const roster = new Set((await examRoster(e)).map((s) => s.id));
  for (const r of d.results) {
    if (!roster.has(r.studentId)) throw new HttpError(400, uz.exam.errNotParticipant);
    if (r.points !== null && r.points > e.offlineScale) throw new HttpError(400, uz.exam.errPointsRange(e.offlineScale));
  }
  await prisma.$transaction(async (tx) => {
    // oflayn urinishda faqat ball bor — to'liq qayta yoziladi (bitta so'rovda)
    await tx.examAttempt.deleteMany({ where: { examId: id, studentId: { in: d.results.map((r) => r.studentId) } } });
    await tx.examAttempt.createMany({
      data: d.results
        .filter((r) => r.points !== null)
        .map((r) => ({ examId: id, studentId: r.studentId, order: {}, points: r.points, finished: true, finishedAt: new Date(), finishReason: 'SUBMITTED' as const })),
    });
    if (e.status === 'NOT_CREATED' || e.status === 'DRAFT') await tx.monthlyExam.update({ where: { id }, data: { status: 'GRADING' } });
  });
  await audit(prisma, me(req).userId, 'exam.offline.save', 'MonthlyExam', id, { count: d.results.length });
  res.json(await examResults(id, me(req).userId));
});

teacherExamsRouter.post('/:id/finalize', async (req, res) => {
  if (me(req).role === 'ADMIN') throw new HttpError(403, uz.exam.adminReadOnly);
  await assertExamAccess(pid(req), me(req));
  await finalizeExam(pid(req), me(req).userId);
  await audit(prisma, me(req).userId, 'exam.finalize', 'MonthlyExam', pid(req));
  res.json(await examResults(pid(req), me(req).userId));
});
