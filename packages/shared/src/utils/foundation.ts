/**
 * Foundation yo'nalish testi — sof qoidalar (testlar foundation.test.ts da).
 * 25 savol: savodxonlik 5, dasturlash 10, kiber 10. Natija oxirgi yakunlangan urinish bo'yicha.
 */
export const FOUNDATION_SECTIONS = ['LITERACY', 'PROGRAMMING', 'CYBER'] as const;
export type FoundationSection = (typeof FOUNDATION_SECTIONS)[number];
export const FOUNDATION_TRACKS = ['PROGRAMMING', 'CYBER'] as const;
export type FoundationTrack = (typeof FOUNDATION_TRACKS)[number];
export type FoundationVerdict = 'PASSED' | 'CONDITIONAL' | 'FAILED';

export const FOUNDATION_COUNT: Record<FoundationSection, number> = { LITERACY: 5, PROGRAMMING: 10, CYBER: 10 };
export const FOUNDATION_TOTAL = 25;
/** jami shundan yoki yuqori — o'tdi */
export const FOUNDATION_PASS = 70;
/** jami shu oraliqda (60..69) va bir yo'nalish ≥ 70 — shartli o'tish */
export const FOUNDATION_CONDITIONAL = 60;
export const FOUNDATION_DURATION_MIN = 40;
/** test kurs rejasidagi shuncha dars o'tilgach ochiladi */
export const FOUNDATION_LESSONS = 12;
export const FOUNDATION_MAX_ATTEMPTS = 2;
export const FOUNDATION_RETAKE_AFTER_MS = 12 * 60 * 60 * 1000;
/** Qayta topshirishda eski savollar tushmasligi uchun bankda kamida ikki urinishlik savol kerak */
export const FOUNDATION_BANK_MIN: Record<FoundationSection, number> = { LITERACY: 10, PROGRAMMING: 20, CYBER: 20 };

export function shuffle<T>(xs: T[], rand: () => number) {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/**
 * Urinish uchun savollar: har bo'limdan kerakli soni tasodifiy, oldingi urinishdagilar chiqarib tashlanadi.
 * Yetmasa — qaysi bo'limda nechta borligi qaytadi (urinish boshlanmaydi).
 */
export function pickFoundationQuestions<Q extends { id: string; section: FoundationSection }>(
  bank: Q[],
  exclude: Iterable<string>,
  rand: () => number = Math.random,
): { ok: true; questions: Q[] } | { ok: false; section: FoundationSection; need: number; have: number } {
  const skip = new Set(exclude);
  const out: Q[] = [];
  for (const s of FOUNDATION_SECTIONS) {
    const pool = bank.filter((q) => q.section === s && !skip.has(q.id));
    if (pool.length < FOUNDATION_COUNT[s]) return { ok: false, section: s, need: FOUNDATION_COUNT[s], have: pool.length };
    out.push(...shuffle(pool, rand).slice(0, FOUNDATION_COUNT[s]));
  }
  return { ok: true, questions: shuffle(out, rand) };
}

export type FoundationScores = { literacy: number; programming: number; cyber: number; total: number };

/** Bo'lim foizlari va jami (jami — 25 savoldan to'g'rilar, bo'limlar o'rtachasi emas). */
export function scoreFoundation(
  questions: { id: string; section: FoundationSection; options: { id: string; isCorrect: boolean }[] }[],
  answers: Record<string, string>,
): FoundationScores {
  const ok = (q: (typeof questions)[number]) => !!answers[q.id] && q.options.some((o) => o.id === answers[q.id] && o.isCorrect);
  const pct = (qs: typeof questions) => (qs.length ? Math.round((qs.filter(ok).length / qs.length) * 100) : 0);
  const of = (s: FoundationSection) => questions.filter((q) => q.section === s);
  return { literacy: pct(of('LITERACY')), programming: pct(of('PROGRAMMING')), cyber: pct(of('CYBER')), total: pct(questions) };
}

/** Yuqorirog'i; teng bo'lsa — ikkalasi */
function best(programming: number, cyber: number, among: FoundationTrack[]): FoundationTrack[] {
  const score = { PROGRAMMING: programming, CYBER: cyber };
  const top = Math.max(...among.map((t) => score[t]));
  return among.filter((t) => score[t] === top);
}

/**
 * - jami ≥ 70 — o'tdi, yo'nalish dasturlash/kiberdan yuqorisi;
 * - jami 60..69 va dasturlash yoki kiber ≥ 70 — shartli (majburiyat bilan) o'sha yo'nalishga;
 * - qolgani — o'tmadi.
 */
export function foundationVerdict(s: Pick<FoundationScores, 'programming' | 'cyber' | 'total'>): {
  verdict: FoundationVerdict;
  tracks: FoundationTrack[];
} {
  if (s.total >= FOUNDATION_PASS) return { verdict: 'PASSED', tracks: best(s.programming, s.cyber, ['PROGRAMMING', 'CYBER']) };
  if (s.total >= FOUNDATION_CONDITIONAL) {
    const strong = (['PROGRAMMING', 'CYBER'] as const).filter((t) => (t === 'PROGRAMMING' ? s.programming : s.cyber) >= FOUNDATION_PASS);
    if (strong.length) return { verdict: 'CONDITIONAL', tracks: best(s.programming, s.cyber, strong) };
  }
  return { verdict: 'FAILED', tracks: [] };
}

type AttemptLite = { number: number; finished: boolean; finishedAt: Date | null; total: number | null; finishReason?: string | null };

/** Natija — oxirgi yakunlangan urinish */
export function foundationFinal<A extends AttemptLite>(attempts: A[]): A | null {
  return attempts.filter((a) => a.finished).sort((a, b) => b.number - a.number)[0] ?? null;
}

export type FoundationStart =
  | { ok: true; number: 1 | 2 }
  | { ok: false; reason: 'notOpen' | 'closed' | 'inProgress' | 'passed' | 'used' | 'wait' | 'violation'; at?: Date };

/**
 * Yangi urinish boshlash mumkinmi:
 * 1-urinish — faqat imtihon oynasi ichida; 2-urinish (bir marta) — 1-si ≥70% bo'lmasa, yakunlanganidan 12 soat o'tib, oynadan keyin ham.
 */
export function foundationCanStart(exam: { startsAt: Date; endsAt: Date }, attempts: AttemptLite[], now: Date): FoundationStart {
  if (attempts.some((a) => !a.finished)) return { ok: false, reason: 'inProgress' };
  const first = attempts.find((a) => a.number === 1);
  if (!first) {
    if (now < exam.startsAt) return { ok: false, reason: 'notOpen', at: exam.startsAt };
    if (now > exam.endsAt) return { ok: false, reason: 'closed' };
    return { ok: true, number: 1 };
  }
  if (attempts.length >= FOUNDATION_MAX_ATTEMPTS) return { ok: false, reason: 'used' };
  if ((first.total ?? 0) >= FOUNDATION_PASS) return { ok: false, reason: 'passed' };
  // qoidabuzarlik bilan yopilgan test o'zi ochilmaydi — ustoz yoki admin qayta ochadi (utils/reopen.ts)
  if (first.finishReason === 'VIOLATION') return { ok: false, reason: 'violation' };
  const at = new Date((first.finishedAt ?? now).getTime() + FOUNDATION_RETAKE_AFTER_MS);
  if (now < at) return { ok: false, reason: 'wait', at };
  return { ok: true, number: 2 };
}

/** Yakuniy natijalar (har imtihondan bittadan) yo'nalish guruhiga yo'l ochadimi: o'tgan — istalganiga, shartli — faqat tavsiya qilinganiga */
export const foundationAllows = (finals: { verdict: string | null; tracks: string[] }[], track: FoundationTrack) =>
  finals.some((f) => f.verdict === 'PASSED' || (f.verdict === 'CONDITIONAL' && f.tracks.includes(track)));

/** Guruhsiz imtihon bosh sahifada ko'rinsinmi: guruhda o'qiyotganga eski natija yoki yopilgan oyna ko'rsatilmaydi */
export const showPersonalFoundation = (v: { exam: unknown; current?: unknown; canStart?: { ok: true } | { ok: false; reason: string } } | undefined, hasGroups: boolean) =>
  !!v?.exam && (!hasGroups || !!v.current || !!v.canStart?.ok || (!!v.canStart && !v.canStart.ok && ['notOpen', 'wait'].includes(v.canStart.reason)));
