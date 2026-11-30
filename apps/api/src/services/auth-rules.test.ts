import { describe, expect, it } from 'vitest';
import {
  afterFailedLogin,
  isLocked,
  LOCK_MS,
  looksLikePhone,
  MAX_FAILED_LOGINS,
  sessionsToRevoke,
  STUDENT_SESSION_LIMIT,
} from './auth-rules';

const now = new Date('2026-11-28T10:00:00Z');

describe('login bloklash', () => {
  it("4 ta xatoda blok yo'q, 5-xatoda 15 daqiqa blok", () => {
    let state = { failedLoginCount: 0, lockedUntil: null as Date | null };
    for (let i = 1; i < MAX_FAILED_LOGINS; i++) {
      state = afterFailedLogin(state.failedLoginCount, now);
      expect(state).toEqual({ failedLoginCount: i, lockedUntil: null });
    }
    state = afterFailedLogin(state.failedLoginCount, now);
    expect(state.failedLoginCount).toBe(0);
    expect(state.lockedUntil?.getTime()).toBe(now.getTime() + LOCK_MS);
    expect(isLocked(state.lockedUntil, now)).toBe(true);
    expect(isLocked(state.lockedUntil, new Date(now.getTime() + LOCK_MS + 1))).toBe(false);
  });

  it("lockedUntil bo'sh bo'lsa bloklanmagan", () => {
    expect(isLocked(null, now)).toBe(false);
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
