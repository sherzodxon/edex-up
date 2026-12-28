// Foundation yo'nalish testi: savollar banki, guruh testi, urinishlar. Sof qoidalar — @edex/shared utils/foundation.ts.
// Urinish qatori har yozuvda FOR UPDATE bilan bloklanadi (kech saqlash, ikkinchi submit va sweeper bir-birini bosmasin).
import { randomUUID } from 'node:crypto';
import { Prisma, prisma } from '@edex/db';
import {
  formatDateOnly,
  formatDateTimeTashkent,
  isoToTashkentLocal,
  todayTashkent,
  FOUNDATION_BANK_MIN,
  FOUNDATION_COUNT,
  FOUNDATION_LESSONS,
  FOUNDATION_PASS,
  FOUNDATION_RETAKE_AFTER_MS,
  foundationCanStart,
  foundationFinal,
  foundationVerdict,
  MAX_REOPENS,
  pickFoundationQuestions,
  reopenError,
  scoreFoundation,
  uz,
  foundationAllows,
  FOUNDATION_TRACKS,
  type FoundationResult,
  type FoundationSection,
  type FoundationTrack,
  type LeadEventKind,
  type LeadFoundation,
  type Role,
} from '@edex/shared';
import { readQuestion } from '@edex/shared/exam';
import { audit } from '../lib/audit';
import { HttpError, notFound } from '../lib/http';
import { studying } from '../lib/selects';
import { imagePath } from './exams/core';
import { MAX_PAGE_LEAVES, SUBMIT_GRACE_MS } from './exams/rules';
import { teacherGroupsWhere } from './assistants';
import { adminIds, notifyGroupStudents, notifyLater } from './notify';
import { recipients } from './notify/tasks';
import { later, parentExam } from './telegram/parents';
import { groupPlan } from './plan/core';

type Tx = Prisma.TransactionClient;
type Auth = { userId: string; role: Role };
/** Guruh testi yoki bitta o'quvchiga ochilgan guruhsiz imtihon */
export type ExamKey = { groupId: string } | { studentId: string };
/** Bildirishnoma havolasi: guruh sahifasi yoki o'quvchining shaxsiy imtihoni */
const screenOf = (groupId: string | null) => ({ screen: 'foundation' as const, id: groupId ?? 'me' });
type SnapOption = { id: string; content: unknown; text: string; isCorrect: boolean };
type SnapQuestion = { id: string; section: FoundationSection; content: unknown; text: string; imageFileId: string | null; options: SnapOption[] };

// ---------- Bank ----------

/** Admin yoki shu Foundation kursidagi guruh ustozi/yordamchisi */
export async function assertCourseStaff(courseId: string, auth: Auth) {
  const course = await prisma.course.findUnique({ where: { id: courseId }, select: { isFoundation: true } });
  if (!course) throw notFound();
  if (!course.isFoundation) throw new HttpError(400, uz.foundation.errNotFoundation);
  if (auth.role === 'ADMIN') return;
  if (auth.role !== 'TEACHER' || !(await prisma.group.count({ where: { courseId, ...teacherGroupsWhere(auth.userId) } })))
    throw new HttpError(403, uz.foundation.errNotCourseStaff);
}

export function toQuestionData(d: { content?: unknown; options: unknown[]; imageFileId?: string | null }) {
  const read = readQuestion(d.content, d.options);
  if ('error' in read) throw new HttpError(400, read.error.message);
  return {
    content: read.question.content as Prisma.InputJsonValue,
    text: read.question.text,
    options: read.question.options.map((o) => ({ id: randomUUID(), ...o })) as unknown as Prisma.InputJsonValue,
    imageFileId: d.imageFileId ?? null,
  };
}

export async function bankList(courseId: string, uid: string) {
  const rows = await prisma.foundationQuestion.findMany({ where: { courseId }, orderBy: { createdAt: 'desc' } });
  const counts = Object.fromEntries((['LITERACY', 'PROGRAMMING', 'CYBER'] as const).map((s) => [s, rows.filter((r) => r.section === s).length]));
  return {
    counts,
    need: FOUNDATION_COUNT,
    recommended: FOUNDATION_BANK_MIN,
    items: rows.map((q) => ({ ...q, imagePath: imagePath(q.imageFileId, uid) })),
  };
}

/** Savol yozish mumkin bo'lgan Foundation kurslari */
export async function editableCourses(auth: Auth) {
  return prisma.course.findMany({
    where: { isFoundation: true, ...(auth.role === 'ADMIN' ? {} : { groups: { some: teacherGroupsWhere(auth.userId) } }) },
    select: { id: true, name: true },
    orderBy: { name: 'asc' },
  });
}

// ---------- Guruh testi ----------

export async function foundationGroup(groupId: string) {
  const g = await prisma.group.findUnique({ where: { id: groupId }, select: { id: true, courseId: true, course: { select: { isFoundation: true } } } });
  if (!g) throw notFound();
  if (!g.course?.isFoundation || !g.courseId) throw new HttpError(400, uz.foundation.errNotFoundation);
  return { id: g.id, courseId: g.courseId };
}

const finalOf = (attempts: Parameters<typeof foundationFinal>[0]) => foundationFinal(attempts);
const resultOf = (a: { literacy: number | null; programming: number | null; cyber: number | null; total: number | null; verdict: string | null; tracks: string[]; number: number; finishReason: string | null; finishedAt: Date | null }) => ({
  number: a.number,
  literacy: a.literacy,
  programming: a.programming,
  cyber: a.cyber,
  total: a.total,
  verdict: a.verdict,
  tracks: a.tracks,
  finishReason: a.finishReason,
  finishedAt: a.finishedAt,
});

/**
 * Kurs rejasi bo'yicha 12 dars `date` (Tashkent kuni) gacha o'tilganmi. Bugungi dars o'tilgan hisoblanadi;
 * PARTIAL hisobotlar keyingi darslarni suradi (groupPlan / layoutPlan).
 */
export async function lessonsProgress(groupId: string, date = todayTashkent()) {
  const plan = (await groupPlan(groupId, { today: date })).items.filter((x) => x.kind === 'plan');
  const first = plan.slice(0, FOUNDATION_LESSONS);
  const last = first[FOUNDATION_LESSONS - 1];
  return {
    have: plan.length,
    done: first.filter((x) => x.state === 'done' || x.state === 'today').length,
    at: last?.dates.at(-1) ?? null,
  };
}

async function assertLessonsDone(groupId: string, date: string) {
  const p = await lessonsProgress(groupId, date);
  if (p.have < FOUNDATION_LESSONS) throw new HttpError(409, uz.foundation.errPlanShort(p.have));
  if (p.done < FOUNDATION_LESSONS) throw new HttpError(409, uz.foundation.errLessonsNotDone(p.done, p.at && formatDateOnly(p.at)));
}

/** Oxirgi urinish qoidabuzarlik bilan yopilgan bo'lsa: necha marta qayta ochilgan va qolgan vaqt */
function reopenOf(attempts: { number: number; finishReason: string | null; finishedAt: Date | null; deadline: Date; reopens: number }[]) {
  const last = [...attempts].sort((a, b) => b.number - a.number)[0];
  if (last?.finishReason !== 'VIOLATION' || !last.finishedAt) return null;
  return { used: attempts.reduce((n, a) => n + a.reopens, 0), leftMs: Math.max(0, last.deadline.getTime() - last.finishedAt.getTime()) };
}

/** Ustoz/admin: guruhdagi faol o'quvchilar va har birining oxirgi natijasi */
export async function staffView(groupId: string) {
  await foundationGroup(groupId);
  const exam = await prisma.foundationExam.findUnique({ where: { groupId }, include: { attempts: true } });
  const roster = await prisma.groupStudent.findMany({
    where: { groupId, leftAt: null },
    select: { student: { select: { id: true, firstName: true, lastName: true } } },
    orderBy: { student: { firstName: 'asc' } },
  });
  return {
    exam: exam && { id: exam.id, startsAt: exam.startsAt, endsAt: exam.endsAt, durationMin: exam.durationMin },
    lessons: await lessonsProgress(groupId),
    students: roster.map(({ student }) => {
      const mine = exam?.attempts.filter((a) => a.studentId === student.id) ?? [];
      const final = finalOf(mine);
      return {
        student,
        attempts: mine.length,
        inProgress: mine.some((a) => !a.finished),
        result: final ? resultOf(final as typeof mine[number]) : null,
        reopen: reopenOf(mine),
      };
    }),
  };
}

export async function setWindow(groupId: string, startsAt: Date, endsAt: Date, actorId: string) {
  await foundationGroup(groupId);
  if (endsAt <= startsAt) throw new HttpError(400, uz.foundation.errEndAfterStart);
  // oyna oldindan qo'yilishi mumkin: 12-dars boshlanish kunigacha o'tilgan bo'lsin
  await assertLessonsDone(groupId, isoToTashkentLocal(startsAt.toISOString()).slice(0, 10));
  const exam = await prisma.foundationExam.upsert({
    where: { groupId },
    create: { groupId, startsAt, endsAt, createdById: actorId },
    update: { startsAt, endsAt },
    include: { group: { select: { name: true } } },
  });
  // vaqt o'zgarmasa qayta yuborilmaydi
  notifyGroupStudents(groupId, {
    kind: 'EXAM',
    title: uz.foundation.notifyWindowTitle(exam.group!.name),
    body: uz.foundation.notifyWindowBody(formatDateTimeTashkent(startsAt), formatDateTimeTashkent(endsAt)),
    data: { screen: 'foundation', id: groupId },
    dedupeKey: `foundation-window:${exam.id}:${startsAt.getTime()}:${endsAt.getTime()}`,
  });
  return exam;
}

export async function removeExam(groupId: string) {
  const exam = await prisma.foundationExam.findUnique({ where: { groupId }, include: { _count: { select: { attempts: true } } } });
  if (!exam) throw notFound();
  if (exam._count.attempts) throw new HttpError(409, uz.foundation.errHasAttempts);
  await prisma.foundationExam.delete({ where: { id: exam.id } });
}

// ---------- O'quvchi ----------

async function examOf(db: Tx | typeof prisma, key: ExamKey) {
  const exam = await db.foundationExam.findUnique({ where: key });
  if (!exam) throw new HttpError(404, uz.foundation.errNoExam);
  return exam;
}

const START_ERR = {
  notOpen: uz.foundation.errNotOpen,
  closed: uz.foundation.errClosed,
  inProgress: uz.foundation.errInProgress,
  passed: uz.foundation.errPassed,
  used: uz.foundation.errUsed,
  violation: uz.exam.askReopen,
} as const;
const canStartErr = (r: Exclude<ReturnType<typeof foundationCanStart>, { ok: true }>) =>
  r.reason === 'wait' ? uz.foundation.errWait(formatDateTimeTashkent(r.at!)) : START_ERR[r.reason];

/** O'quvchi ko'rinishi: to'g'ri javob hech qachon ketmaydi; savollar faqat ishlayotgan urinishda. */
export async function studentView(key: ExamKey, studentId: string, now = new Date()) {
  if ('groupId' in key) await foundationGroup(key.groupId);
  const exam = await prisma.foundationExam.findUnique({ where: key });
  if (!exam) return { exam: null, serverNow: now.toISOString() };
  const attempts = await prisma.foundationAttempt.findMany({ where: { examId: exam.id, studentId }, orderBy: { number: 'asc' } });
  const open = attempts.find((a) => !a.finished) ?? null;
  const can = foundationCanStart(exam, attempts, now);
  const final = foundationFinal(attempts);
  return {
    serverNow: now.toISOString(),
    exam: { startsAt: exam.startsAt, endsAt: exam.endsAt, durationMin: exam.durationMin },
    canStart: can.ok ? { ok: true as const, number: can.number } : { ok: false as const, reason: can.reason, at: can.at ?? null },
    attempts: attempts.filter((a) => a.finished).map(resultOf),
    result: final ? resultOf(final) : null,
    current: open && {
      number: open.number,
      deadline: open.deadline,
      leaves: open.leaves,
      maxLeaves: MAX_PAGE_LEAVES,
      answers: open.answers as Record<string, string>,
      questions: (open.questions as SnapQuestion[]).map((q) => ({
        id: q.id,
        section: q.section,
        content: q.content,
        text: q.text,
        imagePath: imagePath(q.imageFileId, studentId),
        options: q.options.map((o) => ({ id: o.id, content: o.content, text: o.text })),
      })),
    },
  };
}

/** Urinish boshlash: savollar bankdan tasodifiy (oldingi urinishdagilarsiz), snapshot qilinadi. */
export async function startAttempt(key: ExamKey, studentId: string, now = new Date()) {
  await prisma.$transaction(async (tx) => {
    const exam = await examOf(tx, key);
    // bir o'quvchi ikki tabda ikki urinish ochmasin
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${'foundation_' + exam.id + '_' + studentId}))::text`;
    const attempts = await tx.foundationAttempt.findMany({ where: { examId: exam.id, studentId } });
    const can = foundationCanStart(exam, attempts, now);
    if (!can.ok) {
      if (can.reason === 'inProgress') return; // klient sahifani yangiladi — davom etadi
      throw new HttpError(409, canStartErr(can));
    }
    const courseId = exam.groupId ? (await foundationGroup(exam.groupId)).courseId : exam.courseId;
    if (!courseId) throw new HttpError(409, uz.foundation.errNoCourse);
    // reja surilgan bo'lishi mumkin (PARTIAL hisobot) — 1-urinishda yana tekshiriladi
    if (can.number === 1 && exam.groupId) await assertLessonsDone(exam.groupId, todayTashkent());
    const bank = await tx.foundationQuestion.findMany({ where: { courseId } });
    const used = attempts.flatMap((a) => (a.questions as SnapQuestion[]).map((q) => q.id));
    const pick = pickFoundationQuestions(bank, used);
    if (!pick.ok) throw new HttpError(409, uz.foundation.errBank(uz.foundation.section[pick.section], pick.need, pick.have));
    const shuffle = <T,>(xs: T[]) => xs.map((x) => ({ x, k: Math.random() })).sort((a, b) => a.k - b.k).map((v) => v.x);
    const questions: SnapQuestion[] = pick.questions.map((q) => ({
      id: q.id,
      section: q.section,
      content: q.content,
      text: q.text,
      imageFileId: q.imageFileId,
      options: shuffle(q.options as unknown as SnapOption[]),
    }));
    await tx.foundationAttempt.create({
      data: {
        examId: exam.id,
        studentId,
        number: can.number,
        questions: questions as unknown as Prisma.InputJsonValue,
        startedAt: now,
        deadline: new Date(now.getTime() + exam.durationMin * 60_000),
      },
    });
  });
}

type Locked = { id: string; answers: Record<string, string>; leaves: number; deadline: Date; questions: SnapQuestion[] };

async function lockOpen(tx: Tx, key: ExamKey, studentId: string): Promise<Locked> {
  const exam = await examOf(tx, key);
  const [row] = await tx.$queryRaw<Locked[]>`
    SELECT "id", "answers", "leaves", "deadline", "questions" FROM "FoundationAttempt"
    WHERE "examId" = ${exam.id} AND "studentId" = ${studentId} AND "finished" = false FOR UPDATE`;
  if (!row) throw new HttpError(409, uz.foundation.errNoAttempt);
  return row;
}

/** Faqat shu urinish savollariga mos javoblar */
function validAnswers(questions: SnapQuestion[], submitted: Record<string, string>) {
  const out: Record<string, string> = {};
  for (const q of questions) if (submitted[q.id] && q.options.some((o) => o.id === submitted[q.id])) out[q.id] = submitted[q.id]!;
  return out;
}

async function finish(tx: Tx, a: Locked, answers: Record<string, string>, reason: 'SUBMITTED' | 'TIME_UP' | 'VIOLATION' | 'AUTO', at: Date) {
  const s = scoreFoundation(a.questions, answers);
  const v = foundationVerdict(s);
  await tx.foundationAttempt.update({
    where: { id: a.id },
    data: { answers, finished: true, finishedAt: at, finishReason: reason, ...s, verdict: v.verdict, tracks: v.tracks },
  });
  return a.id;
}

/** Ustoz + EXAMS ruxsatli yordamchilarga natija (tranzaksiya yopilgandan keyin chaqiriladi). */
async function announceResult(attemptId: string) {
  const a = await prisma.foundationAttempt.findUnique({
    where: { id: attemptId },
    select: { studentId: true, reopens: true, total: true, verdict: true, tracks: true, student: { select: { firstName: true, lastName: true } }, exam: { select: { groupId: true } } },
  });
  if (!a?.verdict) return;
  const f = uz.foundation;
  // qayta ochilgandan keyingi natija ham xabar qilinadi
  const key = a.reopens ? `${attemptId}:${a.reopens}` : attemptId;
  const tracks = a.verdict === 'FAILED' ? '' : a.tracks.map((x) => f.section[x]).join(', ');
  later(parentExam(a.studentId, key, uz.parentBot.foundation(f.verdict[a.verdict], tracks), a.total ?? 0));
  const body = f.notifyResultBody(a.total ?? 0, f.verdict[a.verdict], tracks);
  // natija lid tarixida ham qoladi
  const lead = await prisma.lead.findFirst({ where: { studentId: a.studentId, status: 'OPEN' }, orderBy: { createdAt: 'desc' }, select: { id: true } });
  if (lead) await prisma.leadEvent.create({ data: { leadId: lead.id, kind: 'FOUNDATION' satisfies LeadEventKind, text: body } });
  const { groupId } = a.exam;
  notifyLater(groupId ? await recipients(groupId, 'EXAMS') : await adminIds('LEADS'), {
    kind: 'EXAM',
    title: f.notifyResultTitle(`${a.student.firstName} ${a.student.lastName}`.trim()),
    body,
    data: groupId ? screenOf(groupId) : { screen: 'leads', id: lead?.id },
    dedupeKey: `foundation-result:${key}`,
  });
}
const announceLater = (id: string | null | undefined) => {
  if (id) announceResult(id).catch((e) => console.error('[foundation notify]', id, e));
};

const late = (a: Locked, now: Date) => now.getTime() > a.deadline.getTime() + SUBMIT_GRACE_MS;

export async function saveAnswers(key: ExamKey, studentId: string, answers: Record<string, string>, now = new Date()) {
  await prisma.$transaction(async (tx) => {
    const a = await lockOpen(tx, key, studentId);
    if (late(a, now)) throw new HttpError(409, uz.foundation.errTimeUp);
    await tx.foundationAttempt.update({ where: { id: a.id }, data: { answers: validAnswers(a.questions, answers) } });
  });
}

/** Yakunlash. Muddatdan keyin kelgan javoblar olinmaydi — serverda saqlanganlar bo'yicha TIME_UP. */
export async function submitAttempt(key: ExamKey, studentId: string, answers: Record<string, string>, claimed: 'SUBMITTED' | 'TIME_UP' | 'VIOLATION', now = new Date()) {
  const done = await prisma.$transaction(async (tx) => {
    const a = await lockOpen(tx, key, studentId).catch((e) => {
      if (e instanceof HttpError && e.status === 409) return null; // allaqachon yakunlangan — natija ko'rinishda
      throw e;
    });
    if (!a) return null;
    if (late(a, now)) return finish(tx, a, a.answers, 'TIME_UP', a.deadline);
    const reason = claimed === 'SUBMITTED' && now > a.deadline ? 'TIME_UP' : claimed;
    return finish(tx, a, validAnswers(a.questions, { ...a.answers, ...answers }), reason, now);
  });
  announceLater(done);
}

/** Sahifadan chiqish serverda sanaladi; 3-chida — VIOLATION bilan yakunlanadi. */
export async function registerLeave(key: ExamKey, studentId: string, now = new Date()) {
  const r = await prisma.$transaction(async (tx) => {
    const a = await lockOpen(tx, key, studentId);
    const leaves = a.leaves + 1;
    if (leaves >= MAX_PAGE_LEAVES) {
      await tx.foundationAttempt.update({ where: { id: a.id }, data: { leaves } });
      await finish(tx, a, a.answers, 'VIOLATION', now);
      return { leaves, finished: true, id: a.id };
    }
    await tx.foundationAttempt.update({ where: { id: a.id }, data: { leaves } });
    return { leaves, finished: false, id: a.id };
  });
  if (r.finished) announceLater(r.id);
  return { leaves: r.leaves, finished: r.finished };
}

/** Qoidabuzarlik bilan yopilgan urinishni qolgan vaqt bilan davom ettirish (savollar va javoblar saqlanadi). */
export async function reopenAttempt(key: ExamKey, studentId: string, actor: Auth, now = new Date()) {
  const { id: attemptId, groupId } = await prisma.$transaction(async (tx) => {
    const exam = await examOf(tx, key);
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${'foundation_' + exam.id + '_' + studentId}))::text`;
    if (exam.groupId && !(await tx.groupStudent.count({ where: { groupId: exam.groupId, studentId, leftAt: null } }))) throw notFound();
    const attempts = await tx.foundationAttempt.findMany({ where: { examId: exam.id, studentId }, orderBy: { number: 'desc' } });
    const info = reopenOf(attempts);
    if (!info) throw new HttpError(409, uz.exam.errNoViolation);
    const err = reopenError(info.used, actor.role);
    if (err === 'limit') throw new HttpError(409, uz.exam.reopenLimit(MAX_REOPENS));
    if (err) throw new HttpError(403, uz.exam.reopenAdminOnly);
    if (info.leftMs < 1000) throw new HttpError(409, uz.exam.errNoTimeLeft);
    const { id } = attempts[0]!;
    await tx.foundationAttempt.update({
      where: { id },
      data: {
        finished: false,
        finishedAt: null,
        finishReason: null,
        leaves: 0,
        reopens: { increment: 1 },
        deadline: new Date(now.getTime() + info.leftMs),
        literacy: null,
        programming: null,
        cyber: null,
        total: null,
        verdict: null,
        tracks: [],
      },
    });
    await audit(tx, actor.userId, 'foundation.reopen', 'FoundationAttempt', id, { groupId: exam.groupId, studentId, n: info.used + 1 });
    return { id, groupId: exam.groupId };
  });
  notifyLater([studentId], {
    kind: 'EXAM',
    title: uz.exam.notifyReopenTitle,
    body: uz.exam.notifyReopenBody(formatDateTimeTashkent(now)),
    data: screenOf(groupId),
  });
  return attemptId;
}

/** Vaqti tugab topshirilmagan urinishlar — saqlangan javoblar bo'yicha AUTO (fon ishi, har daqiqa). */
export async function finishAbandonedFoundation(now = new Date()) {
  const open = await prisma.foundationAttempt.findMany({
    where: { finished: false, deadline: { lt: new Date(now.getTime() - SUBMIT_GRACE_MS) } },
    select: { id: true },
  });
  for (const o of open) {
    try {
      const done = await prisma.$transaction(async (tx) => {
        const [a] = await tx.$queryRaw<Locked[]>`
          SELECT "id", "answers", "leaves", "deadline", "questions" FROM "FoundationAttempt" WHERE "id" = ${o.id} AND "finished" = false FOR UPDATE`;
        return a ? finish(tx, a, a.answers, 'AUTO', a.deadline) : null;
      });
      announceLater(done);
    } catch (e) {
      console.error('[foundation sweeper]', o.id, e);
    }
  }
  return open.length;
}

/**
 * 1-urinishdan 12 soat o'tgach (70% olmaganlar) — qayta topshirish ochildi (fon ishi, har daqiqa).
 * Oraliq 6 soat: API uxlab qolsa ham yetib boradi; dedupeKey takrorni to'xtatadi.
 */
export async function sendFoundationRetakeNotices(now = new Date()) {
  const due = new Date(now.getTime() - FOUNDATION_RETAKE_AFTER_MS);
  const rows = await prisma.foundationAttempt.findMany({
    where: { number: 1, finished: true, finishReason: { not: 'VIOLATION' }, total: { lt: FOUNDATION_PASS }, finishedAt: { lte: due, gt: new Date(due.getTime() - 6 * 3600_000) } },
    select: { id: true, studentId: true, examId: true, exam: { select: { groupId: true, group: { select: { name: true } } } } },
  });
  for (const a of rows) {
    const [second, member] = await Promise.all([
      prisma.foundationAttempt.count({ where: { examId: a.examId, studentId: a.studentId, number: 2 } }),
      a.exam.groupId ? prisma.groupStudent.count({ where: { groupId: a.exam.groupId, studentId: a.studentId, leftAt: null } }) : 1,
    ]);
    if (second || !member) continue;
    notifyLater([a.studentId], {
      kind: 'EXAM',
      title: uz.foundation.notifyRetakeTitle,
      body: uz.foundation.notifyRetakeBody(a.exam.group?.name ?? uz.foundation.personal),
      data: screenOf(a.exam.groupId),
      dedupeKey: `foundation-retake:${a.id}`,
    });
  }
  return rows.length;
}

/** Oyna yopilishiga shuncha qolganda — hali boshlamaganlarga eslatma */
export const FOUNDATION_CLOSING_NOTICE_MS = 3 * 3600_000;

/** Ochiq oyna yopilishiga ≤3 soat qolsa, urinishi yo'q faol o'quvchilarga (fon ishi, har daqiqa; oyna vaqti bo'yicha dedupe). */
export async function sendFoundationClosingNotices(now = new Date()) {
  const exams = await prisma.foundationExam.findMany({
    where: { startsAt: { lte: now }, endsAt: { gt: now, lte: new Date(now.getTime() + FOUNDATION_CLOSING_NOTICE_MS) } },
    select: { id: true, groupId: true, studentId: true, endsAt: true, group: { select: { name: true } }, attempts: { select: { studentId: true } } },
  });
  for (const e of exams) {
    const started = new Set(e.attempts.map((a) => a.studentId));
    const roster = e.groupId ? await prisma.groupStudent.findMany({ where: { groupId: e.groupId, ...studying }, select: { studentId: true } }) : [{ studentId: e.studentId! }];
    const ids = roster.map((r) => r.studentId).filter((id) => !started.has(id));
    if (!ids.length) continue;
    notifyLater(ids, {
      kind: 'EXAM',
      title: uz.foundation.notifyClosingTitle,
      body: uz.foundation.notifyClosingBody(e.group?.name ?? uz.foundation.personal, formatDateTimeTashkent(e.endsAt)),
      data: screenOf(e.groupId),
      dedupeKey: `foundation-closing:${e.id}:${e.endsAt.getTime()}`,
    });
  }
  return exams.length;
}

// ---------- Guruhsiz imtihon va guruhga qo'shish sharti ----------

/** Bitta o'quvchiga imtihon oynasi. Savollar banki yetarli bo'lgan faol Foundation kursidan olinadi. */
export async function openPersonalExam(tx: Tx, studentId: string, startsAt: Date, endsAt: Date, actorId: string) {
  if (endsAt <= startsAt) throw new HttpError(400, uz.foundation.errEndAfterStart);
  if (endsAt <= new Date()) throw new HttpError(400, uz.foundation.errPast);
  const old = await tx.foundationExam.findUnique({ where: { studentId }, select: { _count: { select: { attempts: true } } } });
  if (old?._count.attempts) throw new HttpError(409, uz.foundation.errTaken);
  const courses = await tx.course.findMany({
    where: { isFoundation: true, isActive: true },
    orderBy: { createdAt: 'desc' },
    select: { id: true, foundationQuestions: { select: { id: true, section: true } } },
  });
  if (!courses.length) throw new HttpError(409, uz.foundation.errNoCourse);
  const picks = courses.map((c) => ({ id: c.id, pick: pickFoundationQuestions(c.foundationQuestions, []) }));
  const ready = picks.find((p) => p.pick.ok);
  const short = picks[0]!.pick;
  if (!ready && !short.ok) throw new HttpError(409, uz.foundation.errBank(uz.foundation.section[short.section], short.need, short.have));
  const data = { startsAt, endsAt, courseId: ready!.id };
  return tx.foundationExam.upsert({ where: { studentId }, create: { studentId, createdById: actorId, ...data }, update: data });
}

export function notifyPersonalExam(exam: { id: string; startsAt: Date; endsAt: Date }, studentId: string) {
  notifyLater([studentId], {
    kind: 'EXAM',
    title: uz.foundation.notifyWindowTitle(uz.foundation.personal),
    body: uz.foundation.notifyWindowBody(formatDateTimeTashkent(exam.startsAt), formatDateTimeTashkent(exam.endsAt)),
    data: screenOf(null),
    dedupeKey: `foundation-window:${exam.id}:${exam.startsAt.getTime()}:${exam.endsAt.getTime()}`,
  });
}

/** Har imtihon (guruhda yoki guruhsiz) bo'yicha yakuniy natijalar, yangisi birinchi */
async function finalsOf(db: Tx | typeof prisma, studentId: string) {
  const rows = await db.foundationAttempt.findMany({
    where: { studentId, finished: true },
    orderBy: [{ finishedAt: 'desc' }, { number: 'desc' }],
    omit: { questions: true, answers: true },
  });
  const byExam = new Map<string, typeof rows>();
  for (const r of rows) byExam.set(r.examId, [...(byExam.get(r.examId) ?? []), r]);
  return [...byExam.values()].map((xs) => foundationFinal(xs)!);
}

/** Faqat imtihon uchun akkaunt ochilgan, hali hech qaysi guruhga qo'shilmaganlar: o'quvchilar soniga kirmaydi */
export const candidateSql = Prisma.sql`SELECT e."studentId" FROM "FoundationExam" e WHERE e."studentId" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "GroupStudent" gs WHERE gs."studentId" = e."studentId")`;
export const notCandidate = { NOT: { foundationExam: { isNot: null }, studentGroups: { none: {} } } } satisfies Prisma.UserWhereInput;

/** O'quvchining Foundation holati (lid oynasi uchun) */
export async function studentFoundation(studentId: string | null | undefined): Promise<LeadFoundation> {
  if (!studentId) return { exam: null, attempts: 0, inProgress: false, result: null, allowed: [], reopen: null };
  const [exam, finals] = await Promise.all([
    prisma.foundationExam.findUnique({ where: { studentId }, include: { attempts: { omit: { questions: true, answers: true } } } }),
    finalsOf(prisma, studentId),
  ]);
  const mine = exam?.attempts ?? [];
  return {
    exam: exam && { startsAt: exam.startsAt.toISOString(), endsAt: exam.endsAt.toISOString() },
    attempts: mine.length,
    inProgress: mine.some((a) => !a.finished),
    // sanalar JSON'da satr bo'ladi
    result: finals[0] ? (resultOf(finals[0]) as unknown as FoundationResult) : null,
    allowed: FOUNDATION_TRACKS.filter((x) => foundationAllows(finals, x)),
    reopen: reopenOf(mine),
  };
}

/**
 * Kurs Foundation talab qilsa, faqat shu yo'nalishga o'tgan o'quvchi qo'shiladi.
 * Shu yo'nalishda allaqachon o'qiyotgan yoki o'qigan (faollashtirilgan) o'quvchiga shart qo'yilmaydi.
 */
export async function assertFoundation(tx: Tx, groupId: string, studentId: string) {
  const g = await tx.group.findUnique({ where: { id: groupId }, select: { course: { select: { name: true, isFoundation: true, foundationTrack: true } } } });
  const track = g?.course?.foundationTrack as FoundationTrack | null | undefined;
  if (!track || g!.course!.isFoundation) return;
  if (foundationAllows(await finalsOf(tx, studentId), track)) return;
  const known = await tx.groupStudent.count({
    where: { studentId, group: { course: { foundationTrack: track } }, OR: [{ activatedAt: { not: null } }, { leftAt: null }] },
  });
  if (!known) throw new HttpError(409, uz.foundation.errRequired(g!.course!.name, uz.foundation.section[track]));
}

/** Admin: barcha Foundation guruhlari, test oynasi va xulosalar soni */
export async function adminOverview() {
  const groups = await prisma.group.findMany({
    where: { course: { isFoundation: true } },
    select: {
      id: true,
      name: true,
      status: true,
      course: { select: { id: true, name: true } },
      teacher: { select: { id: true, firstName: true, lastName: true } },
      foundationExam: { select: { startsAt: true, endsAt: true, attempts: { select: { studentId: true, number: true, finished: true, finishedAt: true, total: true, verdict: true, tracks: true } } } },
      _count: { select: { students: { where: { leftAt: null } } } },
    },
    orderBy: { name: 'asc' },
  });
  return groups.map(({ foundationExam: exam, _count, ...g }) => {
    const byStudent = new Map<string, NonNullable<typeof exam>['attempts']>();
    for (const a of exam?.attempts ?? []) byStudent.set(a.studentId, [...(byStudent.get(a.studentId) ?? []), a]);
    const finals = [...byStudent.values()].map((xs) => foundationFinal(xs)).filter((x) => !!x);
    const count = (v: string) => finals.filter((f) => f.verdict === v).length;
    return {
      ...g,
      students: _count.students,
      exam: exam && { startsAt: exam.startsAt, endsAt: exam.endsAt },
      taken: finals.length,
      passed: count('PASSED'),
      conditional: count('CONDITIONAL'),
      failed: count('FAILED'),
      programming: finals.filter((f) => f.verdict !== 'FAILED' && f.tracks.includes('PROGRAMMING')).length,
      cyber: finals.filter((f) => f.verdict !== 'FAILED' && f.tracks.includes('CYBER')).length,
    };
  });
}
