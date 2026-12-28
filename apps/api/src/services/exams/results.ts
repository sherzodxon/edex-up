// Yakuniy natija, coin va xabarlar. Coin faqat FINISHED bo'lganda, ledger orqali, har o'quvchiga bir marta.
import { randomUUID } from 'node:crypto';
import { prisma } from '@edex/db';
import { formatMonth, uz } from '@edex/shared';
import { HttpError, notFound } from '../../lib/http';
import { notifyLater } from '../notify';
import { later, parentExam } from '../telegram/parents';
import { coinBlocked } from '../coins';
import { examRosters } from './core';
import { coinToAward, studentResult, type ExamKindValue } from './rules';

/** Hisoblangan natijalar (yozmaydi): imtihon id → o'quvchilar. Faqat tasdiqlangan loyiha bahosi hisobga olinadi. */
export async function computeResultsOf(examIds: string[]) {
  const exams = await prisma.monthlyExam.findMany({
    where: { id: { in: examIds } },
    select: {
      id: true,
      groupId: true,
      month: true,
      startsAt: true,
      kind: true,
      testWeight: true,
      offlineScale: true,
      attempts: { select: { studentId: true, finished: true, score: true, points: true } },
      submissions: { select: { studentId: true, approvedAt: true, score: true } },
    },
  });
  const rosters = await examRosters(exams);
  return new Map(
    exams.map((exam, i) => {
      const attemptOf = new Map(exam.attempts.map((a) => [a.studentId, a]));
      const subOf = new Map(exam.submissions.map((s) => [s.studentId, s]));
      const rows = rosters[i].map((st) => ({
        student: st,
        ...studentResult({ kind: exam.kind as ExamKindValue, testWeight: exam.testWeight, offlineScale: exam.offlineScale }, attemptOf.get(st.id), subOf.get(st.id)),
      }));
      return [exam.id, rows] as const;
    }),
  );
}

export async function computeResults(examId: string) {
  const rows = (await computeResultsOf([examId])).get(examId);
  if (!rows) throw notFound();
  return rows;
}

/** Yakunlash mumkinmi: tasdiqlanmagan loyiha ishi va tugamagan qayta topshirish yo'q. */
export async function finalizeBlockers(examId: string, now = new Date()) {
  const [unapproved, openRetakes] = await Promise.all([
    prisma.projectSubmission.count({ where: { examId, approvedAt: null } }),
    prisma.examRetake.count({ where: { examId, status: 'SCHEDULED', endsAt: { gte: now } } }),
  ]);
  return { unapproved, openRetakes };
}

/** Natijalarni yozadi, coin beradi (bir marta), o'quvchilarga xabar yuboradi. */
export async function finalizeExam(examId: string, actorId: string | null) {
  const exam = await prisma.monthlyExam.findUniqueOrThrow({ where: { id: examId }, include: { group: { select: { name: true } } } });
  if (exam.status === 'FINISHED') return;
  const b = await finalizeBlockers(examId);
  if (b.unapproved || b.openRetakes) throw new HttpError(409, uz.exam.errCannotFinalize);
  if (exam.kind !== 'OFFLINE' && (!exam.endsAt || exam.endsAt > new Date())) throw new HttpError(409, uz.exam.errCannotFinalize);

  const rows = await computeResults(examId);
  const rules = await prisma.coinRule.findMany({ where: { kind: 'EXAM_RESULT', isActive: true } });
  const ids = rows.map((r) => r.student.id);
  const blocked = await coinBlocked(prisma, ids);
  const done = await prisma.$transaction(async (tx) => {
    // avval holat band qilinadi: fon ishi va ustoz bir vaqtda yakunlasa coin ikki marta berilmasin
    const claimed = await tx.monthlyExam.updateMany({ where: { id: examId, status: { not: 'FINISHED' } }, data: { status: 'FINISHED', finishedAt: new Date() } });
    if (!claimed.count) return false;
    const paid = new Map(
      (await tx.examResult.findMany({ where: { examId, coinTxId: { not: null } }, select: { studentId: true, coinTxId: true } })).map((x) => [x.studentId, x.coinTxId]),
    );
    const coins = rows.flatMap((r) => {
      const rule = coinToAward(paid.has(r.student.id), r.finalPercent, rules);
      if (!rule || (rule.amount > 0 && blocked.has(r.student.id))) return [];
      const id = randomUUID();
      paid.set(r.student.id, id);
      return [
        {
          id,
          studentId: r.student.id,
          amount: rule.amount,
          kind: 'EXAM' as const,
          reason: `${rule.name} · ${exam.group.name} ${exam.month} (${r.finalPercent}%)`,
          ruleId: rule.id,
          groupId: exam.groupId,
          actorId,
        },
      ];
    });
    await tx.coinTransaction.createMany({ data: coins });
    await tx.examResult.deleteMany({ where: { examId, studentId: { in: ids } } });
    await tx.examResult.createMany({
      data: rows.map((r) => ({
        examId,
        studentId: r.student.id,
        testPercent: r.testPercent,
        projectPercent: r.projectPercent,
        finalPercent: r.finalPercent,
        absent: r.absent,
        coinTxId: paid.get(r.student.id) ?? null,
      })),
    });
    return true;
  });
  if (!done) return;
  const title = `${exam.group.name}, ${formatMonth(exam.month)}`;
  for (const r of rows) {
    if (r.finalPercent !== null || r.absent) later(parentExam(r.student.id, examId, title, r.finalPercent));
    if (r.finalPercent !== null)
      notifyLater([r.student.id], {
        kind: 'EXAM',
        title: uz.exam.notifyResultTitle(exam.group.name),
        body: uz.exam.notifyResultBody(r.finalPercent),
        data: { screen: 'exam', id: examId },
      });
  }
}

/** Yakunlangandan keyingi qayta topshirish: natija yangilanadi, coin qayta berilmaydi. */
export async function refreshResult(examId: string, studentId: string) {
  const exam = await prisma.monthlyExam.findUnique({ where: { id: examId }, select: { status: true, month: true, group: { select: { name: true } } } });
  if (exam?.status !== 'FINISHED') return;
  const r = (await computeResults(examId)).find((x) => x.student.id === studentId);
  if (!r) return;
  const data = { testPercent: r.testPercent, projectPercent: r.projectPercent, finalPercent: r.finalPercent, absent: r.absent };
  const where = { examId_studentId: { examId, studentId } };
  const prev = await prisma.examResult.findUnique({ where, select: { finalPercent: true } });
  await prisma.examResult.upsert({ where, create: { examId, studentId, ...data }, update: data });
  if (r.finalPercent !== null && r.finalPercent !== prev?.finalPercent)
    later(parentExam(studentId, examId, `${exam.group.name}, ${formatMonth(exam.month)}`, r.finalPercent));
}
