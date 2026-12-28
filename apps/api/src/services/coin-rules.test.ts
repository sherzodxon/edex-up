import { describe, expect, it } from 'vitest';
import { attendanceCoinChange, debtMonth, paidBy, paymentDeadline, pickPaymentRule, ruleThresholdError, scoreCoinChange } from './coin-rules';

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
  it("belgi olib tashlansa — coini bekor, yangisi yo'q", () => {
    expect(attendanceCoinChange({ status: 'PRESENT', coinTxId: 't1' }, null, rules)).toEqual({ voidTxId: 't1', create: null });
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

describe("to'lov muddati coini", () => {
  const at = (s: string) => new Date(`${s}+05:00`);
  const old = at('2026-01-01T00:00:00');
  const r5 = { id: '5', minPercent: 5, createdAt: old };
  const r10 = { id: '10', minPercent: 10, createdAt: old };

  it('muddat — kun oxirigacha (Tashkent), qisqa oyda oy oxirigacha', () => {
    expect(paymentDeadline('2026-12', 10)).toEqual(at('2026-12-11T00:00:00'));
    expect(paymentDeadline('2026-02', 31)).toEqual(at('2026-03-01T00:00:00'));
    expect(paidBy('2026-12', 10, 500, [{ amount: 500, at: at('2026-12-10T23:59:00') }])).toBe(true);
    expect(paidBy('2026-12', 10, 500, [{ amount: 500, at: at('2026-12-11T00:00:00') }])).toBe(false);
  });
  it("eng erta mos muddat; qisman to'lov yetmaydi; oldindan to'lagan — ha", () => {
    const pay = [{ amount: 300, at: at('2026-12-03T10:00:00') }, { amount: 200, at: at('2026-12-08T10:00:00') }];
    expect(pickPaymentRule([r10, r5], '2026-12', 300, pay)?.id).toBe('5');
    expect(pickPaymentRule([r10, r5], '2026-12', 500, pay)?.id).toBe('10');
    expect(pickPaymentRule([r10, r5], '2026-12', 501, pay)).toBeNull();
    expect(pickPaymentRule([r10, r5], '2026-12', 0, [])?.id).toBe('5');
  });
  it("muddatidan keyin yaratilgan qoida o'sha oyga qo'llanmaydi", () => {
    expect(pickPaymentRule([{ ...r5, createdAt: at('2026-12-20T00:00:00') }], '2026-12', 0, [])).toBeNull();
  });
  it('kun chegarasi 1–31', () => {
    expect(ruleThresholdError('PAYMENT_ON_TIME', null)).toBe('day');
    expect(ruleThresholdError('PAYMENT_ON_TIME', 32)).toBe('day');
    expect(ruleThresholdError('PAYMENT_ON_TIME', 10)).toBeNull();
  });
});

describe('qarzdor cheklovi: qaysi oygacha qarz', () => {
  it("kun kelgach shu oy, undan oldin faqat o'tgan oylar", () => {
    expect(debtMonth(10, '2026-12-09')).toBe('2026-11');
    expect(debtMonth(10, '2026-12-10')).toBe('2026-12');
    expect(debtMonth(1, '2026-12-01')).toBe('2026-12');
    expect(debtMonth(10, '2027-01-05')).toBe('2026-12');
  });
  it('qisqa oyda oxirgi kundan', () => {
    expect(debtMonth(31, '2027-02-27')).toBe('2027-01');
    expect(debtMonth(31, '2027-02-28')).toBe('2027-02');
  });
});
