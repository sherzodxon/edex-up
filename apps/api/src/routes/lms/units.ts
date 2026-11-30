import { Router } from 'express';
import { prisma } from '@edex/db';
import {
  attemptSchema,
  questionCreateSchema,
  topicCreateSchema,
  topicUpdateSchema,
  unitCreateSchema,
  unitUpdateSchema,
  uz,
  vocabCreateSchema,
  vocabUpdateSchema,
} from '@edex/shared';
import { audit } from '../../lib/audit';
import { HttpError, notFound, param } from '../../lib/http';
import { personSelect } from '../../lib/selects';
import { scoreTest } from '../../services/test-scoring';
import { memberOnly, nextPosition, staffOnly } from './access';

/** Til kursi rejasi: guruhning o'z Unit → Mavzu → Lug'at + Test tuzilmasi. */
export const unitsRouter = Router({ mergeParams: true });

const byPosition = [{ position: 'asc' as const }, { id: 'asc' as const }];

async function findUnit(id: string, groupId: string) {
  const u = await prisma.unit.findFirst({ where: { id, groupId } });
  if (!u) throw notFound();
  return u;
}
async function findTopic(id: string, groupId: string) {
  const t = await prisma.topic.findFirst({ where: { id, unit: { groupId } } });
  if (!t) throw notFound();
  return t;
}

// ----- Unitlar -----
unitsRouter.get('/units', async (req, res) => {
  res.json(
    await prisma.unit.findMany({
      where: { groupId: param(req, 'gid') },
      orderBy: byPosition,
      include: {
        topics: {
          orderBy: byPosition,
          select: { id: true, title: true, position: true, _count: { select: { vocab: true, questions: true } } },
        },
      },
    }),
  );
});

unitsRouter.post('/units', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const d = unitCreateSchema.parse(req.body);
  const count = await prisma.unit.count({ where: { groupId } });
  const unit = await prisma.$transaction(async (tx) => {
    const u = await tx.unit.create({ data: { ...d, groupId, position: nextPosition(count, d.position) } });
    await audit(tx, req.auth!.userId, 'unit.create', 'Unit', u.id, { groupId });
    return u;
  });
  res.status(201).json(unit);
});

unitsRouter.patch('/units/:uid', staffOnly, async (req, res) => {
  const d = unitUpdateSchema.parse(req.body);
  await findUnit(param(req, 'uid'), param(req, 'gid'));
  res.json(await prisma.unit.update({ where: { id: param(req, 'uid') }, data: d }));
});

unitsRouter.delete('/units/:uid', staffOnly, async (req, res) => {
  await findUnit(param(req, 'uid'), param(req, 'gid'));
  await prisma.$transaction(async (tx) => {
    await tx.unit.delete({ where: { id: param(req, 'uid') } });
    await audit(tx, req.auth!.userId, 'unit.delete', 'Unit', param(req, 'uid'));
  });
  res.status(204).end();
});

// ----- Mavzular -----
unitsRouter.post('/units/:uid/topics', staffOnly, async (req, res) => {
  const unit = await findUnit(param(req, 'uid'), param(req, 'gid'));
  const d = topicCreateSchema.parse(req.body);
  const count = await prisma.topic.count({ where: { unitId: unit.id } });
  const topic = await prisma.$transaction(async (tx) => {
    const t = await tx.topic.create({ data: { ...d, unitId: unit.id, position: nextPosition(count, d.position) } });
    await audit(tx, req.auth!.userId, 'topic.create', 'Topic', t.id, { unitId: unit.id });
    return t;
  });
  res.status(201).json(topic);
});

unitsRouter.patch('/topics/:tid', staffOnly, async (req, res) => {
  const d = topicUpdateSchema.parse(req.body);
  await findTopic(param(req, 'tid'), param(req, 'gid'));
  res.json(await prisma.topic.update({ where: { id: param(req, 'tid') }, data: d }));
});

unitsRouter.delete('/topics/:tid', staffOnly, async (req, res) => {
  await findTopic(param(req, 'tid'), param(req, 'gid'));
  await prisma.$transaction(async (tx) => {
    await tx.topic.delete({ where: { id: param(req, 'tid') } });
    await audit(tx, req.auth!.userId, 'topic.delete', 'Topic', param(req, 'tid'));
  });
  res.status(204).end();
});

/** Mavzu: lug'at, savollar (o'quvchiga to'g'ri javobsiz), urinishlar. */
unitsRouter.get('/topics/:tid', async (req, res) => {
  const topic = await findTopic(param(req, 'tid'), param(req, 'gid'));
  const staff = req.groupAccess === 'staff';
  const [vocab, questions, attempts] = await Promise.all([
    prisma.vocabItem.findMany({ where: { topicId: topic.id }, orderBy: { createdAt: 'asc' } }),
    prisma.question.findMany({
      where: { topicId: topic.id },
      orderBy: { createdAt: 'asc' },
      select: { id: true, text: true, options: true, correctIndex: staff },
    }),
    prisma.testAttempt.findMany({
      where: { topicId: topic.id, ...(!staff && { studentId: req.auth!.userId }) },
      orderBy: { createdAt: 'desc' },
      take: staff ? 100 : 10,
      select: { id: true, score: true, total: true, createdAt: true, ...(staff && { student: { select: personSelect } }) },
    }),
  ]);
  res.json({ ...topic, vocab, questions, attempts });
});

// ----- Lug'at -----
unitsRouter.post('/topics/:tid/vocab', staffOnly, async (req, res) => {
  const topic = await findTopic(param(req, 'tid'), param(req, 'gid'));
  const d = vocabCreateSchema.parse(req.body);
  res.status(201).json(await prisma.vocabItem.create({ data: { ...d, topicId: topic.id } }));
});

async function findVocab(id: string, groupId: string) {
  const v = await prisma.vocabItem.findFirst({ where: { id, topic: { unit: { groupId } } } });
  if (!v) throw notFound();
}

unitsRouter.patch('/vocab/:vid', staffOnly, async (req, res) => {
  const d = vocabUpdateSchema.parse(req.body);
  await findVocab(param(req, 'vid'), param(req, 'gid'));
  res.json(await prisma.vocabItem.update({ where: { id: param(req, 'vid') }, data: d }));
});

unitsRouter.delete('/vocab/:vid', staffOnly, async (req, res) => {
  await findVocab(param(req, 'vid'), param(req, 'gid'));
  await prisma.vocabItem.delete({ where: { id: param(req, 'vid') } });
  res.status(204).end();
});

// ----- Test savollari -----
unitsRouter.post('/topics/:tid/questions', staffOnly, async (req, res) => {
  const topic = await findTopic(param(req, 'tid'), param(req, 'gid'));
  const d = questionCreateSchema.parse(req.body);
  res.status(201).json(await prisma.question.create({ data: { ...d, topicId: topic.id } }));
});

unitsRouter.delete('/questions/:qid', staffOnly, async (req, res) => {
  const q = await prisma.question.findFirst({ where: { id: param(req, 'qid'), topic: { unit: { groupId: param(req, 'gid') } } } });
  if (!q) throw notFound();
  await prisma.question.delete({ where: { id: q.id } });
  res.status(204).end();
});

/** O'quvchi testni topshiradi; baho serverda hisoblanadi. */
unitsRouter.post('/topics/:tid/attempts', memberOnly, async (req, res) => {
  const topic = await findTopic(param(req, 'tid'), param(req, 'gid'));
  const { answers } = attemptSchema.parse(req.body);
  const questions = await prisma.question.findMany({ where: { topicId: topic.id }, select: { id: true, correctIndex: true } });
  if (!questions.length) throw new HttpError(400, uz.lms.noQuestions);
  if (questions.some((q) => answers[q.id] === undefined)) throw new HttpError(400, uz.errors.answerAll);

  const result = scoreTest(questions, answers);
  await prisma.testAttempt.create({
    data: { topicId: topic.id, studentId: req.auth!.userId, score: result.score, total: result.total, answers },
  });
  res.status(201).json(result);
});
