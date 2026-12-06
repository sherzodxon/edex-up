import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { Router, type Request } from 'express';
import { prisma } from '@edex/db';
import { assignmentCreateSchema, assignmentUpdateSchema, formatDateTimeTashkent, gradeSchema, uz } from '@edex/shared';
import { audit } from '../../lib/audit';
import { dateOrNull, HttpError, notFound, param } from '../../lib/http';
import { personSelect } from '../../lib/selects';
import { signMedia } from '../../lib/tokens';
import { assertKind, MB, MIME, receiveFile } from '../../lib/upload';
import { storage, sweepLater } from '../../services/storage';
import { notifyGroupStudents } from '../../services/notify';
import { memberOnly, staffOnly } from './access';
import { aiEnabled } from '../../services/exams/ai-config';
import { enqueueHomeworkReview } from '../../services/exams/ai-worker';

export const assignmentsRouter = Router({ mergeParams: true });

const submissionSelect = {
  id: true,
  submittedAt: true,
  aiStatus: true,
  aiResult: true,
  grade: true,
  feedback: true,
  file: { select: { id: true, originalName: true, size: true } },
} as const;

async function findAssignment(id: string, groupId: string) {
  const a = await prisma.assignment.findFirst({ where: { id, groupId } });
  if (!a) throw notFound();
  return a;
}

assignmentsRouter.get('/', async (req, res) => {
  const member = req.groupAccess === 'member';
  res.json(
    await prisma.assignment.findMany({
      where: { groupId: param(req, 'gid') },
      include: {
        _count: { select: { submissions: true } },
        // AI maslahati ustoz uchun — o'quvchiga yuborilmaydi
        ...(member && { submissions: { where: { studentId: req.auth!.userId }, select: { ...submissionSelect, aiStatus: false, aiResult: false } } }),
      },
      orderBy: [{ dueAt: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
    }),
  );
});

assignmentsRouter.post('/', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const d = assignmentCreateSchema.parse(req.body);
  const a = await prisma.$transaction(async (tx) => {
    const created = await tx.assignment.create({ data: { ...d, groupId, dueAt: d.dueAt ? new Date(d.dueAt) : null } });
    await audit(tx, req.auth!.userId, 'assignment.create', 'Assignment', created.id, { groupId });
    return created;
  });
  const g = await prisma.group.findUnique({ where: { id: groupId }, select: { name: true } });
  notifyGroupStudents(groupId, {
    kind: 'LESSON',
    title: uz.notify.newAssignmentTitle(g?.name ?? ''),
    body: a.dueAt ? uz.notify.dueSoonBody(a.title, formatDateTimeTashkent(a.dueAt)) : a.title,
    data: { screen: 'group', id: groupId },
  });
  res.status(201).json(a);
});

assignmentsRouter.patch('/:id', staffOnly, async (req, res) => {
  const d = assignmentUpdateSchema.parse(req.body);
  await findAssignment(param(req, 'id'), param(req, 'gid'));
  const a = await prisma.$transaction(async (tx) => {
    const updated = await tx.assignment.update({ where: { id: param(req, 'id') }, data: { ...d, dueAt: dateOrNull(d.dueAt) } });
    await audit(tx, req.auth!.userId, 'assignment.update', 'Assignment', updated.id, { fields: Object.keys(d) });
    return updated;
  });
  res.json(a);
});

assignmentsRouter.delete('/:id', staffOnly, async (req, res) => {
  await findAssignment(param(req, 'id'), param(req, 'gid'));
  await prisma.$transaction(async (tx) => {
    await tx.assignment.delete({ where: { id: param(req, 'id') } });
    await audit(tx, req.auth!.userId, 'assignment.delete', 'Assignment', param(req, 'id'));
  });
  sweepLater();
  res.status(204).end();
});

/** Ustoz: guruhdagi har bir o'quvchi va uning topshirig'i (yoki null). */
assignmentsRouter.get('/:id/submissions', staffOnly, async (req, res) => {
  const a = await findAssignment(param(req, 'id'), param(req, 'gid'));
  const [members, submissions] = await Promise.all([
    prisma.groupStudent.findMany({
      where: { groupId: a.groupId, leftAt: null },
      select: { student: { select: personSelect } },
      orderBy: { student: { lastName: 'asc' } },
    }),
    prisma.submission.findMany({ where: { assignmentId: a.id }, select: { ...submissionSelect, studentId: true } }),
  ]);
  const byStudent = new Map(submissions.map(({ studentId, ...s }) => [studentId, s]));
  res.json(members.map((m) => ({ student: m.student, submission: byStudent.get(m.student.id) ?? null })));
});

/** O'quvchi: zip topshirish yoki qayta topshirish (baholanmaguncha). */
assignmentsRouter.post('/:id/submission', memberOnly, async (req, res) => {
  const a = await findAssignment(param(req, 'id'), param(req, 'gid'));
  const studentId = req.auth!.userId;
  const existing = await prisma.submission.findUnique({ where: { assignmentId_studentId: { assignmentId: a.id, studentId } } });
  if (existing && existing.grade !== null) throw new HttpError(409, uz.errors.alreadyGraded);

  const file = await receiveFile(req, res, a.maxSizeMb * MB);
  if (!file.originalname.toLowerCase().endsWith('.zip')) {
    await rm(file.path, { force: true });
    throw new HttpError(400, uz.errors.invalidZip);
  }
  await assertKind(file, ['zip'], uz.errors.invalidZip);
  const key = `submissions/${a.id}/${randomUUID()}.zip`;
  try {
    await storage.put(file.path, key);
  } finally {
    await rm(file.path, { force: true });
  }

  const submission = await prisma.$transaction(async (tx) => {
    const stored = await tx.storedFile.create({
      data: { key, originalName: file.originalname, mime: MIME.zip, size: file.size, uploadedById: studentId },
    });
    return tx.submission.upsert({
      where: { assignmentId_studentId: { assignmentId: a.id, studentId } },
      create: { assignmentId: a.id, studentId, fileId: stored.id },
      update: { fileId: stored.id, submittedAt: new Date() },
      select: submissionSelect,
    });
  });
  sweepLater(); // eski fayl
  if (a.aiHelp && aiEnabled()) await enqueueHomeworkReview(submission.id).catch((e) => console.error('[homework ai]', e));
  res.status(201).json(submission);
});

async function findSubmission(req: Request) {
  const s = await prisma.submission.findFirst({
    where: {
      id: param(req, 'sid'),
      assignment: { id: param(req, 'id'), groupId: param(req, 'gid') },
      ...(req.groupAccess === 'member' && { studentId: req.auth!.userId }),
    },
  });
  if (!s) throw notFound();
  return s;
}

/** Yuklab olish havolasi: ustoz istalgan, o'quvchi faqat o'zinikini; 5 daqiqa. */
assignmentsRouter.get('/:id/submissions/:sid/file-url', async (req, res) => {
  const s = await findSubmission(req);
  res.json({ path: `/media/${signMedia({ fid: s.fileId, uid: req.auth!.userId, dl: true }, 300)}` });
});

assignmentsRouter.patch('/:id/submissions/:sid', staffOnly, async (req, res) => {
  const d = gradeSchema.parse(req.body);
  const s = await findSubmission(req);
  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.submission.update({
      where: { id: s.id },
      data: { grade: d.grade, feedback: d.feedback, gradedAt: d.grade === undefined ? undefined : d.grade === null ? null : new Date() },
      select: submissionSelect,
    });
    await audit(tx, req.auth!.userId, 'submission.grade', 'Submission', s.id, { grade: d.grade });
    return u;
  });
  res.json(updated);
});
