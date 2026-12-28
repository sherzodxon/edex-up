import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { Router, type Request } from 'express';
import { Prisma, prisma } from '@edex/db';
import { answerSaveSchema, attemptSubmitSchema, projectLinkSchema, uz } from '@edex/shared';
import { HttpError } from '../../lib/http';
import { assertKind, MB, MIME, receiveFile } from '../../lib/upload';
import { enqueueProjectReview } from '../../services/exams/ai-worker';
import { aiEnabled } from '../../services/exams/ai-config';
import { registerLeave, saveAnswers, startAttempt, submitAttempt } from '../../services/exams/attempts';
import { examRoster, summarySelect } from '../../services/exams/core';
import { refreshResult } from '../../services/exams/results';
import { studentWindow } from '../../services/exams/rules';
import { readZip, ZipError } from '../../services/exams/zip';
import { studentView } from '../../services/exams/views';
import { storage, sweepLater } from '../../services/storage';

/** /student/exams — o'quvchi faqat o'zi qatnashadigan imtihonlar. */
export const studentExamsRouter = Router();
const sid = (req: Request) => req.auth!.userId;
const eid = (req: Request) => String(req.params.id);

async function assertParticipant(examId: string, studentId: string) {
  const exam = await prisma.monthlyExam.findUnique({ where: { id: examId } });
  if (!exam || ['NOT_CREATED', 'DRAFT'].includes(exam.status)) throw new HttpError(404, uz.errors.notFound);
  if (!(await examRoster(exam)).some((s) => s.id === studentId)) throw new HttpError(403, uz.exam.errNotParticipant);
  return exam;
}

studentExamsRouter.get('/', async (req, res) => {
  const groups = (await prisma.groupStudent.findMany({ where: { studentId: sid(req), leftAt: null }, select: { groupId: true } })).map((g) => g.groupId);
  const exams = await prisma.monthlyExam.findMany({
    where: { groupId: { in: groups }, status: { in: ['SCHEDULED', 'ACTIVE', 'GRADING', 'FINISHED'] } },
    select: { ...summarySelect, results: { where: { studentId: sid(req) }, select: { finalPercent: true } }, retakes: { where: { studentId: sid(req) } } },
    orderBy: [{ month: 'desc' }],
    take: 24,
  });
  const now = new Date();
  res.json(exams.map(({ retakes, ...e }) => ({ ...e, ...studentWindow(e, retakes, now) })));
});

studentExamsRouter.get('/:id', async (req, res) => {
  await assertParticipant(eid(req), sid(req));
  res.json(await studentView(eid(req), sid(req)));
});

studentExamsRouter.post('/:id/start', async (req, res) => {
  await assertParticipant(eid(req), sid(req));
  await startAttempt(eid(req), sid(req));
  res.json(await studentView(eid(req), sid(req)));
});

studentExamsRouter.put('/:id/answers', async (req, res) => {
  await assertParticipant(eid(req), sid(req));
  const { answers } = answerSaveSchema.parse(req.body);
  await saveAnswers(eid(req), sid(req), answers);
  res.status(204).end();
});

studentExamsRouter.post('/:id/submit', async (req, res) => {
  await assertParticipant(eid(req), sid(req));
  const d = attemptSubmitSchema.parse(req.body);
  await submitAttempt(eid(req), sid(req), d.answers, d.reason);
  await refreshResult(eid(req), sid(req));
  res.json(await studentView(eid(req), sid(req)));
});

studentExamsRouter.post('/:id/leave', async (req, res) => {
  await assertParticipant(eid(req), sid(req));
  const r = await registerLeave(eid(req), sid(req));
  if (r.finished) await refreshResult(eid(req), sid(req));
  res.json(r);
});

/** Loyiha zip: muddatgacha, qayta yuklash mumkin. Zip xavfsizligi darhol tekshiriladi. */
studentExamsRouter.post('/:id/project', async (req, res) => {
  const exam = await assertParticipant(eid(req), sid(req));
  if (exam.kind !== 'PROJECT' && exam.kind !== 'MIXED') throw new HttpError(400, uz.exam.errNoProject);
  if (exam.status !== 'ACTIVE' || !exam.endsAt || new Date() > exam.endsAt) throw new HttpError(409, uz.exam.errEnded);
  const file = await receiveFile(req, res, exam.maxZipMb * MB);
  await assertKind(file, ['zip'], uz.errors.invalidZip);
  try {
    await readZip(await storage.readTmp(file.path));
  } catch (e) {
    await rm(file.path, { force: true });
    if (e instanceof ZipError)
      throw new HttpError(400, e.code === 'UNSAFE_PATH' ? uz.exam.errZipUnsafe : e.code === 'TOO_BIG' ? uz.exam.errZipTooBig(50, 500) : uz.exam.errBadZip);
    throw e;
  }
  const key = `exam-projects/${exam.id}/${randomUUID()}.zip`;
  try {
    await storage.put(file.path, key);
  } finally {
    await rm(file.path, { force: true });
  }
  const studentId = sid(req);
  const s = await prisma.$transaction(async (tx) => {
    const f = await tx.storedFile.create({ data: { key, originalName: file.originalname, mime: MIME.zip, size: file.size, uploadedById: studentId } });
    return tx.projectSubmission.upsert({
      where: { examId_studentId: { examId: exam.id, studentId } },
      create: { examId: exam.id, studentId, fileId: f.id },
      update: { fileId: f.id, url: null, submittedAt: new Date(), aiStatus: 'NONE', aiResult: Prisma.DbNull, aiTruncated: false, approvedAt: null, score: null, teacherScores: Prisma.DbNull },
    });
  });
  sweepLater();
  if (exam.aiReview && aiEnabled()) await enqueueProjectReview(s.id, exam.id);
  res.json(await studentView(exam.id, studentId));
});

/** Loyiha havolasi (GitHub, Figma, deploy): muddatgacha, zip o'rniga. AI tekshirmaydi — ustoz baholaydi. */
studentExamsRouter.post('/:id/project-link', async (req, res) => {
  const exam = await assertParticipant(eid(req), sid(req));
  if (exam.kind !== 'PROJECT' && exam.kind !== 'MIXED') throw new HttpError(400, uz.exam.errNoProject);
  if (exam.status !== 'ACTIVE' || !exam.endsAt || new Date() > exam.endsAt) throw new HttpError(409, uz.exam.errEnded);
  const { url } = projectLinkSchema.parse(req.body);
  const studentId = sid(req);
  await prisma.$transaction(async (tx) => {
    const s = await tx.projectSubmission.upsert({
      where: { examId_studentId: { examId: exam.id, studentId } },
      create: { examId: exam.id, studentId, url },
      update: { url, fileId: null, submittedAt: new Date(), aiStatus: 'NONE', aiResult: Prisma.DbNull, aiTruncated: false, approvedAt: null, score: null, teacherScores: Prisma.DbNull },
    });
    // oldingi zip uchun navbatdagi AI tekshiruv endi kerak emas
    await tx.aiReviewJob.deleteMany({ where: { targetId: s.id, kind: 'EXAM_PROJECT', status: 'PENDING' } });
  });
  sweepLater();
  res.json(await studentView(exam.id, studentId));
});
