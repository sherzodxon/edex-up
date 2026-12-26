/** Ota-ona xabarlari: sof qoidalar (testlanadi). */
import type { AttendanceStatus } from '../coin-rules';
import { tashkentMoment } from '../face/rules';
import type { TgResult } from './api';

export const MAX_ATTEMPTS = 5;
/** Bundan eski xabar yuborilmaydi (server uzoq uxlagan bo'lsa eskirgan xabar kelmasin) */
export const MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** Ustoz qo'lda belgilagan narsa xato bosilgan bo'lishi mumkin — shuncha kutiladi, tuzatilsa eskisi ketmaydi */
export const MANUAL_DELAY_MS = 2 * 60 * 1000;
const BACKOFF_MIN = [1, 5, 30, 120];

export type SendOutcome = { kind: 'SENT' } | { kind: 'BLOCKED' } | { kind: 'FAILED' } | { kind: 'RETRY'; afterMs: number; pause: boolean };

/** Telegram javobi → keyingi qadam. attempts — shu urinish bilan birga. pause — umumiy limit (429), navbat to'xtaydi. */
export function sendOutcome(r: TgResult, attempts: number): SendOutcome {
  if (r.ok) return { kind: 'SENT' };
  if (r.status === 403 || (r.status === 400 && /chat not found/i.test(r.description ?? ''))) return { kind: 'BLOCKED' };
  if (r.status === 429) return { kind: 'RETRY', afterMs: (r.retryAfter ?? 30) * 1000, pause: true };
  // 0 — tarmoq, 5xx — Telegram xatosi; boshqa 4xx qayta urinish bilan tuzalmaydi
  if ((r.status !== 0 && r.status < 500) || attempts >= MAX_ATTEMPTS) return { kind: 'FAILED' };
  return { kind: 'RETRY', afterMs: BACKOFF_MIN[Math.min(attempts, BACKOFF_MIN.length) - 1]! * 60_000, pause: false };
}

/**
 * Davomat xabari kerakmi. last — shu dars bo'yicha oxirgi yuborilgan matn.
 * Ustoz qo'ygan oddiy "Keldi" yuborilmaydi, faqat avvalgi "Kelmadi/Kechikdi" xabarini tuzatish sifatida.
 */
export function wantsAttendance(status: AttendanceStatus, auto: boolean, text: string, last: string | undefined) {
  if (last === text) return false;
  return status !== 'PRESENT' || auto || last !== undefined;
}

/** Dars ko'chirilgani haqida xabar kerakmi. Bekor qilingani — faqat ko'chirilgani haqida xabar olgan chatga. last — shu dars bo'yicha oxirgi yuborilgan matn. */
export const wantsMove = (cancelled: boolean, text: string, last: string | undefined) => last !== text && (!cancelled || last !== undefined);

/** Qarz eslatmasi kunlari (Tashkent): 5, 15, 25 — soat 10:00–20:00. Qaytaradi: sana yoki null. */
export function debtReminderDate(now: Date): string | null {
  const t = tashkentMoment(now);
  return ['05', '15', '25'].includes(t.date.slice(8)) && t.minute >= 10 * 60 && t.minute < 20 * 60 ? t.date : null;
}
