import { describe, expect, it } from 'vitest';
import { canEditDate, pendingLessons, type DayFacts, type DisciplineGroup } from './discipline';

describe('tahrirlash muddati', () => {
  it('ustoz: bugun va 2 kun oldin — ha, 3 kun oldin va kelajak — yo\'q', () => {
    expect(canEditDate('2026-12-13', '2026-12-13', false)).toBe(true);
    expect(canEditDate('2026-12-11', '2026-12-13', false)).toBe(true);
    expect(canEditDate('2026-12-10', '2026-12-13', false)).toBe(false);
    expect(canEditDate('2026-12-14', '2026-12-13', false)).toBe(false);
  });
  it('admin — har doim', () => {
    expect(canEditDate('2026-01-01', '2026-12-13', true)).toBe(true);
  });
});

// 2026-12-07 dushanba (weekday 1), 2026-12-09 chorshanba (3)
const g: DisciplineGroup = {
  id: 'g1',
  name: 'DS-1',
  teacherId: 't1',
  startDate: '2026-12-01',
  endDate: null,
  slots: [
    { weekday: 1, startTime: '14:00', endTime: '15:30' },
    { weekday: 3, startTime: '14:00', endTime: '15:30' },
  ],
  members: [{ joinedAt: '2026-12-01', leftAt: null }],
};
const full: DayFacts = { attendance: { total: 3, present: 2 }, grades: 2, homeworkGiven: true, homeworkCheck: { total: 0, withResults: 0 } };
const run = (facts: [string, DayFacts][], now = { date: '2026-12-09', minute: 23 * 60 }, holidays = new Set<string>()) =>
  pendingLessons({ groups: [g], from: '2026-12-06', to: '2026-12-09', now, holidays, facts: new Map(facts.map(([d, f]) => [`g1|${d}`, f])) });

describe('belgilanmagan darslar', () => {
  it("hech narsa qilinmagan dars — davomat, baho, vazifa; dars yo'q kun chiqmaydi", () => {
    const r = run([['2026-12-09', full]]);
    expect(r).toEqual([{ groupId: 'g1', groupName: 'DS-1', teacherId: 't1', date: '2026-12-07', startTime: '14:00', missing: ['ATTENDANCE', 'GRADES'] }]);
  });

  it("hamma kelmagan — faqat davomat bor, boshqasi so'ralmaydi", () => {
    const allAbsent: DayFacts = { attendance: { total: 3, present: 0 }, grades: 0, homeworkGiven: false, homeworkCheck: { total: 1, withResults: 0 } };
    expect(run([['2026-12-07', allAbsent], ['2026-12-09', full]])).toEqual([]);
  });

  it("vazifa keyingi dars kunigacha berilsa bo'ladi", () => {
    const none: DayFacts = { ...full, homeworkGiven: false };
    const given: DayFacts = { attendance: { total: 0, present: 0 }, grades: 0, homeworkGiven: true, homeworkCheck: { total: 0, withResults: 0 } };
    const tue = { date: '2026-12-08', minute: 600 };
    expect(run([['2026-12-07', none]], tue).map((x) => x.missing)).toEqual([['HOMEWORK_GIVEN']]);
    // ertasiga berildi
    expect(run([['2026-12-07', none], ['2026-12-08', given]], tue)).toEqual([]);
    // keyingi dars kuni berilgani oldingi darsga hisoblanmaydi, lekin endi so'ralmaydi ham; hisobotda (all) qoladi
    const wed = { groups: [g], from: '2026-12-07', to: '2026-12-09', now: { date: '2026-12-09', minute: 23 * 60 }, facts: new Map([['g1|2026-12-07', none], ['g1|2026-12-09', full]]) };
    expect(pendingLessons({ ...wed, holidays: new Set() })).toEqual([]);
    expect(pendingLessons({ ...wed, holidays: new Set(), all: true }).map((x) => x.missing)).toEqual([[], ['HOMEWORK_GIVEN']]);
    // 09.12 dam olish kuni bo'lsa hali berish mumkin
    expect(pendingLessons({ ...wed, holidays: new Set(['2026-12-09']) }).map((x) => x.missing)).toEqual([]);
  });

  it("tekshirilmagan uy vazifasi", () => {
    const r = run([['2026-12-07', full], ['2026-12-09', { ...full, homeworkCheck: { total: 2, withResults: 1 } }]]);
    expect(r.map((x) => [x.date, x.missing])).toEqual([['2026-12-09', ['HOMEWORK_CHECK']]]);
  });

  it("bugungi dars tugamagan bo'lsa chiqmaydi, dam olish kuni chiqmaydi", () => {
    expect(run([['2026-12-07', full]], { date: '2026-12-09', minute: 15 * 60 })).toEqual([]);
    expect(run([['2026-12-09', full]], undefined, new Set(['2026-12-07']))).toEqual([]);
  });

  it('guruh muzlatilgan kun chiqmaydi', () => {
    const frozen = { ...g, frozen: new Set(['2026-12-07']) };
    expect(pendingLessons({ groups: [frozen], from: '2026-12-06', to: '2026-12-09', now: { date: '2026-12-09', minute: 23 * 60 }, holidays: new Set(), facts: new Map([['g1|2026-12-09', full]]) })).toEqual([]);
  });

  it("guruh boshlanishidan oldin yoki a'zosi yo'q kun chiqmaydi", () => {
    const later = { ...g, members: [{ joinedAt: '2026-12-08', leftAt: null }] };
    const r = pendingLessons({ groups: [later], from: '2026-12-06', to: '2026-12-09', now: { date: '2026-12-09', minute: 23 * 60 }, holidays: new Set(), facts: new Map([['g1|2026-12-09', full]]) });
    expect(r).toEqual([]);
  });
});
