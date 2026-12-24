import { describe, expect, it } from 'vitest';
import type { AiResponse } from '../openai';
import { buildEnrichParams, mergeTerms, parseEnriched } from './enrich';

const reply = (x: unknown, status = 'completed'): AiResponse =>
  ({ status, output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(x) }] }] }) as unknown as AiResponse;

describe('konspektni boyitish', () => {
  it("ustoz termini va izohi saqlanadi, bo'sh izoh to'ladi, yangisi qo'shiladi", () => {
    const own = [{ term: 'IDE', definition: 'mening izohim' }, { term: 'Sikl', definition: '' }, { term: "O'zim", definition: '' }];
    const ai = [{ term: 'ide', definition: 'boshqa' }, { term: 'sikl', definition: 'takrorlash' }, { term: 'Range', definition: 'oraliq' }, { term: 'range', definition: 'takror' }];
    expect(mergeTerms(own, ai)).toEqual([
      { term: 'IDE', definition: 'mening izohim' },
      { term: 'Sikl', definition: 'takrorlash' },
      { term: "O'zim", definition: '' },
      { term: 'Range', definition: 'oraliq' },
    ]);
  });
  it("bo'sh yoki kesilgan javob — null", () => {
    expect(parseEnriched(reply({ content: ' ', terms: [] }), [])).toBeNull();
    expect(parseEnriched(reply({ content: 'x', terms: [] }, 'incomplete'), [])).toBeNull();
    expect(parseEnriched(reply({ content: '## A', terms: [] }), [])).toEqual({ content: '## A', terms: [] });
  });
  it("ustoz matni to'liq ketadi, javob saqlanmaydi", () => {
    const content = 'a'.repeat(14_000);
    const p = buildEnrichParams('m', { targetId: 'x', course: 'JS', otherTitles: ['Massiv'], title: 'Sikl', content, terms: [] });
    expect(p.input).toContain(content);
    expect(p.input).toContain('<other_lessons>\nMassiv');
    expect(p.store).toBe(false);
  });
});
