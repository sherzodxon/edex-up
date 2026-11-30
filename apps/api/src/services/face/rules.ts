/** Face ID qoidalari — sof funksiyalar (testlanadi). */
const TZ_OFFSET_MS = 5 * 3600_000;
/** Dars boshlanishidan shuncha oldin kelsa ham "Keldi" */
export const EARLY_MINUTES = 60;

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/** Vaqt nuqtasi → Tashkent sanasi, hafta kuni (1–7) va kun ichidagi daqiqa. */
export function tashkentMoment(at: Date) {
  const local = new Date(at.getTime() + TZ_OFFSET_MS);
  return {
    date: local.toISOString().slice(0, 10),
    weekday: ((local.getUTCDay() + 6) % 7) + 1,
    minute: local.getUTCHours() * 60 + local.getUTCMinutes(),
  };
}

/**
 * Qayd vaqtiga mos guruhlar: shu kuni darsi bor va vaqt [boshlanish − 60 daqiqa, tugash] oralig'ida.
 * Face ID faqat "Keldi" qo'yadi — kechikish hisoblanmaydi.
 */
export function matchingGroups(
  slots: { groupId: string; weekday: number; startTime: string; endTime: string }[],
  at: Date,
): string[] {
  const t = tashkentMoment(at);
  const ids = slots
    .filter((s) => s.weekday === t.weekday && t.minute >= toMin(s.startTime) - EARLY_MINUTES && t.minute <= toMin(s.endTime))
    .map((s) => s.groupId);
  return [...new Set(ids)];
}

/** `X-Device-Key: <deviceId>.<secret>` */
export function parseDeviceKey(header: string | undefined) {
  const i = header?.indexOf('.') ?? -1;
  return header && i > 0 ? { deviceId: header.slice(0, i), secret: header.slice(i + 1) } : null;
}
