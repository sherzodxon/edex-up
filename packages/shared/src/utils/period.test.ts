import { describe, expect, it } from 'vitest';
import { statsQuerySchema } from '../schemas';
import { percentChange, periodRange, presetPeriod, previousPeriod } from './period';

describe('presetPeriod', () => {
  it('2026-12-26 — shanba', () => {
    expect(presetPeriod('TODAY', '2026-12-26')).toEqual({ from: '2026-12-26', to: '2026-12-26' });
    expect(presetPeriod('WEEK', '2026-12-26')).toEqual({ from: '2026-12-21', to: '2026-12-26' });
    expect(presetPeriod('MONTH', '2026-12-26')).toEqual({ from: '2026-12-01', to: '2026-12-26' });
  });
});

describe('previousPeriod', () => {
  const prev = (from: string, to: string) => Object.values(previousPeriod({ from, to })).join(' ');
  it("kun va hafta — o'tgan haftaning shu kunlari", () => {
    expect(prev('2026-12-26', '2026-12-26')).toBe('2026-12-19 2026-12-19');
    expect(prev('2026-12-21', '2026-12-23')).toBe('2026-12-14 2026-12-16');
  });
  it("oy boshidan — oldingi oyning shu kunigacha, yil almashsa ham", () => {
    expect(prev('2026-12-01', '2026-12-26')).toBe('2026-11-01 2026-11-26');
    expect(prev('2027-01-01', '2027-01-10')).toBe('2026-12-01 2026-12-10');
  });
  it("qisqa oy: 30-mart — butun fevral, to'liq fevral — butun yanvar", () => {
    expect(prev('2027-03-01', '2027-03-30')).toBe('2027-02-01 2027-02-28');
    expect(prev('2027-02-01', '2027-02-28')).toBe('2027-01-01 2027-01-31');
  });
  it('chorak — oldingi chorak', () => {
    expect(prev('2026-10-01', '2026-12-31')).toBe('2026-07-01 2026-09-30');
  });
  it('ixtiyoriy oraliq — oldingi shuncha kun', () => {
    expect(prev('2026-12-10', '2026-12-19')).toBe('2026-11-30 2026-12-09');
  });
});

it('periodRange — Tashkent kunlari', () => {
  const r = periodRange({ from: '2026-12-01', to: '2026-12-01' });
  expect(r.start.toISOString()).toBe('2026-11-30T19:00:00.000Z');
  expect(r.end.toISOString()).toBe('2026-12-01T19:00:00.000Z');
});

it('percentChange', () => {
  expect(percentChange(12, 10)).toBe(20);
  expect(percentChange(5, 10)).toBe(-50);
  expect(percentChange(5, 0)).toBeNull();
});

it("statsQuerySchema: teskari, juda uzun va yaroqsiz oraliq rad etiladi", () => {
  const ok = (from: string, to: string) => statsQuerySchema.safeParse({ from, to }).success;
  expect(ok('2026-12-01', '2026-12-26')).toBe(true);
  expect(ok('2026-12-26', '2026-12-01')).toBe(false);
  expect(ok('2024-01-01', '2026-12-01')).toBe(false);
  expect(ok('2026-13-45', '2026-12-01')).toBe(false);
  expect(statsQuerySchema.parse({}).period.from).toMatch(/-01$/);
});
