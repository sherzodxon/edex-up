/** AI haftalik limiti: hafta dushanba 00:00 dan (Asia/Tashkent). Sof funksiyalar. */
import { addDays } from './discipline';
import { dateOf } from './money';
import { weekdayOf } from './plan';

export function aiWeek(now: Date): { from: Date; to: Date } {
  const today = dateOf(now);
  const monday = addDays(today, 1 - weekdayOf(today));
  return { from: new Date(`${monday}T00:00:00+05:00`), to: new Date(`${addDays(monday, 7)}T00:00:00+05:00`) };
}

/** Shaxsiy istisno rol standartidan ustun; null — cheklanmagan (admin doim) */
export function aiLimitOf(role: string, own: number | null, defaults: { teacher: number | null; student: number | null }): number | null {
  if (role === 'ADMIN') return null;
  return own ?? (role === 'TEACHER' ? defaults.teacher : defaults.student);
}
