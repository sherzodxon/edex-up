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

/**
 * Guruhning birinchi `count` ta dars kuni: `start`dan boshlab, jadval kunlari bo'yicha, dam olish kunlarisiz.
 * `end` (guruh tugash sanasi) dan keyin dars yo'q. Ko'pi bilan 3 yil oldinga qaraladi.
 */
export function sessionDates(weekdays: number[], start: string, count: number, holidays: Set<string>, end?: string | null): string[] {
  const days = new Set(weekdays);
  const out: string[] = [];
  if (!days.size || count <= 0) return out;
  let t = new Date(`${start}T00:00:00Z`).getTime();
  const stop = t + 3 * 366 * DAY_MS;
  while (out.length < count && t <= stop) {
    const d = new Date(t).toISOString().slice(0, 10);
    if (end && d > end) break;
    if (days.has(weekdayOf(d)) && !holidays.has(d)) out.push(d);
    t += DAY_MS;
  }
  return out;
}
