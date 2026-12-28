/**
 * Ustoz intizomi (sof funksiyalar, testlar shu nomli .test.ts da):
 * - tahrirlash muddati: ustoz davomat/baho/uy vazifasini faqat oxirgi EDIT_WINDOW_DAYS kun ichida o'zgartiradi;
 * - belgilanmagan darslar: o'tgan dars kunlari, davomat / baho / uy vazifasi (berilmagan yoki tekshirilmagan) yo'q.
 */
import { lessonsOn, type MoveLike } from './plan';

export const EDIT_WINDOW_DAYS = 2;
/** Ustoz bosh sahifasi va eslatmalar shuncha kun orqaga qaraydi */
export const PENDING_LOOKBACK_DAYS = 7;

const DAY_MS = 86_400_000;
export const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

/** Ustoz shu kunni o'zgartira oladimi (bugun + oldingi EDIT_WINDOW_DAYS kun). Admin — doim. */
export const canEditDate = (date: string, today: string, isAdmin: boolean) =>
  isAdmin || (date <= today && daysBetween(date, today) <= EDIT_WINDOW_DAYS);

export type PendingKind = 'ATTENDANCE' | 'GRADES' | 'HOMEWORK_GIVEN' | 'HOMEWORK_CHECK';

export type DisciplineGroup = {
  id: string;
  name: string;
  teacherId: string | null;
  startDate: string;
  endDate: string | null;
  /** guruh muzlatilgan kunlar */
  frozen?: Set<string>;
  slots: { weekday: number; startTime: string; endTime: string; moves?: MoveLike[] }[];
  members: { joinedAt: string; leftAt: string | null }[];
};

/** Kun bo'yicha faktlar, kalit `${groupId}|${date}` */
export type DayFacts = {
  attendance: { total: number; present: number };
  grades: number;
  /** shu kuni yangi uy vazifasi yoki topshiriq yaratilgan (keyingi darsgacha berilgani ham shu darsga hisoblanadi) */
  homeworkGiven: boolean;
  /** shu kunda tekshiriladigan uy vazifalari va ulardan natijasi bor bo'lganlar */
  homeworkCheck: { total: number; withResults: number };
};

export type PendingLesson = { groupId: string; groupName: string; teacherId: string | null; date: string; startTime: string; missing: PendingKind[] };

const EMPTY: DayFacts = { attendance: { total: 0, present: 0 }, grades: 0, homeworkGiven: false, homeworkCheck: { total: 0, withResults: 0 } };
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** `d` kungi dars vazifasi: keyingi dars kunigacha berilsa — berilgan; `open` — keyingi dars kuni hali kelmagan. */
function homeworkState(g: DisciplineGroup, d: string, input: { now: { date: string }; holidays: Set<string>; facts: Map<string, DayFacts> }) {
  for (let x = d; x <= input.now.date; x = addDays(x, 1)) {
    if (x !== d && !input.holidays.has(x) && !g.frozen?.has(x) && lessonsOn(g.slots, x).length) return { given: false, open: false };
    if (input.facts.get(`${g.id}|${x}`)?.homeworkGiven) return { given: true, open: true };
  }
  return { given: false, open: true };
}

/**
 * O'tgan dars kunlarida nima qilinmagan. Bugungi dars faqat tugagandan keyin hisoblanadi.
 * Hamma kelmagan dars (davomat bor, hech kim kelmagan) — baho va uy vazifasi so'ralmaydi.
 */
export function pendingLessons(input: {
  groups: DisciplineGroup[];
  from: string;
  to: string;
  now: { date: string; minute: number };
  holidays: Set<string>;
  facts: Map<string, DayFacts>;
  /** hisobot uchun: hammasi bajarilgan darslar ham (missing bo'sh) */
  all?: boolean;
}): PendingLesson[] {
  const out: PendingLesson[] = [];
  for (const g of input.groups) {
    for (let d = input.from; d <= input.to && d <= input.now.date; d = addDays(d, 1)) {
      if (d < g.startDate || (g.endDate && d > g.endDate) || input.holidays.has(d) || g.frozen?.has(d)) continue;
      const slots = lessonsOn(g.slots, d);
      if (!slots.length) continue;
      const lastEnd = Math.max(...slots.map((s) => toMin(s.endTime)));
      if (d === input.now.date && input.now.minute < lastEnd) continue; // dars hali tugamagan
      if (!g.members.some((m) => m.joinedAt <= d && (!m.leftAt || m.leftAt > d))) continue;
      const f = input.facts.get(`${g.id}|${d}`) ?? EMPTY;
      const missing: PendingKind[] = [];
      if (!f.attendance.total) missing.push('ATTENDANCE');
      const nobody = f.attendance.total > 0 && f.attendance.present === 0;
      if (!nobody) {
        if (!f.grades) missing.push('GRADES');
        const hw = homeworkState(g, d, input);
        // keyingi dars kuni kelgan bo'lsa endi berib bo'lmaydi: ustozga ko'rsatilmaydi, faqat hisobotda (all)
        if (!hw.given && (hw.open || input.all)) missing.push('HOMEWORK_GIVEN');
        if (f.homeworkCheck.total > f.homeworkCheck.withResults) missing.push('HOMEWORK_CHECK');
      }
      if (missing.length || input.all)
        out.push({ groupId: g.id, groupName: g.name, teacherId: g.teacherId, date: d, startTime: slots.map((s) => s.startTime).sort()[0]!, missing });
    }
  }
  return out.sort((a, b) => (a.date === b.date ? a.startTime.localeCompare(b.startTime) : b.date.localeCompare(a.date)));
}
