/** Kurs rejasi: Markdown import va guruh dars kunlari (sof funksiyalar — api va web birga ishlatadi). */

export type PlanTerm = { term: string; definition: string };
export type PlanLessonDraft = { month: number; title: string; content: string; terms: PlanTerm[] };

const LESSON_PREFIX = /^\d+\s*[-.]?\s*(dars|mavzu)\s*[:.\-—–]?\s*/i;
const TERMS_HEADING = /^(terminlar|atamalar|terms)\b/i;

/** "- **Atama** — izoh", "- Atama: izoh", "- Atama - izoh" */
export function parseTermLine(line: string): PlanTerm | null {
  const m = /^\s*[-*+]\s+(.+)$/.exec(line);
  if (!m) return null;
  const text = m[1].trim();
  const bold = /^\*\*(.+?)\*\*\s*[:—–-]?\s*(.*)$/.exec(text);
  const [term, definition] = bold ? [bold[1], bold[2]] : (() => {
    const sep = /\s[—–-]\s|:\s/.exec(text);
    return sep ? [text.slice(0, sep.index), text.slice(sep.index + sep[0].length)] : [text, ''];
  })();
  const clean = (s: string) => s.replace(/[*`]/g, '').trim();
  return clean(term) ? { term: clean(term), definition: clean(definition) } : null;
}

/**
 * Markdown → darslar.
 * `# 1-oy ...` — oy; `## 1-dars: Mavzu` — dars; `### Terminlar` ostidagi ro'yxat — terminlar; qolgani — konspekt.
 * Kod bloklari (```) ichidagi # sarlavha hisoblanmaydi.
 */
export function parsePlanMarkdown(md: string): PlanLessonDraft[] {
  const out: PlanLessonDraft[] = [];
  let month = 0;
  let cur: (PlanLessonDraft & { lines: string[]; inTerms: boolean }) | null = null;
  let fence = false;
  const flush = () => {
    if (cur) out.push({ month: cur.month, title: cur.title, content: cur.lines.join('\n').trim(), terms: cur.terms });
    cur = null;
  };
  for (const line of md.replace(/\r\n?/g, '\n').split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    const h = fence ? null : /^(#{1,3})\s+(.+?)\s*#*\s*$/.exec(line);
    if (h && h[1] === '#') {
      flush();
      const n = /\d+/.exec(h[2]);
      month = n ? Number(n[0]) : month + 1;
      continue;
    }
    if (h && h[1] === '##') {
      flush();
      cur = { month: month || 1, title: h[2].replace(LESSON_PREFIX, '').trim() || h[2].trim(), content: '', terms: [], lines: [], inTerms: false };
      continue;
    }
    if (!cur) continue;
    const c: PlanLessonDraft & { lines: string[]; inTerms: boolean } = cur;
    if (h && h[1] === '###') {
      c.inTerms = TERMS_HEADING.test(h[2]);
      if (c.inTerms) continue;
    }
    if (c.inTerms) {
      const t = parseTermLine(line);
      if (t) c.terms.push(t);
      else if (line.trim()) c.lines.push(line); // ro'yxat emas — konspektga
      continue;
    }
    c.lines.push(line);
  }
  flush();
  return out;
}

const DAY_MS = 86_400_000;
/** 1 = Dushanba ... 7 = Yakshanba ("YYYY-MM-DD" bo'yicha) */
export const weekdayOf = (date: string) => ((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;

/** Bitta darsning vaqtincha ko'chirilishi; sanalar bazadan Date, API'dan ISO satr bo'lib keladi. */
export type MoveLike = { fromDate: Date | string; toDate: Date | string; startTime: string; endTime: string; roomId?: string | null };
export type SlotLite = { weekday: number; moves?: readonly MoveLike[] };
export const dayOf = (d: Date | string) => (typeof d === 'string' ? d : d.toISOString()).slice(0, 10);

/**
 * Shu kuni haqiqatda bo'ladigan darslar: haftalik jadval − boshqa kunga ko'chirilganlar + shu kunga ko'chirilganlar
 * (yangi vaqti va xonasi bilan). Dars kunini bilish kerak bo'lgan HAMMA joy shu funksiyadan o'tadi; dam olish kunini chaqiruvchi tekshiradi.
 */
export function lessonsOn<S extends SlotLite>(slots: readonly S[], date: string): (S & { movedFrom?: string })[] {
  const weekday = weekdayOf(date);
  return slots.flatMap((s) => {
    const own = s.weekday === weekday && !s.moves?.some((m) => dayOf(m.fromDate) === date);
    const moved = (s.moves ?? []).filter((m) => dayOf(m.toDate) === date);
    return [
      ...(own ? [s] : []),
      ...moved.map((m) => ({ ...s, weekday, startTime: m.startTime, endTime: m.endTime, movedFrom: dayOf(m.fromDate), ...(m.roomId && { roomId: m.roomId, room: (m as { room?: unknown }).room }) })),
    ];
  });
}

/**
 * Guruhning birinchi `count` ta dars kuni: `start`dan boshlab, jadval kunlari bo'yicha (ko'chirilganlari bilan), dam olish kunlarisiz.
 * `end` (guruh tugash sanasi) dan keyin dars yo'q. Ko'pi bilan 3 yil oldinga qaraladi.
 */
export function sessionDates(slots: readonly SlotLite[], start: string, count: number, holidays: Set<string>, end?: string | null): string[] {
  const out: string[] = [];
  if (!slots.length || count <= 0) return out;
  let t = new Date(`${start}T00:00:00Z`).getTime();
  const stop = t + 3 * 366 * DAY_MS;
  while (out.length < count && t <= stop) {
    const d = new Date(t).toISOString().slice(0, 10);
    if (end && d > end) break;
    if (!holidays.has(d) && lessonsOn(slots, d).length) out.push(d);
    t += DAY_MS;
  }
  return out;
}

/** Hozirdan keyingi birinchi dars boshlanishi (ISO, Tashkent jadvali); jadval yo'q yoki guruh tugagan bo'lsa — null. */
export function nextLessonStart(slots: (SlotLite & { startTime: string })[], now: Date, holidays: Set<string>, end?: string | null): string | null {
  const today = new Date(now.getTime() + 5 * 3600_000).toISOString().slice(0, 10);
  // bugungi dars boshlanib bo'lgan bo'lishi mumkin — keyingi dars kuni ham olinadi
  for (const date of sessionDates(slots, today, 2, holidays, end)) {
    const starts = lessonsOn(slots, date).map((s) => new Date(`${date}T${s.startTime}:00+05:00`)).sort((a, b) => a.getTime() - b.getTime());
    const next = starts.find((x) => x > now);
    if (next) return next.toISOString();
  }
  return null;
}

/**
 * Guruh ketma-ketligi: kurs rejasi + ustozning qo'shimcha darslari (`afterLessonId` darsidan keyin, yaratilish tartibida).
 * Bog'langan dars yo'q (null yoki o'chirilgan) — reja oxirida.
 */
export function mergeExtras<L extends { id: string }, E extends { afterLessonId: string | null }>(lessons: L[], extras: E[]): (L | E)[] {
  const ids = new Set(lessons.map((l) => l.id));
  const after = (id: string) => extras.filter((e) => e.afterLessonId === id);
  return [...lessons.flatMap((l) => [l, ...after(l.id)]), ...extras.filter((e) => !e.afterLessonId || !ids.has(e.afterLessonId))];
}

export type PlanState = 'done' | 'today' | 'partial' | 'upcoming';
export type ReportLite = { date: string; itemId: string; status: 'DONE' | 'PARTIAL' };
export type PinLite = { date: string; itemId: string };

/**
 * Mavzularni dars kunlariga taqsimlaydi (hisobotlar bilan).
 * - hisobot yo'q o'tgan dars — rejadagi mavzu o'tilgan hisoblanadi;
 * - PARTIAL — o'sha mavzu keyingi dars kunida davom etadi (qolganlari bir kunga suriladi);
 * - hisobot boshqa mavzuga yozilgan bo'lsa, ketma-ketlik o'sha mavzudan davom etadi.
 * - `pins` («Hozir shu mavzudamiz») — shu sanadan boshlab ketma-ketlik o'sha mavzudan davom etadi. Orqaga surilsa undan keyingi mavzular
 *   yana kutilayotgan bo'ladi (faqat hisobot yozilgan kunlari qoladi); oldinga surilsa oradagilar o'tilgan hisoblanadi (sanasiz).
 * `dates` va `pins` — o'sish tartibida (`dates`: jadval kunlari + hisobot kunlari).
 */
export function layoutPlan(itemIds: string[], dates: string[], reports: ReportLite[], today: string, pins: PinLite[] = []) {
  const byDate = new Map(reports.map((r) => [r.date, r]));
  const pos = new Map(itemIds.map((id, i) => [id, i]));
  const out = itemIds.map(() => ({ dates: [] as string[], state: 'upcoming' as PlanState }));
  const skipped = new Set<number>();
  let i = 0;
  let p = 0;
  for (const d of dates) {
    for (; p < pins.length && pins[p].date <= d; p++) {
      const k = pos.get(pins[p].itemId);
      if (k === undefined) continue;
      for (let j = i; j < k; j++) if (!out[j].dates.length) skipped.add(j);
      for (let j = k; j < itemIds.length; j++) {
        skipped.delete(j);
        if (j > k) out[j].dates = out[j].dates.filter((x) => byDate.get(x)?.itemId === itemIds[j]);
      }
      i = k;
    }
    const r = byDate.get(d);
    if (r && pos.has(r.itemId)) i = pos.get(r.itemId)!;
    if (i >= itemIds.length) continue;
    out[i].dates.push(d);
    if (r?.status !== 'PARTIAL') i++;
  }
  for (const [j, o] of out.entries()) {
    if (skipped.has(j)) {
      o.state = 'done';
      continue;
    }
    const first = o.dates[0];
    const last = o.dates[o.dates.length - 1];
    o.state = !first || first > today ? 'upcoming' : o.dates.includes(today) ? 'today' : last < today ? 'done' : 'partial';
  }
  return out;
}

/**
 * «Hozir shu mavzudamiz» tugmasi shu darsda kerakmi: 'back' — reja orqaga suriladi, 'forward' — oldinga,
 * null — mavzu yaqin dars kunida o'zi turibdi yoki kelgusi dars yo'q.
 */
export function pinMove(plan: { items: { id: string; dates: string[] }[]; nextDate: string | null }, itemId: string): 'back' | 'forward' | null {
  if (!plan.nextDate) return null;
  const at = plan.items.findIndex((x) => x.dates.includes(plan.nextDate!));
  const i = plan.items.findIndex((x) => x.id === itemId);
  if (i === at) return null;
  return at < 0 || i < at ? 'back' : 'forward';
}

/**
 * Reja qayta yuklanganda eski darslar yangilariga mavzu nomi bo'yicha mos qo'yiladi (har eski dars bir marta).
 * Natija: i-yangi darsga mos eski dars indeksi yoki null. Video, ustoz o'zgartirishlari va hisobotlar shu bo'yicha ko'chadi.
 */
export function matchLessons(old: { title: string }[], drafts: { title: string }[]): (number | null)[] {
  const norm = (x: string) => x.trim().replace(/\s+/g, ' ').toLowerCase();
  const left = new Map<string, number[]>();
  old.forEach((l, i) => left.set(norm(l.title), [...(left.get(norm(l.title)) ?? []), i]));
  return drafts.map((d) => left.get(norm(d.title))?.shift() ?? null);
}
