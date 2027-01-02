/** Admin: oylik hisobotlar. Yig'indilar bazada hisoblanadi. */
import { Prisma, prisma } from '@edex/db';
import { addDays, addMonths, currentMonth, dayOf, monthRange, periodRange, previousPeriod, todayTashkent, type MonthPlanRow, type MonthReport } from '@edex/shared';
import { movesSelect, personSelect } from '../lib/selects';
import { discountLoss, lessonDates, monthlyCharge } from './finance-rules';
import { candidateSql } from './foundation';
import { teacherRatings } from './rating';

const ts = (d: Date) => Prisma.sql`${d.toISOString()}::timestamp`;
const nameOf = (p: { firstName: string; lastName: string } | null) => (p ? `${p.firstName} ${p.lastName}` : null);
/** To'lovdan ustoz ulushi — `teacherShare` bilan bir xil (har to'lov pastga yaxlitlanadi) */
const shareSql = Prisma.sql`coalesce(sum(floor(amount::float8 * "teacherPercent" / 100)), 0)::float8`;

type Line = { groupId: string | null; name: string; course: string | null; charged: number; paid: number; teacherShare: number };

/** Guruh bo'yicha shu oy uchun hisoblangan va shu oyda tushgan pul. O'chirilgan guruh — yozuvdagi nomi bilan. */
const groupLines = (month: string) => {
  const { start, end } = monthRange(month);
  return prisma.$queryRaw<Line[]>`
    WITH line AS (
      SELECT "groupId", "groupName", amount::float8 AS charged, 0::float8 AS paid, 0::float8 AS share
        FROM "Charge" WHERE "voidedAt" IS NULL AND month = ${month} AND kind <> 'OPENING'
      UNION ALL
      SELECT "groupId", "groupName", 0, amount, floor(amount::float8 * "teacherPercent" / 100)
        FROM "Payment" WHERE "voidedAt" IS NULL AND "paidAt" >= ${ts(start)} AND "paidAt" < ${ts(end)}
    )
    SELECT g.id AS "groupId", coalesce(g.name, l."groupName") AS name, c.name AS course,
      sum(charged)::float8 AS charged, sum(paid)::float8 AS paid, sum(share)::float8 AS "teacherShare"
    FROM line l LEFT JOIN "Group" g ON g.id = l."groupId" LEFT JOIN "Course" c ON c.id = g."courseId"
    GROUP BY g.id, coalesce(g.name, l."groupName"), c.id
    ORDER BY paid DESC, charged DESC, name`;
};

function byCourse(lines: Line[]): MonthReport['courses'] {
  const out = new Map<string | null, MonthReport['courses'][number]>();
  for (const { groupId, course, ...l } of lines) {
    const c = out.get(course) ?? { name: course, charged: 0, paid: 0, teacherShare: 0, groups: [] };
    c.charged += l.charged;
    c.paid += l.paid;
    c.teacherShare += l.teacherShare;
    c.groups.push({ id: groupId, ...l });
    out.set(course, c);
  }
  return [...out.values()].sort((a, b) => b.paid - a.paid || b.charged - a.charged);
}

/** Oldingi davr tushumi: joriy oy hali tugamagan bo'lsa — oldingi oyning shu kunigacha */
async function prevPaid(month: string) {
  const to = month === currentMonth() ? todayTashkent() : addDays(`${addMonths(month, 1)}-01`, -1);
  const { start, end } = periodRange(previousPeriod({ from: `${month}-01`, to }));
  const r = await prisma.payment.aggregate({ where: { voidedAt: null, paidAt: { gte: start, lt: end } }, _sum: { amount: true } });
  return r._sum.amount ?? 0;
}

async function discounts(month: string): Promise<MonthReport['discounts']> {
  const [rows, free] = await Promise.all([
    prisma.charge.groupBy({
      by: ['studentId', 'groupId', 'groupName', 'discountPercent'],
      where: { month, voidedAt: null, kind: { in: ['MONTHLY', 'EXCUSED', 'FROZEN'] }, discountPercent: { gt: 0 }, studentId: { not: null } },
      _sum: { amount: true },
    }),
    // To'lovdan ozodlarga hisob yozilmaydi, shuning uchun bugungi a'zolikdan ("Oyni hisoblash" shartlari bilan) hisoblanadi
    prisma.groupStudent.findMany({
      where: { discountPercent: 100, status: 'ACTIVE', activatedAt: { lt: new Date(`${addMonths(month, 1)}-01`) }, OR: [{ leftAt: null }, { leftAt: { gte: monthRange(month).start } }], group: { status: 'ACTIVE' }, student: { isActive: true, studentProfile: { status: 'ACTIVE' } } },
      select: { studentId: true, groupId: true, activatedAt: true, student: { select: { charges: { where: { month, kind: 'MONTHLY', voidedAt: null }, select: { groupId: true } } } }, group: { select: { name: true, monthlyPrice: true, slots: { select: { weekday: true, moves: movesSelect } } } } },
    }),
  ]);
  const list = [
    ...rows.map((r) => ({ studentId: r.studentId!, group: r.groupName, percent: r.discountPercent, amount: discountLoss(r._sum.amount ?? 0, r.discountPercent) })),
    ...free
      // shu oyga hisob yozilgan bo'lsa — imtiyoz keyin berilgan
      .filter((m) => !m.student.charges.some((c) => c.groupId === m.groupId))
      .map((m) => ({
        studentId: m.studentId,
        group: m.group.name,
        percent: 100,
        amount: monthlyCharge({ price: m.group.monthlyPrice, discountPercent: 0, lessons: lessonDates(month, m.group.slots), joinedDate: dayOf(m.activatedAt!), excusedDates: [] }).amount,
      })),
  ].filter((r) => r.amount > 0);
  const people = new Map((await prisma.user.findMany({ where: { id: { in: list.map((r) => r.studentId) } }, select: personSelect })).map((p) => [p.id, p]));
  return list.map(({ studentId, ...r }) => ({ student: people.get(studentId)!, ...r })).sort((a, b) => b.amount - a.amount);
}

async function groupFill(): Promise<MonthReport['fill']> {
  const groups = await prisma.$queryRaw<{ id: string; name: string; course: string | null; firstName: string | null; lastName: string | null; students: number; capacity: number | null; price: number }[]>`
    SELECT g.id, g.name, c.name AS course, t."firstName", t."lastName", r.capacity, g."monthlyPrice" AS price,
      (SELECT count(*)::int FROM "GroupStudent" gs WHERE gs."groupId" = g.id AND gs."leftAt" IS NULL) AS students
    FROM "Group" g LEFT JOIN "Course" c ON c.id = g."courseId" LEFT JOIN "Room" r ON r.id = g."roomId" LEFT JOIN "User" t ON t.id = g."teacherId"
    WHERE g.status = 'ACTIVE' ORDER BY r.capacity IS NULL, g.name`;
  const free = (g: { capacity: number | null; students: number }) => (g.capacity === null ? -Infinity : g.capacity - g.students);
  return groups
    .map((g) => ({ group: { id: g.id, name: g.name }, course: g.course, teacher: g.firstName === null ? null : nameOf({ firstName: g.firstName, lastName: g.lastName ?? '' }), students: g.students, capacity: g.capacity, price: g.price }))
    .sort((a, b) => (free(a) === free(b) ? 0 : free(b) - free(a)));
}

type TeacherCounts = { id: string; firstName: string; lastName: string; groups: number; students: number; lost: number; exam: number | null; paid: number; share: number };

/** Guruh ko'rsatkichlari — guruhning hozirgi ustoziga, pul — to'lov paytidagi ustozga (oylik bilan bir xil). */
async function teachers(month: string): Promise<MonthReport['teachers']> {
  const { start, end } = monthRange(month);
  const [ratings, rows] = await Promise.all([
    teacherRatings(month),
    prisma.$queryRaw<TeacherCounts[]>`
      WITH member AS (
        SELECT g."teacherId" AS id, count(DISTINCT g.id)::int AS groups, count(DISTINCT gs."studentId")::int AS students
        FROM "GroupStudent" gs JOIN "Group" g ON g.id = gs."groupId"
        WHERE gs."joinedAt" < ${ts(end)} AND (gs."leftAt" IS NULL OR gs."leftAt" >= ${ts(start)}) AND (g."endDate" IS NULL OR g."endDate" >= ${`${month}-01`}::date)
        GROUP BY 1
      ), lost AS (
        SELECT l."teacherId" AS id, count(DISTINCT l."studentId")::int AS n FROM "StudentLeave" l
        WHERE l."createdAt" >= ${ts(start)} AND l."createdAt" < ${ts(end)} AND l.reason NOT IN ('TRANSFER', 'FINISHED') GROUP BY 1
      ), exam AS (
        SELECT g."teacherId" AS id, avg(r."finalPercent")::float8 AS avg
        FROM "MonthlyExam" e JOIN "Group" g ON g.id = e."groupId" JOIN "ExamResult" r ON r."examId" = e.id
        WHERE e.month = ${month} AND e.status = 'FINISHED' AND NOT r.absent GROUP BY 1
      ), pay AS (
        SELECT "teacherId" AS id, sum(amount)::float8 AS paid, ${shareSql} AS share FROM "Payment"
        WHERE "voidedAt" IS NULL AND "paidAt" >= ${ts(start)} AND "paidAt" < ${ts(end)} GROUP BY 1
      )
      SELECT u.id, u."firstName", u."lastName", coalesce(m.groups, 0) AS groups, coalesce(m.students, 0) AS students, coalesce(l.n, 0) AS lost,
        e.avg AS exam, coalesce(p.paid, 0) AS paid, coalesce(p.share, 0) AS share
      FROM "User" u JOIN "TeacherProfile" tp ON tp."userId" = u.id
      LEFT JOIN member m ON m.id = u.id LEFT JOIN lost l ON l.id = u.id LEFT JOIN exam e ON e.id = u.id LEFT JOIN pay p ON p.id = u.id
      WHERE u.role = 'TEACHER' AND u."isActive" AND NOT tp."isAssistant"
      ORDER BY u."firstName", u."lastName"`,
  ]);
  return rows
    .map(({ id, firstName, lastName, exam, ...r }) => {
      const m = ratings.get(id);
      return {
        teacher: { id, firstName, lastName },
        score: m?.score ?? null,
        rank: m?.rank ?? null,
        attendance: m?.attendanceRate ?? null,
        grade: m?.avgGrade ?? null,
        homework: m?.homeworkAvg ?? null,
        exam: exam === null ? null : Math.round(exam),
        ...r,
      };
    })
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
}

export async function monthReport(month: string): Promise<MonthReport> {
  const [lines, prev, ready, given, fill, staff] = await Promise.all([
    groupLines(month),
    prevPaid(month),
    prisma.charge.findFirst({ where: { month, kind: 'MONTHLY', voidedAt: null }, select: { id: true } }),
    discounts(month),
    groupFill(),
    teachers(month),
  ]);
  return { month, prevPaid: prev, courses: byCourse(lines), chargesReady: !!ready, discounts: ready ? given : [], fill, teachers: staff };
}

/**
 * Oylik reja va fakt: `month` va undan oldingi oylar (jami `count` ta, yangisidan eskisiga).
 * Fakt bosh sahifadagi «Tushum» va «Yangi o'quvchilar» bilan bir xil qoidada.
 */
export async function planRows(month: string, count: number): Promise<MonthPlanRow[]> {
  const months = Array.from({ length: count }, (_, i) => addMonths(month, -i));
  const [from, to] = [ts(monthRange(months[count - 1]).start), ts(monthRange(month).end)];
  const rows = await prisma.$queryRaw<{ month: string; incomePlan: number | null; studentsPlan: number | null; income: number; students: number }[]>`
    SELECT m.month, p.income AS "incomePlan", p."newStudents" AS "studentsPlan",
      coalesce(i.amount, 0) AS income, coalesce(s.count, 0) AS students
    FROM unnest(${months}::text[]) AS m(month)
    LEFT JOIN "MonthPlan" p ON p.month = m.month
    LEFT JOIN (
      SELECT to_char("paidAt" + interval '5 hours', 'YYYY-MM') AS month, sum(amount)::float8 AS amount
      FROM "Payment" WHERE "voidedAt" IS NULL AND "paidAt" >= ${from} AND "paidAt" < ${to} GROUP BY 1
    ) i ON i.month = m.month
    LEFT JOIN (
      SELECT to_char("createdAt" + interval '5 hours', 'YYYY-MM') AS month, count(*)::int AS count
      FROM "User" WHERE role = 'STUDENT' AND "createdAt" >= ${from} AND "createdAt" < ${to} AND id NOT IN (${candidateSql}) GROUP BY 1
    ) s ON s.month = m.month
    ORDER BY m.month DESC`;
  return rows.map((r) => ({ month: r.month, income: { plan: r.incomePlan, fact: r.income }, newStudents: { plan: r.studentsPlan, fact: r.students } }));
}
