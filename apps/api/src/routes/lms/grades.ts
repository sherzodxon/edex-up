import { Router } from 'express';
import { prisma } from '@edex/db';
import {
  addMonths,
  attendanceMonthQuerySchema,
  dateOf,
  dateQuerySchema,
  formatDateOnly,
  gradeSaveSchema,
  homeworkCreateSchema,
  homeworkResultSchema,
  monthRange,
  todayTashkent,
  uz,
  type GroupScoreRow,
  type MyScores,
} from '@edex/shared';
import { audit } from '../../lib/audit';
import { HttpError, notFound, param } from '../../lib/http';
import { personSelect } from '../../lib/selects';
import { assertEditableDate, memberOnly, staffOnly } from './access';
import { notifyLater } from '../../services/notify';
import { applyScoreCoin } from '../../services/score-coins';

/** /groups/:gid — darsdagi baho, uy vazifasi, guruh reytingi. */
export const gradesRouter = Router({ mergeParams: true });

const dayEnd = (date: string) => new Date(`${date}T23:59:59.999+05:00`);
const dayStart = (date: string) => new Date(`${date}T00:00:00+05:00`);
const monthDates = (month: string) => ({ gte: new Date(`${month}-01`), lt: new Date(`${addMonths(month, 1)}-01`) });
const membersOn = (groupId: string, date: string) =>
  prisma.groupStudent.findMany({
    where: { groupId, joinedAt: { lte: dayEnd(date) }, OR: [{ leftAt: null }, { leftAt: { gte: dayStart(date) } }] },
    select: { student: { select: personSelect } },
    orderBy: [{ student: { firstName: 'asc' } }, { student: { lastName: 'asc' } }],
  });

async function assertMember(groupId: string, studentId: string, date: string) {
  if (!(await membersOn(groupId, date)).some((m) => m.student.id === studentId)) throw new HttpError(400, uz.errors.notMember);
}

// ----- Baho 1–5 -----
gradesRouter.get('/grades', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const { date } = dateQuerySchema.parse(req.query);
  const [members, grades] = await Promise.all([
    membersOn(groupId, date),
    prisma.lessonGrade.findMany({ where: { groupId, date: new Date(date) }, select: { studentId: true, score: true } }),
  ]);
  const by = new Map(grades.map((g) => [g.studentId, g.score]));
  res.json({ date, students: members.map((m) => ({ student: m.student, score: by.get(m.student.id) ?? null })) });
});

gradesRouter.put('/grades', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const d = gradeSaveSchema.parse(req.body);
  assertEditableDate(req, d.date);
  await assertMember(groupId, d.studentId, d.date);
  if (d.score !== null) {
    const att = await prisma.attendance.findUnique({
      where: { groupId_studentId_date: { groupId, studentId: d.studentId, date: new Date(d.date) } },
      select: { status: true },
    });
    if (att?.status === 'ABSENT') throw new HttpError(400, uz.attendance.absentNoGrade);
  }
  const where = { groupId_studentId_date: { groupId, studentId: d.studentId, date: new Date(d.date) } };
  const actorId = req.auth!.userId;
  const g = await prisma.group.findUnique({ where: { id: groupId }, select: { name: true } });
  // baho, coin (GRADE qoidasi) va audit (eski → yangi) bitta tranzaksiyada
  const changed = await prisma.$transaction(async (tx) => {
    const prev = await tx.lessonGrade.findUnique({ where, select: { score: true, coinTxId: true } });
    if ((prev?.score ?? null) === d.score) return false;
    const coinTxId = await applyScoreCoin(tx, {
      kind: 'GRADE',
      value: d.score,
      prevTxId: prev?.coinTxId ?? null,
      studentId: d.studentId,
      groupId,
      actorId,
      reason: `${g?.name ?? ''} ${formatDateOnly(d.date)}`,
    });
    if (d.score === null) await tx.lessonGrade.deleteMany({ where: { groupId, studentId: d.studentId, date: new Date(d.date) } });
    else
      await tx.lessonGrade.upsert({
        where,
        create: { groupId, studentId: d.studentId, date: new Date(d.date), score: d.score, markedById: actorId, coinTxId },
        update: { score: d.score, markedById: actorId, coinTxId },
      });
    await audit(tx, actorId, 'grade.set', 'Grade', groupId, { studentId: d.studentId, date: d.date, from: prev?.score ?? null, to: d.score });
    return true;
  });
  if (changed && d.score !== null) {
    notifyLater([d.studentId], {
      kind: 'GRADE',
      title: uz.notify.gradeTitle(g?.name ?? ''),
      body: uz.notify.gradeBody(d.score, formatDateOnly(d.date)),
      data: { screen: 'group', id: groupId, tab: 'grades' },
    });
  }
  res.status(204).end();
});

/** Bitta o'quvchining oylik baholari va uy vazifalari (bugungacha, guruhga qo'shilgan kundan). */
async function scoresOf(groupId: string, studentId: string, month: string): Promise<MyScores> {
  const member = await prisma.groupStudent.findUnique({ where: { groupId_studentId: { groupId, studentId } }, select: { joinedAt: true } });
  if (!member) throw notFound();
  const date = monthDates(month);
  const [grades, homeworks] = await Promise.all([
    prisma.lessonGrade.findMany({ where: { groupId, studentId, date }, select: { date: true, score: true } }),
    prisma.homework.findMany({
      where: { groupId, AND: [{ date }, { date: { gte: new Date(dateOf(member.joinedAt)), lte: new Date(todayTashkent()) } }] },
      select: { id: true, date: true, title: true, results: { where: { studentId }, select: { percent: true } } },
      orderBy: { createdAt: 'asc' },
    }),
  ]);
  const day = (d: Date) => d.toISOString().slice(0, 10);
  return {
    grades: grades.map((g) => ({ date: day(g.date), score: g.score })),
    homeworks: homeworks.map((h) => ({ id: h.id, date: day(h.date), title: h.title, percent: h.results[0]?.percent ?? null })),
  };
}

/** O'quvchi: o'z baholari */
gradesRouter.get('/my-scores', memberOnly, async (req, res) => {
  const { month } = attendanceMonthQuerySchema.parse(req.query);
  res.json(await scoresOf(param(req, 'gid'), req.auth!.userId, month));
});

/** Ustoz: guruhdagi hamma o'quvchining oylik o'rtachalari */
gradesRouter.get('/scores', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const { month } = attendanceMonthQuerySchema.parse(req.query);
  const date = monthDates(month);
  const [members, grades, homeworks] = await Promise.all([
    prisma.groupStudent.findMany({
      where: { groupId, leftAt: null },
      select: { student: { select: personSelect } },
      orderBy: [{ student: { firstName: 'asc' } }, { student: { lastName: 'asc' } }],
    }),
    prisma.lessonGrade.groupBy({ by: ['studentId'], where: { groupId, date }, _avg: { score: true }, _count: true }),
    prisma.homeworkResult.groupBy({ by: ['studentId'], where: { homework: { groupId, date } }, _avg: { percent: true }, _count: true }),
  ]);
  const g = new Map(grades.map((x) => [x.studentId, x]));
  const h = new Map(homeworks.map((x) => [x.studentId, x]));
  const body: GroupScoreRow[] = members.map(({ student }) => ({
    student,
    grade: g.get(student.id)?._avg.score ?? null,
    grades: g.get(student.id)?._count ?? 0,
    homework: h.get(student.id)?._avg.percent ?? null,
    homeworks: h.get(student.id)?._count ?? 0,
  }));
  res.json(body);
});

gradesRouter.get('/scores/:sid', staffOnly, async (req, res) => {
  const { month } = attendanceMonthQuerySchema.parse(req.query);
  res.json(await scoresOf(param(req, 'gid'), param(req, 'sid'), month));
});

// ----- Uy vazifasi -----
gradesRouter.get('/homework', async (req, res) => {
  const groupId = param(req, 'gid');
  const { date } = dateQuerySchema.parse(req.query);
  const member = req.groupAccess === 'member';
  const [members, homeworks] = await Promise.all([
    member ? Promise.resolve([]) : membersOn(groupId, date),
    prisma.homework.findMany({
      where: { groupId, date: new Date(date) },
      include: { results: { where: member ? { studentId: req.auth!.userId } : {}, select: { studentId: true, percent: true } } },
      orderBy: { createdAt: 'asc' },
    }),
  ]);
  res.json({
    date,
    students: members.map((m) => m.student),
    homeworks: homeworks.map((h) => ({
      id: h.id,
      title: h.title,
      description: h.description,
      results: Object.fromEntries(h.results.map((r) => [r.studentId, r.percent])),
    })),
  });
});

gradesRouter.post('/homework', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const d = homeworkCreateSchema.parse(req.body);
  assertEditableDate(req, d.date);
  const hw = await prisma.homework.create({ data: { ...d, date: new Date(d.date), groupId, createdById: req.auth!.userId } });
  await audit(prisma, req.auth!.userId, 'homework.create', 'Homework', hw.id, { groupId, date: d.date });
  const g = await prisma.group.findUnique({ where: { id: groupId }, select: { name: true, students: { where: { leftAt: null }, select: { studentId: true } } } });
  if (g)
    notifyLater(
      g.students.map((s) => s.studentId),
      { kind: 'HOMEWORK', title: uz.notify.homeworkTitle(g.name), body: d.title, data: { screen: 'group', id: groupId } },
    );
  res.status(201).json(hw);
});

async function findHomework(id: string, groupId: string) {
  const hw = await prisma.homework.findFirst({ where: { id, groupId } });
  if (!hw) throw notFound();
  return hw;
}

gradesRouter.delete('/homework/:hid', staffOnly, async (req, res) => {
  const hw = await findHomework(param(req, 'hid'), param(req, 'gid'));
  assertEditableDate(req, hw.date.toISOString().slice(0, 10));
  await prisma.$transaction(async (tx) => {
    // vazifa natijalari uchun berilgan coin ham bekor bo'ladi
    const txIds = (await tx.homeworkResult.findMany({ where: { homeworkId: hw.id, coinTxId: { not: null } }, select: { coinTxId: true } })).map((r) => r.coinTxId!);
    if (txIds.length) await tx.coinTransaction.updateMany({ where: { id: { in: txIds }, voidedAt: null }, data: { voidedAt: new Date(), voidReason: uz.coins.scoreChanged } });
    await tx.homework.delete({ where: { id: hw.id } });
  });
  await audit(prisma, req.auth!.userId, 'homework.delete', 'Homework', param(req, 'hid'));
  res.status(204).end();
});

gradesRouter.put('/homework/:hid/results', staffOnly, async (req, res) => {
  const hw = await findHomework(param(req, 'hid'), param(req, 'gid'));
  const d = homeworkResultSchema.parse(req.body);
  assertEditableDate(req, hw.date.toISOString().slice(0, 10));
  await assertMember(hw.groupId, d.studentId, hw.date.toISOString().slice(0, 10));
  const actorId = req.auth!.userId;
  const where = { homeworkId_studentId: { homeworkId: hw.id, studentId: d.studentId } };
  const changed = await prisma.$transaction(async (tx) => {
    const prev = await tx.homeworkResult.findUnique({ where, select: { percent: true, coinTxId: true } });
    if ((prev?.percent ?? null) === d.percent) return false;
    const coinTxId = await applyScoreCoin(tx, {
      kind: 'HOMEWORK_RESULT',
      value: d.percent,
      prevTxId: prev?.coinTxId ?? null,
      studentId: d.studentId,
      groupId: hw.groupId,
      actorId,
      reason: `${hw.title} (${d.percent}%)`,
    });
    if (d.percent === null) await tx.homeworkResult.deleteMany({ where: { homeworkId: hw.id, studentId: d.studentId } });
    else
      await tx.homeworkResult.upsert({
        where,
        create: { homeworkId: hw.id, studentId: d.studentId, percent: d.percent, coinTxId },
        update: { percent: d.percent, coinTxId },
      });
    await audit(tx, actorId, 'homework.result', 'Grade', hw.groupId, {
      studentId: d.studentId,
      homeworkId: hw.id,
      title: hw.title,
      date: hw.date.toISOString().slice(0, 10),
      from: prev?.percent ?? null,
      to: d.percent,
    });
    return true;
  });
  if (changed && d.percent !== null)
    notifyLater([d.studentId], {
      kind: 'HOMEWORK',
      title: uz.notify.homeworkResult(hw.title, d.percent),
      body: formatDateOnly(hw.date),
      data: { screen: 'group', id: hw.groupId, tab: 'grades' },
    });
  res.status(204).end();
});

// ----- Guruh reytingi: o'rtacha baho va shu guruhda topilgan coin (oy bo'yicha) -----
gradesRouter.get('/leaderboard', async (req, res) => {
  const groupId = param(req, 'gid');
  const { month } = attendanceMonthQuerySchema.parse(req.query);
  const { start, end } = monthRange(month);
  const dates = { gte: new Date(`${month}-01`), lt: new Date(`${addMonths(month, 1)}-01`) };
  const [members, grades, coins] = await Promise.all([
    prisma.groupStudent.findMany({ where: { groupId, leftAt: null }, select: { student: { select: personSelect } } }),
    prisma.lessonGrade.groupBy({ by: ['studentId'], where: { groupId, date: dates }, _avg: { score: true } }),
    prisma.coinTransaction.groupBy({
      by: ['studentId'],
      where: { groupId, voidedAt: null, amount: { gt: 0 }, createdAt: { gte: start, lt: end } },
      _sum: { amount: true },
    }),
  ]);
  const g = new Map(grades.map((x) => [x.studentId, x._avg.score]));
  const c = new Map(coins.map((x) => [x.studentId, x._sum.amount ?? 0]));
  res.json(
    members.map((m) => ({
      student: m.student,
      avgGrade: g.has(m.student.id) ? Math.round((g.get(m.student.id) ?? 0) * 10) / 10 : null,
      coins: c.get(m.student.id) ?? 0,
    })),
  );
});
