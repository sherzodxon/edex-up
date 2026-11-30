import { describe, expect, it } from 'vitest';
import { rankScores, teacherScore } from './rating';

describe('ustoz reytingi', () => {
  it("hamma ko'rsatkich to'liq — 10", () => {
    expect(teacherScore({ attendanceRate: 1, avgGrade: 5, homeworkAvg: 100 })).toBe(10);
  });
  it('og‘irliklar: davomat 0.8, baho 4, vazifa 50%', () => {
    // (0.8*0.5 + 0.8*0.3 + 0.5*0.2) * 10 = 7.4
    expect(teacherScore({ attendanceRate: 0.8, avgGrade: 4, homeworkAvg: 50 })).toBe(7.4);
  });
  it("faqat davomat bor — o'zi 100%", () => {
    expect(teacherScore({ attendanceRate: 0.51, avgGrade: null, homeworkAvg: null })).toBe(5.1);
  });
  it("ma'lumot yo'q — null", () => {
    expect(teacherScore({ attendanceRate: null, avgGrade: null, homeworkAvg: null })).toBeNull();
  });
  it("o'rinlar, teng ball bir xil o'rin", () => {
    const { ranks, total } = rankScores([
      { id: 'a', score: 7 },
      { id: 'b', score: 9 },
      { id: 'c', score: 7 },
      { id: 'd', score: null },
    ]);
    expect(Object.fromEntries(ranks)).toEqual({ b: 1, a: 2, c: 2 });
    expect(total).toBe(3);
  });
});
