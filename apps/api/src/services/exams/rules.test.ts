import { describe, expect, it } from 'vitest';
import { monthOf } from '@edex/shared';
import {
  SUBMIT_GRACE_MS,
  acceptError,
  activeRetake,
  buildOrder,
  coinToAward,
  countError,
  effectiveLimit,
  finalPercent,
  finishReasonFor,
  percentage,
  pickExamCoinRule,
  projectPercent,
  retakeEligibility,
  reviewOpen,
  studentResult,
  studentWindow,
  timesError,
  validAnswers,
} from './rules';

const t = (s: string) => new Date(s);

describe('oy chegarasi (Tashkent)', () => {
  it('UTC 19:00 oxirgi kun — Tashkentda keyingi oy', () => {
    expect(monthOf(t('2026-11-30T18:59:00Z'))).toBe('2026-11');
    expect(monthOf(t('2026-11-30T19:00:00Z'))).toBe('2026-12');
  });
  it('vaqt faqat shu oy ichida', () => {
    expect(timesError('2026-11', t('2026-11-10T05:00:00Z'), t('2026-11-10T06:00:00Z'))).toBeNull();
    expect(timesError('2026-11', t('2026-11-30T18:30:00Z'), t('2026-11-30T19:30:00Z'))).toBe('monthOnly');
    expect(timesError('2026-11', t('2026-11-10T06:00:00Z'), t('2026-11-10T05:00:00Z'))).toBe('endAfterStart');
  });
});

describe('javob qabul qilish va grace', () => {
  const exam = { startsAt: t('2026-11-10T05:00:00Z'), endsAt: t('2026-11-10T06:00:00Z') };
  it('grace ichida qabul, keyin rad', () => {
    expect(acceptError(exam, null, new Date(exam.endsAt.getTime() + SUBMIT_GRACE_MS - 1000))).toBeNull();
    expect(acceptError(exam, null, new Date(exam.endsAt.getTime() + SUBMIT_GRACE_MS + 1000))).toBe('ended');
    expect(acceptError(exam, null, t('2026-11-10T04:59:00Z'))).toBe('notStarted');
  });
  it('muddatdan keyin SUBMITTED → TIME_UP, VIOLATION o\'zgarmaydi', () => {
    const late = t('2026-11-10T06:01:00Z');
    expect(finishReasonFor('SUBMITTED', exam.endsAt, late)).toBe('TIME_UP');
    expect(finishReasonFor('SUBMITTED', exam.endsAt, t('2026-11-10T05:30:00Z'))).toBe('SUBMITTED');
    expect(finishReasonFor('VIOLATION', exam.endsAt, late)).toBe('VIOLATION');
  });
  it('qayta topshirish oynasi faqat SCHEDULED va vaqt ichida', () => {
    const r = { id: 'r', startsAt: t('2026-11-12T05:00:00Z'), endsAt: t('2026-11-12T05:20:00Z'), status: 'SCHEDULED' as const };
    expect(activeRetake([r], t('2026-11-12T05:10:00Z'))).toBe(r);
    expect(activeRetake([r], t('2026-11-12T05:21:00Z'))).toBeNull();
    expect(activeRetake([r], t('2026-11-12T05:21:00Z'), true)).toBe(r);
    expect(activeRetake([{ ...r, status: 'CANCELLED' }], t('2026-11-12T05:10:00Z'))).toBeNull();
  });
  it("o'quvchiga qayta topshirish holati va vaqti ko'rinadi", () => {
    const r = { id: 'r', startsAt: t('2026-11-12T05:00:00Z'), endsAt: t('2026-11-12T05:20:00Z'), status: 'SCHEDULED' as const };
    const done = { status: 'FINISHED', startsAt: t('2026-11-10T05:00:00Z'), endsAt: t('2026-11-10T06:00:00Z') };
    const win = { startsAt: r.startsAt, endsAt: r.endsAt };
    expect(studentWindow(done, [r], t('2026-11-12T05:10:00Z'))).toEqual({ status: 'ACTIVE', ...win });
    expect(studentWindow(done, [r], new Date(r.startsAt.getTime() - 1))).toEqual({ status: 'SCHEDULED', ...win });
    // muddati o'tgan, ishlatilgan yoki yo'q — guruh imtihoniniki
    expect(studentWindow(done, [r], t('2026-11-12T06:00:00Z'))).toEqual(done);
    expect(studentWindow(done, [{ ...r, status: 'USED' }], t('2026-11-12T05:10:00Z'))).toEqual(done);
  });
});

describe('qayta topshirish huquqi', () => {
  const exam = { startsAt: t('2026-11-10T05:00:00Z'), endsAt: t('2026-11-10T06:00:00Z') };
  const after = t('2026-11-11T00:00:00Z');
  it('VIOLATION — qolgan vaqt', () => {
    expect(retakeEligibility(exam, { finished: true, finishReason: 'VIOLATION', remainingMsAtFinish: 20 * 60_000 }, after)).toEqual({
      eligible: true,
      basis: 'VIOLATION',
      durationMs: 20 * 60_000,
    });
  });
  it('qatnashmagan — to\'liq vaqt, faqat imtihondan keyin', () => {
    expect(retakeEligibility(exam, null, after)).toEqual({ eligible: true, basis: 'ABSENT', durationMs: 3_600_000 });
    expect(retakeEligibility(exam, null, t('2026-11-10T05:30:00Z')).eligible).toBe(false);
  });
  it('o\'zi yakunlagan — huquq yo\'q', () => {
    expect(retakeEligibility(exam, { finished: true, finishReason: 'SUBMITTED', remainingMsAtFinish: 1 }, after).eligible).toBe(false);
  });
});

describe('natija oynasi', () => {
  const exam = { endsAt: t('2026-11-10T06:00:00Z') };
  it('imtihon va barcha qayta topshirishlar tugagach ochiladi', () => {
    expect(reviewOpen(exam, [], t('2026-11-10T05:59:00Z'))).toBe(false);
    expect(reviewOpen(exam, [], t('2026-11-10T06:01:00Z'))).toBe(true);
    expect(reviewOpen(exam, [t('2026-11-12T06:00:00Z')], t('2026-11-11T00:00:00Z'))).toBe(false);
  });
});

describe('savol soni chegarasi', () => {
  const rules = [
    { teacherId: 'T', courseId: 'C', minQuestions: 20, maxQuestions: 30 },
    { teacherId: null, courseId: 'C', minQuestions: 15, maxQuestions: null },
    { teacherId: 'T', courseId: null, minQuestions: 12, maxQuestions: 40 },
  ];
  const fb = { min: 10, max: null };
  it('eng aniq qoida yutadi', () => {
    expect(effectiveLimit(rules, 'T', 'C', fb)).toEqual({ min: 20, max: 30 });
    expect(effectiveLimit(rules, 'X', 'C', fb)).toEqual({ min: 15, max: null });
    expect(effectiveLimit(rules, 'T', 'Z', fb)).toEqual({ min: 12, max: 40 });
    expect(effectiveLimit(rules, 'X', 'Z', fb)).toEqual(fb);
  });
  it('kam/ko\'p', () => {
    expect(countError({ min: 10, max: 20 }, 9)).toEqual({ min: 10 });
    expect(countError({ min: 10, max: 20 }, 21)).toEqual({ max: 20 });
    expect(countError({ min: 10, max: null }, 100)).toBeNull();
  });
});

describe('tartib va baho', () => {
  const qs = Array.from({ length: 8 }, (_, i) => ({
    id: `q${i}`,
    options: ['a', 'b', 'c', 'd'].map((o) => ({ id: `q${i}${o}`, isCorrect: o === 'a' })),
  }));
  it('bir o\'quvchiga barqaror, barcha savollar bor', () => {
    const a = buildOrder(qs, 's1');
    expect(buildOrder(qs, 's1')).toEqual(a);
    expect([...a.questions].sort()).toEqual(qs.map((q) => q.id).sort());
    expect(buildOrder(qs, 's2').questions).not.toEqual(a.questions);
  });
  it('begona javoblar tashlanadi, foiz to\'g\'ri', () => {
    const ans = validAnswers(qs, { q0: 'q0a', q1: 'q1b', q2: 'q0a', zz: 'x' });
    expect(ans).toEqual({ q0: 'q0a', q1: 'q1b' });
    expect(percentage(qs, ans)).toBe(13);
  });
});

describe('yakuniy natija', () => {
  it('MIXED vaznli o\'rtacha', () => {
    expect(finalPercent('MIXED', 80, 60, 50)).toBe(70);
    expect(finalPercent('MIXED', 80, 60, 70)).toBe(74);
    expect(finalPercent('MIXED', null, null, 50)).toBeNull();
    expect(finalPercent('TEST', 80, 60, 50)).toBe(80);
  });
  it('mezon ballari maksdan oshmaydi', () => {
    expect(projectPercent([{ id: 'a', maxPoints: 60 }, { id: 'b', maxPoints: 40 }], { a: 70, b: 20 })).toBe(80);
  });
  it('tasdiqlanmagan AI bahosi hisobga olinmaydi', () => {
    const exam = { kind: 'MIXED' as const, testWeight: 50, offlineScale: null };
    const attempt = { finished: true, score: 80, points: null };
    expect(studentResult(exam, attempt, { approvedAt: null, score: 100 })).toMatchObject({ projectPercent: null, finalPercent: 40 });
    expect(studentResult(exam, attempt, { approvedAt: new Date(), score: 100 })).toMatchObject({ projectPercent: 100, finalPercent: 90 });
    expect(studentResult({ kind: 'PROJECT', testWeight: 50, offlineScale: null }, undefined, { approvedAt: null, score: 90 }).absent).toBe(true);
  });
  it('OFFLINE ball → foiz', () => {
    expect(studentResult({ kind: 'OFFLINE', testWeight: 100, offlineScale: 5 }, { finished: false, score: null, points: 4 }, undefined).finalPercent).toBe(80);
  });
});

describe('imtihon coini', () => {
  const rules = [
    { id: 'a', minPercent: 60, amount: 5 },
    { id: 'b', minPercent: 90, amount: 20 },
    { id: 'c', minPercent: null, amount: 100 },
  ];
  it('eng yuqori mos chegara', () => {
    expect(pickExamCoinRule(rules, 95)?.id).toBe('b');
    expect(pickExamCoinRule(rules, 70)?.id).toBe('a');
    expect(pickExamCoinRule(rules, 50)).toBeNull();
  });
  it('faqat bir marta beriladi', () => {
    expect(coinToAward(false, 95, rules)?.id).toBe('b');
    expect(coinToAward(true, 95, rules)).toBeNull();
    expect(coinToAward(false, null, rules)).toBeNull();
  });
});
