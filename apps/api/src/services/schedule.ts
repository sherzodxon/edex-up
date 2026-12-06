import { prisma, type Prisma } from '@edex/db';
import { uz } from '@edex/shared';
import { HttpError } from '../lib/http';
import { findConflicts, type Conflict, type SlotLike } from './schedule-conflict';

/** Faol guruhlardagi slotlar, amaldagi xona va ustoz bilan. */
async function loadSlots(where: Prisma.ScheduleSlotWhereInput): Promise<SlotLike[]> {
  const rows = await prisma.scheduleSlot.findMany({
    where: { ...where, group: { status: 'ACTIVE' } },
    include: { group: { select: { name: true, teacherId: true, roomId: true } } },
  });
  return rows.map((s) => ({
    id: s.id,
    groupId: s.groupId,
    groupName: s.group.name,
    weekday: s.weekday,
    startTime: s.startTime,
    endTime: s.endTime,
    roomId: s.roomId ?? s.group.roomId,
    // darsni yordamchi o'tsa — u band (asosiy ustoz emas)
    teacherId: s.assistantId ?? s.group.teacherId,
  }));
}

function conflictError({ kind, slot }: Conflict) {
  return new HttpError(
    409,
    uz.errors.scheduleConflict(kind, slot.groupName, uz.weekdays[slot.weekday], slot.startTime, slot.endTime),
  );
}

export async function assertSlotFree(candidate: SlotLike) {
  const hit = findConflicts(candidate, await loadSlots({ weekday: candidate.weekday }))[0];
  if (hit) throw conflictError(hit);
}

/** Guruh ustozi/xonasi o'zgarganda uning barcha slotlari qayta tekshiriladi. */
export async function assertGroupSlotsFree(groupId: string, teacherId: string | null, roomId: string | null) {
  const own = await prisma.scheduleSlot.findMany({ where: { groupId } });
  if (!own.length) return;
  const others = await loadSlots({ groupId: { not: groupId }, weekday: { in: [...new Set(own.map((s) => s.weekday))] } });
  for (const s of own) {
    const hit = findConflicts({ ...s, groupName: '', roomId: s.roomId ?? roomId, teacherId: s.assistantId ?? teacherId }, others)[0];
    if (hit) throw conflictError(hit);
  }
}
