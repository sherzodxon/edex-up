import { describe, expect, it } from 'vitest';
import { attendanceCoinChange } from './coin-rules';

const rules = {
  ATTENDANCE_PRESENT: { id: 'p', name: 'Keldi', amount: 5 },
  ATTENDANCE_LATE: { id: 'l', name: 'Kechikdi', amount: 2 },
};

describe('davomat coin', () => {
  it('birinchi marta keldi → +5', () => {
    expect(attendanceCoinChange(null, 'PRESENT', rules)).toEqual({ voidTxId: null, create: rules.ATTENDANCE_PRESENT });
  });
  it("holat o'zgarmasa coin takrorlanmaydi", () => {
    expect(attendanceCoinChange({ status: 'PRESENT', coinTxId: 't1' }, 'PRESENT', rules)).toEqual({ voidTxId: null, create: null });
  });
  it('keldi → kechikdi: eski bekor, yangi +2', () => {
    expect(attendanceCoinChange({ status: 'PRESENT', coinTxId: 't1' }, 'LATE', rules)).toEqual({
      voidTxId: 't1',
      create: rules.ATTENDANCE_LATE,
    });
  });
  it("kelmadi qoidasi yo'q → faqat eskisi bekor", () => {
    expect(attendanceCoinChange({ status: 'PRESENT', coinTxId: 't1' }, 'ABSENT', rules)).toEqual({ voidTxId: 't1', create: null });
  });
});
