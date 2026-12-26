/** Admin bosh sahifasi: davr ko'rsatkichlari oldingi davr bilan, hozirgi holat va e'tibor talab qiladigan ishlar. */
import { prisma } from '@edex/db';
import {
  addDays,
  addMonths,
  currentMonth,
  dateOf,
  monthOf,
  monthRange,
  periodRange,
  previousPeriod,
  todayTashkent,
  uz,
  type AdminStats,
  type Period,
  type PeriodValue,
  type StatPeople,
  type StatPeopleKind,
} from '@edex/shared';
import { studentSelect } from '../lib/selects';
import { lessonsPending } from './discipline';
import { allBalances } from './finance';
import { teacherRatings } from './rating';
import { withPhoto } from './users';

const TREND_MONTHS = 12;
/** Lid shuncha kun bir bosqichda tursa va oldinda birinchi darsi bo'lmasa — e'tibor kerak */
const STALE_LEAD_DAYS = 3;
const PENDING_DAYS = 7;
const PEOPLE_LIMIT = 200;

type Range = { start: Date; end: Date };
const notVoided = { voidedAt: null };
const within = (r: Range) => ({ gte: r.start, lt: r.end });
/** @db.Date ustunlari uchun (UTC yarim tun) */
const days = (p: Period) => ({ gte: new Date(p.from), lte: new Date(p.to) });
const activeMembership = { leftAt: null, group: { status: 'ACTIVE' as const } };
const activeStudent = { role: 'STUDENT' as const, isActive: true, studentProfile: { status: 'ACTIVE' as const } };

/** Davrda guruhdan chiqqan va keyin faol guruhda qolmagan o'quvchilar (guruhdan guruhga o'tgan hisoblanmaydi): id → chiqqan vaqti */
async function leftIn(r: Range) {
  const rows = await prisma.groupStudent.findMany({ where: { leftAt: within(r) }, select: { studentId: true, leftAt: true }, orderBy: { leftAt: 'asc' } });
  const left = new Map(rows.map((x) => [x.studentId, x.leftAt!]));
  const stayed = await prisma.groupStudent.findMany({
    where: { studentId: { in: [...left.keys()] }, OR: [activeMembership, { leftAt: { gte: r.end } }] },
    select: { studentId: true },
  });
  for (const s of stayed) left.delete(s.studentId);
  return left;
}

/** Birinchi (bekor qilinmagan) to'lovi shu davrda bo'lganlar: id → vaqti */
async function firstPaidIn(r: Range) {
  const rows = await prisma.payment.groupBy({
    by: ['studentId'],
    where: { ...notVoided, studentId: { not: null } },
    _min: { paidAt: true },
    having: { paidAt: { _min: within(r) } },
  });
  return new Map(rows.map((x) => [x.studentId!, x._min.paidAt!]));
}

async function attendanceRate(p: Period) {
  const rows = await prisma.attendance.groupBy({ by: ['status'], where: { date: days(p) }, _count: { _all: true } });
  const marked = rows.reduce((s, a) => s + a._count._all, 0);
  const absent = rows.find((a) => a.status === 'ABSENT')?._count._all ?? 0;
  return marked ? (marked - absent) / marked : null;
}

/** Oxirgi 12 oy tushum va chiqim */
async function monthlyFlow(): Promise<AdminStats['months']> {
  const month = currentMonth();
  const out = new Map(Array.from({ length: TREND_MONTHS }, (_, i) => addMonths(month, i + 1 - TREND_MONTHS)).map((m) => [m, { month: m, income: 0, outflow: 0 }]));
  const gte = monthRange([...out.keys()][0]).start;
  const [payments, expenses, payouts] = await Promise.all([
    prisma.payment.findMany({ where: { ...notVoided, paidAt: { gte } }, select: { amount: true, paidAt: true } }),
    prisma.expense.findMany({ where: { ...notVoided, spentAt: { gte } }, select: { amount: true, spentAt: true } }),
    prisma.teacherPayout.findMany({ where: { ...notVoided, paidAt: { gte } }, select: { amount: true, paidAt: true } }),
  ]);
  const add = (at: Date, key: 'income' | 'outflow', amount: number) => {
    const m = out.get(monthOf(at));
    if (m) m[key] += amount;
  };
  for (const p of payments) add(p.paidAt, 'income', p.amount);
  for (const x of expenses) add(x.spentAt, 'outflow', x.amount);
  for (const p of payouts) add(p.paidAt, 'outflow', p.amount);
  return [...out.values()];
}

async function attention(): Promise<AdminStats['attention']> {
  const today = todayTashkent();
  const day = new Date(today);
  const [pending, staleLeads, trialsToday, pendingOrders, charged, members] = await Promise.all([
    lessonsPending({}, addDays(today, 1 - PENDING_DAYS), today),
    prisma.lead.count({
      where: { status: 'OPEN', stageAt: { lt: new Date(Date.now() - STALE_LEAD_DAYS * 86_400_000) }, OR: [{ trialDate: null }, { trialDate: { lt: day } }] },
    }),
    prisma.lead.count({ where: { status: 'OPEN', trialDate: day } }),
    prisma.shopOrder.count({ where: { status: 'PENDING' } }),
    prisma.charge.count({ where: { ...notVoided, kind: 'MONTHLY', month: currentMonth() } }),
    prisma.groupStudent.count({ where: { ...activeMembership, student: activeStudent } }),
  ]);
  return { pendingLessons: pending.length, staleLeads, trialsToday, pendingOrders, chargesMissing: members > 0 && charged === 0 };
}

export async function dashboardStats(period: Period): Promise<AdminStats> {
  const previous = previousPeriod(period);
  const [cur, prev] = [periodRange(period), periodRange(previous)];
  const both = async (f: (r: Range) => Promise<number>): Promise<PeriodValue> => {
    const [value, old] = await Promise.all([f(cur), f(prev)]);
    return { value, prev: old };
  };
  const sum = (r: { _sum: { amount: number | null } }) => r._sum.amount ?? 0;

  const [
    newStudents, leftStudents, firstPayments, leads, trials, won, lost, lostStages, income, expenses, payouts,
    attendance, prevAttendance, statuses, total, active, noGroup, balances, groups, teachers, ratings, months, todo,
  ] = await Promise.all([
    both((r) => prisma.user.count({ where: { role: 'STUDENT', createdAt: within(r) } })),
    both(async (r) => (await leftIn(r)).size),
    both(async (r) => (await firstPaidIn(r)).size),
    both((r) => prisma.lead.count({ where: { createdAt: within(r) } })),
    both(async (r) => (await prisma.leadEvent.groupBy({ by: ['leadId'], where: { kind: 'TRIAL', createdAt: within(r) } })).length),
    both((r) => prisma.lead.count({ where: { status: 'WON', closedAt: within(r) } })),
    both((r) => prisma.lead.count({ where: { status: 'LOST', closedAt: within(r) } })),
    prisma.lead.groupBy({ by: ['stageId'], where: { status: 'LOST', closedAt: within(cur), stageId: { not: null } }, _count: { _all: true }, orderBy: { _count: { stageId: 'desc' } }, take: 1 }),
    both(async (r) => sum(await prisma.payment.aggregate({ where: { ...notVoided, paidAt: within(r) }, _sum: { amount: true } }))),
    both(async (r) => sum(await prisma.expense.aggregate({ where: { ...notVoided, spentAt: within(r) }, _sum: { amount: true } }))),
    both(async (r) => sum(await prisma.teacherPayout.aggregate({ where: { ...notVoided, paidAt: within(r) }, _sum: { amount: true } }))),
    attendanceRate(period),
    attendanceRate(previous),
    prisma.studentProfile.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.user.count({ where: { role: 'STUDENT' } }),
    prisma.user.count({ where: activeStudent }),
    prisma.user.count({ where: { ...activeStudent, studentGroups: { none: activeMembership } } }),
    allBalances(),
    prisma.group.findMany({
      where: { status: 'ACTIVE' },
      select: { course: { select: { name: true, type: true } }, room: { select: { capacity: true } }, _count: { select: { students: { where: { leftAt: null } } } } },
    }),
    prisma.user.count({ where: { role: 'TEACHER', isActive: true } }),
    teacherRatings(period.to.slice(0, 7)),
    monthlyFlow(),
    attention(),
  ]);

  const byCourse = new Map<string, AdminStats['byCourse'][number]>();
  const g = { count: groups.length, students: 0, seated: 0, capacity: 0 };
  for (const x of groups) {
    const n = x._count.students;
    g.students += n;
    if (x.room) {
      g.seated += n;
      g.capacity += x.room.capacity;
    }
    const name = x.course?.name ?? uz.common.none;
    const c = byCourse.get(name) ?? { name, type: x.course?.type ?? '', students: 0, groups: 0 };
    c.students += n;
    c.groups += 1;
    byCourse.set(name, c);
  }

  const debts = balances.filter((b) => b.balance < 0);
  const statusOf = (s: 'FROZEN' | 'LEFT') => statuses.find((x) => x.status === s)?._count._all ?? 0;
  const top = [...ratings].filter(([, r]) => r.score !== null).sort((a, b) => a[1].rank! - b[1].rank!).slice(0, 5);
  const [names, stage] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: top.map(([id]) => id) } }, select: { id: true, firstName: true, lastName: true } }),
    lostStages[0] ? prisma.leadStage.findUnique({ where: { id: lostStages[0].stageId! }, select: { name: true } }) : null,
  ]);
  const nameOf = new Map(names.map((u) => [u.id, `${u.firstName} ${u.lastName}`]));

  return {
    period,
    previous,
    students: { total, active, frozen: statusOf('FROZEN'), left: statusOf('LEFT'), noGroup },
    newStudents,
    leftStudents,
    firstPayments,
    leads,
    trials,
    won,
    lost,
    lostStage: stage && { name: stage.name, count: lostStages[0]._count._all },
    income,
    expenses,
    payouts,
    debt: { total: -debts.reduce((s, b) => s + b.balance, 0), count: debts.length },
    attendance: { value: attendance, prev: prevAttendance },
    groups: g,
    teachers,
    attention: todo,
    byCourse: [...byCourse.values()].sort((a, b) => b.students - a.students),
    months,
    teacherTop: top.map(([id, r]) => ({ id, name: nameOf.get(id) ?? '', score: r.score!, rank: r.rank! })),
  };
}

/** Karta ortidagi ro'yxat: sonlar kartadagi bilan bir xil manbadan olinadi. Ko'pi bilan 200 qator. */
export async function statPeople(kind: StatPeopleKind, period: Period, viewerId: string): Promise<StatPeople> {
  const r = periodRange(period);
  type Extra = { date?: Date | null; amount?: number; count?: number };
  let extra: Map<string, Extra>;

  if (kind === 'NEW' || kind === 'NO_GROUP') {
    const where = kind === 'NEW' ? { role: 'STUDENT' as const, createdAt: within(r) } : { ...activeStudent, studentGroups: { none: activeMembership } };
    const rows = await prisma.user.findMany({ where, select: { id: true, createdAt: true }, orderBy: { createdAt: 'desc' } });
    extra = new Map(rows.map((x) => [x.id, { date: x.createdAt }]));
  } else if (kind === 'ABSENT') {
    const rows = await prisma.attendance.groupBy({ by: ['studentId'], where: { status: 'ABSENT', date: days(period) }, _count: { _all: true }, orderBy: { _count: { studentId: 'desc' } } });
    extra = new Map(rows.map((x) => [x.studentId, { count: x._count._all }]));
  } else {
    const dates = [...(await (kind === 'LEFT' ? leftIn(r) : firstPaidIn(r)))].sort((a, b) => b[1].getTime() - a[1].getTime());
    extra = new Map(dates.map(([id, date]) => [id, { date }]));
    if (kind === 'FIRST_PAID') {
      const paid = await prisma.payment.findMany({ where: { ...notVoided, studentId: { in: [...extra.keys()] }, paidAt: within(r) }, select: { studentId: true, amount: true, paidAt: true } });
      for (const p of paid) {
        const x = extra.get(p.studentId!)!;
        if (p.paidAt.getTime() === x.date!.getTime()) x.amount = (x.amount ?? 0) + p.amount;
      }
    }
  }

  const ids = [...extra.keys()].slice(0, PEOPLE_LIMIT);
  const users = new Map((await prisma.user.findMany({ where: { id: { in: ids } }, select: studentSelect })).map((u) => [u.id, withPhoto(u, viewerId)]));
  return {
    total: extra.size,
    rows: ids.flatMap((id) => {
      const u = users.get(id);
      const x = extra.get(id)!;
      return u
        ? [{ id, firstName: u.firstName, lastName: u.lastName, phone: u.phone, photoPath: u.photoPath, groups: u.studentGroups.map((s) => s.group.name), date: x.date ? dateOf(x.date) : null, amount: x.amount ?? null, count: x.count ?? null }]
        : [];
    }),
  };
}
