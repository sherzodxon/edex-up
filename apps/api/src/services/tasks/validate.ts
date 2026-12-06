/**
 * Kod validatori — kod ISHGA TUSHIRILMAYDI, faqat parser'lar bilan o'qiladi (xavfsiz):
 * HTML (parse5 + teglar balansi, alt/title/lang), CSS (css-tree), JS/TS/JSX (TypeScript parser), JSON,
 * ustoz talab qilgan fayllar, taqiqlangan narsalar (.env, node_modules) va kodda qolgan maxfiy kalitlar.
 * Natija o'quvchi, ustoz va AI'ga beriladi (fayl:qator bilan).
 */
import { parse as parseCss } from 'css-tree';
import { parse as parseHtml } from 'parse5';
import ts from 'typescript';
import type { CodeFile } from '../exams/zip';

export type Issue = { file: string; line?: number; severity: 'error' | 'warning'; rule: string; message: string; detail?: string };
export type ValidationReport = { errors: number; warnings: number; checked: number; issues: Issue[] };

const MAX_ISSUES = 200;
const PER_FILE = 15;
const ext = (p: string) => (p.includes('.') ? p.slice(p.lastIndexOf('.') + 1).toLowerCase() : '');
const lineAt = (text: string, index: number) => text.slice(0, index).split('\n').length;

// ---------- HTML ----------
const HTML_ERR: Record<string, string> = {
  'missing-doctype': "<!DOCTYPE html> yo'q",
  'duplicate-attribute': 'Atribut takrorlangan',
  'eof-in-tag': 'Fayl teg ichida tugagan — teg yopilmagan',
  'eof-in-comment': 'Izoh (<!-- -->) yopilmagan',
  'missing-attribute-value': "Atribut qiymati yo'q",
  'missing-whitespace-between-attributes': "Atributlar orasida bo'sh joy yo'q",
  'unexpected-character-in-attribute-name': 'Atribut nomida noto\'g\'ri belgi',
  'unexpected-character-in-unquoted-attribute-value': "Qo'shtirnoqsiz qiymatda noto'g'ri belgi — qiymatni \"\" ichiga oling",
  'end-tag-with-attributes': 'Yopuvchi tegda atribut bor',
  'misplaced-doctype': "<!DOCTYPE> noto'g'ri joyda",
  'incorrectly-closed-comment': "Izoh noto'g'ri yopilgan",
  'invalid-first-character-of-tag-name': "Teg nomi noto'g'ri boshlangan (< belgisidan keyin)",
};
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
/** HTML'da yopilishi ixtiyoriy teglar — ular yopilmagani xato emas */
const OPTIONAL_END = new Set(['html', 'head', 'body', 'p', 'li', 'dt', 'dd', 'option', 'optgroup', 'tr', 'td', 'th', 'thead', 'tbody', 'tfoot', 'colgroup', 'caption', 'rt', 'rp']);

/** Teglar balansi (sof funksiya): yopilmagan va ochilmagan teglar, qator bilan. */
export function tagBalance(html: string): { line: number; message: string }[] {
  // izoh, script/style ichi va <!...> hisobga olinmaydi (qatorlar saqlanadi)
  const blank = (m: string) => m.replace(/[^\n]/g, ' ');
  const src = html
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/(<(script|style|textarea)\b[^>]*>)([\s\S]*?)(<\/\2\s*>)/gi, (_m, open: string, _t: string, body: string, close: string) => open + blank(body) + close)
    .replace(/<![^>]*>/g, blank);
  const out: { line: number; message: string }[] = [];
  const stack: { tag: string; line: number }[] = [];
  for (const m of src.matchAll(/<(\/?)([a-zA-Z][\w-]*)\b[^>]*?(\/?)>/g)) {
    const [, close, raw, selfClose] = m;
    const tag = raw.toLowerCase();
    const line = lineAt(src, m.index!);
    if (VOID.has(tag) || (!close && selfClose)) continue;
    if (!close) {
      stack.push({ tag, line });
      continue;
    }
    const at = stack.map((s) => s.tag).lastIndexOf(tag);
    if (at === -1) {
      out.push({ line, message: `</${tag}> — bunday ochiq teg yo'q` });
      continue;
    }
    for (const s of stack.splice(at).slice(1)) if (!OPTIONAL_END.has(s.tag)) out.push({ line: s.line, message: `<${s.tag}> yopilmagan (</${tag}> undan oldin keldi)` });
  }
  for (const s of stack) if (!OPTIONAL_END.has(s.tag)) out.push({ line: s.line, message: `<${s.tag}> yopilmagan` });
  return out;
}

function checkHtml(f: CodeFile, push: (i: Omit<Issue, 'file'>) => void) {
  parseHtml(f.content, {
    onParseError: (e) => {
      if (e.code === 'missing-doctype' && !/<html/i.test(f.content)) return; // qism-fayl (shablon) — doctype shart emas
      push({ line: e.startLine, severity: e.code === 'missing-doctype' ? 'warning' : 'error', rule: 'html', message: HTML_ERR[e.code] ?? 'HTML sintaksis xatosi', detail: e.code });
    },
  });
  for (const b of tagBalance(f.content)) push({ line: b.line, severity: 'error', rule: 'html-tags', message: b.message });
  for (const m of f.content.matchAll(/<img\b(?![^>]*\balt\s*=)[^>]*>/gi)) push({ line: lineAt(f.content, m.index!), severity: 'warning', rule: 'img-alt', message: '<img> da alt atributi yo\'q (ekran o\'quvchilar va SEO uchun kerak)' });
  if (/<html/i.test(f.content)) {
    if (!/<title\b/i.test(f.content)) push({ severity: 'warning', rule: 'title', message: "<title> yo'q" });
    if (!/<html\b[^>]*\blang\s*=/i.test(f.content)) push({ severity: 'warning', rule: 'lang', message: '<html> da lang atributi yo\'q (masalan lang="uz")' });
    if (!/<meta\b[^>]*name\s*=\s*["']?viewport/i.test(f.content)) push({ severity: 'warning', rule: 'viewport', message: "<meta name=\"viewport\"> yo'q — telefonda moslashmaydi" });
  }
}

// ---------- CSS ----------
const CSS_ERR: Record<string, string> = {
  'Colon is expected': "':' kutilgan (xossa: qiymat)",
  'Semicolon or block is expected': "';' yoki '{' kutilgan",
  'Identifier is expected': 'Nom (identifikator) kutilgan',
  'RightCurlyBracket is expected': "'}' kutilgan — blok yopilmagan",
  'Selector is expected': 'Selektor kutilgan',
  'Unexpected input': 'Kutilmagan belgi',
};
function checkCss(f: CodeFile, push: (i: Omit<Issue, 'file'>) => void) {
  parseCss(f.content, {
    positions: true,
    onParseError: (e) => push({ line: (e as unknown as { line?: number }).line, severity: 'error', rule: 'css', message: CSS_ERR[e.message] ?? 'CSS sintaksis xatosi', detail: e.message }),
  });
  const open = (f.content.match(/{/g) ?? []).length;
  const close = (f.content.match(/}/g) ?? []).length;
  if (open !== close) push({ severity: 'error', rule: 'css-braces', message: `'{' va '}' soni teng emas (${open} / ${close})` });
}

// ---------- JS / TS ----------
const TS_ERR: Record<number, (m: string) => string> = {
  1005: (m) => `${m.match(/'[^']+'/)?.[0] ?? 'Belgi'} kutilgan`,
  1002: () => 'Satr (qo\'shtirnoq) yopilmagan',
  1003: () => 'Nom (identifikator) kutilgan',
  1109: () => 'Ifoda kutilgan',
  1128: () => "E'lon yoki buyruq kutilgan",
  1161: () => 'Regex yopilmagan',
  1160: () => 'Shablon satr (`) yopilmagan',
  17002: () => 'JSX teg yopilmagan',
  17008: () => 'JSX teg yopilmagan',
};
const KIND: Record<string, ts.ScriptKind> = { js: ts.ScriptKind.JS, mjs: ts.ScriptKind.JS, cjs: ts.ScriptKind.JS, jsx: ts.ScriptKind.JSX, ts: ts.ScriptKind.TS, tsx: ts.ScriptKind.TSX };
function checkScript(f: CodeFile, push: (i: Omit<Issue, 'file'>) => void) {
  const sf = ts.createSourceFile(f.path, f.content, ts.ScriptTarget.Latest, true, KIND[ext(f.path)]);
  const diags = (sf as unknown as { parseDiagnostics: ts.DiagnosticWithLocation[] }).parseDiagnostics ?? [];
  const seen = new Set<number>();
  for (const d of diags) {
    const line = sf.getLineAndCharacterOfPosition(d.start).line + 1;
    if (seen.has(line)) continue; // bitta xato qator bo'yi zanjir beradi — birinchisi yetarli
    seen.add(line);
    const text = ts.flattenDiagnosticMessageText(d.messageText, ' ');
    push({ line, severity: 'error', rule: 'syntax', message: TS_ERR[d.code]?.(text) ?? 'Sintaksis xatosi', detail: text });
  }
}

function checkJson(f: CodeFile, push: (i: Omit<Issue, 'file'>) => void) {
  try {
    JSON.parse(f.content);
  } catch (e) {
    const pos = Number(/position (\d+)/.exec(String(e))?.[1]);
    push({ line: Number.isFinite(pos) ? lineAt(f.content, pos) : undefined, severity: 'error', rule: 'json', message: "JSON noto'g'ri (vergul, qo'shtirnoq yoki qavsni tekshiring)", detail: String(e).slice(0, 160) });
  }
}

// ---------- Maxfiy kalitlar ----------
const SECRETS: [RegExp, string][] = [
  [/AKIA[0-9A-Z]{16}/, 'AWS kaliti'],
  [/gh[pousr]_[A-Za-z0-9]{36,}/, 'GitHub token'],
  [/AIza[0-9A-Za-z_-]{35}/, 'Google API kaliti'],
  [/sk_live_[0-9a-zA-Z]{24,}/, 'Stripe maxfiy kaliti'],
  [/sk-(?:ant-|proj-)?[A-Za-z0-9_-]{32,}/, 'AI API kaliti'],
  [/xox[baprs]-[0-9A-Za-z-]{10,}/, 'Slack token'],
  [/\b\d{8,10}:[A-Za-z0-9_-]{35}\b/, 'Telegram bot tokeni'],
  [/-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/, 'Shaxsiy kalit (private key)'],
];
const ASSIGN = /\b(password|passwd|parol|secret|api[_-]?key|access[_-]?token)\b\s*[:=]\s*["']([^"'\s]{6,})["']/i;
const mask = (s: string) => `${s.slice(0, 4)}${'*'.repeat(Math.min(8, Math.max(4, s.length - 4)))}`;

function checkSecrets(f: CodeFile, push: (i: Omit<Issue, 'file'>) => void) {
  f.content.split('\n').forEach((text, i) => {
    for (const [re, name] of SECRETS) {
      const m = re.exec(text);
      if (m) push({ line: i + 1, severity: 'error', rule: 'secret', message: `Kodda ${name} qolgan (${mask(m[0])}) — uni o'chiring va kalitni almashtiring; maxfiy ma'lumot .env da saqlanadi` });
    }
    const a = ASSIGN.exec(text);
    if (a && !/process\.env|import\.meta\.env|os\.environ|getenv|example|your[_-]|xxx|\*\*\*/i.test(text))
      push({ line: i + 1, severity: 'warning', rule: 'secret', message: `"${a[1]}" kodga ochiq yozilgan (${mask(a[2])}) — .env yoki muhit o'zgaruvchisidan oling` });
  });
}

// ---------- Tuzilma ----------
/** GitHub zip'idagi "repo-sha/" kabi umumiy ildiz papkasi (bo'lmasa '') */
function commonRoot(names: string[]) {
  const first = names[0]?.split('/')[0];
  return first && names.every((n) => n.startsWith(`${first}/`)) ? `${first}/` : '';
}

export function validateFiles(files: CodeFile[], allNames: string[], opts: { requiredFiles?: string[] } = {}): ValidationReport {
  const issues: Issue[] = [];
  const raw = allNames.map((n) => n.replace(/\\/g, '/')).filter((n) => !n.endsWith('/'));
  const root = commonRoot(raw);
  const names = raw.map((n) => n.slice(root.length));
  const lower = names.map((n) => n.toLowerCase());
  for (const req of opts.requiredFiles ?? []) {
    const r = req.trim().toLowerCase().replace(/^\.?\//, '');
    if (r && !lower.some((n) => n === r || n.endsWith(`/${r}`))) issues.push({ file: req, severity: 'error', rule: 'required-file', message: `Talab qilingan fayl yo'q: ${req}` });
  }
  if (lower.some((n) => n.split('/').includes('node_modules')))
    issues.push({ file: 'node_modules/', severity: 'warning', rule: 'node-modules', message: "node_modules yuborilgan — u kerak emas (package.json yetarli), zip'dan olib tashlang" });
  for (const [i, n] of lower.entries()) {
    const base = n.split('/').pop()!;
    if (/^\.env(\..+)?$/.test(base) && base !== '.env.example')
      issues.push({ file: names[i], severity: 'error', rule: 'env-file', message: ".env fayli yuborilgan — unda parol/kalitlar bo'lishi mumkin. Uni olib tashlang, o'rniga .env.example yuboring" });
    if (/\.(exe|dll|bat|cmd|msi|scr)$/.test(base)) issues.push({ file: names[i], severity: 'warning', rule: 'binary', message: 'Bajariladigan fayl yuborilgan — vazifa uchun kerak emas' });
  }

  let checked = 0;
  for (const f of files) {
    const file = f.path.startsWith(root) ? f.path.slice(root.length) : f.path;
    let n = 0;
    const push = (i: Omit<Issue, 'file'>) => {
      if (n++ < PER_FILE) issues.push({ file, ...i });
    };
    const e = ext(f.path);
    try {
      if (e === 'html' || e === 'htm') checkHtml(f, push);
      else if (e === 'css') checkCss(f, push);
      else if (KIND[e] !== undefined) checkScript(f, push);
      else if (e === 'json') checkJson(f, push);
      if (['html', 'htm', 'css', 'json'].includes(e) || KIND[e] !== undefined) checked += 1;
      checkSecrets(f, push);
    } catch (err) {
      push({ severity: 'warning', rule: 'parser', message: 'Faylni tekshirib bo\'lmadi', detail: String(err).slice(0, 120) });
    }
  }
  // fayl ichida qator bo'yicha (fayllar tartibi saqlanadi)
  const order = new Map<string, number>();
  for (const i of issues) if (!order.has(i.file)) order.set(i.file, order.size);
  const list = [...issues].sort((x, y) => order.get(x.file)! - order.get(y.file)! || (x.line ?? 0) - (y.line ?? 0)).slice(0, MAX_ISSUES);
  return { errors: list.filter((i) => i.severity === 'error').length, warnings: list.filter((i) => i.severity === 'warning').length, checked, issues: list };
}
