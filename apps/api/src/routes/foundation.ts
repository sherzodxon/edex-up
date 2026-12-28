import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { Router, type Request } from 'express';
import { prisma } from '@edex/db';
import { answerSaveSchema, attemptSubmitSchema, foundationQuestionSchema, foundationWindowSchema, uz } from '@edex/shared';
import { audit } from '../lib/audit';
import { notFound, param } from '../lib/http';
import { signMedia } from '../lib/tokens';
import { assertKind, MB, MIME, receiveFile } from '../lib/upload';
import { requireRole } from '../middleware/auth';
import { memberOnly, need, staffOnly } from './lms/access';
import {
  adminOverview,
  assertCourseStaff,
  bankList,
  editableCourses,
  registerLeave,
  removeExam,
  reopenAttempt,
  saveAnswers,
  setWindow,
  staffView,
  startAttempt,
  studentView,
  submitAttempt,
  toQuestionData,
  type ExamKey,
} from '../services/foundation';
import { storage } from '../services/storage';

/** /foundation — savollar banki (admin + kurs ustozlari) va admin ko'rinishi. */
export const foundationRouter = Router();
const me = (req: Request) => req.auth!;

foundationRouter.get('/admin/overview', requireRole('ADMIN'), async (_req, res) => {
  res.json(await adminOverview());
});

foundationRouter.get('/courses', async (req, res) => {
  res.json(await editableCourses(me(req)));
});

foundationRouter.get('/courses/:cid/questions', async (req, res) => {
  await assertCourseStaff(param(req, 'cid'), me(req));
  res.json(await bankList(param(req, 'cid'), me(req).userId));
});

foundationRouter.post('/courses/:cid/questions', async (req, res) => {
  const courseId = param(req, 'cid');
  await assertCourseStaff(courseId, me(req));
  const d = foundationQuestionSchema.parse(req.body);
  const q = await prisma.foundationQuestion.create({ data: { courseId, section: d.section, ...toQuestionData(d), createdById: me(req).userId } });
  res.status(201).json(q);
});

foundationRouter.post('/courses/:cid/question-image', async (req, res) => {
  await assertCourseStaff(param(req, 'cid'), me(req));
  const file = await receiveFile(req, res, 5 * MB);
  const kind = await assertKind(file, ['jpg', 'png'], uz.face.invalidPhoto);
  const key = `foundation-images/${randomUUID()}.${kind}`;
  try {
    await storage.put(file.path, key);
  } finally {
    await rm(file.path, { force: true });
  }
  const f = await prisma.storedFile.create({ data: { key, originalName: file.originalname, mime: MIME[kind], size: file.size, uploadedById: me(req).userId } });
  res.status(201).json({ fileId: f.id, path: `/media/${signMedia({ fid: f.id, uid: me(req).userId }, 6 * 3600)}` });
});

async function ownQuestion(req: Request) {
  const q = await prisma.foundationQuestion.findUnique({ where: { id: param(req, 'id') } });
  if (!q) throw notFound();
  await assertCourseStaff(q.courseId, me(req));
  return q;
}

/** Savol o'zgarsa boshlangan urinishlarga ta'sir qilmaydi — ularda snapshot */
foundationRouter.put('/questions/:id', async (req, res) => {
  const q = await ownQuestion(req);
  const d = foundationQuestionSchema.parse(req.body);
  res.json(await prisma.foundationQuestion.update({ where: { id: q.id }, data: { section: d.section, ...toQuestionData(d) } }));
});

foundationRouter.delete('/questions/:id', async (req, res) => {
  const q = await ownQuestion(req);
  await prisma.foundationQuestion.delete({ where: { id: q.id } });
  res.status(204).end();
});

/** /groups/:gid/foundation (lmsRouter ichida, groupAccess bilan) — guruh testi: staff oynani belgilaydi va natijalarni ko'radi, o'quvchi yechadi. */
export const groupFoundationRouter = Router({ mergeParams: true });
const gid = (req: Request) => param(req, 'gid');

groupFoundationRouter.get('/', need('EXAMS'), async (req, res) => {
  res.json(req.groupAccess === 'staff' ? await staffView(gid(req)) : await studentView({ groupId: gid(req) }, me(req).userId));
});

groupFoundationRouter.put('/', staffOnly, need('EXAMS'), async (req, res) => {
  const d = foundationWindowSchema.parse(req.body);
  const e = await setWindow(gid(req), new Date(d.startsAt), new Date(d.endsAt), me(req).userId);
  await audit(prisma, me(req).userId, 'foundation.window', 'FoundationExam', e.id, { groupId: gid(req), ...d });
  res.json(await staffView(gid(req)));
});

groupFoundationRouter.delete('/', staffOnly, need('EXAMS'), async (req, res) => {
  await removeExam(gid(req));
  await audit(prisma, me(req).userId, 'foundation.remove', 'Group', gid(req), {});
  res.status(204).end();
});

/** Qoidabuzarlik bilan yopilgan testni qayta ochish: ustoz — bir marta, keyingisi admin (`reopenError`). */
groupFoundationRouter.post('/students/:sid/reopen', staffOnly, need('EXAMS'), async (req, res) => {
  await reopenAttempt({ groupId: gid(req) }, param(req, 'sid'), me(req));
  res.json(await staffView(gid(req)));
});

/** Urinish yo'llari — guruh testi va guruhsiz imtihon uchun bitta */
function attemptRoutes(router: Router, keyOf: (req: Request) => ExamKey) {
  const view = (req: Request) => studentView(keyOf(req), me(req).userId);
  router.post('/start', async (req, res) => {
    await startAttempt(keyOf(req), me(req).userId);
    res.json(await view(req));
  });
  router.put('/answers', async (req, res) => {
    await saveAnswers(keyOf(req), me(req).userId, answerSaveSchema.parse(req.body).answers);
    res.status(204).end();
  });
  router.post('/submit', async (req, res) => {
    const d = attemptSubmitSchema.parse(req.body);
    await submitAttempt(keyOf(req), me(req).userId, d.answers, d.reason);
    res.json(await view(req));
  });
  router.post('/leave', async (req, res) => {
    res.json(await registerLeave(keyOf(req), me(req).userId));
  });
}

groupFoundationRouter.use(memberOnly);
attemptRoutes(groupFoundationRouter, (req) => ({ groupId: gid(req) }));

/** /student/foundation — guruhsiz imtihon (lid oynasidan ochiladi) */
export const personalFoundationRouter = Router();
personalFoundationRouter.get('/', async (req, res) => {
  res.json(await studentView({ studentId: me(req).userId }, me(req).userId));
});
attemptRoutes(personalFoundationRouter, (req) => ({ studentId: me(req).userId }));
