import { Router } from 'express';
import { prisma } from '@edex/db';
import { addDays, canEditDate, currentMonth, EDIT_WINDOW_DAYS, listQuerySchema, monthQuerySchema, PENDING_LOOKBACK_DAYS, todayTashkent, lessonsOn, weekQuerySchema, type ToGradeRow } from '@edex/shared';
import { notFound } from '../lib/http';
import { signMedia } from '../lib/tokens';
import { salaries } from '../services/finance';
import { unreadTotal } from '../services/chat';
import { allows, permsOf, teacherGroupsWhere } from '../services/assistants';
import { lessonsPending } from '../services/discipline';
import { weekView } from '../services/lesson-moves';
import { teacherRatings } from '../services/rating';
import { avatarPath } from './me';
import { groupInclude, personSelect, slotsInclude } from '../lib/selects';

/** Ustoz faqat o'ziga biriktirilgan guruhlarni ko'radi. */
export const teacherRouter = Router();

teacherRouter.get('/groups', async (req, res) => {
  const groups = await prisma.group.findMany({
    where: teacherGroupsWhere(req.auth!.userId),
    include: { ...groupInclude, slots: slotsInclude() },
    orderBy: [{ status: 'asc' }, { name: 'asc' }],
  });
  res.json(groups);
});

teacherRouter.get('/groups/:id', async (req, res) => {
  const group = await prisma.group.findFirst({
    where: { id: req.params.id, ...teacherGroupsWhere(req.auth!.userId) },
    include: {
      ...groupInclude,
      slots: slotsInclude(),
      students: {
        where: { leftAt: null },
        orderBy: [{ student: { firstName: 'asc' } }, { student: { lastName: 'asc' } }],
        select: { studentId: true, joinedAt: true, discountPercent: true, student: { select: { ...personSelect, phone: true } } },
      },
    },
  });
  if (!group) throw notFound();
  res.json(group);
});

/** Ustoz o'z oyligini ko'radi (faqat o'zi). */
/** Oxirgi 7 kunda belgilanmagan darslar (davomat, baho, uy vazifasi). `editable` — ustoz hali o'zgartira oladi. */
teacherRouter.get('/pending', async (req, res) => {
  const today = todayTashkent();
  const items = await lessonsPending(teacherGroupsWhere(req.auth!.userId), addDays(today, -PENDING_LOOKBACK_DAYS), today);
  res.json({ items: items.map((i) => ({ ...i, editable: canEditDate(i.date, today, false) })), editWindowDays: EDIT_WINDOW_DAYS });
});

/** Baholanmagan topshiriqlar bor vazifalar (eng ko'pi tepada) */
teacherRouter.get('/to-grade', async (req, res) => {
  const uid = req.auth!.userId;
  if (!allows(await permsOf(uid), 'LESSONS')) return void res.json([]);
  const counts = await prisma.submission.groupBy({
    by: ['assignmentId'],
    where: { grade: null, assignment: { checkMode: { not: 'IN_CLASS' }, group: { ...teacherGroupsWhere(uid), status: 'ACTIVE' } } },
    _count: { _all: true },
  });
  const by = new Map(counts.map((c) => [c.assignmentId, c._count._all]));
  const rows = await prisma.assignment.findMany({ where: { id: { in: [...by.keys()] } }, select: { id: true, title: true, group: { select: { id: true, name: true } } } });
  const body: ToGradeRow[] = rows.map((a) => ({ id: a.id, title: a.title, groupId: a.group.id, groupName: a.group.name, count: by.get(a.id)! })).sort((a, b) => b.count - a.count);
  res.json(body);
});

/** Hafta jadvali: o'z va yordamchi bo'lgan guruhlari */
teacherRouter.get('/schedule/week', async (req, res) => {
  res.json(await weekView({ id: req.auth!.userId, isAdmin: false }, weekQuerySchema.parse(req.query).date));
});

teacherRouter.get('/salary', async (req, res) => {
  const { month = currentMonth() } = monthQuerySchema.parse(req.query);
  const [row] = await salaries(month, req.auth!.userId);
  res.json(row ?? null);
});

/** Ustoz ilovasi bosh sahifasi: bugungi darslar, reyting, oylik, o'qilmagan chat, guruhlar. */
teacherRouter.get('/home', async (req, res) => {
  const uid = req.auth!.userId;
  const month = currentMonth();
  const today = todayTashkent();
  const [user, groups, [salary], ratings, unread, holiday] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: uid }, select: { ...personSelect, avatarFileId: true } }),
    prisma.group.findMany({
      where: { ...teacherGroupsWhere(uid), status: 'ACTIVE' },
      include: { ...groupInclude, slots: slotsInclude() },
      orderBy: { name: 'asc' },
    }),
    salaries(month, uid),
    teacherRatings(month),
    unreadTotal(req.auth!),
    prisma.holiday.findUnique({ where: { date: new Date(today) } }),
  ]);
  const { avatarFileId, ...person } = user;
  const withToday = groups.map((g) => ({ ...g, isToday: !holiday && lessonsOn(g.slots, today).length > 0 }));
  res.json({
    user: person,
    avatarPath: avatarPath(avatarFileId, uid),
    todayLessons: holiday ? 0 : groups.reduce((n, g) => n + lessonsOn(g.slots, today).length, 0),
    rating: ratings.get(uid) ?? { score: null, rank: null, total: 0 },
    salary: { month, total: salary?.total ?? 0 },
    unreadChats: unread,
    groups: withToday,
  });
});

/** Ustozning barcha guruhlaridagi o'quvchilar (balansi bilan). */
teacherRouter.get('/students', async (req, res) => {
  const { q } = listQuerySchema.parse(req.query);
  const words = q?.toLowerCase().split(/\s+/).filter(Boolean) ?? [];
  const members = await prisma.groupStudent.findMany({
    where: { leftAt: null, group: { ...teacherGroupsWhere(req.auth!.userId), status: 'ACTIVE' } },
    select: {
      group: { select: { id: true, name: true } },
      student: { select: { ...personSelect, phone: true, avatarFileId: true, studentProfile: { select: { facePhotoId: true } } } },
    },
  });
  const byStudent = new Map<string, { student: (typeof members)[number]['student']; groups: { id: string; name: string }[] }>();
  for (const m of members) {
    const row = byStudent.get(m.student.id) ?? { student: m.student, groups: [] };
    row.groups.push(m.group);
    byStudent.set(m.student.id, row);
  }
  const ids = [...byStudent.keys()];
  const [charged, paid] = await Promise.all([
    prisma.charge.groupBy({ by: ['studentId'], where: { studentId: { in: ids }, voidedAt: null }, _sum: { amount: true } }),
    prisma.payment.groupBy({ by: ['studentId'], where: { studentId: { in: ids }, voidedAt: null }, _sum: { amount: true } }),
  ]);
  const sum = (rows: { studentId: string | null; _sum: { amount: number | null } }[]) =>
    new Map(rows.map((r) => [r.studentId, r._sum.amount ?? 0]));
  const c = sum(charged);
  const p = sum(paid);
  const rows = [...byStudent.values()]
    .filter((r) => words.every((w) => `${r.student.firstName} ${r.student.lastName} ${r.student.phone}`.toLowerCase().includes(w)))
    .map((r) => {
      // rasm: profil rasmi, bo'lmasa yuz rasmi (id'lar javobga chiqmaydi)
      const { avatarFileId, studentProfile, ...student } = r.student;
      const fid = avatarFileId ?? studentProfile?.facePhotoId ?? null;
      return {
        ...r,
        student: { ...student, photoPath: fid ? `/media/${signMedia({ fid, uid: req.auth!.userId }, 6 * 3600)}` : null },
        balance: (p.get(r.student.id) ?? 0) - (c.get(r.student.id) ?? 0),
      };
    })
    .sort((a, b) => a.student.firstName.localeCompare(b.student.firstName) || a.student.lastName.localeCompare(b.student.lastName));
  res.json(rows);
});
