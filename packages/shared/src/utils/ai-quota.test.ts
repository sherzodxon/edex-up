import { describe, expect, it } from 'vitest';
import { aiLimitOf, aiWeek } from './ai-quota';

describe('AI haftalik limiti', () => {
  it('hafta Tashkent dushanbasidan boshlanadi', () => {
    // 2026-12-27 yakshanba 23:59 Tashkent — hali eski hafta
    expect(aiWeek(new Date('2026-12-27T18:59:00Z')).from.toISOString()).toBe('2026-12-20T19:00:00.000Z');
    // bir daqiqadan keyin dushanba — yangi hafta
    const w = aiWeek(new Date('2026-12-27T19:00:00Z'));
    expect(w.from.toISOString()).toBe('2026-12-27T19:00:00.000Z');
    expect(w.to.toISOString()).toBe('2027-01-03T19:00:00.000Z');
  });

  it("istisno standartdan ustun, 0 — o'chirilgan, null — cheksiz", () => {
    const d = { teacher: 40, student: null };
    expect(aiLimitOf('TEACHER', null, d)).toBe(40);
    expect(aiLimitOf('TEACHER', 0, d)).toBe(0);
    expect(aiLimitOf('STUDENT', null, d)).toBeNull();
    expect(aiLimitOf('ADMIN', 5, d)).toBeNull();
  });
});
