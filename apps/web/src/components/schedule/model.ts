import { mergeSlots, uz, type ScheduleItem, type SlotLike } from '@edex/shared';

/** Slot amaldagi xonasi va ustozi bilan (to'qnashuv tekshiruvi uchun) */
export type LiveSlot = SlotLike & { id: string; item: ScheduleItem };
/** Jadvaldagi bitta karta: guruhning bir xil vaqtli kunlari */
export type Lesson = { key: string; slots: LiveSlot[]; startTime: string; endTime: string; roomId: string | null; item: ScheduleItem };
export type Change = { startTime: string; endTime: string; roomId: string | null };

export const toLive = (s: ScheduleItem): LiveSlot => ({
  id: s.id,
  groupId: s.groupId,
  groupName: s.group.name,
  weekday: s.weekday,
  startTime: s.startTime,
  endTime: s.endTime,
  roomId: s.roomId ?? s.group.room?.id ?? null,
  teacherId: s.assistantId ?? s.group.teacher?.id ?? null,
  item: s,
});

export const toLessons = (slots: LiveSlot[]): Lesson[] =>
  mergeSlots(slots).map((g) => ({ key: g[0].id, slots: g, startTime: g[0].startTime, endTime: g[0].endTime, roomId: g[0].roomId, item: g[0].item }));

export const teacherOf = (s: ScheduleItem) => s.assistant ?? s.group.teacher;
export const daysLabel = (slots: { weekday: number }[]) => slots.map((s) => uz.weekdaysShort[s.weekday]).join(', ');

/** Kurs ranglari: chekka chiziq, fon, matn. Rang kursga biriktirilgan — filtr yoki kun almashsa o'zgarmaydi. */
const TONES = [
  { card: 'bg-brand-50 ring-brand-200 border-brand-600', text: 'text-brand-800', dot: 'bg-brand-600' },
  { card: 'bg-violet-50 ring-violet-200 border-violet-600', text: 'text-violet-800', dot: 'bg-violet-600' },
  { card: 'bg-amber-50 ring-amber-200 border-amber-500', text: 'text-amber-800', dot: 'bg-amber-500' },
  { card: 'bg-sky-50 ring-sky-200 border-sky-600', text: 'text-sky-800', dot: 'bg-sky-600' },
  { card: 'bg-rose-50 ring-rose-200 border-rose-600', text: 'text-rose-800', dot: 'bg-rose-600' },
  { card: 'bg-teal-50 ring-teal-200 border-teal-600', text: 'text-teal-800', dot: 'bg-teal-600' },
  { card: 'bg-orange-50 ring-orange-200 border-orange-600', text: 'text-orange-800', dot: 'bg-orange-600' },
  { card: 'bg-indigo-50 ring-indigo-200 border-indigo-600', text: 'text-indigo-800', dot: 'bg-indigo-600' },
  { card: 'bg-fuchsia-50 ring-fuchsia-200 border-fuchsia-600', text: 'text-fuchsia-800', dot: 'bg-fuchsia-600' },
];
const PLAIN = { card: 'bg-sand-50 ring-sand-200 border-sand-400', text: 'text-ink-soft', dot: 'bg-sand-400' };
export type Tone = typeof PLAIN;

/** Kurs id → rang (id vaqt bo'yicha o'sadi: yangi kurs eskilarining rangini o'zgartirmaydi). shortcut: 9 dan ko'p kursda ranglar takrorlanadi. */
export function courseTones(courseIds: (string | undefined)[]) {
  const ids = [...new Set(courseIds.filter((x) => x !== undefined))].sort();
  return (id: string | undefined): Tone => (id ? TONES[ids.indexOf(id) % TONES.length] : PLAIN);
}
