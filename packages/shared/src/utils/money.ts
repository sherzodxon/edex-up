/** Pul va oy hisob-kitoblari. Pul — butun so'm (Int). Oy — "YYYY-MM", Asia/Tashkent bo'yicha. */
const TZ_OFFSET_MS = 5 * 3600_000; // Tashkent: UTC+5, yozgi vaqt yo'q

/** Chegirmali narx, so'mgacha yaxlitlangan. */
export const applyDiscount = (price: number, discountPercent: number) =>
  Math.round((price * (100 - discountPercent)) / 100);

/** Ustoz ulushi — pastga yaxlitlanadi (markaz zarariga emas). */
export const teacherShare = (amount: number, percent: number) => Math.floor((amount * percent) / 100);

/** Oyning UTC chegaralari: [start, end). */
export function monthRange(month: string): { start: Date; end: Date } {
  const [y, m] = month.split('-').map(Number);
  return {
    start: new Date(Date.UTC(y, m - 1, 1) - TZ_OFFSET_MS),
    end: new Date(Date.UTC(y, m, 1) - TZ_OFFSET_MS),
  };
}

/** Vaqt nuqtasi qaysi oyga tegishli (Tashkent). */
export const monthOf = (date: Date | string) => new Date(new Date(date).getTime() + TZ_OFFSET_MS).toISOString().slice(0, 7);

export const currentMonth = () => monthOf(new Date());

/** Vaqt nuqtasi → Tashkent sanasi "YYYY-MM-DD" */
export const dateOf = (date: Date | string) => new Date(new Date(date).getTime() + TZ_OFFSET_MS).toISOString().slice(0, 10);

/** "2026-11" → "2026-10" (delta = -1) */
export function addMonths(month: string, delta: number) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
/** "2026-11" → "noyabr 2026" */
export const formatMonth = (month: string) => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
