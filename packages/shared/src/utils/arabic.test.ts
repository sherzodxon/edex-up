import { describe, expect, it } from 'vitest';
import { arabicParts, bidi, stripBidi, textDir } from './arabic';

describe('textDir', () => {
  it('arabcha gap — rtl, lotin va raqam aralashsa ham', () => {
    expect(textDir('هذا كتابٌ جديد.')).toBe('rtl');
    expect(textDir('1. أين Ali الآن؟')).toBe('rtl');
  });
  it("o'zbekcha gap ichida arabcha so'z — ltr", () => {
    expect(textDir('«السلام عليكم ورحمة الله» tarjimasi qaysi?')).toBe('ltr');
    expect(textDir('«kitob» — كتاب')).toBe('ltr');
    expect(textDir("«كتاب» — kitob, ko'pligi كتب")).toBe('ltr');
    expect(textDir('kitob')).toBe('ltr');
    expect(textDir('книга')).toBe('ltr');
    expect(textDir('12:30')).toBe('ltr');
  });
});

it('bidi: faqat arabchali qatorlarga belgi, stripBidi qaytaradi', () => {
  const src = 'salom\nكتاب\n«كتاب» — kitob';
  expect(bidi('salom')).toBe('salom');
  expect(bidi(src)).toBe('salom\n\u200fكتاب\n\u200e«كتاب» — kitob');
  expect(stripBidi(bidi(src))).toBe(src);
});

it("arabicParts: arabcha bo'lak harakatlari va bo'shlig'i bilan butun", () => {
  expect(arabicParts('1. «هٰذَا كِتَابٌ» tarjimasi?')).toEqual(['1. «', 'هٰذَا كِتَابٌ', '» tarjimasi?']);
});
