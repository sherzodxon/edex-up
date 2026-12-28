import { addDays, addMonths, monthRange } from '@edex/shared';

/** Davomat → coin: sof qoida (testlanadi). */
export type AttendanceStatus = 'PRESENT' | 'LATE' | 'ABSENT';
export type RuleRef = { id: string; name: string; amount: number };

const KIND = { PRESENT: 'ATTENDANCE_PRESENT', LATE: 'ATTENDANCE_LATE', ABSENT: 'ATTENDANCE_ABSENT' } as const;

/**
 * Holat o'zgarsa: eski tranzaksiya bekor qilinadi va yangi holat qoidasi bo'yicha yangisi yoziladi.
 * Holat o'zgarmasa — hech narsa (qayta saqlash coin ko'paytirmaydi).
 */
export function attendanceCoinChange(
  prev: { status: AttendanceStatus; coinTxId: string | null } | null,
  next: AttendanceStatus | null,
  rules: Partial<Record<string, RuleRef>>,
): { voidTxId: string | null; create: RuleRef | null } {
  if (prev && prev.status === next) return { voidTxId: null, create: null };
  return { voidTxId: prev?.coinTxId ?? null, create: next ? (rules[KIND[next]] ?? null) : null };
}

/**
 * Baho / uy vazifasi → coin: mos qoida o'zgarmasa — hech narsa (qayta saqlash coin ko'paytirmaydi);
 * o'zgarsa yoki baho o'chirilsa — eski tranzaksiya bekor qilinadi, yangi qoida bo'lsa yangisi yoziladi.
 */
export function scoreCoinChange(
  prev: { txId: string; ruleId: string | null } | null,
  next: RuleRef | null,
): { voidTxId: string | null; create: RuleRef | null } {
  if (prev && next && prev.ruleId === next.id) return { voidTxId: null, create: null };
  return { voidTxId: prev?.txId ?? null, create: next };
}

/** Chegara to'g'rimi: GRADE — 1–5, PAYMENT_ON_TIME — oy kuni 1–31, foizli qoidalar — chegara majburiy. null — to'g'ri. */
export function ruleThresholdError(kind: string, minPercent: number | null | undefined): 'grade' | 'percent' | 'day' | null {
  if (kind === 'PAYMENT_ON_TIME') return minPercent != null && minPercent >= 1 && minPercent <= 31 ? null : 'day';
  if (kind === 'GRADE') return minPercent != null && minPercent >= 1 && minPercent <= 5 ? null : 'grade';
  if (kind === 'HOMEWORK_RESULT') return minPercent == null ? 'percent' : null;
  return null;
}

/**
 * Qarzdor cheklovi: qarz qaysi oygacha hisoblanadi. `day`-kundan boshlab — shu oy ham, undan oldin — faqat o'tgan oylar.
 * Qisqa oyda (31 → 30, 28) oxirgi kundan. Kelasi oyga oldindan yozilgan hisob qarz emas.
 */
export function debtMonth(day: number, today: string): string {
  const month = today.slice(0, 7);
  const last = addDays(`${addMonths(month, 1)}-01`, -1);
  return Number(today.slice(8)) >= Math.min(day, Number(last.slice(8))) ? month : addMonths(month, -1);
}

type Paid = { amount: number; at: Date };

/** Muddat: oyning `day`-kuni oxirigacha (Tashkent); qisqa oyda — oy oxirigacha. */
export function paymentDeadline(month: string, day: number): Date {
  const { start, end } = monthRange(month);
  return new Date(Math.min(start.getTime() + day * 86_400_000, end.getTime()));
}

/** `owed` — oy boshidagi to'lovlardan keyin qolgan qarz; muddatgacha to'liq yopilganmi. */
export function paidBy(month: string, day: number, owed: number, payments: Paid[]): boolean {
  const deadline = paymentDeadline(month, day);
  return payments.filter((p) => p.at < deadline).reduce((s, p) => s + p.amount, 0) >= owed;
}

/** Eng erta mos muddat qoidasi. Muddatidan keyin yaratilgan qoida o'sha oyga qo'llanmaydi. */
export function pickPaymentRule<R extends { minPercent: number | null; createdAt: Date }>(rules: R[], month: string, owed: number, payments: Paid[]): R | null {
  return (
    rules
      .filter((r) => r.minPercent !== null && r.createdAt < paymentDeadline(month, r.minPercent))
      .sort((a, b) => a.minPercent! - b.minPercent!)
      .find((r) => paidBy(month, r.minPercent!, owed, payments)) ?? null
  );
}
