import type { LeaveReason } from '../enums';
import { addMonths } from './money';

/** Ketish xavfi va qarzdor va'dasi qoidalari (sof funksiyalar). */

export const RISK_DAYS = 30;
/** Shu balldan boshlab ro'yxatga tushadi / yuqori xavf */
export const RISK_MEDIUM = 2;
export const RISK_HIGH = 4;
/** Shuncha kun ichida gaplashilgan bo'lsa «aloqa qilingan» */
export const CONTACT_FRESH_DAYS = 7;

/** So'nggi RISK_DAYS kun; sababli kunlar davomatga kirmaydi */
export type RiskSignals = {
  /** belgilangan darslar, qoldirilganlari va oxirida ketma-ket qoldirilgani */
  lessons: number;
  absent: number;
  streak: number;
  grades: number;
  gradeAvg: number | null;
  homeworks: number;
  homeworkAvg: number | null;
  /** oxirgi oylik imtihon: foizi (qatnashmagan bo'lsa null); imtihon bo'lmagan bo'lsa undefined */
  exam?: number | null;
  /** o'tgan oylardan qolgan qarz (shu oy hisobi kirmaydi) */
  oldDebt: number;
};
export type RiskReason = { kind: 'STREAK' | 'ABSENT' | 'DEBT' | 'GRADES' | 'HOMEWORK' | 'EXAM' | 'EXAM_MISSED'; value: number };

export function riskOf(s: RiskSignals): { score: number; reasons: RiskReason[] } {
  const reasons: (RiskReason & { points: number })[] = [];
  const share = s.lessons ? s.absent / s.lessons : 0;
  if (s.streak >= 3) reasons.push({ kind: 'STREAK', value: s.streak, points: 4 });
  else if (s.lessons >= 5 && share >= 0.4) reasons.push({ kind: 'ABSENT', value: Math.round(share * 100), points: 2 });
  if (s.oldDebt > 0) reasons.push({ kind: 'DEBT', value: s.oldDebt, points: 2 });
  if (s.grades >= 3 && s.gradeAvg! < 3) reasons.push({ kind: 'GRADES', value: Math.round(s.gradeAvg! * 10) / 10, points: 1 });
  if (s.homeworks >= 3 && s.homeworkAvg! < 50) reasons.push({ kind: 'HOMEWORK', value: Math.round(s.homeworkAvg!), points: 1 });
  if (s.exam === null) reasons.push({ kind: 'EXAM_MISSED', value: 0, points: 1 });
  else if (s.exam !== undefined && s.exam < 50) reasons.push({ kind: 'EXAM', value: s.exam, points: 1 });
  return { score: reasons.reduce((n, r) => n + r.points, 0), reasons: reasons.map(({ kind, value }) => ({ kind, value })) };
}

export type PromiseState = 'WAITING' | 'TODAY' | 'BROKEN' | 'PAID';
/** Va'dadan keyin to'lov bo'lgan bo'lsa va'da yopilgan: keyingi oy qarzi eski va'dani «buzilgan» qilib qo'ymaydi. */
export function promiseState(promiseDate: string, paidAfter: boolean, today: string): PromiseState {
  if (paidAfter) return 'PAID';
  return promiseDate < today ? 'BROKEN' : promiseDate === today ? 'TODAY' : 'WAITING';
}

export const contactIsFresh = (at: string | null | undefined, now = Date.now()) => !!at && now - new Date(at).getTime() < CONTACT_FRESH_DAYS * 86_400_000;

/** Boshqa guruhga o'tish va kursni tugatish — yo'qotish emas */
export const isLost = (r: LeaveReason) => r !== 'TRANSFER' && r !== 'FINISHED';

/** Necha oy oldingi qarz: 0 — shu oy (yoki oldindan yozilgan), 3 — uch oy va undan eski */
export const DEBT_AGES = [0, 1, 2, 3] as const;
export type DebtAge = (typeof DEBT_AGES)[number];

export function debtAgeOf(month: string, current: string): DebtAge {
  if (month >= current) return 0;
  return month >= addMonths(current, -1) ? 1 : month >= addMonths(current, -2) ? 2 : 3;
}

/**
 * Qarz qaysi oylardan qolgani: to'lov eng eski hisobni yopadi, demak qarz eng yangi oylarda qoladi.
 * `months` — oy bo'yicha sof hisob (ayirmalar bilan), `debt` — musbat umumiy qarz. Natija eskidan yangiga.
 */
export function debtByMonth(months: { month: string; amount: number }[], debt: number): { month: string; amount: number }[] {
  const out: { month: string; amount: number }[] = [];
  let left = debt;
  for (const m of [...months].sort((a, b) => b.month.localeCompare(a.month))) {
    if (left <= 0) break;
    if (m.amount <= 0) continue;
    const amount = Math.min(m.amount, left);
    out.unshift({ month: m.month, amount });
    left -= amount;
  }
  return out;
}

/** Ketguncha o'qigan muddati, kunda: chegara (shu kungacha) va oxirgisi cheksiz */
export const TENURES = [30, 90, 180, Infinity] as const;
export const tenureIndex = (days: number) => TENURES.findIndex((max) => days < max);
