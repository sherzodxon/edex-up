/** Oylik hisobot Excel'da: har hisobot alohida varaqda. */
import ExcelJS from 'exceljs';
import { formatMonth, uz, type MonthReport } from '@edex/shared';

const t = uz.reports;
const c = t.cols;
const SUM = '# ##0';
const name = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`;
const pct = (v: number | null) => (v === null ? null : Math.round(v));

export async function reportWorkbook(d: MonthReport) {
  const wb = new ExcelJS.Workbook();
  const sheet = (title: string, columns: { header: string; width: number; numFmt?: string }[], rows: (string | number | null)[][], total?: (string | number | null)[]) => {
    const ws = wb.addWorksheet(title, { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.columns = columns.map(({ header, width, numFmt }) => ({ header, width, style: numFmt ? { numFmt } : {} }));
    ws.addRows(rows);
    if (total && rows.length) ws.addRow(total).font = { bold: true };
    ws.getRow(1).font = { bold: true };
    ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE1F6CC' } };
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: columns.length } };
  };
  const money = (header: string) => ({ header, width: 18, numFmt: SUM });
  const lines = d.courses.flatMap((x) => x.groups.map((g) => ({ ...g, course: x.name ?? t.noCourse })));
  const sum = <T>(rows: T[], f: (r: T) => number) => rows.reduce((s, r) => s + f(r), 0);

  sheet(
    `${t.tabs.courses} ${formatMonth(d.month)}`,
    [{ header: c.course, width: 26 }, { header: c.group, width: 22 }, money(t.charged), money(t.paid), money(t.teacherShare), money(t.net)],
    lines.map((g) => [g.course, g.name, g.charged, g.paid, g.teacherShare, g.paid - g.teacherShare]),
    [c.total, null, sum(lines, (g) => g.charged), sum(lines, (g) => g.paid), sum(lines, (g) => g.teacherShare), sum(lines, (g) => g.paid - g.teacherShare)],
  );
  sheet(
    t.tabs.discounts,
    [{ header: c.student, width: 30 }, { header: c.group, width: 22 }, { header: c.percent, width: 14 }, money(c.discount)],
    d.discounts.map((r) => [name(r.student), r.group, r.percent, r.amount]),
    [c.total, null, null, sum(d.discounts, (r) => r.amount)],
  );
  sheet(
    t.tabs.fill,
    [{ header: c.group, width: 22 }, { header: c.course, width: 26 }, { header: c.teacher, width: 28 }, { header: c.students, width: 13 }, { header: c.capacity, width: 10 }, { header: c.free, width: 12 }, money(c.price)],
    d.fill.map((g) => [g.group.name, g.course, g.teacher, g.students, g.capacity, g.capacity === null ? null : g.capacity - g.students, g.price]),
  );
  sheet(
    t.tabs.teachers,
    [
      { header: c.teacher, width: 28 },
      { header: c.score, width: 12 },
      { header: c.groups, width: 11 },
      { header: c.students, width: 13 },
      { header: c.lost, width: 11 },
      { header: c.attendance, width: 13 },
      { header: t.grade, width: 15 },
      { header: c.homework, width: 16 },
      { header: c.exam, width: 13 },
      money(t.income),
      money(t.share),
    ],
    d.teachers.map((x) => [name(x.teacher), x.score, x.groups, x.students, x.lost, pct(x.attendance === null ? null : x.attendance * 100), x.grade === null ? null : Math.round(x.grade * 10) / 10, pct(x.homework), x.exam, x.paid, x.share]),
  );
  return Buffer.from(await wb.xlsx.writeBuffer());
}
