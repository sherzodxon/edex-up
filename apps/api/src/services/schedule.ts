import { prisma, type Prisma } from '@edex/db';
import { findConflicts, lessonsOn, uz, type Conflict, type SlotLike } from '@edex/shared';
import { HttpError } from '../lib/http';
import { movesSelect, slotsOnDay } from '../lib/selects';

/** Faol guruhlardagi slotlar, amaldagi xona va ustoz bilan. */
async function loadSlots(where: Prisma.ScheduleSlotWhereInput, date?: string): Promise<SlotLike[]> {
  const rows = await prisma.scheduleSlot.findMany({
    where: { ...where, group: { status: 'ACTIVE' } },
    include: { moves: movesSelect, group: { select: { name: true, teacherId: true, roomId: true } } },
  });
  return (date ? lessonsOn(rows, date) : rows).map((s) => ({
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

/** Bitta kunga ko'chirilayotgan dars: o'sha kungi haqiqiy darslar bilan (boshqa ko'chirilganlari ham) solishtiriladi. */
export async function assertFreeOn(date: string, candidate: SlotLike) {
  const hit = findConflicts(candidate, await loadSlots(slotsOnDay(date), date))[0];
  if (hit) throw conflictError(hit);
}

// shortcut: doimiy slot faqat haftalik jadval bilan solishtiriladi; vaqtincha ko'chirilgan dars bilan to'qnashuv ko'p chiqsa, uni ham qo'shish kerak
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

/** Bitta guruhning tanlangan kunlardagi darslari yangi vaqt/xonada bo'shmi (o'zlari bilan solishtirilmaydi). */
export async function assertSlotsFree(slots: SlotLike[]) {
  const others = await loadSlots({ id: { notIn: slots.map((s) => s.id!) }, weekday: { in: slots.map((s) => s.weekday) } });
  for (const [i, s] of slots.entries()) {
    const hit = findConflicts(s, [...others, ...slots.slice(i + 1)])[0];
    if (hit) throw conflictError(hit);
  }
}
