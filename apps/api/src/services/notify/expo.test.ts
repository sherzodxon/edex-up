import { describe, expect, it } from 'vitest';
import { chunk, invalidTokens, isExpoToken } from './expo';

describe('Expo push', () => {
  it("100 tadan bo'ladi", () => {
    expect(chunk(Array.from({ length: 250 }, (_, i) => i)).map((c) => c.length)).toEqual([100, 100, 50]);
  });
  it('yaroqsiz tokenlarni ajratadi', () => {
    const msgs = ['a', 'b', 'c'].map((to) => ({ to, title: '', body: '' }));
    const tickets = [
      { status: 'ok' as const },
      { status: 'error' as const, details: { error: 'DeviceNotRegistered' } },
      { status: 'error' as const, details: { error: 'MessageRateExceeded' } },
    ];
    expect(invalidTokens(msgs, tickets)).toEqual(['b']);
  });
  it('token formati', () => {
    expect(isExpoToken('ExponentPushToken[abc123]')).toBe(true);
    expect(isExpoToken('ExpoPushToken[abc]')).toBe(true);
    expect(isExpoToken('fcm-raw-token')).toBe(false);
  });
});
