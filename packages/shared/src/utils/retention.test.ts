import { describe, expect, it } from 'vitest';
import { studentContactSchema, studentCreateSchema, studentLeaveSchema } from '../schemas';
import { contactIsFresh, promiseState, RISK_HIGH, RISK_MEDIUM, riskOf, type RiskSignals } from './retention';

const calm: RiskSignals = { lessons: 12, absent: 1, streak: 0, grades: 5, gradeAvg: 4.5, homeworks: 5, homeworkAvg: 90, exam: 80, oldDebt: 0 };

describe('riskOf', () => {
  it("yaxshi o'quvchi va ma'lumoti yo'q yangi o'quvchi — xavf yo'q", () => {
    expect(riskOf(calm)).toEqual({ score: 0, reasons: [] });
    expect(riskOf({ lessons: 0, absent: 0, streak: 0, grades: 0, gradeAvg: null, homeworks: 0, homeworkAvg: null, oldDebt: 0 }).score).toBe(0);
  });
  it("3 dars ketma-ket kelmasa — darrov yuqori xavf, ulush alohida qo'shilmaydi", () => {
    const r = riskOf({ ...calm, lessons: 6, absent: 4, streak: 3 });
    expect(r.score).toBeGreaterThanOrEqual(RISK_HIGH);
    expect(r.reasons).toEqual([{ kind: 'STREAK', value: 3 }]);
  });
  it("ko'p qoldirish faqat 5 darsdan keyin hisoblanadi", () => {
    expect(riskOf({ ...calm, lessons: 4, absent: 2 }).score).toBe(0);
    expect(riskOf({ ...calm, lessons: 5, absent: 2 }).reasons).toEqual([{ kind: 'ABSENT', value: 40 }]);
  });
  it("bitta past ko'rsatkich ro'yxatga tushirmaydi, ikkitasi tushiradi", () => {
    expect(riskOf({ ...calm, gradeAvg: 2.4 }).score).toBeLessThan(RISK_MEDIUM);
    expect(riskOf({ ...calm, gradeAvg: 2.4, exam: null }).score).toBe(RISK_MEDIUM);
  });
  it("eski qarz bilan ko'p qoldirish — yuqori xavf", () => {
    expect(riskOf({ ...calm, absent: 6, oldDebt: 300_000 }).score).toBe(RISK_HIGH);
  });
});

it('promiseState', () => {
  expect(promiseState('2026-12-16', false, '2026-12-15')).toBe('WAITING');
  expect(promiseState('2026-12-15', false, '2026-12-15')).toBe('TODAY');
  expect(promiseState('2026-12-14', false, '2026-12-15')).toBe('BROKEN');
  expect(promiseState('2026-12-14', true, '2027-01-15')).toBe('PAID');
});

it('contactIsFresh — 7 kun', () => {
  const now = Date.parse('2026-12-20T00:00:00Z');
  expect(contactIsFresh('2026-12-14T00:00:00Z', now)).toBe(true);
  expect(contactIsFresh('2026-12-12T00:00:00Z', now)).toBe(false);
  expect(contactIsFresh(null, now)).toBe(false);
});

describe('sxemalar', () => {
  it('ketish sababi majburiy, «Boshqa»da izoh ham', () => {
    const ok = (v: object) => studentLeaveSchema.safeParse(v).success;
    expect(ok({ groupId: 'g', fromCenter: false })).toBe(false);
    expect(ok({ groupId: 'g', fromCenter: false, reason: 'PRICE' })).toBe(true);
    expect(ok({ groupId: 'g', fromCenter: false, reason: 'OTHER', note: ' ' })).toBe(false);
    expect(ok({ fromCenter: false, reason: 'PRICE' })).toBe(false);
    expect(ok({ fromCenter: true, reason: 'TRANSFER' })).toBe(false);
  });
  it("va'da sanasiz yoki o'tgan sanaga yozilmaydi", () => {
    const ok = (v: object) => studentContactSchema.safeParse(v).success;
    expect(ok({ result: 'PROMISED' })).toBe(false);
    expect(ok({ result: 'PROMISED', promiseDate: '2020-01-01' })).toBe(false);
    expect(ok({ result: 'PROMISED', promiseDate: '2099-01-01' })).toBe(true);
    expect(ok({ result: 'TALKED' })).toBe(false);
    expect(ok({ result: 'NO_ANSWER' })).toBe(true);
  });
  it("ketgan o'quvchi yaratilmaydi", () => {
    expect(studentCreateSchema.safeParse({ firstName: 'A', lastName: 'B', phone: '+998901234567', status: 'LEFT' }).success).toBe(false);
  });
});
