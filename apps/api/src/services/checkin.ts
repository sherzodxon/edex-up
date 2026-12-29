import { prisma } from '@edex/db';
import {
  checkPlace,
  dateOf,
  distanceM,
  lateTeachers,
  teacherLate,
  uz,
  type CheckInRow,
  type CheckKind,
  type HayitDates,
  type MyCheckIns,
  lessonsOn,
} from '@edex/shared';
import { HttpError } from '../lib/http';
import { autoMarkPresent } from './face';
import { tashkentMoment } from './face/rules';
import { adminIds, notify } from './notify';
import { movesSelect, slotsOnDay } from '../lib/selects';

const t = uz.checkin;
/** Bir xil tugma qayta bosilsa (tarmoq takrori) — yangi qayd yozilmaydi */
const REPEAT_MS = 2 * 60_000;

export const branchSettings = async () =>
  (await prisma.branchSettings.findUnique({ where: { id: 1 } })) ?? { id: 1, latitude: null, longitude: null, radiusM: 150, teacherLateMinutes: 10, supportTelegram: null, aiTeacherWeekly: 40, aiStudentWeekly: 10, leadFormEnabled: false, coinBlockDay: null, shopBlockDay: null, teacherCoins: true, ramazonDate: null, qurbonDate: null };

export async function hayitDates(): Promise<HayitDates> {
  const { ramazonDate, qurbonDate } = await branchSettings();
  return { ramazon: ramazonDate && dateOf(ramazonDate), qurbon: qurbonDate && dateOf(qurbonDate) };
}

/** Tashkent kuni: [00:00, 24:00) UTC'da */
function dayRange(now: Date) {
  const { date } = tashkentMoment(now);
  const gte = new Date(`${date}T00:00:00+05:00`);
  return { date, day: new Date(`${date}T00:00:00Z`), at: { gte, lt: new Date(gte.getTime() + 24 * 3600_000) } };
}

const rowSelect = { id: true, kind: true, at: true, distanceM: true, accuracyM: true, lateMinutes: true, groups: true } as const;
const toRow = (r: { at: Date } & Omit<CheckInRow, 'at'>): CheckInRow => ({ ...r, at: r.at.toISOString() });

/** Bugungi oxirgi holat: «keldim/ketdim» yoki Face ID qaydi (o'quvchi terminaldan o'tgan — kelgan). */
export async function myCheckIns(userId: string, now = new Date()): Promise<MyCheckIns> {
  const b = await branchSettings();
  const { at } = dayRange(now);
  const [row, face] = await Promise.all([
    prisma.checkIn.findFirst({ where: { userId, at }, orderBy: { at: 'desc' }, select: { kind: true, at: true, lateMinutes: true } }),
    prisma.faceEvent.findFirst({ where: { studentId: userId, occurredAt: at }, orderBy: { occurredAt: 'desc' }, select: { occurredAt: true } }),
  ]);
  const last =
    face && (!row || face.occurredAt > row.at)
      ? { kind: 'IN' as const, at: face.occurredAt.toISOString(), via: 'FACE' as const, lateMinutes: null }
      : row
        ? { kind: row.kind, at: row.at.toISOString(), via: 'GEO' as const, lateMinutes: row.lateMinutes }
        : null;
  return { enabled: b.latitude != null, last };
}

/** Ustozning bugungi darslari (darsni yordamchi o'tsa — yordamchiniki) */
async function teacherSlotsToday(userId: string, date: string, day: Date) {
  const rows = await prisma.scheduleSlot.findMany({
    where: {
      AND: slotsOnDay(date),
      group: { status: 'ACTIVE', startDate: { lte: day } },
      OR: [{ assistantId: userId }, { assistantId: null, group: { teacherId: userId } }],
    },
    select: { weekday: true, startTime: true, moves: movesSelect },
  });
  return lessonsOn(rows, date);
}

/** «Keldim» / «Ketdim». Vaqt — server vaqti; o'quvchi «keldim»i darsga "Keldi" qo'yadi (Face ID qoidasi). */
export async function checkIn(user: { id: string; role: string }, d: { kind: CheckKind; latitude: number; longitude: number; accuracy: number; mocked?: boolean }, now = new Date()): Promise<CheckInRow> {
  if (d.mocked) throw new HttpError(400, t.mocked);
  const b = await branchSettings();
  if (b.latitude == null || b.longitude == null) throw new HttpError(409, t.disabled);
  const distance = distanceM({ latitude: b.latitude, longitude: b.longitude }, d);
  const accuracy = Math.round(d.accuracy);
  const err = checkPlace(d.kind, distance, accuracy, b.radiusM);
  if (err === 'INACCURATE') throw new HttpError(400, t.inaccurate(accuracy));
  if (err === 'OUTSIDE') throw new HttpError(400, t.outside(distance));
  if (err === 'INSIDE') throw new HttpError(400, t.inside);

  const repeat = await prisma.checkIn.findFirst({
    where: { userId: user.id, kind: d.kind, at: { gte: new Date(now.getTime() - REPEAT_MS) } },
    select: rowSelect,
  });
  if (repeat) return toRow(repeat);

  const today = dayRange(now);
  let groups: string[] = [];
  let lateMinutes: number | null = null;
  if (d.kind === 'IN' && user.role === 'STUDENT') groups = (await autoMarkPresent(user.id, now, 'GEO')) ?? [];
  if (d.kind === 'IN' && user.role === 'TEACHER') {
    const first = !(await prisma.checkIn.count({ where: { userId: user.id, kind: 'IN', at: today.at } }));
    const holiday = await prisma.holiday.findUnique({ where: { date: today.day } });
    if (first && !holiday) {
      const m = tashkentMoment(now);
      const slots = await teacherSlotsToday(user.id, m.date, today.day);
      lateMinutes = teacherLate(slots.map((s) => s.startTime), m.minute, b.teacherLateMinutes);
    }
  }
  const row = await prisma.checkIn.create({
    data: { userId: user.id, kind: d.kind, at: now, latitude: d.latitude, longitude: d.longitude, accuracyM: accuracy, distanceM: distance, lateMinutes, groups },
    select: rowSelect,
  });
  return toRow(row);
}

/** Dars boshlanganiga mezon daqiqasi bo'lsa ham ustoz «keldim» bosmagan — adminlarga va ustozga (kuniga bir marta). */
export async function runLateTeacherAlerts(now = new Date()) {
  const b = await branchSettings();
  if (b.latitude == null || b.teacherLateMinutes == null) return;
  const { date, minute } = tashkentMoment(now);
  const today = dayRange(now);
  if (await prisma.holiday.findUnique({ where: { date: today.day } })) return;
  const slots = await prisma.scheduleSlot.findMany({
    where: { ...slotsOnDay(date), group: { status: 'ACTIVE', startDate: { lte: today.day } } },
    select: { weekday: true, moves: movesSelect, startTime: true, endTime: true, assistantId: true, group: { select: { id: true, name: true, teacherId: true } } },
  });
  const rows = lessonsOn(slots, date).map((s) => ({ ...s, teacherId: s.assistantId ?? s.group.teacherId }));
  const arrived = new Set(
    (await prisma.checkIn.findMany({ where: { kind: 'IN', at: today.at }, select: { userId: true }, distinct: ['userId'] })).map((c) => c.userId),
  );
  const late = lateTeachers(rows, minute, b.teacherLateMinutes, arrived);
  if (!late.length) return;
  const [admins, users] = await Promise.all([
    adminIds('STUDY'),
    prisma.user.findMany({ where: { id: { in: late.map((s) => s.teacherId!) }, isActive: true }, select: { id: true, firstName: true, lastName: true } }),
  ]);
  for (const s of late) {
    const u = users.find((x) => x.id === s.teacherId);
    if (!u) continue;
    const [h, m] = s.startTime.split(':').map(Number);
    const data = { screen: 'group' as const, id: s.group.id };
    await notify(admins, {
      kind: 'TASK',
      title: t.lateTitle(`${u.firstName} ${u.lastName}`),
      body: t.lateBody(s.group.name, s.startTime, minute - (h * 60 + m)),
      data,
      dedupeKey: `late:${u.id}:${today.date}`,
    });
    await notify([u.id], { kind: 'TASK', title: t.selfLateTitle, body: t.selfLateBody(s.group.name, s.startTime), data, dedupeKey: `late-self:${u.id}:${today.date}` });
  }
}
