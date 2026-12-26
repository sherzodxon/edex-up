/** Bitta darsni vaqtincha boshqa kun/vaqtga ko'chirish. Haftalik jadval o'zgarmaydi; qoidani `lessonsOn` (shared) qo'llaydi. */
import { prisma, type Prisma } from '@edex/db';
import {
  addDays,
  canEditDate,
  dateOf,
  dayOf,
  EDIT_WINDOW_DAYS,
  formatDateOnly,
  lessonsOn,
  todayTashkent,
  uz,
  weekdayOf,
  type LessonMoveInput,
  type LessonMoveOptions,
  type LessonMoveRow,
  type WeekView,
} from '@edex/shared';
import { audit } from '../lib/audit';
import { HttpError, notFound } from '../lib/http';
import { movesSelect, personSelect } from '../lib/selects';
import { adminIds, notifyLater } from './notify';
import { assertFreeOn } from './schedule';
import { later, parentMove } from './telegram/parents';

const e = uz.lessonMove.errors;
const MAX_DAYS = 60;
/** Ko'chirish oynasida shuncha kun oldinga darslar ko'rsatiladi */
const AHEAD_DAYS = 35;

type Actor = { id: string; isAdmin: boolean };
const at = (date: string, time: string) => new Date(`${date}T${time}:00+05:00`);
const when = (date: string, start: string, end: string) => `${formatDateOnly(date)} (${uz.weekdays[weekdayOf(date)]}) ${start}–${end}`;

const include = {
  room: true,
  createdBy: { select: { firstName: true, lastName: true } },
  slot: { select: { startTime: true, endTime: true, group: { select: { id: true, name: true } } } },
} satisfies Prisma.LessonMoveInclude;
type MoveDb = Prisma.LessonMoveGetPayload<{ include: typeof include }>;

const cancellable = (m: { fromDate: Date; toDate: Date; startTime: string; slot: { startTime: string } }, now: Date) =>
  at(dayOf(m.toDate), m.startTime) > now && at(dayOf(m.fromDate), m.slot.startTime) > now;

const toRow = (m: MoveDb, now: Date): LessonMoveRow => ({
  id: m.id,
  fromDate: dayOf(m.fromDate),
  toDate: dayOf(m.toDate),
  startTime: m.startTime,
  endTime: m.endTime,
  roomId: m.roomId,
  room: m.room,
  reason: m.reason,
  oldStart: m.slot.startTime,
  oldEnd: m.slot.endTime,
  group: m.slot.group,
  authorName: m.createdBy ? `${m.createdBy.firstName} ${m.createdBy.lastName}` : null,
  canCancel: cancellable(m, now),
});

/** Asl yoki yangi sanasi hali o'tmagan ko'chirishlar. */
export async function upcomingMoves(group: Prisma.GroupWhereInput): Promise<LessonMoveRow[]> {
  const gte = new Date(todayTashkent());
  const rows = await prisma.lessonMove.findMany({
    where: { slot: { group: { ...group, status: 'ACTIVE' } }, OR: [{ fromDate: { gte } }, { toDate: { gte } }] },
    include,
    orderBy: [{ toDate: 'asc' }, { startTime: 'asc' }],
  });
  const now = new Date();
  return rows.map((m) => toRow(m, now));
}

const groupSelect = {
  id: true,
  name: true,
  status: true,
  startDate: true,
  endDate: true,
  teacherId: true,
  roomId: true,
  slots: {
    select: { id: true, weekday: true, startTime: true, endTime: true, roomId: true, assistantId: true, moves: { select: { id: true, ...movesSelect.select } } },
  },
} satisfies Prisma.GroupSelect;

/** Ko'chirsa bo'ladigan yaqin darslar: davomati va bahosi yo'q, dam olish kuni emas (ko'chirilgani — hali o'tmagan bo'lsa). */
export async function moveOptions(groupId: string): Promise<LessonMoveOptions> {
  const today = todayTashkent();
  const from = addDays(today, -EDIT_WINDOW_DAYS);
  const range = { gte: new Date(from), lte: new Date(addDays(today, AHEAD_DAYS)) };
  const [group, holidays, marked, graded, rooms] = await Promise.all([
    prisma.group.findUniqueOrThrow({ where: { id: groupId }, select: groupSelect }),
    prisma.holiday.findMany({ where: { date: range }, select: { date: true } }),
    prisma.attendance.findMany({ where: { groupId, date: range }, select: { date: true }, distinct: ['date'] }),
    prisma.lessonGrade.findMany({ where: { groupId, date: range }, select: { date: true }, distinct: ['date'] }),
    prisma.room.findMany({ orderBy: { name: 'asc' } }),
  ]);
  const skip = new Set([...holidays, ...marked, ...graded].map((x) => dayOf(x.date)));
  const lessons: LessonMoveOptions['lessons'] = [];
  for (let i = 0; i <= AHEAD_DAYS + EDIT_WINDOW_DAYS; i++) {
    const date = addDays(from, i);
    if (skip.has(date) || !inGroup(group, date)) continue;
    for (const s of group.slots) {
      if (s.weekday !== weekdayOf(date)) continue;
      const m = s.moves.find((x) => dayOf(x.fromDate) === date);
      const row = { slotId: s.id, date, startTime: s.startTime, endTime: s.endTime };
      if (!m) lessons.push(row);
      else if (at(dayOf(m.toDate), m.startTime) > new Date()) lessons.push({ ...row, moved: { toDate: dayOf(m.toDate), startTime: m.startTime, endTime: m.endTime } });
    }
  }
  return { lessons, rooms };
}

/** Bir hafta darslari aniq sanalarda. Admin — hammasi, ustoz — o'z (va yordamchi bo'lgan) guruhlari; `all` — band vaqtlar uchun. */
export async function weekView(actor: Actor, date = todayTashkent(), now = new Date()): Promise<WeekView> {
  const from = addDays(date, 1 - weekdayOf(date));
  const dates = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const range = { gte: new Date(from), lte: new Date(dates[6]!) };
  const [slots, holidays, marked, graded, rooms] = await Promise.all([
    prisma.scheduleSlot.findMany({
      where: { group: { status: 'ACTIVE' } },
      include: {
        room: true,
        assistant: { select: personSelect },
        moves: { select: { id: true, ...movesSelect.select } },
        group: {
          select: {
            name: true, startDate: true, endDate: true, teacherId: true, roomId: true, room: true,
            teacher: { select: personSelect },
            course: { select: { id: true, name: true } },
            assistants: { select: { userId: true } },
            _count: { select: { students: { where: { leftAt: null } } } },
          },
        },
      },
    }),
    prisma.holiday.findMany({ where: { date: range }, select: { date: true, title: true } }),
    prisma.attendance.findMany({ where: { date: range }, select: { groupId: true, date: true }, distinct: ['groupId', 'date'] }),
    prisma.lessonGrade.findMany({ where: { date: range }, select: { groupId: true, date: true }, distinct: ['groupId', 'date'] }),
    prisma.room.findMany({ orderBy: { name: 'asc' } }),
  ]);
  const off = new Set(holidays.map((h) => dayOf(h.date)));
  const held = new Set([...marked, ...graded].map((x) => `${x.groupId}|${dayOf(x.date)}`));
  const today = dateOf(now);

  const rows = dates
    .filter((d) => !off.has(d))
    .flatMap((day) =>
      slots
        .filter((s) => inGroup(s.group, day))
        .flatMap((slot) =>
          lessonsOn([slot], day).map((s) => {
            const fromDate = s.movedFrom ?? day;
            const { group } = slot;
            const locked =
              !actor.isAdmin && group.teacherId !== actor.id ? ('notOwner' as const)
              : held.has(`${slot.groupId}|${day}`) ? ('marked' as const)
              : s.movedFrom && at(day, s.startTime) <= now ? ('started' as const)
              : fromDate < today && !canEditDate(fromDate, today, actor.isAdmin) ? ('old' as const)
              : null;
            return {
              id: `${slot.id}|${fromDate}`,
              groupId: slot.groupId,
              groupName: group.name,
              date: day,
              fromDate,
              startTime: s.startTime,
              endTime: s.endTime,
              roomId: s.roomId ?? group.roomId,
              teacherId: slot.assistantId ?? group.teacherId,
              more: {
                slotId: slot.id,
                oldStart: slot.startTime,
                oldEnd: slot.endTime,
                usualRoomId: slot.roomId ?? group.roomId,
                moveId: s.movedFrom ? slot.moves.find((m) => dayOf(m.fromDate) === fromDate)!.id : null,
                room: s.room ?? group.room,
                teacher: slot.assistant ?? group.teacher,
                groupTeacherId: group.teacherId,
                course: group.course,
                students: group._count.students,
                locked,
              },
              mine: actor.isAdmin || group.teacherId === actor.id || group.assistants.some((a) => a.userId === actor.id),
            };
          }),
        ),
    );
  return {
    from,
    lessons: rows.filter((r) => r.mine).map(({ more, mine: _, ...r }) => ({ ...r, ...more })),
    all: rows.map(({ more: _m, mine: _, ...r }) => r),
    holidays: holidays.map((h) => ({ date: dayOf(h.date), title: h.title })),
    rooms,
  };
}

const inGroup = (g: { startDate: Date; endDate: Date | null }, date: string) => date >= dayOf(g.startDate) && (!g.endDate || date <= dayOf(g.endDate));

type MoveNotice = { slot: { id: string; assistantId: string | null }; fromDate: string; title: string; body: string; cancelled: boolean };

async function notifyMove(group: { id: string; name: string; teacherId: string | null }, actor: Actor, { slot, fromDate, title, body, cancelled }: MoveNotice) {
  const [students, admins] = await Promise.all([
    prisma.groupStudent.findMany({ where: { groupId: group.id, leftAt: null }, select: { studentId: true } }),
    actor.isAdmin ? [] : adminIds('STUDY'),
  ]);
  const ids = [...students.map((s) => s.studentId), ...admins, group.teacherId, slot.assistantId].filter((id): id is string => !!id && id !== actor.id);
  notifyLater(ids, { kind: 'SCHEDULE', title, body, data: { screen: 'group', id: group.id } });
  later(parentMove({ slotId: slot.id, fromDate, studentIds: students.map((s) => s.studentId), title, body, cancelled }));
}

export async function moveLesson(groupId: string, actor: Actor, d: LessonMoveInput, now = new Date()): Promise<LessonMoveRow> {
  const group = await prisma.group.findUniqueOrThrow({ where: { id: groupId }, select: groupSelect });
  const slot = group.slots.find((s) => s.id === d.slotId);
  if (!slot || group.status !== 'ACTIVE' || slot.weekday !== weekdayOf(d.fromDate) || !inGroup(group, d.fromDate)) throw new HttpError(400, e.noLesson);

  const today = dateOf(now);
  if (d.fromDate < today && !canEditDate(d.fromDate, today, actor.isAdmin)) throw new HttpError(403, e.tooOld(EDIT_WINDOW_DAYS));
  if (at(d.toDate, d.startTime) <= now) throw new HttpError(400, e.past);
  if (d.toDate > addDays(d.fromDate, MAX_DAYS)) throw new HttpError(400, e.tooFar(MAX_DAYS));
  if (!inGroup(group, d.toDate)) throw new HttpError(400, e.outside);
  const roomId = d.roomId || null;
  const usualRoom = slot.roomId ?? group.roomId;
  if (d.fromDate === d.toDate && d.startTime === slot.startTime && d.endTime === slot.endTime && (roomId ?? usualRoom) === usualRoom) throw new HttpError(400, e.same);

  const holidays = (await prisma.holiday.findMany({ where: { date: { in: [new Date(d.fromDate), new Date(d.toDate)] } }, select: { date: true } })).map((h) => dayOf(h.date));
  if (holidays.includes(d.fromDate)) throw new HttpError(400, e.noLesson);
  if (holidays.includes(d.toDate)) throw new HttpError(400, e.holiday);

  // allaqachon ko'chirilgan bo'lsa — yangisi bilan almashadi (dars hali o'tmagan bo'lsa)
  const previous = slot.moves.find((m) => dayOf(m.fromDate) === d.fromDate);
  if (previous && at(dayOf(previous.toDate), previous.startTime) <= now) throw new HttpError(409, e.started);
  const heldOn = previous ? dayOf(previous.toDate) : d.fromDate;
  const onDay = { where: { groupId, date: new Date(heldOn) } };
  if ((await prisma.attendance.count(onDay)) || (await prisma.lessonGrade.count(onDay))) throw new HttpError(409, e.marked);

  // davomat, baho va reja kun bo'yicha: bir kunda ikkita dars bo'lib qolmasin
  if (d.toDate !== d.fromDate) {
    const others = group.slots.map((s) => (s.id === slot.id ? { ...s, moves: s.moves.filter((m) => m !== previous) } : s));
    if (lessonsOn(others, d.toDate).length) throw new HttpError(409, e.busyDay);
  }
  await assertFreeOn(d.toDate, {
    id: slot.id,
    groupId,
    groupName: group.name,
    weekday: weekdayOf(d.toDate),
    startTime: d.startTime,
    endTime: d.endTime,
    roomId: roomId ?? usualRoom,
    teacherId: slot.assistantId ?? group.teacherId,
  });

  const data = { toDate: new Date(d.toDate), startTime: d.startTime, endTime: d.endTime, roomId, reason: d.reason, createdById: actor.id };
  const row = await prisma.$transaction(async (tx) => {
    const key = { slotId: slot.id, fromDate: new Date(d.fromDate) };
    const m = await tx.lessonMove.upsert({ where: { slotId_fromDate: key }, create: { ...key, ...data }, update: data, include });
    await audit(tx, actor.id, 'lesson.move', 'Group', groupId, d);
    return m;
  });
  const from = when(d.fromDate, slot.startTime, slot.endTime);
  await notifyMove(group, actor, {
    slot,
    fromDate: d.fromDate,
    title: uz.notify.moveTitle(group.name, d.toDate !== d.fromDate),
    body: uz.notify.moveBody(from, when(d.toDate, d.startTime, d.endTime), row.room?.name ?? null, d.reason),
    cancelled: false,
  });
  return toRow(row, now);
}

export async function cancelMove(groupId: string, actor: Actor, id: string, now = new Date()) {
  const m = await prisma.lessonMove.findFirst({
    where: { id, slot: { groupId } },
    include: { slot: { include: { group: { select: { id: true, name: true, teacherId: true, roomId: true } } } } },
  });
  if (!m) throw notFound();
  if (!cancellable(m, now)) throw new HttpError(409, e.started);
  const [from, to] = [dayOf(m.fromDate), dayOf(m.toDate)];
  if (await prisma.holiday.findUnique({ where: { date: m.fromDate } })) throw new HttpError(409, e.holiday);
  const { slot } = m;
  // asl vaqti orada boshqa darsga berilgan bo'lishi mumkin
  await assertFreeOn(from, {
    id: slot.id,
    groupId,
    groupName: slot.group.name,
    weekday: slot.weekday,
    startTime: slot.startTime,
    endTime: slot.endTime,
    roomId: slot.roomId ?? slot.group.roomId,
    teacherId: slot.assistantId ?? slot.group.teacherId,
  });
  await prisma.$transaction(async (tx) => {
    await tx.lessonMove.delete({ where: { id } });
    await audit(tx, actor.id, 'lesson.moveCancel', 'Group', groupId, { fromDate: from, toDate: to });
  });
  await notifyMove(slot.group, actor, {
    slot,
    fromDate: from,
    title: uz.notify.moveCancelTitle(slot.group.name),
    body: uz.notify.moveCancelBody(when(to, m.startTime, m.endTime), when(from, slot.startTime, slot.endTime)),
    cancelled: true,
  });
}
