import { addDays } from './discipline';

export type FestivalId = 'NEW_YEAR' | 'WOMEN' | 'NAVROZ' | 'MEMORY' | 'INDEPENDENCE' | 'TEACHERS' | 'CONSTITUTION' | 'RAMAZON' | 'QURBON';
export interface FestivalMessage {
  title: string;
  text: string;
}
export type FestivalIcon = 'snow' | 'flower' | 'star' | 'moon' | 'book' | 'school';

/** Web va ikkala ilova uchun umumiy ko'rinish. `card` — karta foni (ustida oq matn, kontrast ≥4.5), `fall` — uchadigan bezak ranglari; bo'sh — harakatsiz. */
export const FESTIVALS: Record<FestivalId, { card: string; icon: FestivalIcon; falling: FestivalIcon; fall: string[] }> = {
  NEW_YEAR: { card: '#1e4a70', icon: 'snow', falling: 'snow', fall: ['#8fc1e3', '#b5d8ee', '#6aa9d4'] },
  WOMEN: { card: '#a33d67', icon: 'flower', falling: 'flower', fall: ['#e58fb0', '#f2b5c9', '#d46a92'] },
  NAVROZ: { card: '#337500', icon: 'flower', falling: 'flower', fall: ['#f0a3bd', '#77cd2b', '#f6c945'] },
  MEMORY: { card: '#46433d', icon: 'flower', falling: 'flower', fall: [] },
  INDEPENDENCE: { card: '#0b6480', icon: 'star', falling: 'star', fall: ['#2aa7cf', '#53bc00', '#f6c945'] },
  TEACHERS: { card: '#85500f', icon: 'school', falling: 'flower', fall: ['#e9a13b', '#d9713c', '#f6c945'] },
  CONSTITUTION: { card: '#24508f', icon: 'book', falling: 'star', fall: ['#5b8fd6', '#53bc00', '#f6c945'] },
  RAMAZON: { card: '#17545a', icon: 'moon', falling: 'star', fall: ['#e6b84a', '#f3d383', '#4fa3a0'] },
  QURBON: { card: '#17545a', icon: 'moon', falling: 'star', fall: ['#e6b84a', '#f3d383', '#4fa3a0'] },
};

/** Sanasi o'zgarmaydigan bayramlar: "OO-KK" oralig'i, ikki cheti ham kiradi. Yangi yil yil almashishidan o'tadi. */
const FIXED: [FestivalId, string, string][] = [
  ['NEW_YEAR', '12-25', '01-02'],
  ['WOMEN', '03-06', '03-08'],
  ['NAVROZ', '03-19', '03-22'],
  ['MEMORY', '05-07', '05-09'],
  ['INDEPENDENCE', '08-30', '09-02'],
  ['TEACHERS', '09-29', '10-01'],
  ['CONSTITUTION', '12-06', '12-08'],
];

/** Hayit — birinchi kunidan boshlab 3 kun */
const HAYIT_DAYS = 3;

/** Bugungi bayram (Tashkent sanasi "YYYY-MM-DD"). Hayit sanasini admin kiritadi va u boshqasidan ustun turadi. */
export function festivalOn(date: string, hayit: { ramazon: string | null; qurbon: string | null }): FestivalId | null {
  const inHayit = (start: string | null) => !!start && date >= start && date < addDays(start, HAYIT_DAYS);
  if (inHayit(hayit.ramazon)) return 'RAMAZON';
  if (inHayit(hayit.qurbon)) return 'QURBON';
  const day = date.slice(5);
  return FIXED.find(([, from, to]) => (from <= to ? day >= from && day <= to : day >= from || day <= to))?.[0] ?? null;
}
