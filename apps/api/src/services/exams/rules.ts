/**
 * Oylik imtihon qoidalari — sof funksiyalar (testlanadi). Mantiq EdexTest'dan ko'chirilgan:
 * testAttempt (grace, baholash), testRetake (huquq va vaqt), testReview (natija oynasi), questionLimit.
 */
import { createHash } from 'node:crypto';
import { monthOf, monthRange } from '@edex/shared';

/** Klient taymer tugaganda o'zi yuboradi; sekin internet uchun qisqa muhlat, boshqa hech narsa. */
export const SUBMIT_GRACE_MS = 2 * 60 * 1000;
/** Sahifadan shuncha marta chiqilsa — avtomatik yakunlash (VIOLATION) */
export const MAX_PAGE_LEAVES = 3;
/** Ketma-ket hodisalar (blur + visibilitychange) bitta chiqish deb sanaladi */
export const LEAVE_DEBOUNCE_MS = 2000;

// ---------- Slot ----------
export type ExamKindValue = 'TEST' | 'PROJECT' | 'MIXED' | 'OFFLINE';
/** Kursdagi examType → slot turi (OFFLINE faqat ustoz tanlaydi) */
export const defaultKind = (courseExamType: 'TEST' | 'PROJECT' | 'MIXED' | null | undefined): ExamKindValue => courseExamType ?? 'TEST';

/** Boshlanish va tugash shu oy ichida (Tashkent) va tugash keyin. */
export function timesError(month: string, startsAt: Date, endsAt: Date): 'monthOnly' | 'endAfterStart' | null {
  if (endsAt <= startsAt) return 'endAfterStart';
  const { start, end } = monthRange(month);
  if (startsAt < start || endsAt > end) return 'monthOnly';
  return null;
}

/** Oy tugashiga necha kun qoldi (Tashkent bo'yicha, bugun ham kiradi emas): oxirgi 3 kun — ogohlantirish. */
export function daysLeftInMonth(now: Date) {
  const month = monthOf(now);
  const { end } = monthRange(month);
  return Math.ceil((end.getTime() - now.getTime()) / 86_400_000);
}

// ---------- Savol soni chegarasi (eng aniq qoida yutadi: ustoz+kurs → kurs → ustoz → standart) ----------
export type LimitRule = { teacherId: string | null; courseId: string | null; minQuestions: number; maxQuestions: number | null };
export function effectiveLimit(rules: LimitRule[], teacherId: string | null, courseId: string | null, fallback: { min: number; max: number | null }) {
  const pick = (m: (r: LimitRule) => boolean) => rules.find(m);
  const r =
    pick((x) => x.teacherId === teacherId && x.courseId === courseId && !!teacherId && !!courseId) ??
    pick((x) => x.teacherId === null && x.courseId === courseId && !!courseId) ??
    pick((x) => x.teacherId === teacherId && x.courseId === null && !!teacherId);
  return r ? { min: r.minQuestions, max: r.maxQuestions } : fallback;
}

export function countError(limit: { min: number; max: number | null }, n: number): { min: number } | { max: number } | null {
  if (n < limit.min) return { min: limit.min };
  if (limit.max !== null && n > limit.max) return { max: limit.max };
  return null;
}

// ---------- Tartib: har o'quvchiga xos, saqlanadi ----------
export type Order = { questions: string[]; options: Record<string, string[]> };

/** Kalitli aralashtirish: bir o'quvchi uchun har doim bir xil, qo'shnilar uchun har xil. */
function keyedShuffle<T extends { id: string }>(items: T[], seed: string) {
  const key = (x: T) => createHash('sha256').update(`${seed}:${x.id}`).digest('hex');
  return items.map((x) => ({ x, k: key(x) })).sort((a, b) => (a.k < b.k ? -1 : 1)).map((v) => v.x);
}

export function buildOrder(questions: { id: string; options: { id: string }[] }[], studentId: string): Order {
  return {
    questions: keyedShuffle(questions, `q:${studentId}`).map((q) => q.id),
    options: Object.fromEntries(questions.map((q) => [q.id, keyedShuffle(q.options, `o:${studentId}`).map((o) => o.id)])),
  };
}

// ---------- Javoblar va baho ----------
type Q = { id: string; options: { id: string; isCorrect: boolean }[] };

/** Faqat shu imtihonga tegishli javoblar: savol va variant mos kelishi kerak. */
export function validAnswers(questions: { id: string; options: { id: string }[] }[], submitted: Record<string, string>) {
  const optionsOf = new Map(questions.map((q) => [q.id, new Set(q.options.map((o) => o.id))]));
  const out: Record<string, string> = {};
  for (const [qid, oid] of Object.entries(submitted)) if (optionsOf.get(qid)?.has(oid)) out[qid] = oid;
  return out;
}

export function percentage(questions: Q[], answers: Record<string, string>) {
  if (!questions.length) return 0;
  const correct = questions.filter((q) => answers[q.id] && answers[q.id] === q.options.find((o) => o.isCorrect)?.id).length;
  return Math.round((correct / questions.length) * 100);
}

// ---------- Javob qabul qilish oynasi ----------
export type Retake = { id: string; startsAt: Date; endsAt: Date; status: 'SCHEDULED' | 'USED' | 'CANCELLED' };

/** Hozir ishlatsa bo'ladigan qayta topshirish (yuborishda grace bilan). */
export function activeRetake(retakes: Retake[], now: Date, forSubmit = false) {
  const grace = forSubmit ? SUBMIT_GRACE_MS : 0;
  return (
    retakes
      .filter((r) => r.status === 'SCHEDULED' && r.startsAt <= now && r.endsAt.getTime() + grace >= now.getTime())
      .sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime())[0] ?? null
  );
}

/** O'quvchiga ko'rinadigan holat va vaqt: ishlatilmagan qayta topshirish bo'lsa — o'shaniki (guruh imtihoni yakunlangan bo'lsa ham). */
export function studentWindow<S extends string>(exam: { status: S; startsAt: Date | null; endsAt: Date | null }, retakes: Retake[], now: Date) {
  const r = activeRetake(retakes, now) ?? retakes.find((x) => x.status === 'SCHEDULED' && x.startsAt > now);
  if (!r) return { status: exam.status, startsAt: exam.startsAt, endsAt: exam.endsAt };
  return { status: r.startsAt <= now ? ('ACTIVE' as const) : ('SCHEDULED' as const), startsAt: r.startsAt, endsAt: r.endsAt };
}

/**
 * Javob qabul qilinadimi: qayta topshirish oynasi bo'lsa — o'sha bo'yicha; aks holda imtihon vaqti + 2 daqiqa grace.
 * Muddatdan keyin javob qabul qilinmaydi.
 */
export function acceptError(exam: { startsAt: Date | null; endsAt: Date | null }, retake: Retake | null, now: Date): 'notStarted' | 'ended' | null {
  if (retake) return null;
  if (!exam.startsAt || !exam.endsAt) return 'notStarted';
  if (now < exam.startsAt) return 'notStarted';
  if (now.getTime() > exam.endsAt.getTime() + SUBMIT_GRACE_MS) return 'ended';
  return null;
}

/** Muddatdan keyin oddiy "yakunlash" — TIME_UP (klient nima desa ham); VIOLATION o'zgarmaydi. */
export function finishReasonFor(claimed: 'SUBMITTED' | 'TIME_UP' | 'VIOLATION', deadline: Date | null, now: Date) {
  return claimed === 'SUBMITTED' && deadline && now > deadline ? 'TIME_UP' : claimed;
}

// ---------- Qayta topshirish huquqi ----------
type AttemptState = { finished: boolean; finishReason: 'SUBMITTED' | 'TIME_UP' | 'VIOLATION' | 'AUTO' | null; remainingMsAtFinish: number | null } | null;
export type Eligibility = { eligible: true; basis: 'VIOLATION' | 'ABSENT'; durationMs: number } | { eligible: false; reason: string };

/**
 * VIOLATION bilan yakunlangan → o'sha paytdagi qolgan vaqt; qatnashmagan (yoki AUTO) → to'liq vaqt, imtihon tugagach.
 * O'zi yoki vaqt tugab yakunlaganlar qayta ochilmaydi.
 */
export function retakeEligibility(exam: { startsAt: Date | null; endsAt: Date | null }, attempt: AttemptState, now: Date): Eligibility {
  if (!exam.startsAt || !exam.endsAt) return { eligible: false, reason: "Imtihon vaqti belgilanmagan" };
  const fullMs = exam.endsAt.getTime() - exam.startsAt.getTime();
  if (!attempt?.finished) {
    if (now < exam.endsAt) return { eligible: false, reason: "Imtihon hali davom etmoqda" };
    return { eligible: true, basis: 'ABSENT', durationMs: fullMs };
  }
  if (attempt.finishReason === 'VIOLATION') {
    const left = attempt.remainingMsAtFinish ?? fullMs;
    if (left < 1000) return { eligible: false, reason: "Qoidabuzarlik paytida vaqt tugab bo'lgan edi" };
    return { eligible: true, basis: 'VIOLATION', durationMs: left };
  }
  if (attempt.finishReason === 'AUTO') return { eligible: true, basis: 'ABSENT', durationMs: fullMs };
  return { eligible: false, reason: attempt.finishReason === 'TIME_UP' ? 'Vaqt tugaganda yakunlangan' : "O'quvchi o'zi yakunlagan" };
}

// ---------- Natija oynasi ----------
/** Savollar bo'yicha natija: imtihon tugagan va ochiq (tugamagan) qayta topshirish yo'q. */
export function reviewOpen(exam: { endsAt: Date | null }, openRetakeEnds: Date[], now: Date) {
  if (!exam.endsAt || exam.endsAt > now) return false;
  return openRetakeEnds.every((e) => e <= now);
}

// ---------- Yakuniy natija ----------
export function finalPercent(kind: ExamKindValue, test: number | null, project: number | null, testWeight: number): number | null {
  if (kind === 'TEST' || kind === 'OFFLINE') return test;
  if (kind === 'PROJECT') return project;
  if (test === null && project === null) return null;
  return Math.round(((test ?? 0) * testWeight + (project ?? 0) * (100 - testWeight)) / 100);
}

/** Ustoz tasdiqlagan mezon ballari → foiz (mezonlar jami 100). */
export function projectPercent(criteria: { id: string; maxPoints: number }[], scores: Record<string, number>) {
  const max = criteria.reduce((s, c) => s + c.maxPoints, 0);
  if (!max) return 0;
  const got = criteria.reduce((s, c) => s + Math.min(Math.max(scores[c.id] ?? 0, 0), c.maxPoints), 0);
  return Math.round((got / max) * 100);
}

/** Oylik imtihon coin qoidasi: foizdan kichik yoki teng eng yuqori chegara. */
export function pickExamCoinRule<R extends { minPercent: number | null; amount: number }>(rules: R[], percent: number): R | null {
  return (
    rules
      .filter((r) => r.minPercent !== null && percent >= r.minPercent)
      .sort((a, b) => b.minPercent! - a.minPercent!)[0] ?? null
  );
}

/** Ballni shkaladan foizga: 4/5 → 80 */
export const pointsToPercent = (points: number, scale: number) => Math.round(Math.min(Math.max(points / scale, 0), 1) * 100);

/**
 * Bitta o'quvchi natijasi. Loyiha bahosi FAQAT ustoz tasdiqlagandan keyin hisobga olinadi (AI bahosi yakuniy emas).
 */
export function studentResult(
  exam: { kind: ExamKindValue; testWeight: number; offlineScale: number | null },
  attempt: { finished: boolean; score: number | null; points: number | null } | undefined,
  submission: { approvedAt: Date | null; score: number | null } | undefined,
) {
  const hasTest = exam.kind === 'TEST' || exam.kind === 'MIXED';
  const hasProject = exam.kind === 'PROJECT' || exam.kind === 'MIXED';
  const test =
    exam.kind === 'OFFLINE'
      ? attempt?.points !== null && attempt?.points !== undefined && exam.offlineScale
        ? pointsToPercent(attempt.points, exam.offlineScale)
        : null
      : hasTest && attempt?.finished
        ? (attempt.score ?? 0)
        : null;
  const project = hasProject && submission?.approvedAt ? submission.score : null;
  const absent = test === null && project === null;
  return { testPercent: test, projectPercent: project, finalPercent: absent ? null : finalPercent(exam.kind, test, project, exam.testWeight), absent };
}

/** Coin faqat bir marta: avval berilgan bo'lsa yoki natija bo'lmasa — hech narsa. */
export function coinToAward<R extends { minPercent: number | null; amount: number }>(alreadyAwarded: boolean, percent: number | null, rules: R[]): R | null {
  if (alreadyAwarded || percent === null) return null;
  return pickExamCoinRule(rules, percent);
}
