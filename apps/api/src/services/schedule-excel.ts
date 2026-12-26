/** Doimiy haftalik jadval Excel'da: 1-varaq — xona × kun (chop etish uchun), 2-varaq — filtrlanadigan ro'yxat. */
import ExcelJS from 'exceljs';
import { formatDateOnly, uz, type Person, type Room, type ScheduleItem } from '@edex/shared';

const t = uz.roomGrid;
const f = uz.fields;
const DAYS = [1, 2, 3, 4, 5, 6, 7];
const LINE = 15;
const WIDTH = 26;
const FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE1F6CC' } };
const EDGE = { style: 'thin', color: { argb: 'FFD7D3C9' } } as const;
const BORDER = { top: EDGE, left: EDGE, bottom: EDGE, right: EDGE };

const name = (p: Person | null) => (p ? `${p.firstName} ${p.lastName}` : null);
const roomOf = (s: ScheduleItem) => s.room ?? s.group.room;
const teacherOf = (s: ScheduleItem) => s.assistant ?? s.group.teacher;

export async function scheduleWorkbook(items: ScheduleItem[], rooms: Room[], date: string) {
  const wb = new ExcelJS.Workbook();
  const sorted = [...items].sort((a, b) => a.weekday - b.weekday || a.startTime.localeCompare(b.startTime) || a.group.name.localeCompare(b.group.name));

  const grid = wb.addWorksheet(uz.nav.schedule, {
    views: [{ state: 'frozen', xSplit: 1, ySplit: 2 }],
    pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '2:2', margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 } },
  });
  grid.columns = [{ width: 16 }, ...DAYS.map(() => ({ width: WIDTH }))];
  grid.addRow([t.excelTitle(formatDateOnly(date))]).font = { bold: true, size: 14 };
  grid.mergeCells(1, 1, 1, DAYS.length + 1);
  grid.addRow([f.room, ...DAYS.map((d) => uz.weekdays[d])]);
  const noRoom = sorted.some((s) => !roomOf(s));
  for (const r of [...rooms, ...(noRoom ? [null] : [])]) {
    const cells = DAYS.map((d) =>
      sorted
        .filter((s) => s.weekday === d && (roomOf(s)?.id ?? null) === (r?.id ?? null))
        .map((s) => [`${s.startTime}–${s.endTime}  ${s.group.name}`, name(teacherOf(s))].filter(Boolean).join('\n'))
        .join('\n\n'),
    );
    const row = grid.addRow([r?.name ?? t.noRoom, ...cells.map((x) => x || null)]);
    // Excel balandlikni o'zi moslamaydi; uzun nom bir necha qatorga o'tadi
    const lines = (x: string) => x.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / (WIDTH - 2))), 0);
    // 409 — Excel'dagi eng katta qator balandligi
    row.height = Math.min(409, Math.max(2, ...cells.map(lines)) * LINE + 6);
  }
  for (let i = 2; i <= grid.rowCount; i++) {
    for (let k = 1; k <= DAYS.length + 1; k++) {
      const cell = grid.getRow(i).getCell(k);
      cell.border = BORDER;
      cell.alignment = { vertical: 'top', wrapText: true };
      if (i === 2 || k === 1) cell.font = { bold: true };
      if (i === 2) cell.fill = FILL;
    }
  }

  const list = wb.addWorksheet(t.excelList, { views: [{ state: 'frozen', ySplit: 1 }] });
  list.columns = [
    { header: f.weekday, width: 14 },
    { header: f.startTime, width: 12 },
    { header: f.endTime, width: 12 },
    { header: f.room, width: 16 },
    { header: f.group, width: 22 },
    { header: f.course, width: 26 },
    { header: f.teacher, width: 28 },
    { header: uz.nav.students, width: 13 },
  ];
  list.addRows(sorted.map((s) => [uz.weekdays[s.weekday], s.startTime, s.endTime, roomOf(s)?.name ?? null, s.group.name, s.group.course?.name ?? null, name(teacherOf(s)), s.group.students]));
  list.getRow(1).font = { bold: true };
  list.getRow(1).fill = FILL;
  list.autoFilter = { from: { row: 1, column: 1 }, to: { row: sorted.length + 1, column: 8 } };
  return Buffer.from(await wb.xlsx.writeBuffer());
}
