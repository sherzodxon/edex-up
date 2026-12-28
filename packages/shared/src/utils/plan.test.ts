import { describe, expect, it } from 'vitest';
import { layoutPlan, matchLessons, mergeExtras, nextLessonStart, parsePlanMarkdown, pinMove, parseTermLine, lessonsOn, sessionDates, weekdayOf } from './plan';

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
  const days = (...w: number[]) => w.map((weekday) => ({ weekday }));
  it('hafta kuni', () => {
    expect(weekdayOf('2026-12-07')).toBe(1); // dushanba
    expect(weekdayOf('2026-12-06')).toBe(7);
  });
  it('jadval kunlari, dam olish kunisiz, tugash sanasigacha', () => {
    // Du/Chor/Ju, 2026-12-07 dushanba; 2026-12-09 — dam olish
    expect(sessionDates(days(1, 3, 5), '2026-12-07', 4, new Set(['2026-12-09']))).toEqual(['2026-12-07', '2026-12-11', '2026-12-14', '2026-12-16']);
    expect(sessionDates(days(1, 3, 5), '2026-12-07', 10, new Set(), '2026-12-11')).toEqual(['2026-12-07', '2026-12-09', '2026-12-11']);
    expect(sessionDates([], '2026-12-07', 3, new Set())).toEqual([]);
  });
});

describe("ko'chirilgan dars", () => {
  // payshanba (2026-12-10) darsi juma kuniga, boshqa vaqtga
  const slot = { id: 's', weekday: 4, startTime: '14:00', endTime: '16:00', roomId: 'r1' as string | null };
  const move = { fromDate: '2026-12-10', toDate: '2026-12-11', startTime: '09:00', endTime: '11:00' };
  const slots = [{ ...slot, moves: [move] }];
  it("eski kunda yo'q, yangi kunda yangi vaqt bilan, keyingi hafta odatdagidek", () => {
    expect(lessonsOn(slots, '2026-12-10')).toEqual([]);
    expect(lessonsOn(slots, '2026-12-11')).toMatchObject([{ id: 's', weekday: 5, movedFrom: '2026-12-10', startTime: '09:00', endTime: '11:00', roomId: 'r1' }]);
    expect(lessonsOn(slots, '2026-12-17')).toMatchObject([{ weekday: 4, startTime: '14:00' }]);
  });
  it("faqat vaqti o'zgarsa kun o'sha, xona berilsa almashadi; sana Date ham bo'lishi mumkin", () => {
    const at = new Date('2026-12-10T00:00:00Z');
    const same = [{ ...slot, moves: [{ ...move, fromDate: at, toDate: at, roomId: 'r2' }] }];
    expect(lessonsOn(same, '2026-12-10')).toMatchObject([{ startTime: '09:00', roomId: 'r2' }]);
  });
  it('dars kunlari va keyingi dars', () => {
    expect(sessionDates(slots, '2026-12-07', 2, new Set())).toEqual(['2026-12-11', '2026-12-17']);
    expect(nextLessonStart(slots, new Date('2026-12-10T08:00:00+05:00'), new Set())).toBe('2026-12-11T04:00:00.000Z');
  });
});

describe('mergeExtras', () => {
  it("qo'shimcha dars bog'langan darsdan keyin, bog'lanmagani oxirida", () => {
    const l = [{ id: 'a' }, { id: 'b' }];
    const e = [
      { id: 'x', afterLessonId: 'a' },
      { id: 'y', afterLessonId: null },
      { id: 'z', afterLessonId: 'a' },
      { id: 'w', afterLessonId: 'gone' },
    ];
    expect(mergeExtras(l, e).map((x) => x.id)).toEqual(['a', 'x', 'z', 'b', 'y', 'w']);
  });
});

describe('layoutPlan', () => {
  const ids = ['a', 'b', 'c'];
  const dates = ['2026-12-01', '2026-12-03', '2026-12-05', '2026-12-08'];
  it("hisobotsiz — har kunga bitta mavzu, o'tgani done", () => {
    const r = layoutPlan(ids, dates, [], '2026-12-03');
    expect(r.map((x) => x.dates)).toEqual([['2026-12-01'], ['2026-12-03'], ['2026-12-05']]);
    expect(r.map((x) => x.state)).toEqual(['done', 'today', 'upcoming']);
  });
  it('PARTIAL — mavzu keyingi darsga davom etadi, qolganlari suriladi', () => {
    const r = layoutPlan(ids, dates, [{ date: '2026-12-01', itemId: 'a', status: 'PARTIAL' }], '2026-12-02');
    expect(r.map((x) => x.dates)).toEqual([['2026-12-01', '2026-12-03'], ['2026-12-05'], ['2026-12-08']]);
    expect(r[0].state).toBe('partial');
  });
  it('boshqa mavzuga yozilgan hisobot ketma-ketlikni o\'sha joydan davom ettiradi', () => {
    const r = layoutPlan(ids, dates, [{ date: '2026-12-01', itemId: 'b', status: 'DONE' }], '2026-12-10');
    expect(r.map((x) => x.dates)).toEqual([[], ['2026-12-01'], ['2026-12-03']]);
  });
  it('pin orqaga — keyingi mavzular yana kutilayotgan, reja shu mavzudan davom etadi', () => {
    const r = layoutPlan(ids, dates, [], '2026-12-05', [{ date: '2026-12-05', itemId: 'a' }]);
    expect(r.map((x) => x.dates)).toEqual([['2026-12-01', '2026-12-05'], ['2026-12-08'], []]);
    expect(r.map((x) => x.state)).toEqual(['today', 'upcoming', 'upcoming']);
  });
  it('pin orqaga — hisobot yozilgan kun saqlanadi', () => {
    const r = layoutPlan(ids, dates, [{ date: '2026-12-03', itemId: 'b', status: 'DONE' }], '2026-12-05', [{ date: '2026-12-05', itemId: 'a' }]);
    expect(r[1].dates).toEqual(['2026-12-03', '2026-12-08']);
  });
  it("pin oldinga — oradagilar sanasiz o'tilgan", () => {
    const r = layoutPlan(ids, dates, [], '2026-12-01', [{ date: '2026-12-01', itemId: 'c' }]);
    expect(r.map((x) => x.dates)).toEqual([[], [], ['2026-12-01']]);
    expect(r.map((x) => x.state)).toEqual(['done', 'done', 'today']);
  });
  it('reja sana bo\'yicha tugagan bo\'lsa ham pin ishlaydi, o\'chirilgan darsniki — yo\'q', () => {
    expect(layoutPlan(['a'], dates, [], '2026-12-08', [{ date: '2026-12-08', itemId: 'a' }])[0]).toEqual({ dates: ['2026-12-01', '2026-12-08'], state: 'today' });
    expect(layoutPlan(ids, dates, [], '2026-12-01', [{ date: '2026-12-01', itemId: 'x' }])[0].dates).toEqual(['2026-12-01']);
  });
});

describe('pinMove', () => {
  const items = [{ id: 'a', dates: ['2026-12-01'] }, { id: 'b', dates: ['2026-12-03'] }, { id: 'c', dates: [] }];
  it("orqaga, oldinga, o'z joyida", () => {
    expect(['a', 'b', 'c'].map((id) => pinMove({ items, nextDate: '2026-12-03' }, id))).toEqual(['back', null, 'forward']);
  });
  it("reja tugagan — hammasi orqaga; kelgusi dars yo'q — tugma yo'q", () => {
    expect(pinMove({ items, nextDate: '2026-12-10' }, 'c')).toBe('back');
    expect(pinMove({ items, nextDate: null }, 'a')).toBeNull();
  });
});

describe('matchLessons', () => {
  it("mavzu nomi bo'yicha (bo'sh joy va katta-kichik harf farqsiz), mos kelmagani — null", () => {
    expect(matchLessons([{ title: 'Sikllar' }, { title: 'Eski mavzu' }], [{ title: 'Yangi' }, { title: '  sikllar ' }])).toEqual([null, 0]);
  });
  it('bir xil nomli darslar tartib bilan, har biri bir marta', () => {
    const old = [{ title: 'Amaliyot' }, { title: 'Amaliyot' }];
    expect(matchLessons(old, [{ title: 'Amaliyot' }, { title: 'Amaliyot' }, { title: 'Amaliyot' }])).toEqual([0, 1, null]);
  });
});

describe('nextLessonStart', () => {
  const slots = [{ weekday: 5, startTime: '14:00' }, { weekday: 1, startTime: '09:30' }];
  // 2026-12-25 — juma
  it("bugungi dars hali boshlanmagan bo'lsa — o'sha, boshlangan bo'lsa — keyingisi", () => {
    expect(nextLessonStart(slots, new Date('2026-12-25T13:00:00+05:00'), new Set())).toBe('2026-12-25T09:00:00.000Z');
    expect(nextLessonStart(slots, new Date('2026-12-25T14:30:00+05:00'), new Set())).toBe('2026-12-28T04:30:00.000Z');
  });
  it("dam olish kuni o'tkaziladi; jadvalsiz yoki tugagan guruh — null", () => {
    expect(nextLessonStart(slots, new Date('2026-12-25T01:00:00+05:00'), new Set(['2026-12-25']))).toBe('2026-12-28T04:30:00.000Z');
    expect(nextLessonStart([], new Date(), new Set())).toBeNull();
    expect(nextLessonStart(slots, new Date('2026-12-25T15:00:00+05:00'), new Set(), '2026-12-27')).toBeNull();
  });
});
