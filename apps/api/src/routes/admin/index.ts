import { Router, type Request } from 'express';
import { prisma, type Prisma, type Role } from '@edex/db';
import { adminCan, isDirector, addDays, addMonths, currentMonth, listQuerySchema, monthQuerySchema, monthRange, passwordSheetSchema, searchQuerySchema, statPeopleQuerySchema, statsQuerySchema, todayTashkent, uz, type GradeLogRow, type PendingKind, type TeacherDiscipline } from '@edex/shared';
import { audit } from '../../lib/audit';
import { HttpError, notFound, paged } from '../../lib/http';
import { generatePassword, hashPassword } from '../../lib/password';
import { dashboardStats, statPeople } from '../../services/dashboard';
import { lessonsPending } from '../../services/discipline';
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
import { searchAll } from '../../services/search';
import { planAdminRouter } from './plan';
import { retentionRouter } from './retention';
import { reportsRouter } from './reports';
import { roomsRouter } from './rooms';
import { scheduleRouter } from './schedule';
import { staffTasksAdminRouter } from '../staff-tasks';
import { staffRouter } from './staff';
import { studentsRouter } from './students';
import { teachersRouter } from './teachers';

export const adminRouter = Router();

adminRouter.get('/stats', async (req, res) => {
  res.json(await dashboardStats(statsQuerySchema.parse(req.query).period));
});

/** Karta ortidagi o'quvchilar (yangi, chiqqan, birinchi to'lov, dars qoldirgan, guruhsiz) */
adminRouter.get('/stats/people', async (req, res) => {
  const { kind, period } = statPeopleQuerySchema.parse(req.query);
  res.json(await statPeople(kind, period, req.auth!.userId));
});

/** Yangi parol — o'sha odam nomidan kirish demak: direktor parolini boshqa xodim almashtira olmasin */
function assertCanReset(req: Request, role: Role) {
  const ok = role === 'ADMIN' ? isDirector(req.auth) : adminCan(req.auth, role === 'TEACHER' ? 'TEACHERS' : 'STUDENTS');
  if (!ok) throw new HttpError(403, uz.staff.noAccess);
}

adminRouter.post('/users/:id/reset-password', async (req, res) => {
  const id = req.params.id;
  const user = await prisma.user.findUnique({ where: { id }, select: { id: true, role: true, username: true, phone: true } });
  if (!user) throw notFound();
  assertCanReset(req, user.role);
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
    select: { id: true, role: true, username: true, phone: true },
  });
  for (const role of new Set(users.map((u) => u.role))) assertCanReset(req, role);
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
  const where: Prisma.AuditLogWhereInput = { entity: 'Grade', createdAt: { gte: start, lt: end }, ...(groupId && { entityId: groupId }) };
  const { items: rows, ...page } = await paged(
    listQuerySchema.parse(req.query),
    (p) =>
      prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: { id: true, action: true, entityId: true, meta: true, createdAt: true, actor: { select: { firstName: true, lastName: true, role: true } } },
        ...p,
      }),
    () => prisma.auditLog.count({ where }),
  );
  type Meta = { studentId?: string; date?: string; title?: string; from?: number | null; to?: number | null };
  const metas = rows.map((r) => (r.meta ?? {}) as Meta);
  const [students, groups] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: [...new Set(metas.map((m) => m.studentId!).filter(Boolean))] } }, select: { id: true, firstName: true, lastName: true } }),
    prisma.group.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.entityId!).filter(Boolean))] } }, select: { id: true, name: true } }),
  ]);
  res.json({
    ...page,
    items: rows.map((r, i): GradeLogRow => ({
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
  });
});

/** Umumiy qidiruv: o'quvchi, guruh, ustoz, ochiq lid */
adminRouter.get('/search', async (req, res) => {
  res.json(await searchAll(searchQuerySchema.parse(req.query).q, req.auth!));
});

adminRouter.use('/students', studentsRouter);
adminRouter.use('/leads', leadsRouter);
adminRouter.use('/retention', retentionRouter);
adminRouter.use('/tasks', staffTasksAdminRouter);
adminRouter.use('/reports', reportsRouter);
adminRouter.use('/staff', staffRouter);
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
