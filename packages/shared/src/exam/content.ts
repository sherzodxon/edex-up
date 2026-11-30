/**
 * Savol va variant matnini saqlash formati (EdexTest'dan ko'chirilgan). Bitta nusxa — packages/shared:
 * web va api shu faylni ishlatadi.
 *
 *   content = { version: 1, blocks: [ [ {type:"text", text:"Hisoblang: "}, {type:"math", latex:"\\frac{1}{2}"} ] ] }
 *
 * Bazada ikkita ustun bor:
 *   Question.content Json?  — haqiqiy manba, render shundan qilinadi
 *   Question.text    String — content'dan olingan oddiy matn ($...$ bilan). Qidiruv, takrorni topish,
 *                             Excel export va eski kod uchun. Hech qachon render uchun parse qilinmaydi.
 * Option uchun ham xuddi shunday.
 */

export type TextSegment = { type: "text"; text: string; bold?: true; italic?: true; underline?: true };
export type MathSegment = { type: "math"; latex: string };
export type Segment = TextSegment | MathSegment;
export type RichContent = { version: 1; blocks: Segment[][] };

export const emptyContent = (): RichContent => ({ version: 1, blocks: [[]] });

/** O'zbek/rus maktab yozuvi: tg, ctg ... (KaTeX uchun) */
export const KATEX_MACROS: Record<string, string> = {
  "\\tg": "\\operatorname{tg}",
  "\\ctg": "\\operatorname{ctg}",
  "\\arctg": "\\operatorname{arctg}",
  "\\arcctg": "\\operatorname{arcctg}",
  "\\lg": "\\operatorname{lg}",
};
/** Xuddi shu makroslar MathLive uchun (kalitlar backslash'siz) */
export const MATHLIVE_MACROS: Record<string, string> = Object.fromEntries(
  Object.entries(KATEX_MACROS).map(([k, v]) => [k.slice(1), v]),
);

// ---------------------------------------------------------------------------
// Tozalash
// ---------------------------------------------------------------------------

// \n dan boshqa boshqaruv belgilari (\f, \t, \b ...) — odatda backslash escaping xatosi
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0009\u000B-\u001F\u007F]/g;
// eslint-disable-next-line no-control-regex
const HAS_CONTROL = /[\u0000-\u0009\u000B-\u001F\u007F]/;

export function sanitizeText(s: string): string {
  return s
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ") // Word/Excel'dan keladigan "qattiq" bo'shliq
    .replace(CONTROL_CHARS, "");
}

export const MAX_CONTENT_SEGMENTS = 500;
export const MAX_CONTENT_LENGTH = 10_000;

/** So'rovdan kelgan qiymat: faqat tanish maydonlar olinadi, boshqa har qanday shakl yoki juda uzun matn — null. */
export function parseContent(v: unknown): RichContent | null {
  const c = v as RichContent | null;
  if (!c || typeof c !== "object" || c.version !== 1 || !Array.isArray(c.blocks) || !c.blocks.length) return null;
  let segments = c.blocks.length;
  let length = 0;
  const blocks: Segment[][] = [];
  for (const b of c.blocks as unknown[]) {
    if (!Array.isArray(b) || (segments += b.length) > MAX_CONTENT_SEGMENTS) return null;
    const block: Segment[] = [];
    for (const s of b) {
      if (s?.type === "text" && typeof s.text === "string") {
        length += s.text.length;
        const seg: TextSegment = { type: "text", text: sanitizeText(s.text) };
        if (s.bold === true) seg.bold = true;
        if (s.italic === true) seg.italic = true;
        if (s.underline === true) seg.underline = true;
        block.push(seg);
      } else if (s?.type === "math" && typeof s.latex === "string") {
        length += s.latex.length;
        block.push({ type: "math", latex: s.latex });
      } else return null;
      if (length > MAX_CONTENT_LENGTH) return null;
    }
    blocks.push(block);
  }
  return { version: 1, blocks };
}

export const isRichContent = (v: unknown): v is RichContent => parseContent(v) !== null;

// ---------------------------------------------------------------------------
// Oddiy matn ko'rinishi (text ustuni, Excel export, qidiruv)
// Matndagi "$" -> "\$", "[[" -> "\[[" qilib yoziladi, shuning uchun fromText() uni qaytib to'g'ri o'qiydi.
// ---------------------------------------------------------------------------

const escapeText = (t: string) => t.replace(/\\/g, "\\\\").replace(/\$/g, "\\$").replace(/\[\[/g, "\\[[");

export function plainText(c: RichContent | null | undefined): string {
  if (!c) return "";
  return c.blocks
    .map((b) => b.map((s) => (s.type === "text" ? escapeText(s.text) : `$${s.latex}$`)).join(""))
    .join("\n")
    .trim();
}

/** Formulasiz, faqat ko'rinadigan so'zlar (qidiruv uchun) */
export function searchText(c: RichContent | null | undefined): string {
  if (!c) return "";
  return c.blocks.map((b) => b.map((s) => (s.type === "text" ? s.text : ` ${s.latex} `)).join("")).join(" ");
}

/**
 * Takrorni solishtirish kaliti. Matnda katta-kichik harf, bo'shliq, apostrof turi va oxirgi tinish belgisi ahamiyatsiz;
 * formulada bo'shliq va bir belgili darajaning qavsi (x^2 = x^{2}) ahamiyatsiz, harf kattaligi esa muhim (\Delta, \delta).
 */
export function compareKey(c: RichContent | null | undefined): string {
  if (!c) return "";
  const key = (s: Segment) =>
    s.type === "math"
      ? `$${s.latex.replace(/\s+/g, "").replace(/([\^_])([A-Za-z0-9])/g, "$1{$2}")}$`
      : escapeText(s.text).toLowerCase().replace(/[ʻʼ‘’`´]/g, "'");
  return c.blocks
    .map((b) => b.map(key).join(""))
    .join("\n")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[\s?.!:;,]+$/, "");
}

export function isEmpty(c: RichContent | null | undefined): boolean {
  if (!c) return true;
  return c.blocks.every((b) => b.every((s) => (s.type === "text" ? !s.text.trim() : !s.latex.trim())));
}

export const hasMath = (c: RichContent | null | undefined) => !!c?.blocks.some((b) => b.some((s) => s.type === "math"));

// ---------------------------------------------------------------------------
// Matn -> content. Eski savollar, Excel katagi va qo'lda yozilgan matn uchun.
//   $...$  , $$...$$ , \(...\) , [[...]]  — formula
//   \$ , \[[                              — oddiy dollar belgisi, oddiy [[
//   \\                                    — oddiy backslash
// ---------------------------------------------------------------------------

function pushText(out: Segment[], seg: TextSegment) {
  if (!seg.text) return;
  const last = out[out.length - 1];
  if (last && last.type === "text" && !last.bold && !last.italic && !last.underline && !seg.bold && !seg.italic && !seg.underline) {
    last.text += seg.text;
  } else out.push(seg);
}

export function fromText(input: string): RichContent {
  const src = sanitizeText(input ?? "");
  const blocks: Segment[][] = [[]];
  let buf = "";
  const flush = () => {
    buf.split("\n").forEach((part, i) => {
      if (i > 0) blocks.push([]);
      pushText(blocks[blocks.length - 1], { type: "text", text: part });
    });
    buf = "";
  };
  const addMath = (latex: string) => {
    flush();
    const l = latex.trim();
    if (l) blocks[blocks.length - 1].push({ type: "math", latex: l });
  };

  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    const rest = src.slice(i);
    if (rest.startsWith("\\[[")) {
      buf += "[[";
      i += 3;
      continue;
    }
    if (ch === "\\" && (src[i + 1] === "$" || src[i + 1] === "\\")) {
      buf += src[i + 1];
      i += 2;
      continue;
    }
    const tryClose = (open: string, close: string) => {
      if (!rest.startsWith(open)) return false;
      let end = src.indexOf(close, i + open.length);
      // Formula ichidagi \$ uni yopmaydi (oldidagi teskari chiziqlar soni toq)
      while (close[0] === "$" && end > 0 && /\\*$/.exec(src.slice(i, end))![0].length % 2) end = src.indexOf(close, end + 1);
      if (end < 0) return false;
      const inner = src.slice(i + open.length, end);
      if (!inner.trim() || (open === "$" && inner.includes("\n"))) return false;
      addMath(inner);
      i = end + close.length;
      return true;
    };
    if (tryClose("$$", "$$") || tryClose("\\(", "\\)") || tryClose("[[", "]]") || tryClose("$", "$")) continue;
    buf += ch;
    i++;
  }
  flush();
  while (blocks.length > 1 && blocks[blocks.length - 1].length === 0) blocks.pop();
  return { version: 1, blocks };
}

// ---------------------------------------------------------------------------
// Tiptap JSON <-> content
// ---------------------------------------------------------------------------

type PMNode = { type: string; text?: string; attrs?: Record<string, unknown>; marks?: { type: string }[]; content?: PMNode[] };

function inlineToSegments(nodes: PMNode[] = []): Segment[] {
  const out: Segment[] = [];
  for (const n of nodes) {
    if (n.type === "text") {
      const seg: TextSegment = { type: "text", text: sanitizeText(n.text ?? "") };
      for (const m of n.marks ?? []) {
        if (m.type === "bold") seg.bold = true;
        if (m.type === "italic") seg.italic = true;
        if (m.type === "underline") seg.underline = true;
      }
      const last = out[out.length - 1];
      if (last && last.type === "text" && last.bold === seg.bold && last.italic === seg.italic && last.underline === seg.underline) last.text += seg.text;
      else if (seg.text) out.push(seg);
    } else if (n.type === "hardBreak") {
      const last = out[out.length - 1];
      if (last && last.type === "text" && !last.bold && !last.italic && !last.underline) last.text += "\n";
      else out.push({ type: "text", text: "\n" });
    } else if (n.type === "mathInline") {
      const latex = String(n.attrs?.latex ?? "").trim();
      if (latex) out.push({ type: "math", latex });
    } else if (n.content) {
      out.push(...inlineToSegments(n.content));
    }
  }
  return out;
}

export function tiptapToContent(doc: PMNode): RichContent {
  const blocks: Segment[][] = [];
  const walk = (nodes: PMNode[] = []) => {
    for (const n of nodes) {
      if (n.type === "paragraph") blocks.push(inlineToSegments(n.content));
      else if (n.content) walk(n.content);
    }
  };
  walk(doc.content);
  while (blocks.length > 1 && blocks[blocks.length - 1].length === 0) blocks.pop();
  return { version: 1, blocks: blocks.length ? blocks : [[]] };
}

export function contentToTiptap(content: RichContent | null | undefined): PMNode {
  const c = content ?? emptyContent();
  return {
    type: "doc",
    content: c.blocks.map((segs) => {
      const inline: PMNode[] = [];
      for (const s of segs) {
        if (s.type === "math") {
          inline.push({ type: "mathInline", attrs: { latex: s.latex } });
          continue;
        }
        const marks = [s.bold && { type: "bold" }, s.italic && { type: "italic" }, s.underline && { type: "underline" }].filter(Boolean) as { type: string }[];
        s.text.split("\n").forEach((part, i) => {
          if (i > 0) inline.push({ type: "hardBreak" });
          if (part) inline.push({ type: "text", text: part, ...(marks.length ? { marks } : {}) });
        });
      }
      return inline.length ? { type: "paragraph", content: inline } : { type: "paragraph" };
    }),
  };
}

// ---------------------------------------------------------------------------
// Tekshiruv. `renderLatex` tashqaridan beriladi (KaTeX, throwOnError: true).
// ---------------------------------------------------------------------------

export type ContentIssue = { level: "error" | "warning"; message: string; latex?: string };

const KNOWN_WORDS = /\\(?:text|mathrm|operatorname|mathbf|textbf|begin|end)\{[^}]*\}|\\[a-zA-Z]+/g;
const LETTERS_RE = "A-Za-zА-Яа-яЁёЎўҚқҒғҲҳ'ʻ";

/** Formula ichida oddiy so'z bormi ("$20 va $30" kabi narsa formula bo'lib qolganini bildiradi) */
export function looksLikeText(latex: string): boolean {
  // Katta lotin harflari so'z emas: AB kesma, ABC uchburchak
  const bare = latex.replace(KNOWN_WORDS, " ").replace(/\b[A-Z]{1,6}\b/g, " ");
  return new RegExp(`[${LETTERS_RE}]{4,}`).test(bare) || new RegExp(`(^|\\s)[${LETTERS_RE}]{2,}(\\s|$)`).test(bare);
}

export function contentIssues(c: RichContent | null | undefined, renderLatex: (latex: string) => void): ContentIssue[] {
  const issues: ContentIssue[] = [];
  if (!isRichContent(c)) return [{ level: "error", message: "Noto'g'ri format" }];
  for (const block of c.blocks) {
    for (const s of block) {
      if (s.type === "text") {
        if (s.text.includes("�")) issues.push({ level: "error", message: "Matnda buzilgan belgi (�) bor — shu joyni qayta yozing" });
        const cmd = s.text.match(/\\(?:frac|sqrt|cdot|times|div|le|ge|ne|pi|alpha|beta|angle|circ|left|right|log|sin|cos|tg|ctg|begin|end|pm|infty|ldots|dots|cdots|quad|qquad|text|mathrm)\b/);
        if (cmd) issues.push({ level: "warning", message: `Matnda ${cmd[0]} buyrug'i qolgan — formula yopilmagan ($ yetishmaydi) bo'lishi mumkin` });
        else if (/[A-Za-z0-9)]\s*[\^_]\s*[{A-Za-z0-9(]/.test(s.text)) {
          issues.push({ level: "warning", message: "Daraja yoki indeks $ siz yozilgan (masalan x^10) — formula sifatida yozing: $x^{10}$" });
        }
        continue;
      }
      if (HAS_CONTROL.test(s.latex)) {
        issues.push({ level: "error", latex: s.latex, message: "Formulada boshqaruv belgisi bor (\\f, \\t ...) — backslash escaping xatosi" });
        continue;
      }
      try {
        renderLatex(s.latex);
      } catch (e) {
        issues.push({ level: "error", latex: s.latex, message: "Formula xato: " + (e as Error).message.replace(/^KaTeX parse error: /, "") });
        continue;
      }
      // "$20 va $30" kabi narsa formula bo'lib qolgan bo'lishi mumkin: formula ichida oddiy so'z bormi?
      if (looksLikeText(s.latex)) {
        issues.push({ level: "warning", latex: s.latex, message: "Formula ichida oddiy so'z bor — bu haqiqatan formulami? (dollar belgisi uchun \\$ yozing)" });
      }
    }
  }
  return issues;
}
