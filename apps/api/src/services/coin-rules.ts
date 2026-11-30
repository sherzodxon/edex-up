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
