import { describe, expect, it } from 'vitest';
import { parseVocab, reviewVocab, vocabDue, vocabKey, vocabQuestions } from './vocab';

describe('parseVocab', () => {
  it('ajratgichlar, raqamlash, misol va defisli so\'z', () => {
    const { items, bad } = parseVocab("1. book - kitob\nwell-known — mashhur — A well-known man\napple\tolma\t\nbig = katta\nrun; yugurmoq\n\n");
    expect(items).toEqual([
      { word: 'book', translation: 'kitob' },
      { word: 'well-known', translation: 'mashhur', example: 'A well-known man' },
      { word: 'apple', translation: 'olma' },
      { word: 'big', translation: 'katta' },
      { word: 'run', translation: 'yugurmoq' },
    ]);
    expect(bad).toEqual([]);
  });
  it("tushunarsiz qator raqami qaytadi, takror so'z bitta", () => {
    const { items, bad } = parseVocab('book - kitob\nfaqat matn\nBook - daftar\n- kitob');
    expect(items).toHaveLength(1);
    expect(bad).toEqual([2, 4]);
  });
});

describe('arabcha', () => {
  it("arabcha raqam va nuqtali vergul, ko'rinmas belgilar, teskari yozilgan qator", () => {
    const { items, bad } = parseVocab('١. كِتَابٌ - kitob - هذا كتابٌ\n\u200fقلم\u200f؛ qalam\nuy - بيت\nكـتـاب - daftar\nكتاب - boshqa');
    expect(items).toEqual([
      { word: 'كِتَابٌ', translation: 'kitob', example: 'هذا كتابٌ' },
      { word: 'قلم', translation: 'qalam' },
      { word: 'بيت', translation: 'uy' },
      { word: 'كـتـاب', translation: 'daftar' },
    ]);
    expect(bad).toEqual([]);
  });
  it("harakati boshqa so'z — alohida, harakat tartibi farq qilmaydi", () => {
    expect(vocabKey('عِلْم')).not.toBe(vocabKey('عَلَم'));
    expect(vocabKey('\u0631\u0651\u0650')).toBe(vocabKey('\u0631\u0650\u0651'));
  });
});

describe('vocabQuestions', () => {
  const pool = ['a', 'b', 'c', 'd', 'e'].map((x) => ({ word: `w${x}`, translation: `t${x}` }));

  it("har so'zga 2 savol, 4 xil variant, to'g'ri javob mos", () => {
    const qs = vocabQuestions(pool, pool, 50);
    expect(qs).toHaveLength(10);
    for (const q of qs) {
      expect(new Set(q.options).size).toBe(4);
      const right = q.options[q.correctIndex];
      const w = pool.find((p) => p.word === right || p.translation === right)!;
      expect(q.text).toContain(right === w.word ? w.translation : w.word);
    }
  });
  it("max kesadi — har so'zdan bittadan; bor savollar qaytarilmaydi; so'z yetmasa bo'sh", () => {
    const first = vocabQuestions(pool, pool, 5);
    expect(first).toHaveLength(5);
    const rest = vocabQuestions(pool, pool, 50, first.map((q) => q.text));
    expect(rest).toHaveLength(5);
    expect(new Set([...first, ...rest].map((q) => q.text)).size).toBe(10);
    expect(vocabQuestions(pool.slice(0, 3), pool.slice(0, 3), 50)).toEqual([]);
  });
  it("ma'nodosh so'z noto'g'ri variant bo'lib tushmaydi", () => {
    const syn = [...pool, { word: 'big', translation: 'katta' }, { word: 'large', translation: 'Katta' }];
    for (let i = 0; i < 30; i++)
      for (const q of vocabQuestions(syn, syn, 50))
        if (q.text.includes('atta')) expect(q.options.filter((o) => o === 'big' || o === 'large')).toHaveLength(1);
  });
});

describe('reviewVocab', () => {
  const at = (s: string) => new Date(`${s}+05:00`);

  it("bilsa — ertaga, Tashkent kuni boshidan; 3 xil kunda bilsa 3-bosqich", () => {
    const a = reviewVocab(null, true, at('2026-12-24T23:30:00'));
    expect(a).toEqual({ box: 1, dueAt: at('2026-12-25T00:00:00') });
    const b = reviewVocab(a, true, at('2026-12-25T00:10:00'));
    expect(b).toEqual({ box: 2, dueAt: at('2026-12-28T00:00:00') });
    expect(reviewVocab(b, true, at('2026-12-28T09:00:00')).box).toBe(3);
  });
  it("bir kunda qayta-qayta bosish bosqichni oshirmaydi; bilmasa — boshidan va darhol", () => {
    const now = at('2026-12-24T10:00:00');
    const a = reviewVocab(null, true, now);
    expect(reviewVocab(a, true, now)).toEqual(a);
    const z = reviewVocab({ box: 5, dueAt: at('2027-01-20T00:00:00') }, false, now);
    expect(z).toEqual({ box: 0, dueAt: now });
    expect(vocabDue(z, now)).toBe(true);
    expect(reviewVocab({ box: 5, dueAt: now }, true, now).box).toBe(5);
  });
});
