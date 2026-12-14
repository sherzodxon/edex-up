import { describe, expect, it } from 'vitest';
import { attendanceCoinChange, ruleThresholdError, scoreCoinChange } from './coin-rules';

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

describe('baho / vazifa coin', () => {
  const five = { id: 'g5', name: '5 baho', amount: 10 };
  const four = { id: 'g4', name: '4 baho', amount: 5 };
  it('birinchi baho → coin', () => expect(scoreCoinChange(null, five)).toEqual({ voidTxId: null, create: five }));
  it('qoida o\'zgarmasa — hech narsa', () => expect(scoreCoinChange({ txId: 't', ruleId: 'g5' }, five)).toEqual({ voidTxId: null, create: null }));
  it('5 → 4: eski bekor, yangi', () => expect(scoreCoinChange({ txId: 't', ruleId: 'g5' }, four)).toEqual({ voidTxId: 't', create: four }));
  it("o'chirildi yoki chegaradan past — faqat bekor", () => expect(scoreCoinChange({ txId: 't', ruleId: 'g5' }, null)).toEqual({ voidTxId: 't', create: null }));
  it('chegara tekshiruvi', () => {
    expect(ruleThresholdError('GRADE', 5)).toBeNull();
    expect(ruleThresholdError('GRADE', 80)).toBe('grade');
    expect(ruleThresholdError('HOMEWORK_RESULT', null)).toBe('percent');
    expect(ruleThresholdError('MANUAL', null)).toBeNull();
  });
});
