import { describe, expect, it } from 'vitest';
import { plainText } from './content';
import { termQuestions } from './generate';
import { readQuestion } from './questions';

const terms = (n: number, p = 't') => Array.from({ length: n }, (_, i) => ({ term: `${p}${i}`, definition: `${p} ta'rif ${i}` }));

describe('termQuestions', () => {
  it("har savol readQuestion'dan o'tadi, bitta to'g'ri javob — mos ta'rif", () => {
    const pool = terms(6);
    const qs = termQuestions([{ title: 'A', terms: pool.slice(0, 2) }], pool, 50);
    expect(qs).toHaveLength(4); // 2 termin × 2 tur
    for (const q of qs) {
      const r = readQuestion(q.content, q.options);
      expect('question' in r).toBe(true);
      expect(q.topic).toBe('A');
    }
    const first = qs[0];
    expect(plainText(first.content)).toContain('t0');
    expect(plainText(first.options.find((o) => o.isCorrect)!.content)).toBe("t ta'rif 0");
  });

  it("chalg'ituvchi yetmasa savol tuzilmaydi; ta'rifsiz termin o'tkaziladi; max kesadi", () => {
    const few = terms(3);
    expect(termQuestions([{ title: 'A', terms: few }], few, 50)).toHaveLength(0);
    const pool = [...terms(5), { term: 'bo\'sh', definition: '' }];
    expect(termQuestions([{ title: 'A', terms: pool }], pool, 3)).toHaveLength(3);
    expect(termQuestions([{ title: 'A', terms: pool }], pool, 100)).toHaveLength(10);
  });
});
