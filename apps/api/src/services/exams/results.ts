// Yakuniy natija, coin va xabarlar. Coin faqat FINISHED bo'lganda, ledger orqali, har o'quvchiga bir marta.
import { prisma } from '@edex/db';
import { formatMonth, uz } from '@edex/shared';
import { HttpError } from '../../lib/http';
import { notifyLater } from '../notify';
import { later, parentExam } from '../telegram/parents';
import { examRoster } from './core';
import { coinToAward, studentResult, type ExamKindValue } from './rules';

/** Hisoblangan natijalar (yozmaydi). Faqat tasdiqlangan loyiha bahosi hisobga olinadi. */
export async function computeResults(examId: string) {
  const exam = await prisma.monthlyExam.findUniqueOrThrow({
    where: { id: examId },
    include: { attempts: true, submissions: true },
  });
  const roster = await examRoster(exam);
  const attemptOf = new Map(exam.attempts.map((a) => [a.studentId, a]));
  const subOf = new Map(exam.submissions.map((s) => [s.studentId, s]));
  return roster.map((st) => ({
    student: st,
    ...studentResult({ kind: exam.kind as ExamKindValue, testWeight: exam.testWeight, offlineScale: exam.offlineScale }, attemptOf.get(st.id), subOf.get(st.id)),
  }));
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
  await prisma.$transaction(async (tx) => {
    for (const r of rows) {
      const existing = await tx.examResult.findUnique({ where: { examId_studentId: { examId, studentId: r.student.id } } });
      let coinTxId = existing?.coinTxId ?? null;
      {
        const rule = coinToAward(!!coinTxId, r.finalPercent, rules);
        if (rule) {
          const t = await tx.coinTransaction.create({
            data: {
              studentId: r.student.id,
              amount: rule.amount,
              kind: 'EXAM',
              reason: `${rule.name} · ${exam.group.name} ${exam.month} (${r.finalPercent}%)`,
              ruleId: rule.id,
              groupId: exam.groupId,
              actorId,
            },
          });
          coinTxId = t.id;
        }
      }
      const data = { testPercent: r.testPercent, projectPercent: r.projectPercent, finalPercent: r.finalPercent, absent: r.absent, coinTxId };
      await tx.examResult.upsert({ where: { examId_studentId: { examId, studentId: r.student.id } }, create: { examId, studentId: r.student.id, ...data }, update: data });
    }
    await tx.monthlyExam.update({ where: { id: examId }, data: { status: 'FINISHED', finishedAt: new Date() } });
  });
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
