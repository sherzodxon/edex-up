import { describe, expect, it } from 'vitest';
import { parseVocab, vocabQuestions } from './vocab';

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
