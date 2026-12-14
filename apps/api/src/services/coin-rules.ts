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
  next: AttendanceStatus,
  rules: Partial<Record<string, RuleRef>>,
): { voidTxId: string | null; create: RuleRef | null } {
  if (prev && prev.status === next) return { voidTxId: null, create: null };
  return { voidTxId: prev?.coinTxId ?? null, create: rules[KIND[next]] ?? null };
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

/** Baho/foiz chegarasi to'g'rimi: GRADE — 1–5, foizli qoidalar — chegara majburiy. null — to'g'ri. */
export function ruleThresholdError(kind: string, minPercent: number | null | undefined): 'grade' | 'percent' | null {
  if (kind === 'GRADE') return minPercent != null && minPercent >= 1 && minPercent <= 5 ? null : 'grade';
  if (kind === 'HOMEWORK_RESULT') return minPercent == null ? 'percent' : null;
  return null;
}
