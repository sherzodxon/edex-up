import { describe, expect, it } from 'vitest';
import { splitLinks } from './links';

describe('splitLinks', () => {
  it('havolani ajratadi, tinish belgisi matnda qoladi', () => {
    expect(splitLinks("Ro'yxat: https://edex.uz/a?b=1. Kutamiz!")).toEqual([
      { text: "Ro'yxat: " },
      { text: 'https://edex.uz/a?b=1', href: 'https://edex.uz/a?b=1' },
      { text: '. Kutamiz!' },
    ]);
  });
  it('faqat http(s)', () => {
    expect(splitLinks('javascript:alert(1)\nsalom')).toEqual([{ text: 'javascript:alert(1)\nsalom' }]);
    expect(splitLinks('')).toEqual([]);
  });
});
