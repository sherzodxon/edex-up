import { describe, expect, it } from 'vitest';
import { buildPlanTemplate, readPlanWorkbook } from './excel';

describe('reja Excel', () => {
  it('shablon qayta o\'qiladi: oy, mavzu, konspekt, terminlar', async () => {
    const rows = await readPlanWorkbook(await buildPlanTemplate());
    expect(rows.map((r) => [r.month, r.title])).toEqual([
      [1, "Python'ga kirish"],
      [1, "O'zgaruvchilar"],
      [2, 'Sikllar'],
    ]);
    expect(rows[0].content).toContain('**Python**');
    expect(rows[0].terms).toEqual([
      { term: 'Interpreter', definition: 'kodni qatorma-qator bajaradi' },
      { term: 'IDE', definition: 'dasturlash muhiti' },
    ]);
  });
  it('buzuq fayl — tushunarli xato', async () => {
    await expect(readPlanWorkbook(Buffer.from('x'))).rejects.toThrow(/xlsx/);
  });
});
