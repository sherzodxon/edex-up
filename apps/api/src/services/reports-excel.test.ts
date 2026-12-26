import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import type { MonthReport } from '@edex/shared';
import { reportWorkbook } from './reports-excel';

const report: MonthReport = {
  month: '2026-12',
  prevPaid: 0,
  chargesReady: true,
  courses: [
    { name: 'Dasturlash', charged: 900, paid: 700, teacherShare: 210, groups: [{ id: 'a', name: 'DS-1', charged: 500, paid: 400, teacherShare: 120 }, { id: 'b', name: 'DS-2', charged: 400, paid: 300, teacherShare: 90 }] },
    { name: null, charged: 0, paid: 100, teacherShare: 0, groups: [{ id: null, name: 'Eski', charged: 0, paid: 100, teacherShare: 0 }] },
  ],
  discounts: [],
  fill: [{ group: { id: 'a', name: 'DS-1' }, course: null, teacher: null, students: 5, capacity: null, price: 500 }],
  teachers: [],
};

describe('reportWorkbook', () => {
  it("to'rt varaq, jami qatori yig'indiga teng, bo'sh hisobot ham ochiladi", async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await reportWorkbook(report)) as unknown as ArrayBuffer);
    expect(wb.worksheets).toHaveLength(4);
    const [courses, discounts, fill] = wb.worksheets;
    expect(courses.rowCount).toBe(5); // sarlavha + 3 guruh + jami
    expect([3, 4, 5, 6].map((c) => courses.getRow(5).getCell(c).value)).toEqual([900, 800, 210, 590]);
    expect(discounts.rowCount).toBe(1);
    expect(fill.getRow(2).getCell(6).value).toBeNull(); // xonasi yo'q — bo'sh joy noma'lum
  });
});
