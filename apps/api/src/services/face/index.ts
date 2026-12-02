import { prisma } from '@edex/db';
import { uz } from '@edex/shared';
import { HttpError } from '../../lib/http';
import { faceAdapter } from './adapter';
import { matchingGroups, tashkentMoment } from './rules';
import { markAttendance } from '../attendance';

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

  const { date } = tashkentMoment(p.occurredAt);
  const dayStart = new Date(`${date}T00:00:00+05:00`);
  const memberships = await prisma.groupStudent.findMany({
    where: { studentId: student.id, joinedAt: { lte: p.occurredAt }, OR: [{ leftAt: null }, { leftAt: { gte: dayStart } }], group: { status: 'ACTIVE' } },
    select: { group: { select: { id: true, name: true, slots: { select: { weekday: true, startTime: true, endTime: true } } } } },
  });
  const slots = memberships.flatMap((m) => m.group.slots.map((s) => ({ ...s, groupId: m.group.id })));
  const groupIds = matchingGroups(slots, p.occurredAt);
  if (!groupIds.length) return log({ studentId: student.id, result: 'NO_LESSON' });

  const marked = await prisma.$transaction(async (tx) => {
    const done: string[] = [];
    for (const groupId of groupIds) {
      const w = await markAttendance(tx, {
        groupId,
        date,
        records: [{ studentId: student.id, status: 'PRESENT' }],
        actorId: null,
        source: 'FACE',
        onlyIfEmpty: true,
      });
      if (w.length) done.push(groupId);
    }
    return done;
  });
  const names = memberships.filter((m) => marked.includes(m.group.id)).map((m) => m.group.name);
  return log({ studentId: student.id, result: marked.length ? 'MARKED' : 'ALREADY', groups: names });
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
