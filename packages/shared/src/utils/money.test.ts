import { describe, expect, it } from 'vitest';
import { addMonths, applyDiscount, monthOf, monthRange, teacherShare } from './money';

describe('pul', () => {
  it('chegirma yaxlitlanadi', () => {
    expect(applyDiscount(800_000, 0)).toBe(800_000);
    expect(applyDiscount(800_000, 15)).toBe(680_000);
    expect(applyDiscount(333_333, 10)).toBe(300_000);
  });
  it('ustoz ulushi pastga yaxlitlanadi', () => {
    expect(teacherShare(800_000, 40)).toBe(320_000);
    expect(teacherShare(333_333, 33)).toBe(109_999);
  });
});

describe('oy (Tashkent)', () => {
  it('oy chegaralari UTC+5 bo‘yicha', () => {
    const { start, end } = monthRange('2026-12');
    expect(start.toISOString()).toBe('2026-11-30T19:00:00.000Z');
    expect(end.toISOString()).toBe('2026-12-31T19:00:00.000Z');
  });
  it("1-dekabr soat 02:00 Tashkent — dekabr, UTC'da hali noyabr", () => {
    expect(monthOf('2026-11-30T21:00:00Z')).toBe('2026-12');
    expect(monthOf('2026-11-30T18:59:59Z')).toBe('2026-11');
  });
  it("yil o'tishi", () => {
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(addMonths('2026-12', 1)).toBe('2027-01');
  });
});
