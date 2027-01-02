/** Admin bosh sahifasi: davr ko'rsatkichlari oldingi davr bilan, hozirgi holat va e'tibor talab qiladigan ishlar. */
import { Prisma, prisma } from '@edex/db';
import {
  addDays,
  addMonths,
  currentMonth,
  dateOf,
  monthRange,
  periodRange,
  previousPeriod,
  RISK_HIGH,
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
import { candidateSql, notCandidate } from './foundation';
import { teacherRatings } from './rating';
import { planRows } from './reports';
import { duePromises, riskScores } from './retention';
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
const activeMembership = { leftAt: null, group: { status: { not: 'FINISHED' as const } } };
const activeStudent = { role: 'STUDENT' as const, isActive: true, studentProfile: { status: 'ACTIVE' as const } };

/** Xom SQL uchun: vaqt ustunlari mintaqasiz (UTC), Date parametr esa sessiya mintaqasiga bog'liq bo'lib qoladi */
const ts = (d: Date) => Prisma.sql`${d.toISOString()}::timestamp`;
/** UTC ustun → Tashkent oyi "YYYY-MM" */
const tashkentMonth = (column: Prisma.Sql) => Prisma.sql`to_char(${column} + interval '5 hours', 'YYYY-MM')`;

/** Davrda guruhdan chiqqan va keyin faol guruhda qolmagan o'quvchilar (guruhdan guruhga o'tgan hisoblanmaydi) */
const leftSql = (r: Range) => Prisma.sql`
  SELECT gs."studentId" AS id, max(gs."leftAt") AS at FROM "GroupStudent" gs
  WHERE gs."leftAt" >= ${ts(r.start)} AND gs."leftAt" < ${ts(r.end)}
    AND NOT EXISTS (
      SELECT 1 FROM "GroupStudent" s JOIN "Group" g ON g.id = s."groupId"
      WHERE s."studentId" = gs."studentId" AND ((s."leftAt" IS NULL AND g.status <> 'FINISHED') OR s."leftAt" >= ${ts(r.end)}))
  GROUP BY gs."studentId"`;

/** Birinchi (bekor qilinmagan) to'lovi shu davrda bo'lganlar. Tizimga o'tgunga qadar o'qiganlar kirmaydi: ular oldin ham to'lagan. */
const firstPaidSql = (r: Range) => Prisma.sql`
  SELECT "studentId" AS id, min("paidAt") AS at FROM "Payment"
  WHERE "voidedAt" IS NULL AND "studentId" IS NOT NULL
    AND "studentId" NOT IN (SELECT gs."studentId" FROM "GroupStudent" gs JOIN "Group" g ON g.id = gs."groupId" WHERE gs."joinedAt" < g."importedFrom" - interval '5 hours')
  GROUP BY "studentId" HAVING min("paidAt") >= ${ts(r.start)} AND min("paidAt") < ${ts(r.end)}`;

type PeriodCounts = Record<
  'newStudents' | 'leftStudents' | 'firstPayments' | 'leads' | 'trials' | 'won' | 'lost' | 'income' | 'expenses' | 'payouts',
  number
> & { attendance: number | null };

/**
 * Davrning hamma soni bitta so'rovda: alohida so'rovlar ulanishlar navbatida turib qolib, sahifani sekinlashtiradi.
 * Pul — float8: int'ga katta summa sig'maydi, bigint esa JSON'ga o'tmaydi.
 */
async function periodCounts(p: Period) {
  const r = periodRange(p);
  const inside = (column: Prisma.Sql) => Prisma.sql`${column} >= ${ts(r.start)} AND ${column} < ${ts(r.end)}`;
  const [row] = await prisma.$queryRaw<PeriodCounts[]>`
    SELECT
      (SELECT count(*)::int FROM "User" WHERE role = 'STUDENT' AND ${inside(Prisma.sql`"createdAt"`)} AND id NOT IN (${candidateSql})) AS "newStudents",
      (SELECT count(*)::int FROM (${leftSql(r)}) x) AS "leftStudents",
      (SELECT count(*)::int FROM (${firstPaidSql(r)}) x) AS "firstPayments",
      (SELECT count(*)::int FROM "Lead" WHERE ${inside(Prisma.sql`"createdAt"`)}) AS leads,
      (SELECT count(DISTINCT "leadId")::int FROM "LeadEvent" WHERE kind = 'TRIAL' AND ${inside(Prisma.sql`"createdAt"`)}) AS trials,
      (SELECT count(*)::int FROM "Lead" WHERE status = 'WON' AND ${inside(Prisma.sql`"closedAt"`)}) AS won,
      (SELECT count(*)::int FROM "Lead" WHERE status = 'LOST' AND ${inside(Prisma.sql`"closedAt"`)}) AS lost,
      (SELECT coalesce(sum(amount), 0)::float8 FROM "Payment" WHERE "voidedAt" IS NULL AND ${inside(Prisma.sql`"paidAt"`)}) AS income,
      (SELECT coalesce(sum(amount), 0)::float8 FROM "Expense" WHERE "voidedAt" IS NULL AND ${inside(Prisma.sql`"spentAt"`)}) AS expenses,
      (SELECT coalesce(sum(amount), 0)::float8 FROM "TeacherPayout" WHERE "voidedAt" IS NULL AND ${inside(Prisma.sql`"paidAt"`)}) AS payouts,
      (SELECT (count(*) FILTER (WHERE status <> 'ABSENT'))::float8 / nullif(count(*), 0) FROM "Attendance"
        WHERE date BETWEEN ${p.from}::date AND ${p.to}::date) AS attendance`;
  return row;
}

type NowCounts = Record<
  'total' | 'active' | 'frozen' | 'left' | 'noGroup' | 'debtTotal' | 'debtCount' | 'staleLeads' | 'overdueTasks' | 'trialsToday' | 'pendingOrders' | 'uncharged' | 'pending',
  number
>;

/** Davrga bog'liq bo'lmagan, hozirgi holat sonlari */
async function nowCounts() {
  const today = todayTashkent();
  const [row] = await prisma.$queryRaw<NowCounts[]>`
    WITH active AS (
      SELECT u.id FROM "User" u JOIN "StudentProfile" p ON p."userId" = u.id
      WHERE u.role = 'STUDENT' AND u."isActive" AND p.status = 'ACTIVE' AND u.id NOT IN (${candidateSql})
    ), member AS (
      SELECT gs."studentId" AS id, gs.status, g.status AS "group" FROM "GroupStudent" gs JOIN "Group" g ON g.id = gs."groupId"
      WHERE gs."leftAt" IS NULL AND g.status <> 'FINISHED'
    ), debt AS (
      SELECT -sum(amount) AS amount FROM (
        SELECT "studentId", amount FROM "Payment" WHERE "voidedAt" IS NULL
        UNION ALL SELECT "studentId", -amount FROM "Charge" WHERE "voidedAt" IS NULL
      ) x WHERE "studentId" IS NOT NULL GROUP BY "studentId" HAVING sum(amount) < 0
    )
    SELECT
      (SELECT count(*)::int FROM "User" WHERE role = 'STUDENT' AND id NOT IN (${candidateSql})) AS total,
      (SELECT count(*)::int FROM active) AS active,
      (SELECT count(*)::int FROM "StudentProfile" WHERE status = 'FROZEN') AS frozen,
      (SELECT count(*)::int FROM "StudentProfile" WHERE status = 'LEFT') AS "left",
      (SELECT count(*)::int FROM active WHERE id NOT IN (SELECT id FROM member)) AS "noGroup",
      (SELECT coalesce(sum(amount), 0)::float8 FROM debt) AS "debtTotal",
      (SELECT count(*)::int FROM debt) AS "debtCount",
      (SELECT count(*)::int FROM "Lead" WHERE status = 'OPEN' AND "stageAt" < ${ts(new Date(Date.now() - STALE_LEAD_DAYS * 86_400_000))}
        AND ("trialDate" IS NULL OR "trialDate" < ${today}::date)) AS "staleLeads",
      (SELECT count(*)::int FROM "StaffTask" WHERE "doneAt" IS NULL AND "dueDate" < ${today}::date) AS "overdueTasks",
      (SELECT count(*)::int FROM "Lead" WHERE status = 'OPEN' AND "trialDate" = ${today}::date) AS "trialsToday",
      (SELECT count(*)::int FROM "ShopOrder" WHERE status = 'PENDING') AS "pendingOrders",
      (SELECT count(*)::int FROM "Group" g WHERE g.status = 'ACTIVE' AND g."monthlyPrice" > 0
        AND EXISTS (SELECT 1 FROM "GroupStudent" gs WHERE gs."groupId" = g.id AND gs."leftAt" IS NULL AND gs.status = 'ACTIVE' AND gs."discountPercent" < 100
          AND gs."activatedAt" <= ${todayTashkent()}::date AND gs."studentId" IN (SELECT id FROM active))
        AND NOT EXISTS (SELECT 1 FROM "Charge" c WHERE c."groupId" = g.id AND c."voidedAt" IS NULL AND c.kind = 'MONTHLY' AND c.month = ${currentMonth()})) AS uncharged,
      (SELECT count(DISTINCT id)::int FROM member WHERE status = 'PENDING' AND "group" = 'ACTIVE') AS pending`;
  return row;
}

/** Davrda lidlar eng ko'p yo'qotilgan bosqich */
async function topLostStage(r: Range) {
  const [row] = await prisma.$queryRaw<{ name: string; count: number }[]>`
    SELECT s.name, count(*)::int AS count FROM "Lead" l JOIN "LeadStage" s ON s.id = l."stageId"
    WHERE l.status = 'LOST' AND l."closedAt" >= ${ts(r.start)} AND l."closedAt" < ${ts(r.end)}
    GROUP BY s.id ORDER BY count(*) DESC, s.position LIMIT 1`;
  return row ?? null;
}

type GroupFill = { course: string | null; type: string | null; capacity: number | null; students: number };
const activeGroups = () => prisma.$queryRaw<GroupFill[]>`
  SELECT c.name AS course, c.type::text AS type, r.capacity,
    (SELECT count(*)::int FROM "GroupStudent" gs WHERE gs."groupId" = g.id AND gs."leftAt" IS NULL) AS students
  FROM "Group" g LEFT JOIN "Course" c ON c.id = g."courseId" LEFT JOIN "Room" r ON r.id = g."roomId"
  WHERE g.status = 'ACTIVE'`;

/** Oxirgi 12 oy tushum va chiqim */
async function monthlyFlow(): Promise<AdminStats['months']> {
  const month = currentMonth();
  const out = new Map(Array.from({ length: TREND_MONTHS }, (_, i) => addMonths(month, i + 1 - TREND_MONTHS)).map((m) => [m, { month: m, income: 0, outflow: 0 }]));
  const from = ts(monthRange([...out.keys()][0]).start);
  const rows = await prisma.$queryRaw<{ month: string; key: 'income' | 'outflow'; amount: number }[]>`
    SELECT ${tashkentMonth(Prisma.sql`at`)} AS month, key, sum(amount)::float8 AS amount FROM (
      SELECT "paidAt" AS at, 'income' AS key, amount FROM "Payment" WHERE "voidedAt" IS NULL AND "paidAt" >= ${from}
      UNION ALL SELECT "spentAt", 'outflow', amount FROM "Expense" WHERE "voidedAt" IS NULL AND "spentAt" >= ${from}
      UNION ALL SELECT "paidAt", 'outflow', amount FROM "TeacherPayout" WHERE "voidedAt" IS NULL AND "paidAt" >= ${from}
    ) x GROUP BY 1, 2`;
  for (const r of rows) {
    const m = out.get(r.month);
    if (m) m[r.key] = r.amount;
  }
  return [...out.values()];
}

export async function dashboardStats(period: Period): Promise<AdminStats> {
  const previous = previousPeriod(period);
  const today = todayTashkent();
  const [cur, prev, now, lostStage, groups, teachers, ratings, months, pending, risks, promisesDue, [plan]] = await Promise.all([
    periodCounts(period),
    periodCounts(previous),
    nowCounts(),
    topLostStage(periodRange(period)),
    activeGroups(),
    prisma.user.findMany({ where: { role: 'TEACHER', isActive: true }, select: { id: true, firstName: true, lastName: true } }),
    teacherRatings(period.to.slice(0, 7)),
    monthlyFlow(),
    lessonsPending({}, addDays(today, 1 - PENDING_DAYS), today),
    riskScores(),
    duePromises(),
    planRows(currentMonth(), 1),
  ]);
  const both = (k: Exclude<keyof PeriodCounts, 'attendance'>): PeriodValue => ({ value: cur[k], prev: prev[k] });

  const byCourse = new Map<string, AdminStats['byCourse'][number]>();
  const g = { count: groups.length, students: 0, seated: 0, capacity: 0 };
  for (const x of groups) {
    const n = x.students;
    g.students += n;
    if (x.capacity !== null) {
      g.seated += n;
      g.capacity += x.capacity;
    }
    const name = x.course ?? uz.common.none;
    const c = byCourse.get(name) ?? { name, type: x.type ?? '', students: 0, groups: 0 };
    c.students += n;
    c.groups += 1;
    byCourse.set(name, c);
  }

  const top = [...ratings].filter(([, r]) => r.score !== null).sort((a, b) => a[1].rank! - b[1].rank!).slice(0, 5);
  const nameOf = new Map(teachers.map((u) => [u.id, `${u.firstName} ${u.lastName}`]));

  return {
    period,
    previous,
    students: { total: now.total, active: now.active, frozen: now.frozen, left: now.left, noGroup: now.noGroup },
    newStudents: both('newStudents'),
    leftStudents: both('leftStudents'),
    firstPayments: both('firstPayments'),
    leads: both('leads'),
    trials: both('trials'),
    won: both('won'),
    lost: both('lost'),
    lostStage,
    income: both('income'),
    expenses: both('expenses'),
    payouts: both('payouts'),
    debt: { total: now.debtTotal, count: now.debtCount },
    plan,
    attendance: { value: cur.attendance, prev: prev.attendance },
    groups: g,
    teachers: teachers.length,
    attention: {
      pendingLessons: pending.length,
      staleLeads: now.staleLeads,
      overdueTasks: now.overdueTasks,
      trialsToday: now.trialsToday,
      pendingOrders: now.pendingOrders,
      pendingMembers: now.pending,
      chargesMissing: now.uncharged > 0,
      atRisk: risks.filter((r) => r.score >= RISK_HIGH).length,
      promisesDue,
    },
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
    const where = kind === 'NEW' ? { role: 'STUDENT' as const, createdAt: within(r), ...notCandidate } : { ...activeStudent, ...notCandidate, studentGroups: { none: activeMembership } };
    const rows = await prisma.user.findMany({ where, select: { id: true, createdAt: true }, orderBy: { createdAt: 'desc' } });
    extra = new Map(rows.map((x) => [x.id, { date: x.createdAt }]));
  } else if (kind === 'ABSENT') {
    const rows = await prisma.attendance.groupBy({ by: ['studentId'], where: { status: 'ABSENT', date: days(period) }, _count: { _all: true }, orderBy: [{ _count: { studentId: 'desc' } }, { studentId: 'asc' }] });
    extra = new Map(rows.map((x) => [x.studentId, { count: x._count._all }]));
  } else {
    const rows = await prisma.$queryRaw<{ id: string; at: Date }[]>`${kind === 'LEFT' ? leftSql(r) : firstPaidSql(r)} ORDER BY at DESC`;
    extra = new Map(rows.map((x) => [x.id, { date: x.at }]));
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
