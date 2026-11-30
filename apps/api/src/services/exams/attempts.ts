// O'quvchi test urinishi (EdexTest testAttempt.service'dan): javob saqlash, bir marta topshirish, sahifadan chiqish,
// topshirilmaganlarni yakunlash. Har yozuv urinish qatorini FOR UPDATE bilan bloklaydi — kech saqlash, ikkinchi submit
// va sweeper bir-birini bosib ketmaydi.
import { prisma, type Prisma } from '@edex/db';
import { uz } from '@edex/shared';
import { HttpError } from '../../lib/http';
import {
  acceptError,
  activeRetake,
  buildOrder,
  finishReasonFor,
  MAX_PAGE_LEAVES,
  percentage,
  SUBMIT_GRACE_MS,
  validAnswers,
  type Order,
  type Retake,
} from './rules';

type Tx = Prisma.TransactionClient;
const SWEEP_BACK_MS = 3 * 24 * 60 * 60 * 1000;

export async function loadExamQuestions(db: Tx | typeof prisma, examId: string) {
  return db.examQuestion.findMany({
    where: { examId },
    orderBy: { position: 'asc' },
    select: { id: true, content: true, text: true, imageFileId: true, options: { orderBy: { position: 'asc' }, select: { id: true, content: true, text: true, isCorrect: true } } },
  });
}

async function examFor(tx: Tx, examId: string) {
  const exam = await tx.monthlyExam.findUnique({ where: { id: examId }, select: { id: true, kind: true, status: true, startsAt: true, endsAt: true } });
  if (!exam) throw new HttpError(404, uz.errors.notFound);
  if (exam.kind !== 'TEST' && exam.kind !== 'MIXED') throw new HttpError(400, uz.exam.errNotTest);
  return exam;
}

type Locked = { id: string; finished: boolean; score: number | null; answers: Record<string, string>; leaves: number };

/** Urinishni yaratadi (kerak bo'lsa, o'quvchiga xos tartib bilan) va qatorni bloklaydi. */
async function lockAttempt(tx: Tx, examId: string, studentId: string): Promise<Locked> {
  const exists = await tx.examAttempt.findUnique({ where: { examId_studentId: { examId, studentId } }, select: { id: true } });
  if (!exists) {
    const questions = await loadExamQuestions(tx, examId);
    await tx.examAttempt.createMany({ data: [{ examId, studentId, order: buildOrder(questions, studentId) as unknown as Prisma.InputJsonValue }], skipDuplicates: true });
  }
  const [row] = await tx.$queryRaw<Locked[]>`
    SELECT "id", "finished", "score", "answers", "leaves" FROM "ExamAttempt"
    WHERE "examId" = ${examId} AND "studentId" = ${studentId} FOR UPDATE`;
  return row;
}

async function retakesOf(db: Tx | typeof prisma, examId: string, studentId: string): Promise<Retake[]> {
  return db.examRetake.findMany({ where: { examId, studentId }, select: { id: true, startsAt: true, endsAt: true, status: true } });
}

/** Bloklab, javob qabul qilinishini tekshiradi. Qayta topshirish yakunlangan urinishni qayta ochadi; boshqa hech narsa. */
async function openAttempt(tx: Tx, examId: string, studentId: string, now: Date) {
  const exam = await examFor(tx, examId);
  const attempt = await lockAttempt(tx, examId, studentId);
  const retake = activeRetake(await retakesOf(tx, examId, studentId), now, true);
  const err = acceptError(exam, retake, now);
  if (err === 'notStarted') throw new HttpError(400, uz.exam.errNotStarted);
  if (err === 'ended') throw new HttpError(409, uz.exam.errEnded);
  return { exam, attempt, retake, finished: attempt.finished && !retake };
}

/** Boshlash: urinish (va o'quvchiga xos tartib) yaratiladi; savollar faqat shundan keyin ko'rsatiladi. */
export async function startAttempt(examId: string, studentId: string, now = new Date()) {
  await prisma.$transaction((tx) => openAttempt(tx, examId, studentId, now));
}

/** Ishlayotgan urinish javoblarini saqlaydi (to'liq to'plam avvalgisini almashtiradi). Baholanmaydi. */
export async function saveAnswers(examId: string, studentId: string, answers: Record<string, string>, now = new Date()) {
  await prisma.$transaction(async (tx) => {
    const a = await openAttempt(tx, examId, studentId, now);
    if (a.finished) throw new HttpError(409, uz.exam.errFinished);
    const questions = await loadExamQuestions(tx, examId);
    await tx.examAttempt.update({ where: { id: a.attempt.id }, data: { answers: validAnswers(questions, answers) } });
  });
}

/**
 * Yakunlaydi va foizni qaytaradi. Allaqachon yakunlangan urinish qayta yozilmaydi — saqlangan ball qaytadi
 * (birinchi javobi yo'qolgan klient ham natijasini oladi).
 */
export async function submitAttempt(
  examId: string,
  studentId: string,
  answers: Record<string, string>,
  claimed: 'SUBMITTED' | 'TIME_UP' | 'VIOLATION',
  now = new Date(),
) {
  return prisma.$transaction(async (tx) => {
    const a = await openAttempt(tx, examId, studentId, now);
    if (a.finished) return a.attempt.score ?? 0;
    const questions = await loadExamQuestions(tx, examId);
    const valid = validAnswers(questions, { ...a.attempt.answers, ...answers });
    const deadline = a.retake ? a.retake.endsAt : a.exam.endsAt;
    const score = percentage(questions, valid);
    await tx.examAttempt.update({
      where: { id: a.attempt.id },
      data: {
        answers: valid,
        finished: true,
        finishedAt: now,
        finishReason: finishReasonFor(claimed, deadline, now),
        score,
        remainingMsAtFinish: deadline ? Math.max(0, Math.min(deadline.getTime() - now.getTime(), 2_147_483_647)) : null,
      },
    });
    if (a.retake) await tx.examRetake.update({ where: { id: a.retake.id }, data: { status: 'USED', usedAt: now } });
    return score;
  });
}

/** Sahifadan chiqish: serverda sanaladi (yangilash bilan nolga tushmaydi). 3-chida — VIOLATION bilan yakunlash. */
export async function registerLeave(examId: string, studentId: string, now = new Date()) {
  const result = await prisma.$transaction(async (tx) => {
    const a = await openAttempt(tx, examId, studentId, now);
    if (a.finished) return { leaves: a.attempt.leaves, finished: true };
    const leaves = a.attempt.leaves + 1;
    await tx.examAttempt.update({ where: { id: a.attempt.id }, data: { leaves } });
    return { leaves, finished: false };
  });
  if (!result.finished && result.leaves >= MAX_PAGE_LEAVES) {
    await submitAttempt(examId, studentId, {}, 'VIOLATION', now);
    return { leaves: result.leaves, finished: true };
  }
  return result;
}

/**
 * Vaqti tugagan, lekin topshirilmagan urinishlarni serverdagi javoblar bo'yicha yakunlaydi (AUTO).
 * Hech javob saqlamagan o'quvchi "qatnashmadi" bo'lib qoladi. Qaytaradi: nechta yakunlandi.
 */
export async function finishAbandonedAttempts(now = new Date()) {
  const ended = { lt: new Date(now.getTime() - SUBMIT_GRACE_MS), gte: new Date(now.getTime() - SWEEP_BACK_MS) };
  let count = 0;

  // Avval qayta topshirishlar
  const retakes = await prisma.examRetake.findMany({ where: { status: 'SCHEDULED', endsAt: ended } });
  for (const r of retakes) {
    try {
      await prisma.$transaction(async (tx) => {
        const used = await tx.examRetake.updateMany({ where: { id: r.id, status: 'SCHEDULED' }, data: { status: 'USED', usedAt: now } });
        if (!used.count) return;
        const attempt = await lockAttempt(tx, r.examId, r.studentId);
        const questions = await loadExamQuestions(tx, r.examId);
        await tx.examAttempt.update({
          where: { id: attempt.id },
          data: { finished: true, finishedAt: r.endsAt, finishReason: 'AUTO', score: percentage(questions, attempt.answers), remainingMsAtFinish: 0 },
        });
        count++;
      });
    } catch (e) {
      console.error('[exam sweeper] retake', r.id, e);
    }
  }

  const open = await prisma.examAttempt.findMany({
    where: { finished: false, exam: { endsAt: ended, kind: { in: ['TEST', 'MIXED'] } } },
    select: { examId: true, studentId: true, answers: true, exam: { select: { endsAt: true } } },
  });
  for (const o of open) {
    if (!Object.keys((o.answers as Record<string, string>) ?? {}).length) continue;
    try {
      await prisma.$transaction(async (tx) => {
        const attempt = await lockAttempt(tx, o.examId, o.studentId);
        if (attempt.finished) return;
        if (activeRetake(await retakesOf(tx, o.examId, o.studentId), now, true)) return;
        const questions = await loadExamQuestions(tx, o.examId);
        await tx.examAttempt.update({
          where: { id: attempt.id },
          data: { finished: true, finishedAt: o.exam.endsAt, finishReason: 'AUTO', score: percentage(questions, attempt.answers), remainingMsAtFinish: 0 },
        });
        count++;
      });
    } catch (e) {
      console.error('[exam sweeper] attempt', o.examId, o.studentId, e);
    }
  }
  return count;
}

export type { Order };
