import { describe, expect, it } from 'vitest';
import { dayTotals } from './cash';

describe('dayTotals', () => {
  it('kirim, chiqim va sanash farqini ajratadi', () => {
    expect(
      dayTotals(100_000, [
        { kind: 'PAYMENT', amount: 500_000 },
        { kind: 'IN', amount: 50_000 },
        { kind: 'EXPENSE', amount: -120_000 },
        { kind: 'OUT', amount: -400_000 },
        { kind: 'COUNT', amount: -10_000 },
      ]),
    ).toEqual({ income: 550_000, outcome: 520_000, difference: -10_000, closing: 120_000 });
  });
  it("harakatsiz kun — kun boshidagidek", () => {
    expect(dayTotals(70_000, [])).toEqual({ income: 0, outcome: 0, difference: 0, closing: 70_000 });
  });
});
