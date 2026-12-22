import { expect, it } from 'vitest';
import { nextLessonMinutes } from './advice';

const slot = (weekday: number, startTime: string, endTime: string) => ({ weekday, startTime, endTime });

it('keyingi dars davomiyligi jadvaldan', () => {
  const slots = [slot(1, '14:00', '16:00'), slot(3, '14:00', '15:30'), slot(5, '14:00', '15:00')];
  expect(nextLessonMinutes(slots, '2026-09-14')).toBe(90); // dushanba → chorshanba
  expect(nextLessonMinutes(slots, '2026-09-18')).toBe(120); // juma → dushanba
  expect(nextLessonMinutes([slot(1, '14:00', '16:00')], '2026-09-14')).toBe(120); // haftada bir marta
  expect(nextLessonMinutes([], '2026-09-14')).toBeNull();
});
