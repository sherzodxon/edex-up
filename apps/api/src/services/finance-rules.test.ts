import { describe, expect, it } from 'vitest';
import { accrueSalary, excusedCredit, freezeCredit, isFrozen, lessonDates, mergeBalances, monthlyCharge, discountLoss } from './finance-rules';

describe('ustoz oyligi', () => {
  it("har bir to'lov o'z foizi bilan", () => {
    expect(accrueSalary([{ amount: 800_000, teacherPercent: 40 }, { amount: 333_333, teacherPercent: 33 }])).toEqual({
      fromPayments: 1_133_333,
      accrued: 320_000 + 109_999,
    });
  });
  it("to'lov yo'q — 0", () => {
    expect(accrueSalary([])).toEqual({ fromPayments: 0, accrued: 0 });
  });
});

describe('balans', () => {
  it("qarz, ortiqcha to'lov, faqat to'lov", () => {
    const r = mergeBalances(new Map([['a', 800], ['b', 500]]), new Map([['a', 300], ['b', 600], ['c', 100]]));
    expect(r).toEqual([
      { studentId: 'a', charged: 800, paid: 300, balance: -500 },
      { studentId: 'b', charged: 500, paid: 600, balance: 100 },
      { studentId: 'c', charged: 0, paid: 100, balance: 100 },
    ]);
  });
});

describe('darslar bo‘yicha hisoblash', () => {
  // Dekabr 2026: 1-dekabr seshanba. Du/Cho/Ju darslari = 13 ta.
  const lessons = lessonDates('2026-12', [{ weekday: 1 }, { weekday: 3 }, { weekday: 5 }]);

  it("ko'chirilgan dars: oy ichida — yangi sana, boshqa oyga — asl sana, soni o'zgarmaydi", () => {
    const move = (fromDate: string, toDate: string) => ({ fromDate, toDate, startTime: '14:00', endTime: '16:00' });
    const r = lessonDates('2026-12', [{ weekday: 4, moves: [move('2026-12-10', '2026-12-12'), move('2026-12-31', '2027-01-02')] }]);
    expect(r).toEqual(['2026-12-03', '2026-12-12', '2026-12-17', '2026-12-24', '2026-12-31']);
    expect(lessonDates('2027-01', [{ weekday: 4, moves: [move('2026-12-31', '2027-01-02')] }])).toHaveLength(4);
  });
  it('dars kunlari', () => {
    expect(lessons).toHaveLength(13);
    expect(lessons[0]).toBe('2026-12-02');
  });

  it('eski o‘quvchi — sababsiz qoldirsa ham to‘liq', () => {
    expect(monthlyCharge({ price: 800_000, discountPercent: 0, lessons, joinedDate: null, excusedDates: [] })).toEqual({
      amount: 800_000,
      billable: 13,
      total: 13,
    });
  });

  it("yangi o'quvchi — qo'shilgan kundan (shu kun ham kiradi)", () => {
    // 14-dekabr dushanba: 14,16,18,21,23,25,28,30 = 8 ta
    const r = monthlyCharge({ price: 800_000, discountPercent: 0, lessons, joinedDate: '2026-12-14', excusedDates: [] });
    expect(r).toEqual({ amount: Math.round((800_000 * 8) / 13), billable: 8, total: 13 });
  });

  it('sababli kun olinmaydi, chegirma bilan', () => {
    const r = monthlyCharge({ price: 800_000, discountPercent: 10, lessons, joinedDate: null, excusedDates: ['2026-12-02', '2026-12-04'] });
    expect(r.billable).toBe(11);
    expect(r.amount).toBe(Math.round((720_000 * 11) / 13));
  });

  it("jadval yo'q — to'liq narx", () => {
    expect(monthlyCharge({ price: 600_000, discountPercent: 0, lessons: [], joinedDate: '2026-12-20', excusedDates: [] }).amount).toBe(600_000);
  });

  it('sababli kun ayirmasi', () => {
    expect(excusedCredit(800_000, 0, lessons, '2026-12-02')).toBe(Math.round(800_000 / 13));
    expect(excusedCredit(800_000, 0, lessons, '2026-12-03')).toBe(0);
  });
});

describe('discountLoss', () => {
  it('chegirmali summadan olinmagan qismini tiklaydi', () => {
    expect(discountLoss(400_000, 20)).toBe(100_000);
    // sababli kun ayirmasi (manfiy) chegirmani ham kamaytiradi
    expect(discountLoss(400_000 - 40_000, 20)).toBe(90_000);
    expect(discountLoss(500_000, 0)).toBe(0);
    expect(discountLoss(0, 100)).toBe(0);
  });
});

describe('muzlatish', () => {
  const day = (d: string) => new Date(d);
  const lessons = ['2026-12-02', '2026-12-04', '2026-12-07', '2026-12-09'];
  it('boshlangan kun kiradi, qayta boshlangan kun kirmaydi; ochiq davr — cheksiz', () => {
    const span = [{ fromDate: day('2026-12-04'), toDate: day('2026-12-07') }];
    expect(lessons.map((d) => isFrozen(span, d))).toEqual([false, true, false, false]);
    expect(isFrozen([{ fromDate: day('2026-12-04'), toDate: null }], '2027-05-01')).toBe(true);
    expect(isFrozen([{ fromDate: day('2026-12-04'), toDate: day('2026-12-04') }], '2026-12-04')).toBe(false);
  });
  it("ayirma — yozilgan summaning muzlatilgan darslarga to'g'ri keladigan qismi", () => {
    expect(freezeCredit(400_000, lessons, [{ fromDate: day('2026-12-07'), toDate: null }])).toBe(200_000);
    expect(freezeCredit(400_000, lessons, [{ fromDate: day('2026-12-01'), toDate: null }])).toBe(400_000);
    expect(freezeCredit(400_000, lessons, [])).toBe(0);
    expect(freezeCredit(400_000, [], [{ fromDate: day('2026-12-01'), toDate: null }])).toBe(0);
  });
  it('ustma-ust tushgan davrlar (guruh va o\'quvchi) bir marta ayiriladi', () => {
    const spans = [{ fromDate: day('2026-12-04'), toDate: null }, { fromDate: day('2026-12-07'), toDate: null }];
    expect(freezeCredit(400_000, lessons, spans)).toBe(300_000);
  });
});
