import { addDays } from './discipline';
import { todayTashkent } from './format';
import { addMonths } from './money';
import { weekdayOf } from './plan';

/** Dashboard davri — sof funksiyalar (testlanadi). Sanalar "YYYY-MM-DD", Asia/Tashkent; `to` ham davrga kiradi. */
export type Period = { from: string; to: string };

export const PERIOD_PRESETS = ['TODAY', 'WEEK', 'MONTH', 'RANGE'] as const;
export type PeriodPreset = (typeof PERIOD_PRESETS)[number];

/** Bugun / shu hafta (dushanbadan) / shu oy — bugungacha */
export function presetPeriod(preset: Exclude<PeriodPreset, 'RANGE'>, today: string): Period {
  if (preset === 'TODAY') return { from: today, to: today };
  if (preset === 'WEEK') return { from: addDays(today, 1 - weekdayOf(today)), to: today };
  return { from: `${today.slice(0, 7)}-01`, to: today };
}

const lastDay = (month: string) => addDays(`${addMonths(month, 1)}-01`, -1);
export const periodDays = ({ from, to }: Period) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;

/**
 * Solishtiriladigan oldingi davr. Darslar hafta kunlari bo'yicha, shuning uchun bir kun va hafta — 7 kun oldingisi bilan;
 * oy boshidan boshlangan davr — oldingi oy(lar)ning shu kunigacha (oy to'liq bo'lsa — to'liq oy bilan); qolgani — oldingi shuncha kun.
 */
export function previousPeriod(p: Period): Period {
  const days = periodDays(p);
  if (days === 1 || (days <= 7 && weekdayOf(p.from) === 1)) return { from: addDays(p.from, -7), to: addDays(p.to, -7) };
  if (p.from.endsWith('-01')) {
    const [a, b] = [p.from.slice(0, 7), p.to.slice(0, 7)];
    const n = (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5)) - Number(a.slice(5)) + 1;
    const month = addMonths(b, -n);
    const end = lastDay(month);
    const same = `${month}-${p.to.slice(8)}`;
    return { from: `${addMonths(a, -n)}-01`, to: p.to === lastDay(b) || same > end ? end : same };
  }
  return { from: addDays(p.from, -days), to: addDays(p.from, -1) };
}

/** Davrning UTC chegaralari: [start, end) */
export const periodRange = ({ from, to }: Period) => ({ start: new Date(`${from}T00:00:00+05:00`), end: new Date(`${addDays(to, 1)}T00:00:00+05:00`) });

/** O'zgarish foizi (butun); oldingi davr nol yoki manfiy bo'lsa foiz ma'nosiz — null */
export const percentChange = (value: number, prev: number) => (prev > 0 ? Math.round(((value - prev) / prev) * 100) : null);

export type MonthPlanState = 'DONE' | 'ON_TRACK' | 'BEHIND' | 'MISSED';

/**
 * Oylik reja bajarilishi. passed — oyning o'tgan qismi (bugun ham kiradi): bajarilgan ulush shundan kam bo'lsa — orqada.
 * percent pastga yaxlitlanadi: 99,9% «100%» bo'lib ko'rinmasin.
 */
export function planProgress(fact: number, plan: number, month: string, today: string) {
  const now = today.slice(0, 7);
  const passed = month < now ? 1 : month > now ? 0 : Number(today.slice(8)) / Number(lastDay(month).slice(8));
  const share = fact / plan;
  const state: MonthPlanState = share >= 1 ? 'DONE' : month < now ? 'MISSED' : share >= passed ? 'ON_TRACK' : 'BEHIND';
  return { share, percent: Math.floor(share * 100), left: Math.max(0, plan - fact), passed, state };
}

/** Ishlab turgan guruhning tizimga o'tish sanasi: guruh boshlanganidan va oldingi oy boshidan keyin (eskiroq oylarga hisob yozilib ketmasin), ko'pi bilan 31 kun oldinga */
export function groupImportRange(startDate: string, today = todayTashkent()): { min: string; max: string } {
  const from = `${addMonths(today.slice(0, 7), -1)}-01`;
  return { min: startDate > from ? startDate : from, max: addDays(today, 31) };
}
