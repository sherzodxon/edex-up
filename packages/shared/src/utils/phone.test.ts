import { describe, expect, it } from 'vitest';
import { formatPhone, normalizePhone } from './phone';

describe('normalizePhone', () => {
  it.each([
    ['+998901234567', '+998901234567'],
    ['+998 90 123 45 67', '+998901234567'],
    ['998901234567', '+998901234567'],
    ['90 123-45-67', '+998901234567'],
    ['(90) 1234567', '+998901234567'],
    [' 901234567 ', '+998901234567'],
  ])('%s → %s', (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });

  it.each(['', '12345', '+7 901 234 56 78', '99890123456', '9989012345678', 'admin', '90123456a'])(
    "noto'g'ri: %s",
    (input) => {
      expect(normalizePhone(input)).toBeNull();
    },
  );
});

describe('formatPhone', () => {
  it('formatlaydi', () => {
    expect(formatPhone('+998901234567')).toBe('+998 90 123 45 67');
  });
});
