import { prisma } from '@edex/db';
import { uz, lessonsOn } from '@edex/shared';
import { HttpError } from '../../lib/http';
import { faceAdapter } from './adapter';
import { matchingGroups, tashkentMoment } from './rules';
import { markAttendance } from '../attendance';
import { later, parentAttendance } from '../telegram/parents';
import { movesSelect } from '../../lib/selects';

/**
 * Terminal qaydini qayta ishlash: o'quvchini topadi, shu vaqtda darsi bor guruhlarida "Keldi" qo'yadi.
 * Mavjud belgi (ustoz qo'ygan yoki oldingi qayd) o'zgartirilmaydi.
 */
export async function processFaceEvent(p: { deviceId: string | null; personId: string; occurredAt: Date; simulated?: boolean; externalId?: string | null }) {
  // push va pull bir qaydni ikki marta yubormasin
  if (p.deviceId && p.externalId) {
    const seen = await prisma.faceEvent.findUnique({ where: { deviceId_externalId: { deviceId: p.deviceId, externalId: p.externalId } } });
    if (seen) return seen;
  }
  const log = (data: { studentId: string | null; result: 'MARKED' | 'ALREADY' | 'NO_LESSON' | 'UNKNOWN'; groups?: string[] }) =>
    prisma.faceEvent.create({
      data: {
        deviceId: p.deviceId,
        personId: p.personId,
        occurredAt: p.occurredAt,
        simulated: p.simulated ?? false,
        externalId: p.externalId ?? null,
        studentId: data.studentId,
        result: data.result,
        groups: data.groups ?? [],
      },
    });

  // Terminal soati biroz farq qilishi mumkin; undan ko'p kelajak — xato (davomat oldindan qo'yilmasin)
  if (p.occurredAt.getTime() > Date.now() + 10 * 60_000) throw new HttpError(400, uz.errors.invalidDate);

  const student = await prisma.user.findFirst({ where: { id: p.personId, role: 'STUDENT', isActive: true }, select: { id: true } });
  if (!student) return log({ studentId: null, result: 'UNKNOWN' });

  const names = await autoMarkPresent(student.id, p.occurredAt, 'FACE');
  if (!names) return log({ studentId: student.id, result: 'NO_LESSON' });
  return log({ studentId: student.id, result: names.length ? 'MARKED' : 'ALREADY', groups: names });
}

/**
 * Vaqtga mos darslarda (boshlanishdan 60 daqiqa oldin — tugashigacha) "Keldi" qo'yadi; mavjud belgi o'zgarmaydi.
 * Face ID va lokatsiya («keldim») uchun umumiy. null — mos dars yo'q, aks holda yozilgan guruhlar nomi.
 */
export async function autoMarkPresent(studentId: string, at: Date, source: 'FACE' | 'GEO'): Promise<string[] | null> {
  const { date } = tashkentMoment(at);
  if (await prisma.holiday.findUnique({ where: { date: new Date(date) } })) return null;
  const dayStart = new Date(`${date}T00:00:00+05:00`);
  const memberships = await prisma.groupStudent.findMany({
    where: { studentId, joinedAt: { lte: at }, OR: [{ leftAt: null }, { leftAt: { gte: dayStart } }], status: { not: 'FROZEN' }, group: { status: 'ACTIVE' } },
    select: { group: { select: { id: true, name: true, slots: { select: { weekday: true, startTime: true, endTime: true, moves: movesSelect } } } } },
  });
  const slots = memberships.flatMap((m) => lessonsOn(m.group.slots, date).map((s) => ({ ...s, groupId: m.group.id })));
  const groupIds = matchingGroups(slots, at);
  if (!groupIds.length) return null;

  const marked = await prisma.$transaction(async (tx) => {
    const done: string[] = [];
    for (const groupId of groupIds) {
      const w = await markAttendance(tx, {
        groupId,
        date,
        records: [{ studentId, status: 'PRESENT' }],
        actorId: null,
        source,
        onlyIfEmpty: true,
      });
      if (w.length) done.push(groupId);
    }
    return done;
  });
  for (const groupId of marked) later(parentAttendance({ groupId, date, records: [{ studentId, status: 'PRESENT' }], at }));
  return memberships.filter((m) => marked.includes(m.group.id)).map((m) => m.group.name);
}

/** O'quvchi rasmini barcha faol terminallarga yuklash; holat FaceEnrollment'da. */
export async function syncStudentFace(studentId: string) {
  const [student, devices] = await Promise.all([
    prisma.user.findUnique({
      where: { id: studentId },
      select: { id: true, firstName: true, lastName: true, studentProfile: { select: { facePhoto: true } } },
    }),
    prisma.faceDevice.findMany({ where: { isActive: true } }),
  ]);
  const photo = student?.studentProfile?.facePhoto;
  if (!student) return;
  const adapter = faceAdapter();
  for (const device of devices) {
    let status: 'SYNCED' | 'FAILED' = 'SYNCED';
    let error: string | null = null;
    try {
      if (photo) await adapter.enroll(device, { id: student.id, name: `${student.firstName} ${student.lastName}` }, photo);
      else await adapter.remove(device, student.id);
    } catch (e) {
      status = 'FAILED';
      error = (e as Error).message.slice(0, 500);
    }
    if (!photo && status === 'SYNCED') {
      await prisma.faceEnrollment.deleteMany({ where: { deviceId: device.id, studentId } });
      continue;
    }
    await prisma.faceEnrollment.upsert({
      where: { deviceId_studentId: { deviceId: device.id, studentId } },
      create: { deviceId: device.id, studentId, status, error },
      update: { status, error },
    });
  }
}

/** Fon rejimida: javobni kutdirmaydi, xato logga. */
export function syncLater(studentId: string) {
  syncStudentFace(studentId).catch((e) => console.error('syncStudentFace', e));
}
