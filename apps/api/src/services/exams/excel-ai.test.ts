import ExcelJS from 'exceljs';
import type Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import { parseReview, REVIEW_TOOL } from './ai';
import { costMicroUsd } from './ai-config';
import { previewWorkbook } from './excel';

async function workbook(rows: string[][]) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Savollar');
  ws.addRow(['Savol', "To'g'ri", 'B', 'C', 'D']);
  rows.forEach((r) => ws.addRow(r));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

describe('Excel preview', () => {
  it('har qator alohida tekshiriladi', async () => {
    const rows = await previewWorkbook(
      await workbook([
        ['2+2?', '4', '3', '5', '6'],
        ['Bo\'sh variant', '1', '', '3', '4'],
        ['Takror', '1', '1', '2', '3'],
        ['$x^2$ hosilasi', '$2x$', '$x$', '$2$', '$x^3$'],
      ]),
    );
    expect(rows.map((r) => [r.row, r.ok])).toEqual([
      [2, true],
      [3, false],
      [4, false],
      [5, true],
    ]);
    const first = rows[0];
    expect(first.ok && first.question.options.filter((o) => o.isCorrect)).toHaveLength(1);
  });
  it('bo\'sh fayl xato', async () => {
    await expect(previewWorkbook(await workbook([]))).rejects.toThrow();
    await expect(previewWorkbook(Buffer.from('xx'))).rejects.toThrow();
  });
});

describe('AI javobini tekshirish (Zod)', () => {
  const criteria = [
    { id: 'c1', name: 'Dizayn', description: null, maxPoints: 60 },
    { id: 'c2', name: 'Kod', description: null, maxPoints: 40 },
  ];
  const block = (input: unknown) => [{ type: 'tool_use', id: 't', name: REVIEW_TOOL, input } as unknown as Anthropic.ContentBlock];
  const good = {
    criteria: [
      { criterionId: 'c2', score: 30, comment: 'Yaxshi' },
      { criterionId: 'c1', score: 50, comment: 'Mos' },
    ],
    mockupMatch: 'Deyarli mos',
    summary: 'Yaxshi ish',
    strengths: ['a'],
    weaknesses: ['b'],
  };
  it('to\'g\'ri javob mezonlar tartibida qaytadi', () => {
    expect(parseReview(block(good), 'end_turn', criteria)?.criteria.map((c) => c.criterionId)).toEqual(['c1', 'c2']);
  });
  it('noto\'g\'ri javoblar rad etiladi', () => {
    expect(parseReview(block({ ...good, criteria: [{ criterionId: 'c1', score: 70, comment: '' }, good.criteria[0]] }), 'end_turn', criteria)).toBeNull();
    expect(parseReview(block({ ...good, criteria: [good.criteria[1]] }), 'end_turn', criteria)).toBeNull();
    expect(parseReview(block({ ...good, criteria: [good.criteria[1], good.criteria[1]] }), 'end_turn', criteria)).toBeNull();
    expect(parseReview(block({ summary: 'x' }), 'end_turn', criteria)).toBeNull();
    expect(parseReview(block(good), 'max_tokens', criteria)).toBeNull();
    expect(parseReview([{ type: 'text', text: 'hi' } as unknown as Anthropic.ContentBlock], 'end_turn', criteria)).toBeNull();
  });
  it('narx: batch yarmi', () => {
    const direct = costMicroUsd('claude-sonnet-5-5', 30_000, 2_000, false);
    expect(direct).toBe(80_000);
    expect(costMicroUsd('claude-sonnet-5-5', 30_000, 2_000, true)).toBe(40_000);
  });
});
