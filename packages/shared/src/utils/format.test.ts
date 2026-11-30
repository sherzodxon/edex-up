import { describe, expect, it } from 'vitest';
import { formatSum, isoToTashkentLocal, tashkentLocalToIso } from './format';

describe('Tashkent vaqti', () => {
  it('datetime-local → ISO → datetime-local', () => {
    const iso = tashkentLocalToIso('2026-12-01T18:30');
    expect(new Date(iso).toISOString()).toBe('2026-12-01T13:30:00.000Z');
    expect(isoToTashkentLocal(iso)).toBe('2026-12-01T18:30');
  });

  it("yarim tundan keyin UTC kuni oldingi kun bo'ladi", () => {
    expect(new Date(tashkentLocalToIso('2026-12-01T02:00')).toISOString()).toBe('2026-11-30T21:00:00.000Z');
  });
});

describe('formatSum', () => {
  it('minglikni ajratadi', () => {
    expect(formatSum(1250000)).toBe("1 250 000 so'm");
  });
});
