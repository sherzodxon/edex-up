import { Router } from 'express';
import { prisma, type Prisma } from '@edex/db';
import { scheduleQuerySchema, scheduleSlotCreateSchema, uz } from '@edex/shared';
import { audit } from '../../lib/audit';
import { notFound } from '../../lib/http';
import { personSelect } from '../../lib/selects';
import { assertGroupAssistant } from '../../services/assistants';
import { assertSlotFree } from '../../services/schedule';
import { upcomingMoves } from '../../services/lesson-moves';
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

scheduleRouter.get('/', async (req, res) => {
  const q = scheduleQuerySchema.parse(req.query);
  const where: Prisma.ScheduleSlotWhereInput = {
    group: { status: 'ACTIVE', ...(q.groupId && { id: q.groupId }) },
    // ustoz bo'yicha filtr: o'z guruhlari va yordamchi sifatida o'tadigan darslari
    ...(q.teacherId && { OR: [{ group: { teacherId: q.teacherId } }, { assistantId: q.teacherId }] }),
    ...(q.roomId && { OR: [{ roomId: q.roomId }, { roomId: null, group: { roomId: q.roomId } }] }),
  };
  const slots = await prisma.scheduleSlot.findMany({
    where,
    include: {
      room: true,
      assistant: { select: personSelect },
      group: { select: { id: true, name: true, teacher: { select: personSelect }, course: { select: { name: true } }, room: true } },
    },
    orderBy: [{ weekday: 'asc' }, { startTime: 'asc' }],
  });
  res.json(slots);
});

/** Barcha guruhlardagi vaqtincha o'zgarishlar (o'tib ketmaganlari) */
scheduleRouter.get('/moves', async (_req, res) => {
  res.json(await upcomingMoves({}));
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

scheduleRouter.delete('/:id', async (req, res) => {
  await prisma.$transaction(async (tx) => {
    const s = await tx.scheduleSlot.delete({ where: { id: req.params.id } });
    await audit(tx, req.auth!.userId, 'schedule.delete', 'ScheduleSlot', s.id, { groupId: s.groupId, weekday: s.weekday });
    notifySchedule(s.groupId, s.weekday, s.startTime, s.endTime, true);
  });
  res.status(204).end();
});
