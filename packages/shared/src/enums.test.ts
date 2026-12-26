import { describe, expect, it } from 'vitest';
import { adminCan, assistantPerms, canDo, isDirector } from './enums';

describe('yordamchi ustoz ruxsatlari', () => {
  it("admin, asosiy ustoz va o'quvchi — cheklovsiz; yordamchi — faqat berilganlar", () => {
    expect(canDo({ role: 'ADMIN', adminProfile: { position: 'DIRECTOR', permissions: [] } }, 'EXAMS')).toBe(true);
    expect(canDo({ role: 'TEACHER', teacherProfile: { isAssistant: false, permissions: [] } }, 'EXAMS')).toBe(true);
    const a = { role: 'TEACHER', teacherProfile: { isAssistant: true, permissions: ['ATTENDANCE'] } };
    expect(assistantPerms(a)).toEqual(['ATTENDANCE']);
    expect(canDo(a, 'ATTENDANCE')).toBe(true);
    expect(canDo(a, 'COINS')).toBe(false);
    expect(canDo(null, 'COINS')).toBe(true);
  });
});

describe('adminCan', () => {
  const admin = (position: string, permissions: string[] = []) => ({ role: 'ADMIN', adminProfile: { position, permissions } });
  it("direktor — doim, boshqasi — faqat ruxsati bilan", () => {
    expect(adminCan(admin('DIRECTOR'), 'FINANCE')).toBe(true);
    expect(adminCan(admin('ACCOUNTANT', ['PAYMENTS']), 'FINANCE', 'PAYMENTS')).toBe(true);
    expect(adminCan(admin('ACCOUNTANT', ['PAYMENTS']), 'FINANCE')).toBe(false);
    expect(isDirector(admin('OTHER', ['STUDY']))).toBe(false);
  });
  it("profili yo'q admin va boshqa rollar — yo'q", () => {
    expect(adminCan({ role: 'ADMIN' }, 'STUDENTS')).toBe(false);
    expect(adminCan({ role: 'TEACHER', adminProfile: { position: 'DIRECTOR', permissions: [] } }, 'STUDENTS')).toBe(false);
    expect(adminCan(null, 'STUDENTS')).toBe(false);
  });
});
