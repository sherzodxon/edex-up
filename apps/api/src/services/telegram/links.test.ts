import { describe, expect, it } from 'vitest';

process.env.DATABASE_URL ??= 'postgresql://test:test@127.0.0.1:1/test';
process.env.JWT_ACCESS_SECRET ??= 'test-access';
process.env.JWT_REFRESH_SECRET ??= 'test-refresh';
const { generateCode, looksLikeCode, normalizeCode } = await import('./links');

describe('ota-ona kodi', () => {
  it("10 belgi, chalkash harflarsiz (0 O 1 I L yo'q)", () => {
    for (let i = 0; i < 200; i++) {
      const c = generateCode();
      expect(c).toMatch(/^[A-HJKMNP-Z2-9]{10}$/);
      expect(looksLikeCode(c)).toBe(true);
    }
  });

  it("bo'shliq, chiziqcha va kichik harf bilan yozilsa ham taniladi", () => {
    expect(normalizeCode('abcd-efgh jk')).toBe('ABCDEFGHJK');
    expect(looksLikeCode('abcd-efgh jk')).toBe(true);
  });

  it('oddiy matn va telefon kod hisoblanmaydi', () => {
    expect(looksLikeCode('salom')).toBe(false);
    expect(looksLikeCode('+998901234567')).toBe(false);
    expect(looksLikeCode('ABCDEFGHJ0')).toBe(false);
  });
});
