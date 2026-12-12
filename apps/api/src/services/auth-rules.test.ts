import { describe, expect, it } from 'vitest';
import { FailCounter, LOGIN_WINDOW_MS, looksLikePhone, sessionsToRevoke, STUDENT_SESSION_LIMIT } from './auth-rules';

const now = new Date('2026-11-28T10:00:00Z');

describe('login urinishlari cheklovi', () => {
  const t = now.getTime();

  it("limitgacha bloklanmaydi, limitda oyna tugaguncha bloklanadi", () => {
    const c = new FailCounter(3);
    c.fail('ali', t);
    c.fail('ali', t + 60_000);
    expect(c.blockedMinutes('ali', t + 60_000)).toBe(0);
    c.fail('ali', t + 120_000);
    // eng eski xato (t) oynadan chiqquncha: 15 daqiqa − 2 daqiqa = 13
    expect(c.blockedMinutes('ali', t + 120_000)).toBe(13);
    expect(c.blockedMinutes('ali', t + LOGIN_WINDOW_MS + 1)).toBe(0);
  });

  it('kalitlar alohida: boshqa login yoki IP ta\'sirlanmaydi', () => {
    const c = new FailCounter(2);
    c.fail('ali', t);
    c.fail('ali', t);
    expect(c.blockedMinutes('ali', t)).toBeGreaterThan(0);
    expect(c.blockedMinutes('vali', t)).toBe(0);
  });

  it('muvaffaqiyatli kirish hisoblagichni tozalaydi', () => {
    const c = new FailCounter(2);
    c.fail('ali', t);
    c.clear('ali');
    c.fail('ali', t);
    expect(c.blockedMinutes('ali', t)).toBe(0);
  });
});

describe("o'quvchi sessiya limiti", () => {
  const s = (id: string, min: number) => ({ id, createdAt: new Date(now.getTime() + min * 60_000) });

  it('0 yoki 1 ta faol sessiyada hech narsa bekor qilinmaydi', () => {
    expect(sessionsToRevoke([], STUDENT_SESSION_LIMIT)).toEqual([]);
    expect(sessionsToRevoke([s('a', 0)], STUDENT_SESSION_LIMIT)).toEqual([]);
  });

  it('3-kirishda eng eski sessiya bekor qilinadi', () => {
    expect(sessionsToRevoke([s('new', 5), s('old', 1)], STUDENT_SESSION_LIMIT)).toEqual(['old']);
  });

  it("limitdan ortiq bo'lsa, keraklicha eskilari bekor qilinadi", () => {
    expect(sessionsToRevoke([s('c', 3), s('a', 1), s('b', 2)], STUDENT_SESSION_LIMIT)).toEqual(['a', 'b']);
  });
});

describe('looksLikePhone', () => {
  it.each(['+998901234567', '90 123 45 67', '998901234567'])('%s — telefon', (v) => {
    expect(looksLikePhone(v)).toBe(true);
  });
  it.each(['admin', 'ustoz1', '12345', 'a901234567'])('%s — username', (v) => {
    expect(looksLikePhone(v)).toBe(false);
  });
});
