import { Router } from 'express';
import { prisma, type Prisma } from '@edex/db';
import { dayOf, scheduleQuerySchema, scheduleSlotCreateSchema, scheduleSlotsUpdateSchema, sessionDates, todayTashkent, uz, weekQuerySchema, type ScheduleItem } from '@edex/shared';
import { audit } from '../../lib/audit';
import { HttpError, notFound } from '../../lib/http';
import { movesSelect, personSelect } from '../../lib/selects';
import { assertGroupAssistant } from '../../services/assistants';
import { assertSlotFree, assertSlotsFree } from '../../services/schedule';
import { groupOffDays } from '../../services/members';
import { scheduleWorkbook } from '../../services/schedule-excel';
import { upcomingMoves, weekView } from '../../services/lesson-moves';
import { notifyLater } from '../../services/notify';

/** Jadval o'zgarsa — guruh ustozi va o'quvchilariga. */
async function notifyScheduleNow(groupId: string, weekday: number, start: string, end: string, removed: boolean) {
  const g = await prisma.group.findUnique({
    where: { id: groupId },
    select: { name: true, teacherId: true, students: { where: { leftAt: null }, select: { studentId: true } } },
  });
  if (!g) return;
  notifyLater([...(g.teacherId ? [g.teacherId] : []), ...g.students.map((s) => s.studentId)], {
    kind: 'SCHEDULE',
    title: uz.notify.scheduleTitle(g.name),
    body: uz.notify.scheduleBody(uz.weekdays[weekday], start, end, removed),
    data: { screen: 'group', id: groupId },
  });
}
const notifySchedule = (...a: Parameters<typeof notifyScheduleNow>) => void notifyScheduleNow(...a).catch(console.error);

export const scheduleRouter = Router();

async function scheduleItems(q: ReturnType<typeof scheduleQuerySchema.parse>): Promise<ScheduleItem[]> {
  const where: Prisma.ScheduleSlotWhereInput = {
    group: { status: 'ACTIVE', ...(q.groupId && { id: q.groupId }) },
    // ustoz bo'yicha filtr: o'z guruhlari va yordamchi sifatida o'tadigan darslari
    ...(q.teacherId && { OR: [{ group: { teacherId: q.teacherId } }, { assistantId: q.teacherId }] }),
    ...(q.roomId && { OR: [{ roomId: q.roomId }, { roomId: null, group: { roomId: q.roomId } }] }),
  };
  const today = todayTashkent();
  const [slots, holidays] = await Promise.all([prisma.scheduleSlot.findMany({
    where,
    include: {
      room: true,
      assistant: { select: personSelect },
      group: {
        select: {
          id: true, name: true, startDate: true, endDate: true, room: true,
          teacher: { select: personSelect },
          course: { select: { id: true, name: true } },
          slots: { select: { weekday: true, moves: movesSelect } },
          _count: { select: { students: { where: { leftAt: null } } } },
        },
      },
    },
    orderBy: [{ weekday: 'asc' }, { startTime: 'asc' }],
  }), prisma.holiday.findMany({ where: { date: { lte: new Date(today) } }, select: { date: true } })]);
  const off = new Set(holidays.map((h) => dayOf(h.date)));
  const frozen = await groupOffDays([...new Set(slots.map((s) => s.groupId))], '2020-01-01', today);
  const held = new Map<string, number>();
  for (const { group: g } of slots) {
    if (held.has(g.id)) continue;
    const end = g.endDate && dayOf(g.endDate) < today ? dayOf(g.endDate) : today;
    held.set(g.id, sessionDates(g.slots, dayOf(g.startDate), Infinity, new Set([...off, ...(frozen.get(g.id) ?? [])]), end).length);
  }
  return slots.map(({ group: { _count, slots: _s, startDate: _a, endDate: _b, ...group }, ...s }) => ({ ...s, group: { ...group, students: _count.students, held: held.get(group.id)! } })) satisfies ScheduleItem[];
}

scheduleRouter.get('/', async (req, res) => {
  res.json(await scheduleItems(scheduleQuerySchema.parse(req.query)));
});

/** Doimiy haftalik jadval Excel'da (vaqtincha ko'chirishlarsiz) */
scheduleRouter.get('/export', async (_req, res) => {
  const today = todayTashkent();
  const [items, rooms] = await Promise.all([scheduleItems({}), prisma.room.findMany({ orderBy: { name: 'asc' } })]);
  const file = await scheduleWorkbook(items, rooms, today);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="dars-jadvali-${today}.xlsx"`);
  res.send(file);
});

/** Barcha guruhlardagi vaqtincha o'zgarishlar (o'tib ketmaganlari) */
scheduleRouter.get('/moves', async (_req, res) => {
  res.json(await upcomingMoves({}));
});

/** Hafta jadvali: aniq sanalar, ko'chirilgan darslar o'z joyida */
scheduleRouter.get('/week', async (req, res) => {
  res.json(await weekView({ id: req.auth!.userId, isAdmin: true }, weekQuerySchema.parse(req.query).date));
});

scheduleRouter.post('/', async (req, res) => {
  const d = scheduleSlotCreateSchema.parse(req.body);
  const group = await prisma.group.findUnique({ where: { id: d.groupId } });
  if (!group) throw notFound();

  await assertSlotFree({
    groupId: group.id,
    groupName: group.name,
    weekday: d.weekday,
    startTime: d.startTime,
    endTime: d.endTime,
    roomId: d.roomId ?? group.roomId,
    teacherId: d.assistantId ?? group.teacherId,
  });
  if (d.assistantId) await assertGroupAssistant(group.id, d.assistantId);

  const slot = await prisma.$transaction(async (tx) => {
    const s = await tx.scheduleSlot.create({ data: d });
    await audit(tx, req.auth!.userId, 'schedule.create', 'ScheduleSlot', s.id, d);
    return s;
  });
  notifySchedule(group.id, d.weekday, d.startTime, d.endTime, false);
  res.status(201).json(slot);
});

/** Vaqt/xona doimiy o'zgaradi: surish, chetidan tortish yoki tahrirlash oynasi. Hammasi birga yoki hech biri. */
scheduleRouter.patch('/', async (req, res) => {
  const { ids: raw, startTime, endTime, roomId } = scheduleSlotsUpdateSchema.parse(req.body);
  const ids = [...new Set(raw)];
  const slots = await prisma.scheduleSlot.findMany({
    where: { id: { in: ids } },
    include: { group: { select: { id: true, name: true, teacherId: true, roomId: true, students: { where: { leftAt: null }, select: { studentId: true } } } } },
    orderBy: { weekday: 'asc' },
  });
  const group = slots[0]?.group;
  if (!group || slots.length !== ids.length) throw notFound();
  if (slots.some((s) => s.groupId !== group.id)) throw new HttpError(400, uz.errors.validation);
  const room = roomId ? await prisma.room.findUnique({ where: { id: roomId } }) : null;
  if (roomId && !room) throw notFound();

  await assertSlotsFree(
    slots.map((s) => ({ id: s.id, groupId: group.id, groupName: group.name, weekday: s.weekday, startTime, endTime, roomId: roomId ?? group.roomId, teacherId: s.assistantId ?? group.teacherId })),
  );
  // guruhning o'z xonasi bo'lsa yozilmaydi: guruh xonasi almashsa dars ham u bilan ko'chadi
  const data = { startTime, endTime, roomId: roomId && roomId !== group.roomId ? roomId : null };
  await prisma.$transaction(async (tx) => {
    await tx.scheduleSlot.updateMany({ where: { id: { in: ids } }, data });
    await audit(tx, req.auth!.userId, 'schedule.update', 'Group', group.id, {
      to: data,
      from: slots.map((s) => ({ id: s.id, weekday: s.weekday, startTime: s.startTime, endTime: s.endTime, roomId: s.roomId })),
    });
  });
  const people = [group.teacherId, ...slots.map((s) => s.assistantId), ...group.students.map((s) => s.studentId)];
  notifyLater([...new Set(people.filter((x): x is string => !!x))], {
    kind: 'SCHEDULE',
    title: uz.notify.scheduleTitle(group.name),
    body: uz.notify.scheduleChanged(slots.map((s) => uz.weekdays[s.weekday]).join(', '), startTime, endTime, room?.name ?? null),
    data: { screen: 'group', id: group.id },
  });
  res.status(204).end();
});

scheduleRouter.delete('/:id', async (req, res) => {
  await prisma.$transaction(async (tx) => {
    const s = await tx.scheduleSlot.delete({ where: { id: req.params.id } });
    await audit(tx, req.auth!.userId, 'schedule.delete', 'ScheduleSlot', s.id, { groupId: s.groupId, weekday: s.weekday });
    notifySchedule(s.groupId, s.weekday, s.startTime, s.endTime, true);
  });
  res.status(204).end();
});
