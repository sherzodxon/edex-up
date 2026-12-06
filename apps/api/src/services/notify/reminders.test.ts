import { describe, expect, it } from 'vitest';
import { dueReminders } from './reminders';

// 2026-11-30 dushanba; 13:40 Tashkent = 08:40 UTC
const slots = [
  { id: 'a', weekday: 1, startTime: '14:00' },
  { id: 'b', weekday: 1, startTime: '14:20' },
  { id: 'c', weekday: 1, startTime: '13:30' },
  { id: 'd', weekday: 2, startTime: '14:00' },
];

describe('dars eslatmasi', () => {
  it("30 daqiqa ichida boshlanadiganlar, o'tganlari va boshqa kun emas", () => {
    expect(dueReminders(slots, new Date('2026-11-30T08:40:00Z')).map((s) => s.id)).toEqual(['a']);
  });
  it('aynan 30 daqiqa qolganda kiradi', () => {
    expect(dueReminders(slots, new Date('2026-11-30T08:50:00Z')).map((s) => s.id)).toEqual(['a', 'b']);
  });
});

describe('ustoz eslatmalari', () => {
  it('darsdan 30 daqiqa keyin', async () => {
    const { finishedLessons } = await import('./tasks');
    // 2026-12-07 dushanba, Tashkent 16:29 va 16:30 (dars 14:00–16:00)
    const slots = [{ weekday: 1, endTime: '16:00' }];
    expect(finishedLessons(slots, new Date('2026-12-07T11:29:00Z'))).toHaveLength(0);
    expect(finishedLessons(slots, new Date('2026-12-07T11:30:00Z'))).toHaveLength(1);
    expect(finishedLessons(slots, new Date('2026-12-08T11:30:00Z'))).toHaveLength(0);
  });
  it('oy oxiri kunlari', async () => {
    const { examReminderDay } = await import('./tasks');
    expect(examReminderDay('2026-12-20')).toBe(11);
    expect(examReminderDay('2026-12-21')).toBeNull();
    expect(examReminderDay('2026-12-30')).toBe(1);
    expect(examReminderDay('2026-12-31')).toBe(0);
    expect(examReminderDay('2027-02-27')).toBe(1);
  });
});
