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
