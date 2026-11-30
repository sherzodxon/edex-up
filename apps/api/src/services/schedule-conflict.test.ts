import { describe, expect, it } from 'vitest';
import { findConflicts, type SlotLike } from './schedule-conflict';

const base: SlotLike = {
  id: 'x', groupId: 'g1', groupName: 'DS-1', weekday: 1, startTime: '14:00', endTime: '16:00', roomId: 'r1', teacherId: 't1',
};
const slot = (o: Partial<SlotLike>): SlotLike => ({ ...base, ...o });

describe("jadval to'qnashuvi", () => {
  const existing = [base];

  it('bir xona, kesishgan vaqt — xona band', () => {
    const c = findConflicts(slot({ id: undefined, groupId: 'g2', teacherId: 't2', startTime: '15:00', endTime: '17:00' }), existing);
    expect(c).toHaveLength(1);
    expect(c[0].kind).toBe('room');
  });

  it('boshqa xona, bir ustoz — ustoz band', () => {
    const c = findConflicts(slot({ id: undefined, groupId: 'g2', roomId: 'r2', startTime: '13:00', endTime: '14:30' }), existing);
    expect(c[0]?.kind).toBe('teacher');
  });

  it("vaqtlar faqat tegsa (16:00 = 16:00) to'qnashuv yo'q", () => {
    expect(findConflicts(slot({ id: undefined, startTime: '16:00', endTime: '17:00' }), existing)).toEqual([]);
  });

  it("boshqa kun — to'qnashuv yo'q", () => {
    expect(findConflicts(slot({ id: undefined, weekday: 2 }), existing)).toEqual([]);
  });

  it("boshqa xona va boshqa ustoz — to'qnashuv yo'q", () => {
    expect(findConflicts(slot({ id: undefined, groupId: 'g2', roomId: 'r2', teacherId: 't2' }), existing)).toEqual([]);
  });

  it("xonasiz slot faqat ustoz bo'yicha tekshiriladi", () => {
    expect(findConflicts(slot({ id: undefined, groupId: 'g2', roomId: null, teacherId: 't2' }), existing)).toEqual([]);
  });

  it("ustozsiz guruh faqat xona bo'yicha tekshiriladi", () => {
    expect(findConflicts(slot({ id: undefined, groupId: 'g2', roomId: 'r2', teacherId: null }), [slot({ teacherId: null })])).toEqual([]);
  });

  it("slot o'zi bilan to'qnashmaydi (tahrirlash)", () => {
    expect(findConflicts(base, existing)).toEqual([]);
  });
});
