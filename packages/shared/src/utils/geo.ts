/** «Keldim/ketdim»: lokatsiya va ustoz kechikishi qoidalari (sof funksiyalar, testlar geo.test.ts). */

/** Telefon aniqligi bundan yomon bo'lsa — qabul qilinmaydi (metr) */
export const CHECKIN_MAX_ACCURACY_M = 100;

export type CheckKind = 'IN' | 'OUT';
export type LatLng = { latitude: number; longitude: number };
export type CheckPlaceError = 'INACCURATE' | 'OUTSIDE' | 'INSIDE';

const rad = (d: number) => (d * Math.PI) / 180;

/** Ikki nuqta orasidagi masofa (metr, haversine). */
export function distanceM(a: LatLng, b: LatLng): number {
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * 6_371_000 * Math.asin(Math.sqrt(h)));
}

/** null — ruxsat. «Keldim» — faqat hudud ichida, «Ketdim» — faqat hududdan tashqarida. */
export function checkPlace(kind: CheckKind, distance: number, accuracy: number, radius: number): CheckPlaceError | null {
  if (accuracy > CHECKIN_MAX_ACCURACY_M) return 'INACCURATE';
  if (kind === 'IN' && distance > radius) return 'OUTSIDE';
  if (kind === 'OUT' && distance <= radius) return 'INSIDE';
  return null;
}

export const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/** Ustoz kunning birinchi «keldim»i: birinchi darsiga kechikish (daqiqa). Mezondan kam yoki mezon o'chiq — null. */
export function teacherLate(starts: string[], minute: number, threshold: number | null): number | null {
  if (threshold == null || !starts.length) return null;
  const late = minute - Math.min(...starts.map(toMin));
  return late >= threshold ? late : null;
}

/**
 * Ogohlantirish kerak bo'lgan darslar: boshlanganiga `threshold` daqiqa bo'ldi, hali tugamagan, ustoz «keldim» bosmagan.
 * Ustoz bo'yicha bitta (eng erta dars). `teacherId` — darsni o'tadigan (yordamchi yoki guruh ustozi).
 */
export function lateTeachers<T extends { teacherId: string | null; startTime: string; endTime: string }>(
  slots: T[],
  minute: number,
  threshold: number,
  arrived: Set<string>,
): T[] {
  const out = new Map<string, T>();
  for (const s of [...slots].sort((a, b) => a.startTime.localeCompare(b.startTime))) {
    if (!s.teacherId || arrived.has(s.teacherId) || out.has(s.teacherId)) continue;
    if (minute >= toMin(s.startTime) + threshold && minute <= toMin(s.endTime)) out.set(s.teacherId, s);
  }
  return [...out.values()];
}
