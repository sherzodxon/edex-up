import { describe, expect, it } from 'vitest';
import { uz } from '@edex/shared';
import { readImportRow } from './group-import';

const cells = (...v: unknown[]) => Array.from({ length: 9 }, (_, i) => ({ value: (v[i] ?? null) as never }));
const e = uz.groupImport.errors;

describe('readImportRow', () => {
  it("to'liq qator: turli yozilgan raqam, sana va summalar", () => {
    const r = readImportRow(2, cells(' Ali ', 'Valiyev', 901234567, '93 123-45-67', '15.9.2026', '10%', "300 000 so'm", null, '1,200'))!;
    expect(r.error).toBeNull();
    expect(r.data).toMatchObject({ firstName: 'Ali', phone: '+998901234567', parentPhone: '+998931234567', joinedAt: '2026-09-15', discountPercent: 10, debt: 300_000, prepaid: 0, coins: 1200 });
  });
  it('faqat ism va telefon yetarli; Excel sanasi va foiz katagi', () => {
    expect(readImportRow(2, cells('Ali', null, '+998901234567'))!.data).toMatchObject({ lastName: '', joinedAt: null, discountPercent: 0, debt: 0 });
    const c = cells('Ali', null, '901234567', null, new Date('2026-09-15T00:00:00Z'));
    c[5] = { value: 0.15 as never, numFmt: '0%' } as never;
    expect(readImportRow(2, c)!.data).toMatchObject({ joinedAt: '2026-09-15', discountPercent: 15 });
  });
  it('xatolar ustuni bilan aytiladi', () => {
    const err = (...v: unknown[]) => readImportRow(2, cells(...v))!.error;
    expect(err('Ali', '', '12')).toContain('Telefon');
    expect(err('', 'Valiyev', '901234567')).toContain('Ism');
    expect(err('Ali', '', '901234567', '', '31.02.2026')).toBe(e.date);
    expect(err('Ali', '', '901234567', '', '', '', 1000.5)).toBe(e.number(uz.groupImport.headers[6]));
    expect(err('Ali', '', '901234567', '', '', '', '-5000')).toBe(e.number(uz.groupImport.headers[6]));
    expect(err('Ali', '', '901234567', '', '', 120)).toContain('Chegirma');
    expect(err('Ali', '', '901234567', '', '', '', 1000, 2000)).toContain(e.both);
    expect(err('Ali', '', '901234567', '', '2099-01-01')).toContain(e.futureJoin);
  });
  it("bo'sh qator tashlab ketiladi", () => expect(readImportRow(9, cells())).toBeNull());
});
