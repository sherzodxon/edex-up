// Qayta topshirish (EdexTest testRetake.service'dan): admin bitta o'quvchiga oyna ochadi.
import { prisma } from '@edex/db';
import { formatDateTimeTashkent, MAX_REOPENS, reopenError, uz } from '@edex/shared';
import { audit } from '../../lib/audit';
import { HttpError, notFound } from '../../lib/http';
import { notifyLater } from '../notify';
import { examRoster } from './core';
import { retakeEligibility, type Eligibility } from './rules';

export async function retakeInfo(examId: string, now = new Date()) {
  const exam = await prisma.monthlyExam.findUniqueOrThrow({ where: { id: examId } });
  const [attempts, retakes] = await Promise.all([
    prisma.examAttempt.findMany({ where: { examId } }),
    prisma.examRetake.findMany({ where: { examId }, orderBy: { createdAt: 'desc' } }),
  ]);
  const attemptOf = new Map(attempts.map((a) => [a.studentId, a]));
  return (studentId: string): { eligibility: Eligibility; openRetakeId: string | null; used: number } => {
    const used = retakes.filter((r) => r.studentId === studentId && r.status !== 'CANCELLED').length;
    const open = retakes.find((r) => r.studentId === studentId && r.status === 'SCHEDULED' && r.endsAt >= now) ?? null;
    if (exam.kind !== 'TEST' && exam.kind !== 'MIXED') return { eligibility: { eligible: false, reason: uz.exam.errNotTest }, openRetakeId: null, used };
    if (open) return { eligibility: { eligible: false, reason: 'Qayta ochish allaqachon rejalashtirilgan' }, openRetakeId: open.id, used };
    if (used >= MAX_REOPENS) return { eligibility: { eligible: false, reason: uz.exam.reopenLimit(MAX_REOPENS) }, openRetakeId: null, used };
    const a = attemptOf.get(studentId);
    return {
      eligibility: retakeEligibility(exam, a ? { finished: a.finished, finishReason: a.finishReason, remainingMsAtFinish: a.remainingMsAtFinish } : null, now),
      openRetakeId: null,
      used,
    };
  };
}

/** Ustoz — faqat qoidabuzarlikdan keyingi birinchi ochish; qatnashmagan va ikkinchisi — admin (`reopenError`). */
export async function grantRetake(examId: string, studentId: string, start: Date, actor: { userId: string; role: string }, now = new Date()) {
  if (start.getTime() < now.getTime() - 2 * 60_000) throw new HttpError(400, uz.exam.errStartInPast);
  // «hozir» daqiqagacha yaxlitlanadi — o'quvchining qolgan vaqti kamaymasin
  const startsAt = start < now ? now : start;
  const actorId = actor.userId;
  const granted = await prisma.$transaction(async (tx) => {
    // Bir imtihon uchun bir vaqtda bitta berish — ikki admin bir o'quvchiga ikki marta ochmasin
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${'exam_retake_' + examId}))::text`;
    const exam = await tx.monthlyExam.findUnique({ where: { id: examId } });
    if (!exam) throw notFound();
    if (!(await examRoster(exam)).some((s) => s.id === studentId)) throw new HttpError(400, uz.exam.errNotParticipant);
    const info = (await retakeInfo(examId, now))(studentId);
    if (!info.eligibility.eligible) throw new HttpError(409, info.eligibility.reason);
    if (reopenError(info.used, actor.role) || (actor.role !== 'ADMIN' && info.eligibility.basis !== 'VIOLATION')) throw new HttpError(403, uz.exam.reopenAdminOnly);
    const prev = await tx.examAttempt.findUnique({ where: { examId_studentId: { examId, studentId } } });
    const r = await tx.examRetake.create({
      data: {
        examId,
        studentId,
        basis: info.eligibility.basis,
        startsAt,
        endsAt: new Date(startsAt.getTime() + info.eligibility.durationMs),
        durationMs: Math.min(info.eligibility.durationMs, 2_147_483_647),
        previousScore: prev?.finished ? prev.score : null,
        grantedById: actorId,
      },
    });
    // chiqishlar soni noldan: aks holda birinchi chiqishdayoq yana yopilib qolardi
    if (prev) await tx.examAttempt.update({ where: { id: prev.id }, data: { leaves: 0 } });
    await audit(tx, actorId, 'exam.retake.grant', 'ExamRetake', r.id, { examId, studentId, basis: r.basis });
    return r;
  });
  notifyLater([studentId], {
    kind: 'EXAM',
    title: uz.exam.notifyReopenTitle,
    body: uz.exam.notifyReopenBody(formatDateTimeTashkent(granted.startsAt)),
    data: { screen: 'exam', id: examId },
  });
  return granted;
}

export async function cancelRetake(examId: string, retakeId: string, actorId: string, now = new Date()) {
  const r = await prisma.examRetake.findFirst({ where: { id: retakeId, examId } });
  if (!r) throw notFound();
  if (r.status !== 'SCHEDULED' || r.endsAt < now) throw new HttpError(409, 'Bu qayta ochish ishlatilgan yoki tugagan');
  await prisma.examRetake.update({ where: { id: r.id }, data: { status: 'CANCELLED', cancelledAt: now, cancelledById: actorId } });
  await audit(prisma, actorId, 'exam.retake.cancel', 'ExamRetake', r.id, { examId });
}
