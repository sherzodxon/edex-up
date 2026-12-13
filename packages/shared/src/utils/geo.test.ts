import { describe, expect, it } from 'vitest';
import { checkPlace, distanceM, lateTeachers, teacherLate } from './geo';

const branch = { latitude: 41.311081, longitude: 69.240562 };

describe('geo', () => {
  it('distanceM', () => {
    expect(distanceM(branch, branch)).toBe(0);
    // 0.001° kenglik ≈ 111 m
    expect(distanceM(branch, { ...branch, latitude: branch.latitude + 0.001 })).toBeGreaterThanOrEqual(110);
    expect(distanceM(branch, { ...branch, latitude: branch.latitude + 0.001 })).toBeLessThanOrEqual(112);
  });

  it('checkPlace: keldim ichida, ketdim tashqarida', () => {
    expect(checkPlace('IN', 100, 20, 150)).toBeNull();
    expect(checkPlace('IN', 151, 20, 150)).toBe('OUTSIDE');
    expect(checkPlace('OUT', 150, 20, 150)).toBe('INSIDE');
    expect(checkPlace('OUT', 400, 20, 150)).toBeNull();
    expect(checkPlace('IN', 10, 101, 150)).toBe('INACCURATE');
  });

  it('teacherLate: birinchi darsdan, mezon bilan', () => {
    expect(teacherLate(['14:00', '09:00'], 9 * 60 + 5, 10)).toBeNull();
    expect(teacherLate(['14:00', '09:00'], 9 * 60 + 25, 10)).toBe(25);
    expect(teacherLate(['09:00'], 9 * 60 + 25, null)).toBeNull();
    expect(teacherLate([], 600, 10)).toBeNull();
  });

  it('lateTeachers: bitta ustozga bitta, kelganlar va tugagan darslar yo\'q', () => {
    const slots = [
      { teacherId: 'a', startTime: '09:00', endTime: '10:30' },
      { teacherId: 'a', startTime: '09:30', endTime: '11:00' },
      { teacherId: 'b', startTime: '09:00', endTime: '10:30' },
      { teacherId: 'c', startTime: '08:00', endTime: '09:00' },
      { teacherId: null, startTime: '09:00', endTime: '10:30' },
    ];
    const r = lateTeachers(slots, 9 * 60 + 40, 10, new Set(['b']));
    expect(r).toEqual([slots[0]]);
    expect(lateTeachers(slots, 9 * 60 + 5, 10, new Set())).toEqual([]);
  });
});
