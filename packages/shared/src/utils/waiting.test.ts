import { describe, expect, it } from 'vitest';
import { pollUntil } from './waiting';

describe('pollUntil', () => {
  const now = '2026-12-27T17:00:00.000Z';
  it('uzoq bo\'lsa daqiqada bir, yaqin bo\'lsa aynan ochilganda', () => {
    expect(pollUntil('2026-12-27T19:00:00.000Z', now)).toBe(60_000);
    expect(pollUntil('2026-12-27T17:00:20.000Z', now)).toBe(20_500);
  });
  it("vaqti o'tgan bo'lsa tez-tez, vaqt yo'q bo'lsa so'ramaydi", () => {
    expect(pollUntil('2026-12-27T16:59:00.000Z', now)).toBe(3_000);
    expect(pollUntil(null, now)).toBe(false);
  });
});
