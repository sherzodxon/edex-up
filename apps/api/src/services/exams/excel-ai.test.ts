import ExcelJS from 'exceljs';
import type { AiResponse } from '../openai';
import { describe, expect, it } from 'vitest';
import { parseReview } from './ai';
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
  const reply = (input: unknown, status = 'completed') =>
    ({ status, output: [{ type: 'message', content: [{ type: 'output_text', text: typeof input === 'string' ? input : JSON.stringify(input) }] }] }) as unknown as AiResponse;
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
    expect(parseReview(reply(good), criteria)?.criteria.map((c) => c.criterionId)).toEqual(['c1', 'c2']);
  });
  it('noto\'g\'ri javoblar rad etiladi', () => {
    expect(parseReview(reply({ ...good, criteria: [{ criterionId: 'c1', score: 70, comment: '' }, good.criteria[0]] }), criteria)).toBeNull();
    expect(parseReview(reply({ ...good, criteria: [good.criteria[1]] }), criteria)).toBeNull();
    expect(parseReview(reply({ ...good, criteria: [good.criteria[1], good.criteria[1]] }), criteria)).toBeNull();
    expect(parseReview(reply({ summary: 'x' }), criteria)).toBeNull();
    expect(parseReview(reply(good, 'incomplete'), criteria)).toBeNull();
    expect(parseReview(reply('hi'), criteria)).toBeNull();
  });
  it('narx: batch yarmi', () => {
    const direct = costMicroUsd('gpt-6.2-sol', 30_000, 2_000, false);
    expect(direct).toBe(80_000);
    expect(costMicroUsd('gpt-6.2-sol', 30_000, 2_000, true)).toBe(40_000);
  });
});
