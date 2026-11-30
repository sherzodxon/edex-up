import { describe, expect, it } from 'vitest';
import { scoreTest } from './test-scoring';

const qs = [
  { id: 'a', correctIndex: 0 },
  { id: 'b', correctIndex: 2 },
  { id: 'c', correctIndex: 1 },
];

describe('scoreTest', () => {
  it("hammasi to'g'ri", () => {
    expect(scoreTest(qs, { a: 0, b: 2, c: 1 })).toMatchObject({ score: 3, total: 3 });
  });
  it("javobsiz savol noto'g'ri", () => {
    const r = scoreTest(qs, { a: 0 });
    expect(r.score).toBe(1);
    expect(r.results[1]).toEqual({ questionId: 'b', chosen: -1, correctIndex: 2 });
  });
  it('begona savol id hisobga olinmaydi', () => {
    expect(scoreTest(qs, { x: 0, a: 1 }).score).toBe(0);
  });
});
