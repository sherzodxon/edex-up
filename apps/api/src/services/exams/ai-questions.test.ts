import { describe, expect, it } from 'vitest';
import { plainText } from '@edex/shared/exam';
import type { AiResponse } from '../openai';
import { buildQuestionParams, dropRepeats, groupParts, parseQuestions, splitQuestions, type AiTopic } from './ai-questions';

const topic = (title: string, content = 'matn'): AiTopic => ({ title, content, terms: [] });
const reply = (questions: unknown): AiResponse =>
  ({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ questions }) }] }] }) as unknown as AiResponse;
const q = (over = {}) => ({ topic: 't1', question: 'Natija?\nconsole.log([[1],[2]])', correct: '$a', wrong1: '$b', wrong2: 'c', wrong3: 'd', ...over });

describe('AI savollar', () => {
  it("teng taqsimlanadi; bo'sh mavzu o'tkaziladi; joy yetmasa boshidagilar", () => {
    expect(splitQuestions([topic('a'), topic('b', ' '), topic('c'), topic('d')], 8).map((p) => [p.topic.title, p.count])).toEqual([['a', 3], ['c', 3], ['d', 2]]);
    expect(splitQuestions([topic('a'), topic('b')], 1).map((p) => p.topic.title)).toEqual(['a']);
    expect(splitQuestions([topic('b', '')], 5)).toEqual([]);
  });
  it("so'rovda ≤10 savol, katta mavzu ham bo'linadi", () => {
    const sizes = (ns: number[]) => groupParts(ns.map((count) => ({ topic: topic('x'), count }))).map((c) => c.map((p) => p.count));
    expect(sizes([4, 4, 4, 30])).toEqual([[4, 4], [4], [10], [10], [10]]);
    expect(sizes([15, 15])).toEqual([[8], [7], [8], [7]]);
    expect(sizes([])).toEqual([]);
    const [first] = groupParts([{ topic: topic('Massiv'), count: 30 }]);
    expect(buildQuestionParams({ model: 'm', course: 'JS', parts: first, existing: [] }).input).toContain('1-qismidan (3 tadan)');
  });
  it("o'tilmagan qism alohida belgilanadi, javob saqlanmaydi", () => {
    const p = buildQuestionParams({ model: 'm', course: 'JS', parts: [{ topic: { ...topic('Massiv'), leftover: 'reduce' }, count: 2 }], existing: ['eski'] });
    expect(p.input).toContain('<not_taught>reduce</not_taught>');
    expect(p.input).toContain('eski');
    expect(p.store).toBe(false);
  });
  it("koddagi $ va [[ formula bo'lmaydi; bitta to'g'ri javob", () => {
    const [r] = parseQuestions(reply([q()]), [{ topic: topic('Massiv'), count: 1 }])!;
    expect(r.topic).toBe('Massiv');
    expect(r.content.blocks).toHaveLength(2);
    expect([r.content, ...r.options.map((o) => o.content)].every((c) => c.blocks.flat().every((s) => s.type === 'text'))).toBe(true);
    expect(r.options.filter((o) => o.isCorrect).map((o) => plainText(o.content))).toEqual(['\\$a']);
  });
  it("bir xil variantli, ortiqcha va begona mavzuli savol tashlanadi; buzuq javob — null", () => {
    const parts = [{ topic: topic('Massiv'), count: 1 }];
    expect(parseQuestions(reply([q({ wrong1: '$a' }), q({ topic: 't9' }), q(), q({ question: 'Boshqa' })]), parts)).toHaveLength(1);
    expect(parseQuestions(reply('x'), parts)).toBeNull();
  });
  it('takror savol olib tashlanadi', () => {
    const qs = parseQuestions(reply([q(), q({ question: 'Yangi' }), q({ question: 'yangi?' })]), [{ topic: topic('M'), count: 5 }])!;
    expect(dropRepeats(qs, [qs[0].content])).toHaveLength(1);
  });
});
