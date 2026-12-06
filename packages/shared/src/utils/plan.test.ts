import { describe, expect, it } from 'vitest';
import { parsePlanMarkdown, parseTermLine, sessionDates, weekdayOf } from './plan';

describe('parsePlanMarkdown', () => {
  it('oy, dars, konspekt va terminlar', () => {
    const md = [
      '# 1-oy: Kirish',
      '## 1-dars: Python nima',
      'Python — dasturlash tili.',
      '```python',
      '# bu izoh, sarlavha emas',
      'print(1)',
      '```',
      '### Terminlar',
      '- **O\'zgaruvchi** — qiymat saqlaydigan nom',
      '- Funksiya: qayta ishlatiladigan kod',
      '## 2-dars. O\'zgaruvchilar',
      'Matn',
      '# 2-oy',
      '## Sikllar',
    ].join('\n');
    const r = parsePlanMarkdown(md);
    expect(r.map((l) => [l.month, l.title])).toEqual([
      [1, 'Python nima'],
      [1, "O'zgaruvchilar"],
      [2, 'Sikllar'],
    ]);
    expect(r[0].content).toContain('# bu izoh, sarlavha emas');
    expect(r[0].content).not.toContain('Terminlar');
    expect(r[0].terms).toEqual([
      { term: "O'zgaruvchi", definition: 'qiymat saqlaydigan nom' },
      { term: 'Funksiya', definition: 'qayta ishlatiladigan kod' },
    ]);
  });
  it('oy sarlavhasisiz — 1-oy', () => {
    expect(parsePlanMarkdown('## Mavzu A\nx')[0]).toMatchObject({ month: 1, title: 'Mavzu A', content: 'x' });
  });
  it('termin qatori', () => {
    expect(parseTermLine('- API - interfeys')).toEqual({ term: 'API', definition: 'interfeys' });
    expect(parseTermLine('- HTTP')).toEqual({ term: 'HTTP', definition: '' });
    expect(parseTermLine('oddiy matn')).toBeNull();
  });
});

describe('sessionDates', () => {
  it('hafta kuni', () => {
    expect(weekdayOf('2026-12-07')).toBe(1); // dushanba
    expect(weekdayOf('2026-12-06')).toBe(7);
  });
  it('jadval kunlari, dam olish kunisiz, tugash sanasigacha', () => {
    // Du/Chor/Ju, 2026-12-07 dushanba; 2026-12-09 — dam olish
    expect(sessionDates([1, 3, 5], '2026-12-07', 4, new Set(['2026-12-09']))).toEqual(['2026-12-07', '2026-12-11', '2026-12-14', '2026-12-16']);
    expect(sessionDates([1, 3, 5], '2026-12-07', 10, new Set(), '2026-12-11')).toEqual(['2026-12-07', '2026-12-09', '2026-12-11']);
    expect(sessionDates([], '2026-12-07', 3, new Set())).toEqual([]);
  });
});
