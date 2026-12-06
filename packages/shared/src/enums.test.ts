import { describe, expect, it } from 'vitest';
import { assistantPerms, canDo } from './enums';

describe('yordamchi ustoz ruxsatlari', () => {
  it("admin, asosiy ustoz va o'quvchi — cheklovsiz; yordamchi — faqat berilganlar", () => {
    expect(canDo({ role: 'ADMIN' }, 'EXAMS')).toBe(true);
    expect(canDo({ role: 'TEACHER', teacherProfile: { isAssistant: false, permissions: [] } }, 'EXAMS')).toBe(true);
    const a = { role: 'TEACHER', teacherProfile: { isAssistant: true, permissions: ['ATTENDANCE'] } };
    expect(assistantPerms(a)).toEqual(['ATTENDANCE']);
    expect(canDo(a, 'ATTENDANCE')).toBe(true);
    expect(canDo(a, 'COINS')).toBe(false);
    expect(canDo(null, 'COINS')).toBe(true);
  });
});
