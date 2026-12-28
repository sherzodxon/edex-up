/** O'quvchini saqlab qolish: ketish xavfi, ketish sabablari va suhbatlar jurnali. */
import { Prisma, prisma } from '@edex/db';
import {
  addDays,
  addMonths,
  currentMonth,
  isLost,
  monthRange,
  promiseState,
  RISK_DAYS,
  RISK_MEDIUM,
  riskOf,
  TENURES,
  tenureIndex,
  todayTashkent,
  uz,
  type ContactResult,
  type LastContact,
  type LeaveReason,
  type LeftReport,
  type LeftShare,
  type RiskRow,
  type StudentContacts,
  type studentContactSchema,
  type studentLeaveSchema,
} from '@edex/shared';
import type { z } from 'zod';
import { audit } from '../lib/audit';
import { groupBy } from '../lib/group-by';
import { HttpError, notFound } from '../lib/http';
import { personSelect, studentSelect } from '../lib/selects';
import { returnToLeads } from './leads';
import { syncProfiles } from './members';
import { assertUserRole, withPhoto } from './users';

const LEFT_LIMIT = 200;
const DAY_MS = 86_400_000;
/** Muzlatilgani ham ketmagan hisoblanadi */
const activeMembership = { leftAt: null, group: { status: { not: 'FINISHED' as const } } };
const nameOf = (p: { firstName: string; lastName: string } | null) => (p ? `${p.firstName} ${p.lastName}` : null);

// ---------- Ketish ----------

/** Tarix saqlanadi: a'zolik o'chirilmaydi, `leftAt` belgilanadi. */
export async function leaveStudent(studentId: string, actorId: string, d: z.infer<typeof studentLeaveSchema>) {
  await prisma.$transaction(async (tx) => {
    // ikki marta bosilsa ikkinchisi kutadi; holat qulfdan KEYIN alohida o'qiladi (bitta so'rovda eski nusxasi keladi)
    const [user] = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "User" WHERE id = ${studentId} AND role = 'STUDENT' FOR UPDATE`;
    if (!user) throw notFound();
    const profile = await tx.studentProfile.findUnique({ where: { userId: studentId }, select: { status: true } });
    if (d.fromCenter && profile?.status === 'LEFT') throw new HttpError(409, uz.retention.alreadyLeft);
    const where = { studentId, leftAt: null, ...(!d.fromCenter && { groupId: d.groupId! }) };
    const groups = await tx.groupStudent.findMany({ where, select: { group: { select: { id: true, name: true, courseId: true, teacherId: true } } } });
    if (!groups.length && !d.fromCenter) throw notFound();
    await tx.groupStudent.updateMany({ where, data: { leftAt: new Date() } });
    if (d.fromCenter) await tx.studentProfile.upsert({ where: { userId: studentId }, create: { userId: studentId, status: 'LEFT' }, update: { status: 'LEFT' } });
    else await syncProfiles(tx, [studentId]);
    const row = { studentId, actorId, reason: d.reason, note: d.note || null, fromCenter: d.fromCenter };
    await tx.studentLeave.createMany({ data: groups.length ? groups.map(({ group }) => ({ ...row, groupId: group.id, groupName: group.name, teacherId: group.teacherId })) : [row] });
    if (d.toLead) await returnToLeads(tx, studentId, actorId, groups[0]?.group.courseId ?? null, leaveText(d.reason, d.note, groups.map((g) => g.group.name)));
    await audit(tx, actorId, 'student.leave', 'User', studentId, { reason: d.reason, fromCenter: d.fromCenter, toLead: d.toLead, groups: groups.map((g) => g.group.id) });
  });
}

const leaveText = (reason: LeaveReason, note: string | null | undefined, groups: string[]) => [groups.join(', '), uz.retention.reasons[reason], note].filter(Boolean).join(' · ');

/** Guruhdan avvalroq chiqqan o'quvchini lidlarga qaytarish: kurs va sabab oxirgi ketishidan olinadi. */
export async function studentToLead(studentId: string, actorId: string) {
  return prisma.$transaction(async (tx) => {
    const [user] = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "User" WHERE id = ${studentId} AND role = 'STUDENT' FOR UPDATE`;
    if (!user) throw notFound();
    if (await tx.groupStudent.count({ where: { studentId, ...activeMembership } })) throw new HttpError(409, uz.leads.errors.stillStudying);
    const last = await tx.studentLeave.findFirst({ where: { studentId }, orderBy: { createdAt: 'desc' }, include: { group: { select: { courseId: true } } } });
    const id = await returnToLeads(tx, studentId, actorId, last?.group?.courseId ?? null, last && leaveText(last.reason as LeaveReason, last.note, last.groupName ? [last.groupName] : []));
    await audit(tx, actorId, 'student.toLead', 'User', studentId, { leadId: id });
    return { leadId: id };
  });
}

/** Sababi yozilgan ketishlar. Hozir faol guruhda o'qiyotgan (qaytgan, boshqa guruhga o'tgan) o'quvchi kirmaydi. */
export async function leftReport(months: number): Promise<LeftReport> {
  const { start } = monthRange(addMonths(currentMonth(), 1 - months));
  const [rows, members] = await Promise.all([
    prisma.studentLeave.findMany({
      where: { createdAt: { gte: start }, reason: { not: 'TRANSFER' }, student: { studentGroups: { none: activeMembership } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      include: { student: { select: { ...personSelect, phone: true } }, actor: { select: personSelect }, teacher: { select: personSelect }, group: { select: { course: { select: { id: true, name: true } } } } },
    }),
    prisma.groupStudent.findMany({ where: activeMembership, select: { studentId: true, group: { select: { courseId: true, teacherId: true } } } }),
  ]);
  const joined = await prisma.groupStudent.groupBy({ by: ['studentId'], where: { studentId: { in: [...new Set(rows.map((r) => r.studentId))] } }, _min: { joinedAt: true } });
  const joinedAt = new Map(joined.map((j) => [j.studentId, j._min.joinedAt!]));
  // bitta o'quvchi bir necha guruhdan chiqqan bo'lsa — bir marta, oxirgi sababi bilan
  const people = new Map<string, LeftReport['rows'][number] & { courses: Map<string, string>; teachers: Map<string, string> }>();
  for (const r of rows) {
    const from = joinedAt.get(r.studentId);
    const p = people.get(r.studentId) ?? {
      id: r.id,
      student: r.student,
      groups: [],
      courses: new Map<string, string>(),
      teachers: new Map<string, string>(),
      fromCenter: r.fromCenter,
      reason: r.reason as LeaveReason,
      note: r.note,
      at: r.createdAt.toISOString(),
      by: nameOf(r.actor),
      days: from ? Math.max(0, Math.floor((r.createdAt.getTime() - from.getTime()) / DAY_MS)) : null,
    };
    p.fromCenter ||= r.fromCenter;
    if (r.groupName && !p.groups.includes(r.groupName)) p.groups.push(r.groupName);
    if (r.group?.course) p.courses.set(r.group.course.id, r.group.course.name);
    if (r.teacher) p.teachers.set(r.teacher.id, nameOf(r.teacher)!);
    people.set(r.studentId, p);
  }
  const all = [...people.values()];
  const lost = all.filter((p) => isLost(p.reason));
  /** Ketganlar soni ko'pidan, yonida hozir o'qiyotganlari */
  const shares = (key: 'courses' | 'teachers', idOf: (g: (typeof members)[number]['group']) => string | null): LeftShare[] => {
    const out = new Map<string, LeftShare>();
    for (const [id, name] of lost.flatMap((p) => [...p[key]])) {
      const s = out.get(id) ?? { id, name, count: 0, staying: 0 };
      s.count++;
      out.set(id, s);
    }
    const staying = groupBy(members, (m) => idOf(m.group) ?? '');
    for (const s of out.values()) s.staying = new Set(staying.get(s.id)?.map((m) => m.studentId)).size;
    return [...out.values()].sort((a, b) => b.count - a.count || a.staying - b.staying);
  };
  const reasons = groupBy(lost, (p) => p.reason);
  const tenure = TENURES.map(() => 0);
  for (const p of lost) if (p.days !== null) tenure[tenureIndex(p.days)]++;
  return {
    lost: lost.length,
    fromCenter: lost.filter((p) => p.fromCenter).length,
    finished: all.length - lost.length,
    staying: new Set(members.map((m) => m.studentId)).size,
    reasons: [...reasons].map(([reason, list]) => ({ reason, count: list.length })).sort((a, b) => b.count - a.count),
    courses: shares('courses', (g) => g.courseId),
    teachers: shares('teachers', (g) => g.teacherId),
    tenure,
    rows: all.slice(0, LEFT_LIMIT).map(({ courses: _c, teachers: _t, ...p }) => p),
  };
}

// ---------- Suhbatlar ----------

type ContactDb = { result: string; note: string | null; promiseDate: Date | null; createdAt: Date; actor: { firstName: string; lastName: string } | null };
const toContact = (c: ContactDb): LastContact => ({
  result: c.result as ContactResult,
  note: c.note,
  promiseDate: c.promiseDate ? c.promiseDate.toISOString().slice(0, 10) : null,
  at: c.createdAt.toISOString(),
  by: nameOf(c.actor),
});

export async function studentContacts(studentId: string): Promise<StudentContacts> {
  const s = await prisma.user.findFirst({
    where: { id: studentId, role: 'STUDENT' },
    select: {
      ...personSelect,
      phone: true,
      studentProfile: { select: { parentName: true, parentPhone: true } },
      contacts: { orderBy: { createdAt: 'desc' }, take: 50, include: { actor: { select: personSelect } } },
    },
  });
  if (!s) throw notFound();
  const { studentProfile: p, contacts, ...student } = s;
  return {
    student: { ...student, parentName: p?.parentName ?? null, parentPhone: p?.parentPhone ?? null },
    contacts: contacts.map((c) => ({ id: c.id, ...toContact(c) })),
  };
}

export async function addContact(studentId: string, actorId: string, d: z.infer<typeof studentContactSchema>) {
  await assertUserRole(studentId, 'STUDENT');
  await prisma.studentContact.create({
    data: { studentId, actorId, result: d.result, note: d.note || null, promiseDate: d.result === 'PROMISED' ? new Date(d.promiseDate!) : null },
  });
}

/** Har o'quvchining oxirgi suhbati (Prisma ichki `take: 1` butun jurnalni o'qiydi, shuning uchun SQL) */
async function lastContacts(ids: string[]) {
  const last = await prisma.$queryRaw<{ id: string }[]>`
    SELECT DISTINCT ON ("studentId") id FROM "StudentContact" WHERE "studentId" = ANY(${ids}) ORDER BY "studentId", "createdAt" DESC, id`;
  const rows = await prisma.studentContact.findMany({ where: { id: { in: last.map((r) => r.id) } }, include: { actor: { select: personSelect } } });
  return new Map(rows.map((r) => [r.studentId, r]));
}

/** Oxirgi va'da va undan keyin to'lov bo'lganmi */
const lastPromises = Prisma.sql`
  SELECT p."studentId", to_char(p."promiseDate", 'YYYY-MM-DD') AS "promiseDate",
    EXISTS (SELECT 1 FROM "Payment" x WHERE x."studentId" = p."studentId" AND x."voidedAt" IS NULL AND x."createdAt" > p."createdAt") AS paid
  FROM (
    SELECT DISTINCT ON ("studentId") * FROM "StudentContact" WHERE result = 'PROMISED' ORDER BY "studentId", "createdAt" DESC, id
  ) p`;

/** Qarzdorlar uchun: oxirgi suhbat va va'da holati. Va'da — oxirgi PROMISED yozuvi («ko'tarmadi» uni bekor qilmaydi). */
export async function debtContacts(ids: string[]) {
  const today = todayTashkent();
  const [last, promises] = await Promise.all([
    lastContacts(ids),
    prisma.$queryRaw<{ studentId: string; promiseDate: string; paid: boolean }[]>`${lastPromises} WHERE p."studentId" = ANY(${ids})`,
  ]);
  const promiseOf = new Map(promises.map((p) => [p.studentId, p]));
  return new Map(
    [...last].map(([id, c]) => {
      const p = promiseOf.get(id);
      const contact = { ...toContact(c), promiseDate: p?.promiseDate ?? null };
      return [id, { contact, promise: p ? promiseState(p.promiseDate, p.paid, today) : null }] as const;
    }),
  );
}

/** Va'da kuni kelgan yoki o'tgan, hali to'lamagan qarzdorlar soni */
export async function duePromises() {
  const rows = await prisma.$queryRaw<{ paid: boolean }[]>`${lastPromises}
    WHERE p."promiseDate" <= ${todayTashkent()}::date AND (
      SELECT coalesce(sum(amount), 0) FROM (
        SELECT amount FROM "Payment" WHERE "studentId" = p."studentId" AND "voidedAt" IS NULL
        UNION ALL SELECT -amount FROM "Charge" WHERE "studentId" = p."studentId" AND "voidedAt" IS NULL
      ) b) < 0`;
  return rows.filter((r) => !r.paid).length;
}

// ---------- Ketish xavfi ----------

type SignalRow = {
  id: string;
  lessons: number;
  absent: number;
  streak: number;
  grades: number;
  gradeAvg: number | null;
  homeworks: number;
  homeworkAvg: number | null;
  examId: string | null;
  exam: number | null;
  oldDebt: number;
};

/** Faol guruhdagi faol o'quvchilarning xavf ballari (yuqoridan pastga). Hamma belgilar bitta so'rovda. `studentId` — faqat bitta o'quvchi. */
export async function riskScores(studentId?: string) {
  const since = Prisma.sql`${addDays(todayTashkent(), -RISK_DAYS)}::date`;
  const month = currentMonth();
  const rows = await prisma.$queryRaw<SignalRow[]>`
    WITH member AS (
      SELECT gs."studentId", gs."groupId" FROM "GroupStudent" gs
      JOIN "Group" g ON g.id = gs."groupId" AND g.status = 'ACTIVE'
      JOIN "User" u ON u.id = gs."studentId" AND u."isActive"
      JOIN "StudentProfile" p ON p."userId" = u.id AND p.status = 'ACTIVE'
      WHERE gs."leftAt" IS NULL AND gs.status <> 'FROZEN' ${studentId ? Prisma.sql`AND gs."studentId" = ${studentId}` : Prisma.empty}
    ), marks AS (
      SELECT a."studentId", a."groupId", a.status = 'ABSENT' AS absent,
        row_number() OVER (PARTITION BY a."studentId", a."groupId" ORDER BY a.date DESC) AS n
      FROM "Attendance" a JOIN member m ON m."studentId" = a."studentId" AND m."groupId" = a."groupId"
      WHERE a.date >= ${since} AND NOT EXISTS (
        SELECT 1 FROM "ExcusedAbsence" e
        WHERE e."studentId" = a."studentId" AND e."groupId" = a."groupId" AND e.date = a.date AND e."voidedAt" IS NULL)
    ), att AS (
      SELECT "studentId", sum(lessons)::int AS lessons, sum(absent)::int AS absent, max(streak)::int AS streak FROM (
        SELECT "studentId", count(*) AS lessons, count(*) FILTER (WHERE absent) AS absent,
          coalesce(min(n) FILTER (WHERE NOT absent) - 1, count(*)) AS streak
        FROM marks GROUP BY "studentId", "groupId"
      ) x GROUP BY "studentId"
    ), grade AS (
      SELECT "studentId", count(*)::int AS n, avg(score)::float8 AS avg FROM "LessonGrade" WHERE date >= ${since} GROUP BY "studentId"
    ), hw AS (
      SELECT r."studentId", count(*)::int AS n, avg(r.percent)::float8 AS avg
      FROM "Homework" h JOIN "HomeworkResult" r ON r."homeworkId" = h.id WHERE h.date >= ${since} GROUP BY r."studentId"
    ), exam AS (
      SELECT DISTINCT ON (r."studentId") r."studentId", r."examId", CASE WHEN r.absent THEN NULL ELSE r."finalPercent" END AS percent
      FROM "MonthlyExam" e JOIN "ExamResult" r ON r."examId" = e.id
      WHERE e.status = 'FINISHED' AND e.month >= ${addMonths(month, -1)} AND (r.absent OR r."finalPercent" IS NOT NULL)
      ORDER BY r."studentId", e.month DESC, r."examId"
    ), debt AS (
      SELECT "studentId", -sum(amount)::float8 AS amount FROM (
        SELECT "studentId", amount FROM "Payment" WHERE "voidedAt" IS NULL
        UNION ALL SELECT "studentId", -amount FROM "Charge" WHERE "voidedAt" IS NULL AND month < ${month}
      ) x GROUP BY "studentId" HAVING sum(amount) < 0
    )
    SELECT s.id, coalesce(att.lessons, 0) AS lessons, coalesce(att.absent, 0) AS absent, coalesce(att.streak, 0) AS streak,
      coalesce(grade.n, 0) AS grades, grade.avg AS "gradeAvg", coalesce(hw.n, 0) AS homeworks, hw.avg AS "homeworkAvg",
      exam."examId", exam.percent AS exam, coalesce(debt.amount, 0)::float8 AS "oldDebt"
    FROM (SELECT DISTINCT "studentId" AS id FROM member) s
    LEFT JOIN att ON att."studentId" = s.id
    LEFT JOIN grade ON grade."studentId" = s.id
    LEFT JOIN hw ON hw."studentId" = s.id
    LEFT JOIN exam ON exam."studentId" = s.id
    LEFT JOIN debt ON debt."studentId" = s.id`;
  return rows
    .map(({ id, examId, exam, ...r }) => ({ id, ...riskOf({ ...r, exam: examId ? exam : undefined }) }))
    .filter((r) => r.score >= RISK_MEDIUM)
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}

export async function riskList(viewerId: string): Promise<RiskRow[]> {
  const scores = await riskScores();
  const ids = scores.map((r) => r.id);
  const [users, contacts] = await Promise.all([prisma.user.findMany({ where: { id: { in: ids } }, select: studentSelect }), lastContacts(ids)]);
  const userOf = new Map(users.map((u) => [u.id, withPhoto(u, viewerId)]));
  return scores.flatMap(({ id, score, reasons }) => {
    const u = userOf.get(id);
    const c = contacts.get(id);
    return u
      ? [{ id, firstName: u.firstName, lastName: u.lastName, phone: u.phone, photoPath: u.photoPath, groups: u.studentGroups.map((g) => g.group), score, reasons, contact: c ? toContact(c) : null }]
      : [];
  });
}
