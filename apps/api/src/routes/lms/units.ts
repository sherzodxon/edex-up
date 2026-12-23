import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { prisma } from '@edex/db';
import {
  attemptSchema,
  questionCreateSchema,
  reviewVocab,
  topicCreateSchema,
  topicUpdateSchema,
  unitCopySchema,
  unitCreateSchema,
  unitUpdateSchema,
  uz,
  VOCAB_LEARNED_BOX,
  vocabCreateSchema,
  vocabDue,
  vocabImportSchema,
  vocabKey,
  vocabQuestions,
  vocabReviewSchema,
  vocabTestSchema,
  vocabUpdateSchema,
  type UnitSource,
} from '@edex/shared';
import { audit } from '../../lib/audit';
import { HttpError, notFound, param } from '../../lib/http';
import { personSelect } from '../../lib/selects';
import { teacherGroupsWhere } from '../../services/assistants';
import { scoreTest } from '../../services/test-scoring';
import { memberOnly, nextPosition, staffOnly } from './access';

/** Til kursi rejasi: guruhning o'z Unit → Mavzu → Lug'at + Test tuzilmasi. */
export const unitsRouter = Router({ mergeParams: true });

const byPosition = [{ position: 'asc' as const }, { id: 'asc' as const }];

const byCreated = [{ createdAt: 'asc' as const }, { id: 'asc' as const }];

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
  const groupId = param(req, 'gid');
  const [units, later] = await Promise.all([
    prisma.unit.findMany({
      where: { groupId },
      orderBy: byPosition,
      include: {
        topics: {
          orderBy: byPosition,
          select: { id: true, title: true, body: true, position: true, _count: { select: { vocab: true, questions: true } } },
        },
      },
    }),
    // o'quvchiga: muddati hali kelmagan so'zlar — qolgani bugun takrorlanadi
    req.groupAccess === 'member'
      ? prisma.vocabProgress.findMany({
          where: { studentId: req.auth!.userId, dueAt: { gt: new Date() }, vocab: { topic: { unit: { groupId } } } },
          select: { vocab: { select: { topicId: true } } },
        })
      : null,
  ]);
  if (!later) return void res.json(units);
  const waiting = new Map<string, number>();
  for (const { vocab } of later) waiting.set(vocab.topicId, (waiting.get(vocab.topicId) ?? 0) + 1);
  res.json(units.map((u) => ({ ...u, topics: u.topics.map((tp) => ({ ...tp, due: tp._count.vocab - (waiting.get(tp.id) ?? 0) })) })));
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

/** Nusxalash manbalari: o'zi staff bo'lgan, uniti bor boshqa guruhlar. */
unitsRouter.get('/units/sources', staffOnly, async (req, res) => {
  const { role, userId } = req.auth!;
  const groups = await prisma.group.findMany({
    where: { id: { not: param(req, 'gid') }, units: { some: {} }, ...(role !== 'ADMIN' && teacherGroupsWhere(userId)) },
    orderBy: { name: 'asc' },
    select: {
      id: true,
      name: true,
      course: { select: { name: true } },
      units: { orderBy: byPosition, select: { id: true, title: true, _count: { select: { topics: true } } } },
    },
  });
  res.json(
    groups.map((g): UnitSource => ({
      id: g.id,
      name: g.name,
      course: g.course?.name ?? null,
      units: g.units.map((u) => ({ id: u.id, title: u.title, topics: u._count.topics })),
    })),
  );
});

/** Unitlarni boshqa guruhdan nusxalash (mavzu, lug'at, savollar; urinishlarsiz). */
unitsRouter.post('/units/copy', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const { role, userId } = req.auth!;
  const d = unitCopySchema.parse(req.body);
  const units = await prisma.unit.findMany({
    where: { id: { in: d.unitIds }, group: { id: d.fromGroupId, ...(role !== 'ADMIN' && teacherGroupsWhere(userId)) } },
    orderBy: byPosition,
    include: { topics: { orderBy: byPosition, include: { vocab: true, questions: true } } },
  });
  if (units.length !== d.unitIds.length) throw notFound();
  const last = await prisma.unit.aggregate({ where: { groupId }, _max: { position: true } });
  const start = (last._max.position ?? -1) + 1;

  const newUnits = units.map((u, i) => ({ id: randomUUID(), groupId, title: u.title, position: start + i }));
  const topics = units.flatMap((u, i) => u.topics.map((tp) => ({ ...tp, newId: randomUUID(), newUnitId: newUnits[i].id })));
  await prisma.$transaction(async (tx) => {
    await tx.unit.createMany({ data: newUnits });
    await tx.topic.createMany({
      data: topics.map((tp) => ({ id: tp.newId, unitId: tp.newUnitId, title: tp.title, body: tp.body, position: tp.position })),
    });
    // createdAt — ro'yxat tartibi, shuning uchun saqlanadi
    await tx.vocabItem.createMany({
      data: topics.flatMap((tp) =>
        tp.vocab.map((v) => ({ topicId: tp.newId, word: v.word, translation: v.translation, example: v.example, createdAt: v.createdAt })),
      ),
    });
    await tx.question.createMany({
      data: topics.flatMap((tp) =>
        tp.questions.map((q) => ({ topicId: tp.newId, text: q.text, options: q.options, correctIndex: q.correctIndex, createdAt: q.createdAt })),
      ),
    });
    await audit(tx, userId, 'unit.copy', 'Group', groupId, { fromGroupId: d.fromGroupId, units: units.length });
  });
  res.status(201).json({ copied: units.length });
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
  const me = req.auth!.userId;
  const now = new Date();
  const [group, vocab, questions, attempts, progress] = await Promise.all([
    prisma.group.findUniqueOrThrow({
      where: { id: param(req, 'gid') },
      select: {
        course: { select: { language: true } },
        students: { where: { leftAt: null }, select: { student: { select: personSelect } } },
      },
    }),
    prisma.vocabItem.findMany({ where: { topicId: topic.id }, orderBy: byCreated }),
    prisma.question.findMany({
      where: { topicId: topic.id },
      orderBy: byCreated,
      select: { id: true, text: true, options: true, correctIndex: staff },
    }),
    prisma.testAttempt.findMany({
      where: { topicId: topic.id, ...(!staff && { studentId: req.auth!.userId }) },
      orderBy: { createdAt: 'desc' },
      take: staff ? 100 : 10,
      select: { id: true, score: true, total: true, createdAt: true, ...(staff && { student: { select: personSelect } }) },
    }),
    prisma.vocabProgress.findMany({
      where: { vocab: { topicId: topic.id }, ...(!staff && { studentId: me }) },
      select: { studentId: true, vocabId: true, box: true, dueAt: true },
    }),
  ]);
  const base = { ...topic, language: group.course?.language ?? null, questions, attempts };
  if (staff) {
    const learners = group.students
      .map(({ student }) => {
        const mine = progress.filter((p) => p.studentId === student.id);
        return { student, started: mine.length, learned: mine.filter((p) => p.box >= VOCAB_LEARNED_BOX).length };
      })
      .sort((a, b) => b.learned - a.learned || b.started - a.started);
    return void res.json({ ...base, vocab, learners });
  }
  const byWord = new Map(progress.map((p) => [p.vocabId, p]));
  res.json({ ...base, vocab: vocab.map((v) => ({ ...v, box: byWord.get(v.id)?.box ?? 0, due: vocabDue(byWord.get(v.id), now) })) });
});

// ----- Lug'at -----
unitsRouter.post('/topics/:tid/vocab', staffOnly, async (req, res) => {
  const topic = await findTopic(param(req, 'tid'), param(req, 'gid'));
  const d = vocabCreateSchema.parse(req.body);
  res.status(201).json(await prisma.vocabItem.create({ data: { ...d, topicId: topic.id } }));
});

/** createMany bitta vaqt qo'yadi — tartib saqlansin deb har qatorga 1 ms qo'shiladi. */
const inOrder = <T>(rows: T[]) => {
  const now = Date.now();
  return rows.map((r, i) => ({ ...r, createdAt: new Date(now + i) }));
};

/** Ro'yxat bilan qo'shish: mavzuda bor so'zlar o'tkazib yuboriladi. */
unitsRouter.post('/topics/:tid/vocab/bulk', staffOnly, async (req, res) => {
  const topic = await findTopic(param(req, 'tid'), param(req, 'gid'));
  const { items } = vocabImportSchema.parse(req.body);
  const have = await prisma.vocabItem.findMany({ where: { topicId: topic.id }, select: { word: true } });
  const seen = new Set(have.map((v) => vocabKey(v.word)));
  const fresh = items.filter((v) => !seen.has(vocabKey(v.word)) && seen.add(vocabKey(v.word)));
  if (fresh.length) await prisma.vocabItem.createMany({ data: inOrder(fresh.map((v) => ({ ...v, topicId: topic.id }))) });
  res.status(201).json({ added: fresh.length, skipped: items.length - fresh.length });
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

/** O'quvchi kartochkada «Bilaman» / «Bilmayman» dedi. */
unitsRouter.post('/vocab/:vid/review', memberOnly, async (req, res) => {
  const vocabId = param(req, 'vid');
  const { known } = vocabReviewSchema.parse(req.body);
  await findVocab(vocabId, param(req, 'gid'));
  const key = { studentId_vocabId: { studentId: req.auth!.userId, vocabId } };
  const next = reviewVocab(await prisma.vocabProgress.findUnique({ where: key, select: { box: true, dueAt: true } }), known, new Date());
  await prisma.vocabProgress.upsert({ where: key, create: { ...key.studentId_vocabId, ...next }, update: next });
  res.json(next);
});

// ----- Test savollari -----
unitsRouter.post('/topics/:tid/questions', staffOnly, async (req, res) => {
  const topic = await findTopic(param(req, 'tid'), param(req, 'gid'));
  const d = questionCreateSchema.parse(req.body);
  res.status(201).json(await prisma.question.create({ data: { ...d, topicId: topic.id } }));
});

/** Mavzu lug'atidan test tuzish; chalg'ituvchi variantlar guruhning butun lug'atidan. */
unitsRouter.post('/topics/:tid/questions/generate', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const topic = await findTopic(param(req, 'tid'), groupId);
  const { max, replace } = vocabTestSchema.parse(req.body);
  const [pool, old] = await Promise.all([
    prisma.vocabItem.findMany({ where: { topic: { unit: { groupId } } }, select: { topicId: true, word: true, translation: true } }),
    replace ? [] : prisma.question.findMany({ where: { topicId: topic.id }, select: { text: true } }),
  ]);
  const made = vocabQuestions(pool.filter((v) => v.topicId === topic.id), pool, max, old.map((q) => q.text));
  if (!made.length) throw new HttpError(400, uz.lms.testNotEnough);
  await prisma.$transaction(async (tx) => {
    if (replace) await tx.question.deleteMany({ where: { topicId: topic.id } });
    await tx.question.createMany({ data: inOrder(made.map((q) => ({ ...q, topicId: topic.id }))) });
    await audit(tx, req.auth!.userId, 'topic.generateTest', 'Topic', topic.id, { created: made.length, replace });
  });
  res.status(201).json({ created: made.length });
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
