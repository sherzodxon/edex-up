import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import type { Person, Room, ScheduleItem } from '@edex/shared';
import { scheduleWorkbook } from './schedule-excel';

const room = (id: string) => ({ id, name: `${id}-xona`, capacity: 10 }) as Room;
const person = (firstName: string) => ({ id: firstName, firstName, lastName: 'X' }) as Person;
const item = (weekday: number, startTime: string, over: Partial<ScheduleItem> = {}, groupRoom: Room | null = room('1')): ScheduleItem => ({
  id: `${weekday}${startTime}`, groupId: 'g', weekday, startTime, endTime: '18:00', roomId: null, room: null, ...over,
  group: { id: 'g', name: 'DS-1', teacher: person('Aziz'), course: null, room: groupRoom, students: 5, held: 0 },
});

describe('scheduleWorkbook', () => {
  it("dars o'z xonasi va kunida, vaqt tartibida; yordamchi va boshqa xona hisobga olinadi", async () => {
    const wb = new ExcelJS.Workbook();
    const items = [item(1, '16:00'), item(1, '09:00', { assistant: person('Vali') }), item(3, '10:00', { roomId: '2', room: room('2') }), item(7, '11:00', {}, null)];
    await wb.xlsx.load((await scheduleWorkbook(items, [room('1'), room('2')], '2026-12-26')) as unknown as ArrayBuffer);
    const [grid, list] = wb.worksheets;
    expect(grid.getCell('B3').value).toBe('09:00–18:00  DS-1\nVali X\n\n16:00–18:00  DS-1\nAziz X');
    expect(grid.getCell('D3').value).toBeNull();
    expect(grid.getCell('D4').value).toContain('10:00');
    expect(grid.getCell('H5').value).toContain('11:00'); // xonasiz qator
    expect(list.rowCount).toBe(5);
    expect(list.getCell('D4').value).toBe('2-xona');
  });
  it("bo'sh jadval ham ochiladi", async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await scheduleWorkbook([], [], '2026-12-26')) as unknown as ArrayBuffer);
    expect(wb.worksheets).toHaveLength(2);
  });
});
