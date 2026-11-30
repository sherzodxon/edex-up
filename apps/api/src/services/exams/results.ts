// Yakuniy natija, coin va xabarlar. Coin faqat FINISHED bo'lganda, ledger orqali, har o'quvchiga bir marta.
import { prisma } from '@edex/db';
import { uz } from '@edex/shared';
import { HttpError } from '../../lib/http';
import { notifyLater } from '../notify';
import { examRoster } from './core';
import { finalPercent, pickExamCoinRule, pointsToPercent, type ExamKindValue } from './rules';

/** Hisoblangan natijalar (yozmaydi). Faqat tasdiqlangan loyiha bahosi hisobga olinadi. */
export async function computeResults(examId: string) {
  const exam = await prisma.monthlyExam.findUniqueOrThrow({
    where: { id: examId },
    include: { attempts: true, submissions: true },
  });
  const roster = await examRoster(exam);
  const attemptOf = new Map(exam.attempts.map((a) => [a.studentId, a]));
  const subOf = new Map(exam.submissions.map((s) => [s.studentId, s]));
  const hasTest = exam.kind === 'TEST' || exam.kind === 'MIXED';
  const hasProject = exam.kind === 'PROJECT' || exam.kind === 'MIXED';
  return roster.map((st) => {
    const a = attemptOf.get(st.id);
    const s = subOf.get(st.id);
    const test =
      exam.kind === 'OFFLINE'
        ? a?.points !== null && a?.points !== undefined && exam.offlineScale
          ? pointsToPercent(a.points, exam.offlineScale)
          : null
        : hasTest && a?.finished
          ? (a.score ?? 0)
          : null;
    const project = hasProject && s?.approvedAt ? s.score : null;
    const absent = test === null && project === null;
    return {
      student: st,
      testPercent: test,
      projectPercent: project,
      finalPercent: absent ? null : finalPercent(exam.kind as ExamKindValue, test, project, exam.testWeight),
      absent,
    };
  });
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
      if (!coinTxId && r.finalPercent !== null) {
        const rule = pickExamCoinRule(rules, r.finalPercent);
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
  for (const r of rows)
    if (r.finalPercent !== null)
      notifyLater([r.student.id], {
        kind: 'EXAM',
        title: uz.exam.notifyResultTitle(exam.group.name),
        body: uz.exam.notifyResultBody(r.finalPercent),
        data: { screen: 'exam', id: examId },
      });
}

/** Yakunlangandan keyingi qayta topshirish: natija yangilanadi, coin qayta berilmaydi. */
export async function refreshResult(examId: string, studentId: string) {
  const exam = await prisma.monthlyExam.findUnique({ where: { id: examId }, select: { status: true } });
  if (exam?.status !== 'FINISHED') return;
  const r = (await computeResults(examId)).find((x) => x.student.id === studentId);
  if (!r) return;
  const data = { testPercent: r.testPercent, projectPercent: r.projectPercent, finalPercent: r.finalPercent, absent: r.absent };
  await prisma.examResult.upsert({ where: { examId_studentId: { examId, studentId } }, create: { examId, studentId, ...data }, update: data });
}
