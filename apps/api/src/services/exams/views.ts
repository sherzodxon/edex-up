import { prisma } from '@edex/db';
import { signMedia } from '../../lib/tokens';
import { loadExamQuestions } from './attempts';
import { examDetail, examRoster, imagePath } from './core';
import { computeResults } from './results';
import { retakeInfo } from './retakes';
import { activeRetake, acceptError, reviewOpen, type Order } from './rules';

/** Ustoz va admin uchun natijalar jadvali. */
export async function examResults(examId: string, uid: string) {
  const exam = await examDetail(examId, uid);
  const raw = await prisma.monthlyExam.findUniqueOrThrow({ where: { id: examId } });
  const [attempts, submissions, saved, computed, retake] = await Promise.all([
    prisma.examAttempt.findMany({ where: { examId } }),
    prisma.projectSubmission.findMany({ where: { examId } }),
    prisma.examResult.findMany({ where: { examId } }),
    computeResults(examId),
    retakeInfo(examId),
  ]);
  const roster = await examRoster(raw);
  const aOf = new Map(attempts.map((a) => [a.studentId, a]));
  const sOf = new Map(submissions.map((s) => [s.studentId, s]));
  const rOf = new Map((raw.status === 'FINISHED' ? saved : computed.map((c) => ({ ...c, studentId: c.student.id }))).map((r) => [r.studentId, r]));
  return {
    exam,
    students: roster.map((st) => {
      const a = aOf.get(st.id);
      const s = sOf.get(st.id);
      const r = rOf.get(st.id);
      const info = retake(st.id);
      return {
        student: st,
        attempt: a ? { finished: a.finished, finishReason: a.finishReason, score: a.score, leaves: a.leaves, points: a.points } : null,
        submission: s
          ? {
              id: s.id,
              submittedAt: s.submittedAt,
              url: s.url,
              aiStatus: s.aiStatus,
              aiResult: s.aiResult,
              aiTruncated: s.aiTruncated,
              teacherScores: s.teacherScores,
              teacherComment: s.teacherComment,
              approvedAt: s.approvedAt,
              score: s.score,
            }
          : null,
        result: r ? { testPercent: r.testPercent, projectPercent: r.projectPercent, finalPercent: r.finalPercent, absent: r.absent } : null,
        retake: info.eligibility.eligible
          ? { eligible: true, basis: info.eligibility.basis, openRetakeId: info.openRetakeId, used: info.used }
          : { eligible: false, reason: info.eligibility.reason, openRetakeId: info.openRetakeId, used: info.used },
      };
    }),
  };
}

/** O'quvchi ekrani: to'g'ri javoblar hech qachon yuborilmaydi. */
export async function studentView(examId: string, studentId: string, now = new Date()) {
  const exam = await prisma.monthlyExam.findUniqueOrThrow({
    where: { id: examId },
    include: { group: { select: { name: true } }, mockupFile: true, starterFile: true, criteria: { orderBy: { position: 'asc' } } },
  });
  const [attempt, retakes, submission, result] = await Promise.all([
    prisma.examAttempt.findUnique({ where: { examId_studentId: { examId, studentId } } }),
    prisma.examRetake.findMany({ where: { examId, studentId } }),
    prisma.projectSubmission.findUnique({ where: { examId_studentId: { examId, studentId } }, include: { file: true } }),
    prisma.examResult.findUnique({ where: { examId_studentId: { examId, studentId } } }),
  ]);
  const hasTest = exam.kind === 'TEST' || exam.kind === 'MIXED';
  const hasProject = exam.kind === 'PROJECT' || exam.kind === 'MIXED';
  const retake = activeRetake(retakes, now);
  // holatni fon ishi daqiqada bir o'zgartiradi — vaqti kelgan imtihon uni kutmasin
  const started = exam.status === 'SCHEDULED' && !!exam.startsAt && exam.startsAt <= now;
  const open = started || ['ACTIVE', 'GRADING', 'FINISHED'].includes(exam.status) || !!retake;
  const canAnswer = hasTest && open && acceptError(exam, retake, now) === null && (!attempt?.finished || !!retake);
  const deadline = retake?.endsAt ?? exam.endsAt;

  let questions: { id: string; content: unknown; text: string; imagePath: string | null; options: { id: string; content: unknown; text: string }[] }[] = [];
  // savollar faqat boshlangandan keyin (tartib urinishda saqlanadi)
  const openRetakeEnds = retakes.filter((r) => r.status === 'SCHEDULED').map((r) => r.endsAt);
  const isReviewOpen = !!attempt?.finished && reviewOpen(exam, openRetakeEnds, now);
  // tugatgan o'quvchi savollarni faqat natija oynasi ochilgach ko'radi
  if (hasTest && attempt && (canAnswer || isReviewOpen)) {
    const all = await loadExamQuestions(prisma, examId);
    const order = (attempt?.order ?? null) as Order | null;
    const byId = new Map(all.map((q) => [q.id, q]));
    const ids = order?.questions?.length ? order.questions.filter((id) => byId.has(id)) : all.map((q) => q.id);
    questions = ids.map((id) => {
      const q = byId.get(id)!;
      const optOrder = order?.options?.[id];
      const opts = optOrder ? optOrder.map((oid) => q.options.find((o) => o.id === oid)!).filter(Boolean) : q.options;
      return { id: q.id, content: q.content, text: q.text, imagePath: imagePath(q.imageFileId, studentId), options: opts.map((o) => ({ id: o.id, content: o.content, text: o.text })) };
    });
  }

  let review: { open: boolean; questions?: { id: string; selectedOptionId: string | null; isCorrect: boolean }[] } = { open: false };
  if (isReviewOpen) {
    const all = await loadExamQuestions(prisma, examId);
    const answers = (attempt?.answers ?? {}) as Record<string, string>;
    review = {
      open: true,
      questions: all.map((q) => {
        const sel = answers[q.id] ?? null;
        // to'g'ri variant ko'rsatilmaydi — faqat o'z tanlovi va to'g'ri/noto'g'riligi
        return { id: q.id, selectedOptionId: sel, isCorrect: !!sel && q.options.find((o) => o.id === sel)?.isCorrect === true };
      }),
    };
  }

  const scores = (submission?.teacherScores ?? null) as Record<string, number> | null;
  const ai = (submission?.aiResult ?? null) as { criteria?: { criterionId: string; comment: string }[] } | null;
  const finished = exam.status === 'FINISHED' && result;
  return {
    id: exam.id,
    title: exam.title,
    kind: exam.kind,
    status: exam.status,
    group: exam.group,
    startsAt: exam.startsAt,
    endsAt: exam.endsAt,
    deadline,
    serverNow: now,
    canAnswer,
    attempt: attempt ? { finished: attempt.finished && !retake, finishReason: attempt.finishReason, score: exam.status === 'FINISHED' ? attempt.score : attempt.finished ? attempt.score : null, leaves: attempt.leaves } : null,
    questions,
    answers: (attempt?.answers ?? {}) as Record<string, string>,
    project: hasProject && open
      ? {
          task: exam.projectTask,
          figmaUrl: exam.figmaUrl,
          mockupPath: exam.mockupFileId ? `/media/${signMedia({ fid: exam.mockupFileId, uid: studentId }, 6 * 3600)}` : null,
          starterPath: exam.starterFileId ? `/media/${signMedia({ fid: exam.starterFileId, uid: studentId, dl: true }, 6 * 3600)}` : null,
          maxZipMb: exam.maxZipMb,
          submission: submission ? { submittedAt: submission.submittedAt, fileName: submission.file?.originalName ?? submission.url ?? '', url: submission.url } : null,
          canUpload: exam.status === 'ACTIVE' && !!exam.endsAt && now <= exam.endsAt,
        }
      : null,
    result: finished
      ? {
          testPercent: result.testPercent,
          projectPercent: result.projectPercent,
          finalPercent: result.finalPercent,
          criteria: exam.criteria.map((c) => ({
            name: c.name,
            maxPoints: c.maxPoints,
            score: scores?.[c.id] ?? null,
            comment: ai?.criteria?.find((x) => x.criterionId === c.id)?.comment ?? null,
          })),
          teacherComment: submission?.teacherComment ?? null,
        }
      : null,
    review,
  };
}
