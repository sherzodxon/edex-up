import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { Router, type Request } from 'express';
import { Prisma, prisma } from '@edex/db';
import {
  assignmentCreateSchema,
  assignmentUpdateSchema,
  dateOf,
  formatDateTimeTashkent,
  gradeSchema,
  nextLessonStart,
  MAX_SUBMISSION_IMAGES,
  submissionPartsSchema,
  submissionsClosed,
  uz,
  type SubmissionFormat,
  type TaskAiResult,
} from '@edex/shared';
import { audit } from '../../lib/audit';
import { dateOrNull, HttpError, notFound, param } from '../../lib/http';
import { personSelect, movesSelect } from '../../lib/selects';
import { signMedia } from '../../lib/tokens';
import { assertKind, MB, MIME, receiveFile } from '../../lib/upload';
import { storage, sweepLater } from '../../services/storage';
import { notifyGroupStudents } from '../../services/notify';
import { memberOnly, staffOnly } from './access';
import { AI_MODELS, aiEnabled } from '../../services/exams/ai-config';
import { enqueueHomeworkReview } from '../../services/exams/ai-worker';
import { readZip, ZipError, type ZipContents } from '../../services/exams/zip';
import { validateFiles } from '../../services/tasks/validate';
import { nextLessonDate, reencodeImage, storeBuffer } from '../../services/tasks/files';
import { parseGithubUrl, snapshotRepo } from '../../services/tasks/github';
import { aiQuota, quotaError, refundAi, reserveAi } from '../../services/ai-quota';
import { applyScoreCoin } from '../../services/score-coins';
import { hideScores } from '../../services/tasks/ai-task';
import { fingerprint, similarity } from '../../services/tasks/similarity';

export const assignmentsRouter = Router({ mergeParams: true });

const submissionSelect = {
  id: true,
  submittedAt: true,
  aiStatus: true,
  aiResult: true,
  grade: true,
  feedback: true,
  githubUrl: true,
  githubSha: true,
  url: true,
  text: true,
  attempts: true,
  late: true,
  validation: true,
  flagOk: true,
  file: { select: { id: true, originalName: true, size: true } },
  images: { select: { id: true, fileId: true }, orderBy: { position: 'asc' as const } },
} as const;

type SubmissionDb = Prisma.SubmissionGetPayload<{ select: typeof submissionSelect }>;
/** Rasmlar — ko'ruvchi uchun qisqa muddatli media havola */
/** `staff` — ustoz AI ballari va foiz taklifini ham ko'radi; o'quvchida faqat izohlar */
const toSubmission = ({ images, aiResult, ...s }: SubmissionDb, uid: string, staff = false) => ({
  ...s,
  aiResult: staff || !aiResult ? aiResult : hideScores(aiResult as TaskAiResult),
  images: images.map((i) => ({ id: i.id, path: `/media/${signMedia({ fid: i.fileId, uid }, 6 * 3600)}` })),
});

/** Mezonlar to'liq almashtiriladi (AI usuli) */
async function saveCriteria(assignmentId: string, criteria: { name: string; description?: string | null; maxPoints: number }[] | undefined) {
  if (!criteria) return;
  await prisma.$transaction([
    prisma.assignmentCriterion.deleteMany({ where: { assignmentId } }),
    prisma.assignmentCriterion.createMany({ data: criteria.map((c, i) => ({ assignmentId, position: i, name: c.name, description: c.description || null, maxPoints: c.maxPoints })) }),
  ]);
}

/** O'quvchining topshirig'i: baholangan bo'lsa o'zgarmaydi; yuborish soni chegarasi (`counts` — zip/GitHub/havola/matn). */
async function openSubmission(a: { id: string; maxAttempts: number; checkMode: string; acceptLate: boolean; dueAt: Date | null }, studentId: string, counts: boolean) {
  if (a.checkMode === 'IN_CLASS') throw new HttpError(400, uz.task.formatNotAllowed);
  const existing = await prisma.submission.findUnique({ where: { assignmentId_studentId: { assignmentId: a.id, studentId } } });
  if (existing && existing.grade !== null) throw new HttpError(409, uz.task.graded);
  if (submissionsClosed(a)) throw new HttpError(409, uz.task.closedStudent);
  if (existing && counts && existing.attempts >= a.maxAttempts) throw new HttpError(409, uz.task.noAttempts);
  return existing;
}

const allow = (a: { formats: string[] }, f: SubmissionFormat) => {
  if (!a.formats.includes(f)) throw new HttpError(400, uz.task.formatNotAllowed);
};

/** Javob kelmagan (navbatdagi yoki qayta uriniladigan) oldingi ish almashtiriladi — ikkinchi so'rov yechilmaydi. */
async function queueReview(submissionId: string, studentId: string) {
  const waiting = await prisma.aiReviewJob.count({ where: { targetId: submissionId, kind: 'HOMEWORK', status: 'PENDING' } });
  if (!waiting && !(await reserveAi(studentId, 'HOMEWORK', submissionId))) return;
  await enqueueHomeworkReview(submissionId, AI_MODELS.task).catch(async (e) => {
    if (!waiting) await refundAi('HOMEWORK', submissionId);
    throw e;
  });
}

/** Topshiriq yozildi: urinish, kechikish; AI rejimida zip bo'lsa — AI navbati. */
async function saveSubmission(
  a: { id: string; dueAt: Date | null; checkMode: string },
  studentId: string,
  existing: { id: string } | null,
  data: Prisma.SubmissionUncheckedUpdateInput,
  counts: boolean,
) {
  const late = !!a.dueAt && Date.now() > a.dueAt.getTime();
  const fresh = { aiStatus: 'NONE' as const, aiResult: Prisma.DbNull };
  const s = existing
    ? await prisma.submission.update({
        where: { id: existing.id },
        data: { ...data, ...(counts && { attempts: { increment: 1 }, submittedAt: new Date(), late, ...fresh }) },
        select: submissionSelect,
      })
    : await prisma.submission.create({
        data: { ...(data as Prisma.SubmissionUncheckedCreateInput), assignmentId: a.id, studentId, late },
        select: submissionSelect,
      });
  sweepLater(); // almashtirilgan fayl/rasm
  // AI usuli: har yuborishda (zip, GitHub, havola, matn) yoki «AI tekshiruviga yuborish» bilan
  // haftalik limit tugagan bo'lsa ish qabul qilinadi, AI'siz (ustoz tekshiradi)
  if (counts && a.checkMode === 'AI' && aiEnabled())
    await queueReview(s.id, studentId).catch((e) => console.error('[task ai]', e));
  return toSubmission(s, studentId);
}

/** IN_CLASS: Mentor'dagi uyga vazifa (baho shu yerda qo'yiladi) — sana bo'lmasa keyingi dars. */
async function syncHomework(a: { id: string; groupId: string; title: string; description: string | null; checkMode: string; checkDate: Date | null }, actorId: string) {
  if (a.checkMode !== 'IN_CLASS' || !a.checkDate) return;
  await prisma.homework.upsert({
    where: { assignmentId: a.id },
    create: { assignmentId: a.id, groupId: a.groupId, date: a.checkDate, title: a.title, description: a.description, createdById: actorId },
    update: { date: a.checkDate, title: a.title, description: a.description },
  });
}

/** Flag xeshi: vazifa id bilan tuzlangan; katta-kichik harf va chetdagi bo'sh joy farq qilmaydi */
const flagHash = (assignmentId: string, flag: string) => createHash('sha256').update(`${assignmentId}:${flag.trim().toLowerCase()}`).digest('hex');
const flagMatches = (assignmentId: string, flag: string, hash: string) => timingSafeEqual(Buffer.from(flagHash(assignmentId, flag)), Buffer.from(hash));
/** Klientga: flag xeshi chiqmaydi, faqat bor-yo'qligi */
const pub = <T extends { flagHash: string | null }>({ flagHash: h, ...a }: T) => ({ ...a, hasFlag: !!h });

async function findAssignment(id: string, groupId: string) {
  const a = await prisma.assignment.findFirst({ where: { id, groupId } });
  if (!a) throw notFound();
  return a;
}

assignmentsRouter.get('/', async (req, res) => {
  const member = req.groupAccess === 'member';
  const uid = req.auth!.userId;
  const rows = await prisma.assignment.findMany({
    where: { groupId: param(req, 'gid') },
    include: {
      _count: { select: { submissions: true } },
      homework: { select: { id: true } },
      attachments: { select: { id: true, url: true, title: true, fileId: true }, orderBy: { position: 'asc' } },
      criteria: { select: { id: true, name: true, description: true, maxPoints: true }, orderBy: { position: 'asc' } },
    },
    orderBy: { createdAt: 'desc' },
  }).then((list) => list.map(({ attachments, ...a }) => ({ ...pub(a), attachments: attachments.map((x) => toAttachment(x, uid)) })));
  if (!member) {
    const waiting = await prisma.submission.groupBy({ by: ['assignmentId'], where: { grade: null, assignment: { groupId: param(req, 'gid') } }, _count: { _all: true } });
    const by = new Map(waiting.map((w) => [w.assignmentId, w._count._all]));
    return void res.json(rows.map((r) => ({ ...r, toGrade: by.get(r.id) ?? 0 })));
  }
  // o'quvchi — o'z topshirig'i (AI izohi ham: unda ball yo'q, darhol tuzatib qayta yuborishi uchun)
  const mine = await prisma.submission.findMany({
    where: { studentId: uid, assignmentId: { in: rows.map((r) => r.id) } },
    select: { ...submissionSelect, assignmentId: true },
  });
  const by = new Map(mine.map(({ assignmentId, ...x }) => [assignmentId, toSubmission(x, uid)]));
  res.json(rows.map((r) => ({ ...r, submissions: by.has(r.id) ? [by.get(r.id)] : [] })));
});

/** Ustoz materiali: rasm — ko'ruvchi uchun media havola */
const toAttachment = ({ fileId, ...x }: { id: string; url: string | null; title: string | null; fileId: string | null }, uid: string) => ({
  ...x,
  imagePath: fileId ? `/media/${signMedia({ fid: fileId, uid }, 6 * 3600)}` : null,
});

/** Havolalar to'liq almashtiriladi (rasmlar o'zgarmaydi). */
async function saveLinks(assignmentId: string, links: { url: string; title?: string | null }[] | undefined) {
  if (!links) return;
  await prisma.$transaction([
    prisma.assignmentAttachment.deleteMany({ where: { assignmentId, fileId: null } }),
    prisma.assignmentAttachment.createMany({ data: links.map((l, i) => ({ assignmentId, url: l.url, title: l.title || null, position: i })) }),
  ]);
}

/** Keyingi dars boshlanishi — formada muddatni «darsdan N soat oldin» qilib qo'yish uchun. */
assignmentsRouter.get('/next-lesson', staffOnly, async (req, res) => {
  const now = new Date();
  const g = await prisma.group.findUniqueOrThrow({
    where: { id: param(req, 'gid') },
    select: { endDate: true, slots: { select: { weekday: true, startTime: true, moves: movesSelect } } },
  });
  const holidays = await prisma.holiday.findMany({ where: { date: { gte: new Date(now.getTime() - 24 * 3600_000) } }, select: { date: true } });
  res.json({ startsAt: nextLessonStart(g.slots, now, new Set(holidays.map((h) => dateOf(h.date))), g.endDate ? dateOf(g.endDate) : null) });
});

/** Vazifa maydonlari: IN_CLASS — formatsiz, sana bo'lmasa keyingi dars; aiHelp eski maydon bilan mos. */
async function assignmentData(groupId: string, d: { checkMode?: string; formats?: string[]; checkDate?: string | null; dueAt?: string | null }) {
  const inClass = d.checkMode === 'IN_CLASS';
  const checkDate = inClass ? (d.checkDate ?? (await nextLessonDate(groupId))) : null;
  return {
    ...(d.checkMode && { aiHelp: d.checkMode === 'AI', ...(inClass && { formats: [] }) }),
    ...(d.checkMode && { checkDate: checkDate ? new Date(checkDate) : null }),
    ...(d.dueAt !== undefined && { dueAt: dateOrNull(d.dueAt) }),
  };
}

assignmentsRouter.post('/', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const { links, criteria, flag, ...d } = assignmentCreateSchema.parse(req.body);
  if (d.formats?.includes('FLAG') && !flag) throw new HttpError(400, uz.task.flagNeeded);
  const extra = await assignmentData(groupId, d);
  const a = await prisma.$transaction(async (tx) => {
    const id = randomUUID();
    const created = await tx.assignment.create({ data: { ...d, ...extra, id, groupId, flagHash: flag ? flagHash(id, flag) : null } });
    await audit(tx, req.auth!.userId, 'assignment.create', 'Assignment', created.id, { groupId, checkMode: d.checkMode, formats: d.formats });
    return created;
  });
  await syncHomework(a, req.auth!.userId);
  await saveLinks(a.id, links);
  await saveCriteria(a.id, criteria);
  const g = await prisma.group.findUnique({ where: { id: groupId }, select: { name: true } });
  notifyGroupStudents(groupId, {
    kind: 'LESSON',
    title: uz.notify.newAssignmentTitle(g?.name ?? ''),
    body: a.dueAt ? uz.notify.dueSoonBody(a.title, formatDateTimeTashkent(a.dueAt)) : a.title,
    data: { screen: 'group', id: groupId },
  });
  res.status(201).json(pub(a));
});

assignmentsRouter.patch('/:id', staffOnly, async (req, res) => {
  const { links, criteria, flag, ...d } = assignmentUpdateSchema.parse(req.body);
  const current = await findAssignment(param(req, 'id'), param(req, 'gid'));
  if ((d.formats ?? current.formats).includes('FLAG') && !flag && !current.flagHash) throw new HttpError(400, uz.task.flagNeeded);
  // usul topshiriq yoki baho bor bo'lsa almashtirilmaydi (natijalar yo'qolmasin)
  if (d.checkMode && d.checkMode !== current.checkMode) {
    const [subs, results] = await Promise.all([
      prisma.submission.count({ where: { assignmentId: current.id } }),
      prisma.homeworkResult.count({ where: { homework: { assignmentId: current.id } } }),
    ]);
    if (subs || results) throw new HttpError(409, uz.task.modeLocked);
  }
  const mode = d.checkMode ?? current.checkMode;
  const extra = await assignmentData(current.groupId, { ...d, checkMode: mode, checkDate: d.checkDate === undefined ? (current.checkDate ? dateOf(current.checkDate) : null) : d.checkDate });
  const a = await prisma.$transaction(async (tx) => {
    const updated = await tx.assignment.update({ where: { id: current.id }, data: { ...d, ...extra, ...(flag && { flagHash: flagHash(current.id, flag) }) } });
    if (mode !== 'IN_CLASS') await tx.homework.deleteMany({ where: { assignmentId: current.id } });
    await audit(tx, req.auth!.userId, 'assignment.update', 'Assignment', updated.id, { fields: Object.keys(d) });
    return updated;
  });
  await syncHomework(a, req.auth!.userId);
  await saveLinks(a.id, links);
  await saveCriteria(a.id, criteria);
  res.json(pub(a));
});

assignmentsRouter.delete('/:id', staffOnly, async (req, res) => {
  await findAssignment(param(req, 'id'), param(req, 'gid'));
  await prisma.$transaction(async (tx) => {
    // vazifa bahosi uchun berilgan coin ham bekor bo'ladi
    const assignmentId = param(req, 'id');
    const paid = [
      ...(await tx.submission.findMany({ where: { assignmentId, coinTxId: { not: null } }, select: { coinTxId: true } })),
      ...(await tx.homeworkResult.findMany({ where: { homework: { assignmentId }, coinTxId: { not: null } }, select: { coinTxId: true } })),
    ];
    if (paid.length)
      await tx.coinTransaction.updateMany({
        where: { id: { in: paid.map((s) => s.coinTxId!) }, voidedAt: null },
        data: { voidedAt: new Date(), voidReason: uz.coins.scoreChanged },
      });
    await tx.assignment.delete({ where: { id: param(req, 'id') } });
    await audit(tx, req.auth!.userId, 'assignment.delete', 'Assignment', param(req, 'id'));
  });
  sweepLater();
  res.status(204).end();
});

/** Ustoz: vazifaga maket/skrinshot rasmi (qayta kodlanadi, ≤10 ta). */
assignmentsRouter.post('/:id/attachments/images', staffOnly, async (req, res) => {
  const a = await findAssignment(param(req, 'id'), param(req, 'gid'));
  const count = await prisma.assignmentAttachment.count({ where: { assignmentId: a.id, fileId: { not: null } } });
  if (count >= MAX_SUBMISSION_IMAGES) throw new HttpError(400, uz.task.tooManyImages(MAX_SUBMISSION_IMAGES));
  const file = await receiveFile(req, res, 10 * MB);
  let jpeg: Buffer;
  try {
    await assertKind(file, ['jpg', 'png'], uz.face.invalidPhoto);
    jpeg = await reencodeImage(file.path);
  } catch (e) {
    throw e instanceof HttpError ? e : new HttpError(400, uz.face.invalidPhoto);
  } finally {
    await rm(file.path, { force: true });
  }
  const stored = await storeBuffer(jpeg, `assignments/${a.id}/${randomUUID()}.jpg`, file.originalname, 'image/jpeg', req.auth!.userId);
  const x = await prisma.assignmentAttachment.create({
    data: { assignmentId: a.id, fileId: stored.id, title: file.originalname, position: 100 + count },
    select: { id: true, url: true, title: true, fileId: true },
  });
  res.status(201).json(toAttachment(x, req.auth!.userId));
});

assignmentsRouter.delete('/:id/attachments/:aid', staffOnly, async (req, res) => {
  const a = await findAssignment(param(req, 'id'), param(req, 'gid'));
  await prisma.assignmentAttachment.deleteMany({ where: { id: param(req, 'aid'), assignmentId: a.id } });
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
      orderBy: [{ student: { firstName: 'asc' } }, { student: { lastName: 'asc' } }],
    }),
    prisma.submission.findMany({ where: { assignmentId: a.id }, select: { ...submissionSelect, studentId: true } }),
  ]);
  const byStudent = new Map(submissions.map(({ studentId, ...s }) => [studentId, toSubmission(s, req.auth!.userId, true)]));
  res.json(members.map((m) => ({ student: m.student, submission: byStudent.get(m.student.id) ?? null })));
});

/** Ustoz: o'xshash topshiriqlar juftlari (izlar bo'yicha, ≥50%), eng o'xshashi birinchi. */
assignmentsRouter.get('/:id/similarity', staffOnly, async (req, res) => {
  const a = await findAssignment(param(req, 'id'), param(req, 'gid'));
  const subs = await prisma.submission.findMany({
    where: { assignmentId: a.id, NOT: { fingerprint: { isEmpty: true } } },
    select: { fingerprint: true, student: { select: personSelect } },
  });
  const pairs = [];
  for (let i = 0; i < subs.length; i++)
    for (let j = i + 1; j < subs.length; j++) {
      const percent = Math.round(similarity(subs[i].fingerprint, subs[j].fingerprint) * 100);
      if (percent >= 50) pairs.push({ a: subs[i].student, b: subs[j].student, percent });
    }
  res.json(pairs.sort((x, y) => y.percent - x.percent));
});

/** Kod validatori (kod ishga tushirilmaydi) — natija topshiriqda saqlanadi */
const check = (a: { requiredFiles: string[] }, c: ZipContents) => validateFiles(c.allFiles, c.allNames, { requiredFiles: a.requiredFiles }) as unknown as Prisma.InputJsonValue;

/** Ko'chirmachilik izi (qisqa ishda bo'sh) */
const print = (texts: string[]) => fingerprint(texts) ?? [];

/** O'quvchi: zip topshirish (eski yo'l — ilovalar ham shuni ishlatadi). */
assignmentsRouter.post('/:id/submission', memberOnly, async (req, res) => {
  const a = await findAssignment(param(req, 'id'), param(req, 'gid'));
  allow(a, 'ZIP');
  const studentId = req.auth!.userId;
  const existing = await openSubmission(a, studentId, true);

  const file = await receiveFile(req, res, a.maxSizeMb * MB);
  if (!file.originalname.toLowerCase().endsWith('.zip')) {
    await rm(file.path, { force: true });
    throw new HttpError(400, uz.errors.invalidZip);
  }
  await assertKind(file, ['zip'], uz.errors.invalidZip);
  let contents: ZipContents;
  try {
    contents = await readZip(await storage.readTmp(file.path));
  } catch (e) {
    await rm(file.path, { force: true });
    if (e instanceof ZipError) throw new HttpError(400, e.code === 'UNSAFE_PATH' ? uz.exam.errZipUnsafe : uz.exam.errBadZip);
    throw e;
  }
  const key = `submissions/${a.id}/${randomUUID()}.zip`;
  try {
    await storage.put(file.path, key);
  } finally {
    await rm(file.path, { force: true });
  }
  const stored = await prisma.storedFile.create({ data: { key, originalName: file.originalname, mime: MIME.zip, size: file.size, uploadedById: studentId } });
  // zip yuklansa GitHub nusxasi o'rnini egallaydi
  res.status(201).json(await saveSubmission(a, studentId, existing, { fileId: stored.id, githubUrl: null, githubSha: null, validation: check(a, contents), fingerprint: print(contents.allFiles.map((f) => f.content)) }, true));
});

/** O'quvchi: havola / GitHub (commit nusxasi) / matn. Faqat vazifa qabul qiladigan formatlar. */
assignmentsRouter.put('/:id/submission', memberOnly, async (req, res) => {
  const a = await findAssignment(param(req, 'id'), param(req, 'gid'));
  const d = submissionPartsSchema.parse(req.body);
  if (d.url !== undefined) allow(a, 'LINK');
  if (d.text !== undefined) allow(a, 'TEXT');
  if (d.githubUrl !== undefined) allow(a, 'GITHUB');
  if (d.flag !== undefined) allow(a, 'FLAG');
  const studentId = req.auth!.userId;
  const existing = await openSubmission(a, studentId, true);
  const data: Prisma.SubmissionUncheckedUpdateInput = {
    ...(d.url !== undefined && { url: d.url || null }),
    ...(d.text !== undefined && { text: d.text || null }),
    // flagning o'zi saqlanmaydi; har urinish hisoblanadi (tanlab topishga chegara)
    ...(d.flag !== undefined && { flagOk: !!a.flagHash && flagMatches(a.id, d.flag, a.flagHash) }),
  };
  const texts: string[] = d.text ? [d.text] : [];
  if (d.githubUrl) {
    const snap = await snapshotRepo(d.githubUrl, Math.max(a.maxSizeMb, 20) * MB);
    const repo = parseGithubUrl(d.githubUrl)!;
    const stored = await storeBuffer(snap.zip, `submissions/${a.id}/${randomUUID()}.zip`, `${repo.repo}-${snap.sha.slice(0, 7)}.zip`, MIME.zip, studentId);
    Object.assign(data, { githubUrl: d.githubUrl, githubSha: snap.sha, fileId: stored.id, validation: check(a, snap.contents) });
    texts.push(...snap.contents.allFiles.map((f) => f.content));
  } else if (d.githubUrl === null) Object.assign(data, { githubUrl: null, githubSha: null });
  if (texts.length) data.fingerprint = print(texts);
  res.json(await saveSubmission(a, studentId, existing, data, true));
});

/** O'quvchi: rasm qo'shish (bittadan; qayta kodlanadi). Urinish hisoblanmaydi. */
assignmentsRouter.post('/:id/submission/images', memberOnly, async (req, res) => {
  const a = await findAssignment(param(req, 'id'), param(req, 'gid'));
  allow(a, 'IMAGE');
  const studentId = req.auth!.userId;
  const existing = await openSubmission(a, studentId, false);
  if (existing && (await prisma.submissionImage.count({ where: { submissionId: existing.id } })) >= MAX_SUBMISSION_IMAGES)
    throw new HttpError(400, uz.task.tooManyImages(MAX_SUBMISSION_IMAGES));
  const file = await receiveFile(req, res, 10 * MB);
  let jpeg: Buffer;
  try {
    await assertKind(file, ['jpg', 'png'], uz.face.invalidPhoto);
    jpeg = await reencodeImage(file.path);
  } catch (e) {
    throw e instanceof HttpError ? e : new HttpError(400, uz.face.invalidPhoto);
  } finally {
    await rm(file.path, { force: true });
  }
  const stored = await storeBuffer(jpeg, `submissions/${a.id}/img-${randomUUID()}.jpg`, file.originalname, 'image/jpeg', studentId);
  const sub = existing ?? (await prisma.submission.create({ data: { assignmentId: a.id, studentId, late: !!a.dueAt && Date.now() > a.dueAt.getTime() } }));
  const count = await prisma.submissionImage.count({ where: { submissionId: sub.id } });
  await prisma.submissionImage.create({ data: { submissionId: sub.id, fileId: stored.id, position: count } });
  res.status(201).json(await saveSubmission(a, studentId, sub, {}, false));
});

assignmentsRouter.delete('/:id/submission/images/:imgId', memberOnly, async (req, res) => {
  const a = await findAssignment(param(req, 'id'), param(req, 'gid'));
  const studentId = req.auth!.userId;
  const existing = await openSubmission(a, studentId, false);
  if (!existing) throw notFound();
  await prisma.submissionImage.deleteMany({ where: { id: param(req, 'imgId'), submissionId: existing.id } });
  res.json(await saveSubmission(a, studentId, existing, {}, false));
});

/** O'quvchi: mavjud ishni AI tekshiruviga yuborish (masalan faqat rasmlar). Urinish hisoblanadi. */
assignmentsRouter.post('/:id/submission/check', memberOnly, async (req, res) => {
  const a = await findAssignment(param(req, 'id'), param(req, 'gid'));
  if (a.checkMode !== 'AI') throw new HttpError(400, uz.task.formatNotAllowed);
  const studentId = req.auth!.userId;
  const existing = await openSubmission(a, studentId, true);
  if (!existing) throw new HttpError(400, uz.task.noSubmissionYet);
  // urinish behuda ketmasin
  const quota = await aiQuota(studentId);
  if (quota.limit !== null && quota.used >= quota.limit) throw quotaError();
  res.json(await saveSubmission(a, studentId, existing, {}, true));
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
  if (!s.fileId) throw notFound();
  res.json({ path: `/media/${signMedia({ fid: s.fileId, uid: req.auth!.userId, dl: true }, 300)}` });
});

assignmentsRouter.patch('/:id/submissions/:sid', staffOnly, async (req, res) => {
  const d = gradeSchema.parse(req.body);
  const s = await findSubmission(req);
  const { title } = await findAssignment(param(req, 'id'), param(req, 'gid'));
  const updated = await prisma.$transaction(async (tx) => {
    const coinTxId =
      d.grade === undefined || d.grade === s.grade
        ? undefined
        : await applyScoreCoin(tx, {
            kind: 'HOMEWORK_RESULT',
            value: d.grade,
            prevTxId: s.coinTxId,
            studentId: s.studentId,
            groupId: param(req, 'gid'),
            actorId: req.auth!.userId,
            reason: `${title} (${d.grade}%)`,
          });
    const u = await tx.submission.update({
      where: { id: s.id },
      data: { coinTxId, grade: d.grade, feedback: d.feedback, gradedAt: d.grade === undefined ? undefined : d.grade === null ? null : new Date() },
      select: submissionSelect,
    });
    await audit(tx, req.auth!.userId, 'submission.grade', 'Submission', s.id, { grade: d.grade });
    return u;
  });
  res.json(toSubmission(updated, req.auth!.userId, true));
});
