import { weekdayOf } from './plan';

/** Dars jadvali — sof funksiyalar (testlanadi): to'qnashuv server va web'da bir xil tekshiriladi. */
export type SlotLike = {
  id?: string;
  groupId: string;
  groupName: string;
  weekday: number;
  startTime: string; // "HH:mm"
  endTime: string;
  /** Amaldagi xona: slot xonasi yoki guruh xonasi */
  roomId: string | null;
  teacherId: string | null;
};

export type Conflict = { kind: 'room' | 'teacher'; slot: SlotLike };

/** "HH:mm" nol bilan to'ldirilgan, shuning uchun satr taqqoslash to'g'ri ishlaydi. Chegaraga tegish to'qnashuv emas. */
export function overlaps(a: SlotLike, b: SlotLike) {
  return a.weekday === b.weekday && a.startTime < b.endTime && b.startTime < a.endTime;
}

export function findConflicts(candidate: SlotLike, existing: SlotLike[]): Conflict[] {
  return existing.flatMap((e): Conflict[] => {
    if (e.id && e.id === candidate.id) return [];
    if (!overlaps(candidate, e)) return [];
    if (candidate.roomId && e.roomId === candidate.roomId) return [{ kind: 'room', slot: e }];
    if (candidate.teacherId && e.teacherId === candidate.teacherId) return [{ kind: 'teacher', slot: e }];
    return [];
  });
}

export const ODD_DAYS = [1, 3, 5] as const;
export const EVEN_DAYS = [2, 4, 6] as const;

export const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const toTime = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** Bir guruhning vaqti, xonasi va ustozi bir xil darslari (masalan Du, Chor, Ju 14:00) — bitta yozuv, kunlari tartibda. */
export function mergeSlots<S extends SlotLike>(slots: readonly S[]): S[][] {
  const out = new Map<string, S[]>();
  for (const s of [...slots].sort((a, b) => a.weekday - b.weekday)) {
    const key = [s.groupId, s.startTime, s.endTime, s.roomId, s.teacherId].join('|');
    out.set(key, [...(out.get(key) ?? []), s]);
  }
  return [...out.values()];
}

/** Kesishgan darslar alohida yo'lakka joylanadi. */
export function lanesOf<T extends { startTime: string; endTime: string }>(items: readonly T[]): { placed: { item: T; lane: number }[]; lanes: number } {
  const ends: string[] = [];
  const placed = [...items]
    .sort((a, b) => a.startTime.localeCompare(b.startTime))
    .map((item) => {
      let lane = ends.findIndex((end) => end <= item.startTime);
      if (lane === -1) lane = ends.length;
      ends[lane] = item.endTime;
      return { item, lane };
    });
  return { placed, lanes: Math.max(1, ends.length) };
}

export const DRAG_STEP = 15;
const MIN_LESSON = 30;

/** Surish (`edge` yo'q) yoki chetidan tortish: 15 daqiqaga yaxlitlanadi, [from, to] daqiqalar ichida qoladi. */
export function dragTimes(s: { startTime: string; endTime: string }, delta: number, edge: 'start' | 'end' | null, from: number, to: number) {
  const [a, b] = [toMinutes(s.startTime), toMinutes(s.endTime)];
  // bir qadamdan kam surilsa vaqt o'zgarmaydi (faqat xonasi almashishi mumkin)
  if (Math.abs(delta) < DRAG_STEP / 2) return { startTime: s.startTime, endTime: s.endTime };
  const snap = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v / DRAG_STEP) * DRAG_STEP));
  if (edge === 'start') return { startTime: toTime(snap(a + delta, from, b - MIN_LESSON)), endTime: s.endTime };
  if (edge === 'end') return { startTime: s.startTime, endTime: toTime(snap(b + delta, a + MIN_LESSON, to)) };
  const start = snap(a + delta, from, to - (b - a));
  return { startTime: toTime(start), endTime: toTime(start + b - a) };
}

/** Bandlik ulushi (0..1): `days` kunlarida [from, to] oralig'ining qancha qismi dars bilan band. Ustma-ust darslar bir marta sanaladi. */
export function busyShare(slots: readonly Pick<SlotLike, 'weekday' | 'startTime' | 'endTime'>[], days: readonly number[], from: number, to: number) {
  let busy = 0;
  for (const d of days) {
    let end = from;
    for (const s of slots.filter((x) => x.weekday === d).sort((a, b) => a.startTime.localeCompare(b.startTime))) {
      const [a, b] = [Math.max(end, toMinutes(s.startTime)), Math.min(to, toMinutes(s.endTime))];
      if (b > a) {
        busy += b - a;
        end = b;
      }
    }
  }
  return days.length ? busy / (days.length * (to - from)) : 0;
}

/** Aniq sanadagi dars (hafta jadvali). `fromDate` — jadvaldagi asl sanasi. */
export type DatedLesson = Omit<SlotLike, 'weekday' | 'id'> & { id: string; date: string; fromDate: string };
export type MoveTo = { date: string; startTime: string; endTime: string };
export type MoveClash = { kind: 'past' | 'holiday' | 'busyDay' } | Conflict;

/** Darsni shu sana va vaqtga ko'chirib bo'lmasa — sababi. Server (`moveLesson`) ham shularni tekshiradi, bu faqat surish paytida darrov ko'rsatish uchun. */
export function moveClash(lesson: DatedLesson, to: MoveTo, all: readonly DatedLesson[], holidays: ReadonlySet<string>, now: Date): MoveClash | null {
  if (new Date(`${to.date}T${to.startTime}:00+05:00`) <= now) return { kind: 'past' };
  if (holidays.has(to.date)) return { kind: 'holiday' };
  const others = all.filter((l) => l.id !== lesson.id && l.date === to.date).map((l) => ({ ...l, weekday: weekdayOf(l.date) }));
  // davomat va baho kun bo'yicha: guruhning bir kunda ikkita darsi bo'lmasin
  if (to.date !== lesson.fromDate && others.some((l) => l.groupId === lesson.groupId)) return { kind: 'busyDay' };
  return findConflicts({ ...lesson, ...to, weekday: weekdayOf(to.date) }, others)[0] ?? null;
}
