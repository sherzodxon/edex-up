import { Router } from 'express';
import { prisma } from '@edex/db';
import { addMonths, attendanceMonthQuerySchema, attendanceQuerySchema, attendanceSaveSchema, formatDateOnly, lessonsOn, uz } from '@edex/shared';
import { audit } from '../../lib/audit';
import { HttpError, param } from '../../lib/http';
import { memberOn, movesSelect, personSelect } from '../../lib/selects';
import { markAttendance } from '../../services/attendance';
import { groupOffDays } from '../../services/members';
import { notifyLater } from '../../services/notify';
import { later, parentAttendance } from '../../services/telegram/parents';
import { monthDays } from '../../services/finance-rules';
import { assertEditableDate, staffOnly } from './access';

/** /groups/:gid/attendance — ustoz/admin belgilaydi, o'quvchi o'zinikini ko'radi. */
export const attendanceRouter = Router({ mergeParams: true });

/** Shu kuni guruhda bo'lgan o'quvchilar. */
function membersOn(groupId: string, date: string) {
  return prisma.groupStudent.findMany({
    where: memberOn(groupId, date),
    select: { student: { select: personSelect } },
    orderBy: [{ student: { firstName: 'asc' } }, { student: { lastName: 'asc' } }],
  });
}

attendanceRouter.get('/', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const { date } = attendanceQuerySchema.parse(req.query);
  const [members, marks, slots, holiday, frozen] = await Promise.all([
    membersOn(groupId, date),
    prisma.attendance.findMany({ where: { groupId, date: new Date(date) }, select: { studentId: true, status: true, source: true } }),
    prisma.scheduleSlot.findMany({ where: { groupId }, select: { weekday: true, moves: movesSelect } }),
    prisma.holiday.findUnique({ where: { date: new Date(date) } }),
    groupOffDays([groupId], date, date),
  ]);
  const byStudent = new Map(marks.map((m) => [m.studentId, m]));
  res.json({
    date,
    isLessonDay: !holiday && !frozen.size && lessonsOn(slots, date).length > 0,
    students: members.map((m) => ({
      student: m.student,
      status: byStudent.get(m.student.id)?.status ?? null,
      source: byStudent.get(m.student.id)?.source ?? null,
    })),
  });
});

attendanceRouter.put('/', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const d = attendanceSaveSchema.parse(req.body);
  assertEditableDate(req, d.date);

  const allowed = new Set((await membersOn(groupId, d.date)).map((m) => m.student.id));
  if (d.records.some((r) => !allowed.has(r.studentId))) throw new HttpError(400, uz.errors.notMember);

  const actorId = req.auth!.userId;
  const written = await prisma.$transaction(async (tx) => {
    const ids = await markAttendance(tx, { groupId, date: d.date, records: d.records, actorId, source: 'MANUAL' });
    await audit(tx, actorId, 'attendance.save', 'Group', groupId, { date: d.date, count: d.records.length });
    return new Set(ids);
  });
  later(parentAttendance({ groupId, date: d.date, records: d.records.filter((r) => written.has(r.studentId)) }));
  // "kelmadi" — o'quvchiga (kuniga bir marta)
  const absent = d.records.filter((r) => r.status === 'ABSENT').map((r) => r.studentId);
  if (absent.length) {
    const g = await prisma.group.findUnique({ where: { id: groupId }, select: { name: true } });
    notifyLater(absent, {
      kind: 'ATTENDANCE',
      title: uz.notify.absentTitle(g?.name ?? ''),
      body: uz.notify.absentBody(formatDateOnly(d.date)),
      data: { screen: 'group', id: groupId },
      dedupeKey: `absent:${groupId}:${d.date}`,
    });
  }
  res.status(204).end();
});

/** Oylik jadval: dars kunlari × o'quvchilar. O'quvchi faqat o'z qatorini oladi. */
attendanceRouter.get('/month', async (req, res) => {
  const groupId = param(req, 'gid');
  const { month } = attendanceMonthQuerySchema.parse(req.query);
  const member = req.groupAccess === 'member';
  const range = { gte: new Date(`${month}-01`), lt: new Date(`${addMonths(month, 1)}-01`) };
  const [holidays, frozen, slots, marks, members] = await Promise.all([
    prisma.holiday.findMany({ where: { date: range }, select: { date: true } }),
    groupOffDays([groupId], `${month}-01`, monthDays(month).at(-1)!),
    prisma.scheduleSlot.findMany({ where: { groupId }, select: { weekday: true, moves: movesSelect } }),
    prisma.attendance.findMany({
      where: {
        groupId,
        date: range,
        ...(member && { studentId: req.auth!.userId }),
      },
      select: { studentId: true, date: true, status: true },
    }),
    prisma.groupStudent.findMany({
      where: { groupId, ...(member && { studentId: req.auth!.userId }) },
      select: { student: { select: personSelect } },
      orderBy: [{ student: { firstName: 'asc' } }, { student: { lastName: 'asc' } }],
    }),
  ]);
  // Jadvaldagi kunlar + jadvaldan tashqari belgilangan kunlar (qo'shimcha dars)
  const off = new Set([...holidays.map((h) => h.date.toISOString().slice(0, 10)), ...(frozen.get(groupId) ?? [])]);
  const dates = [...new Set([...monthDays(month).filter((d) => !off.has(d) && lessonsOn(slots, d).length), ...marks.map((m) => m.date.toISOString().slice(0, 10))])].sort();
  const marksBy = new Map<string, Record<string, string>>();
  for (const m of marks) {
    const row = marksBy.get(m.studentId) ?? {};
    row[m.date.toISOString().slice(0, 10)] = m.status;
    marksBy.set(m.studentId, row);
  }
  res.json({ month, dates, students: members.map((m) => ({ student: m.student, marks: marksBy.get(m.student.id) ?? {} })) });
});
