import { Router } from 'express';
import { prisma } from '@edex/db';
import { addDays, addMonths, currentMonth, monthQuerySchema, monthRange, passwordSheetSchema, todayTashkent, uz, type AdminStats, type GradeLogRow, type PendingKind, type TeacherDiscipline } from '@edex/shared';
import { audit } from '../../lib/audit';
import { HttpError, notFound } from '../../lib/http';
import { generatePassword, hashPassword } from '../../lib/password';
import { lessonsPending } from '../../services/discipline';
import { teacherRatings } from '../../services/rating';
import { passwordWrites, savePassword } from '../../services/passwords';
import { revokeAllSessions } from '../../services/users';
import { aiLimitsRouter } from './ai-limits';
import { branchRouter } from './branch';
import { coinsAdminRouter } from './coins';
import { coursesRouter } from './courses';
import { faceAdminRouter } from './face';
import { financeRouter } from './finance';
import { groupsRouter } from './groups';
import { leadsRouter } from './leads';
import { passwordsRouter } from './passwords';
import { planAdminRouter } from './plan';
import { roomsRouter } from './rooms';
import { scheduleRouter } from './schedule';
import { studentsRouter } from './students';
import { teachersRouter } from './teachers';

export const adminRouter = Router();

adminRouter.get('/stats', async (_req, res) => {
  const month = currentMonth();
  const months = Array.from({ length: 6 }, (_, i) => addMonths(month, i - 5));
  const from = monthRange(months[0]).start;
  const cur = monthRange(month);
  const [students, activeStudents, activeGroups, teachers, statuses, members, paid, attendance, ratings] = await Promise.all([
    prisma.user.count({ where: { role: 'STUDENT' } }),
    prisma.user.count({ where: { role: 'STUDENT', isActive: true, studentProfile: { status: 'ACTIVE' } } }),
    prisma.group.count({ where: { status: 'ACTIVE' } }),
    prisma.user.count({ where: { role: 'TEACHER' } }),
    prisma.studentProfile.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.group.findMany({
      where: { status: 'ACTIVE' },
      select: { course: { select: { name: true, type: true } }, _count: { select: { students: { where: { leftAt: null } } } } },
    }),
    prisma.payment.findMany({ where: { voidedAt: null, paidAt: { gte: from } }, select: { amount: true, paidAt: true } }),
    prisma.attendance.groupBy({ by: ['status'], where: { date: { gte: cur.start, lt: cur.end } }, _count: { _all: true } }),
    teacherRatings(month),
  ]);

  const byStatus = { ACTIVE: 0, FROZEN: 0, LEFT: 0 };
  for (const s of statuses) byStatus[s.status] = s._count._all;

  const courses = new Map<string, AdminStats['byCourse'][number]>();
  for (const g of members) {
    const name = g.course?.name ?? uz.common.none;
    const c = courses.get(name) ?? { name, type: g.course?.type ?? '', students: 0, groups: 0 };
    c.students += g._count.students;
    c.groups += 1;
    courses.set(name, c);
  }

  const sums = new Map(months.map((m) => [m, 0]));
  for (const p of paid) {
    const m = months.find((x) => { const r = monthRange(x); return p.paidAt >= r.start && p.paidAt < r.end; });
    if (m) sums.set(m, sums.get(m)! + p.amount);
  }

  const marked = attendance.reduce((s, a) => s + a._count._all, 0);
  const present = attendance.filter((a) => a.status !== 'ABSENT').reduce((s, a) => s + a._count._all, 0);

  const top = [...ratings].filter(([, r]) => r.score !== null).sort((a, b) => a[1].rank! - b[1].rank!).slice(0, 5);
  const names = await prisma.user.findMany({ where: { id: { in: top.map(([id]) => id) } }, select: { id: true, firstName: true, lastName: true } });
  const nameOf = new Map(names.map((u) => [u.id, `${u.firstName} ${u.lastName}`]));

  const body: AdminStats = {
    students,
    activeStudents,
    activeGroups,
    teachers,
    byStatus,
    byCourse: [...courses.values()].sort((a, b) => b.students - a.students),
    payments: months.map((m) => ({ month: m, sum: sums.get(m)! })),
    attendanceRate: marked ? present / marked : null,
    teacherTop: top.map(([id, r]) => ({ id, name: nameOf.get(id) ?? '', score: r.score!, rank: r.rank! })),
  };
  res.json(body);
});

adminRouter.post('/users/:id/reset-password', async (req, res) => {
  const id = req.params.id;
  const user = await prisma.user.findUnique({ where: { id }, select: { id: true, role: true, username: true, phone: true } });
  if (!user) throw notFound();
  if (id === req.auth!.userId) throw new HttpError(400, uz.errors.forbidden);

  const password = generatePassword();
  const passwordHash = await hashPassword(password);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data: { passwordHash, failedLoginCount: 0, lockedUntil: null } });
    if (user.role !== 'ADMIN') await savePassword(tx, id, password);
    await revokeAllSessions(tx, id);
    await audit(tx, req.auth!.userId, 'user.resetPassword', 'User', id);
  });
  res.json({ password, login: user.phone ?? user.username });
});

/** Login varaqasi: tanlangan o'quvchi/ustozlarga yangi parol. Parollar faqat shu javobda; hammasi bitta tranzaksiyada. */
adminRouter.post('/users/reset-passwords', async (req, res) => {
  const { userIds } = passwordSheetSchema.parse(req.body);
  const users = await prisma.user.findMany({
    where: { id: { in: userIds }, role: { in: ['STUDENT', 'TEACHER'] } },
    select: { id: true, username: true, phone: true },
  });
  if (users.length !== userIds.length) throw notFound();

  const issued = await Promise.all(
    users.map(async (u) => {
      const password = generatePassword();
      return { id: u.id, login: u.phone ?? u.username, password, hash: await hashPassword(password) };
    }),
  );
  const ids = issued.map((x) => x.id);
  await prisma.$transaction([
    // bitta so'rov: 100 ta alohida UPDATE uzoqdagi bazada tranzaksiya vaqtidan oshib ketadi
    prisma.$executeRaw`
      UPDATE "User" u SET "passwordHash" = v.hash, "failedLoginCount" = 0, "lockedUntil" = NULL, "updatedAt" = now()
      FROM unnest(${ids}::text[], ${issued.map((x) => x.hash)}::text[]) AS v(id, hash)
      WHERE u.id = v.id`,
    ...passwordWrites(prisma, issued),
    prisma.session.updateMany({ where: { userId: { in: ids }, revokedAt: null }, data: { revokedAt: new Date() } }),
    prisma.auditLog.createMany({
      data: ids.map((id) => ({ actorId: req.auth!.userId, action: 'user.resetPassword', entity: 'User', entityId: id, meta: { sheet: true } })),
    }),
  ]);
  res.set('Cache-Control', 'no-store').json(issued.map(({ hash: _h, ...x }) => x));
});

/** Ustozlar intizomi: oy bo'yicha dars kunlari va belgilanmaganlari (davomat, baho, uy vazifasi). */
adminRouter.get('/discipline', async (req, res) => {
  const month = monthQuerySchema.parse(req.query).month ?? currentMonth();
  const today = todayTashkent();
  const last = addDays(`${addMonths(month, 1)}-01`, -1);
  const to = last < today ? last : today;
  const lessons = to >= `${month}-01` ? await lessonsPending({}, `${month}-01`, to, new Date(), true) : [];
  const teachers = await prisma.user.findMany({
    where: { id: { in: [...new Set(lessons.map((l) => l.teacherId).filter((x): x is string => !!x))] } },
    select: { id: true, firstName: true, lastName: true },
  });
  const nameOf = new Map(teachers.map((t) => [t.id, `${t.firstName} ${t.lastName}`]));
  const rows = new Map<string, TeacherDiscipline>();
  for (const l of lessons) {
    const key = l.teacherId ?? '';
    let row = rows.get(key);
    if (!row) {
      const counts: Record<PendingKind, number> = { ATTENDANCE: 0, GRADES: 0, HOMEWORK_GIVEN: 0, HOMEWORK_CHECK: 0 };
      rows.set(key, (row = { teacherId: l.teacherId, name: l.teacherId ? (nameOf.get(l.teacherId) ?? '') : uz.discipline.noTeacher, lessons: 0, pending: 0, counts, items: [] }));
    }
    row.lessons += 1;
    if (l.missing.length) {
      row.pending += 1;
      row.items.push(l);
      for (const k of l.missing) row.counts[k] += 1;
    }
  }
  res.json({ month, teachers: [...rows.values()].sort((a, b) => b.pending - a.pending || a.name.localeCompare(b.name)) });
});

/** Baho tarixi: darsdagi baho va uy vazifasi foizining har o'zgarishi (kim, qachon, eski → yangi). */
adminRouter.get('/grade-log', async (req, res) => {
  const { month = currentMonth() } = monthQuerySchema.parse(req.query);
  const groupId = typeof req.query.groupId === 'string' && req.query.groupId ? req.query.groupId : undefined;
  const { start, end } = monthRange(month);
  const rows = await prisma.auditLog.findMany({
    where: { entity: 'Grade', createdAt: { gte: start, lt: end }, ...(groupId && { entityId: groupId }) },
    orderBy: { createdAt: 'desc' },
    take: 500,
    select: { id: true, action: true, entityId: true, meta: true, createdAt: true, actor: { select: { firstName: true, lastName: true, role: true } } },
  });
  type Meta = { studentId?: string; date?: string; title?: string; from?: number | null; to?: number | null };
  const metas = rows.map((r) => (r.meta ?? {}) as Meta);
  const [students, groups] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: [...new Set(metas.map((m) => m.studentId!).filter(Boolean))] } }, select: { id: true, firstName: true, lastName: true } }),
    prisma.group.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.entityId!).filter(Boolean))] } }, select: { id: true, name: true } }),
  ]);
  res.json(
    rows.map((r, i): GradeLogRow => ({
      id: r.id,
      at: r.createdAt.toISOString(),
      kind: r.action === 'grade.set' ? 'GRADE' : 'HOMEWORK',
      actor: r.actor,
      student: students.find((s) => s.id === metas[i].studentId) ?? null,
      group: groups.find((g) => g.id === r.entityId) ?? null,
      date: metas[i].date ?? null,
      title: metas[i].title ?? null,
      from: metas[i].from ?? null,
      to: metas[i].to ?? null,
    })),
  );
});

adminRouter.use('/students', studentsRouter);
adminRouter.use('/leads', leadsRouter);
adminRouter.use('/passwords', passwordsRouter);
adminRouter.use('/ai-limits', aiLimitsRouter);
adminRouter.use('/teachers', teachersRouter);
adminRouter.use('/courses', coursesRouter);
adminRouter.use('/rooms', roomsRouter);
adminRouter.use('/groups', groupsRouter);
adminRouter.use('/schedule', scheduleRouter);
adminRouter.use('/finance', financeRouter);
adminRouter.use('/coins', coinsAdminRouter);
adminRouter.use('/face', faceAdminRouter);
adminRouter.use(planAdminRouter);
adminRouter.use(branchRouter);
