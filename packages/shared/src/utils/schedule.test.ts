import { describe, expect, it } from 'vitest';
import { busyShare, dragTimes, findConflicts, lanesOf, mergeSlots, type SlotLike } from './schedule';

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

describe('xona jadvali', () => {
  it("bir xil vaqtli kunlar bitta yozuvga yig'iladi, boshqa vaqtdagisi alohida", () => {
    const m = mergeSlots([slot({ id: 'c', weekday: 5 }), slot({ id: 'a' }), slot({ id: 'b', weekday: 3, startTime: '15:00', endTime: '17:00' })]);
    expect(m.map((x) => x.map((s) => s.id))).toEqual([['a', 'c'], ['b']]);
  });
  it("kesishgan darslar ikki yo'lakda, ketma-ketlari bittada", () => {
    const at = (startTime: string, endTime: string) => ({ startTime, endTime });
    const r = lanesOf([at('15:00', '17:00'), at('14:00', '16:00'), at('16:00', '18:00')]);
    expect([r.lanes, r.placed.map((p) => p.lane)]).toEqual([2, [0, 1, 0]]);
  });
  const t = { startTime: '14:00', endTime: '15:30' };
  const drag = (d: number, edge: 'start' | 'end' | null = null) => Object.values(dragTimes(t, d, edge, 480, 1200)).join('-');
  it('surish: 15 daqiqaga yaxlitlanadi, davomiyligi saqlanadi, chegaradan chiqmaydi', () => {
    expect([drag(5), drag(38), drag(-1000), drag(1000)]).toEqual(['14:00-15:30', '14:45-16:15', '08:00-09:30', '18:30-20:00']);
  });
  it('chetidan tortish: kamida 30 daqiqa qoladi', () => {
    expect([drag(30, 'end'), drag(-500, 'end'), drag(500, 'start'), drag(-30, 'start')]).toEqual(['14:00-16:00', '14:00-14:30', '15:00-15:30', '13:30-15:30']);
  });
  it('bandlik: ustma-ust dars bir marta, oynadan tashqarisi sanalmaydi', () => {
    const s = [slot({}), slot({ startTime: '15:00', endTime: '17:00' }), slot({ weekday: 3, startTime: '19:00', endTime: '21:00' })];
    expect(busyShare(s, [1], 480, 1200)).toBe(0.25);
    expect(busyShare(s, [1, 3], 480, 1200)).toBeCloseTo(240 / 1440);
    expect(busyShare([], [], 480, 1200)).toBe(0);
  });
});
