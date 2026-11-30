import { describe, expect, it } from 'vitest';
import { matchingGroups, parseDeviceKey, tashkentMoment } from './rules';

// 2026-11-30 — dushanba. 14:00 Tashkent = 09:00 UTC
const slots = [
  { groupId: 'ds', weekday: 1, startTime: '14:00', endTime: '16:00' },
  { groupId: 'en', weekday: 2, startTime: '10:00', endTime: '11:30' },
];
const at = (utc: string) => new Date(utc);

describe('Face ID: dars vaqtiga moslash', () => {
  it('Tashkent vaqti', () => {
    expect(tashkentMoment(at('2026-11-30T09:05:00Z'))).toEqual({ date: '2026-11-30', weekday: 1, minute: 14 * 60 + 5 });
  });
  it('dars ichida — mos', () => expect(matchingGroups(slots, at('2026-11-30T09:30:00Z'))).toEqual(['ds']));
  it('60 daqiqa oldin — mos', () => expect(matchingGroups(slots, at('2026-11-30T08:00:00Z'))).toEqual(['ds']));
  it('61 daqiqa oldin — mos emas', () => expect(matchingGroups(slots, at('2026-11-30T07:59:00Z'))).toEqual([]));
  it('kechikib kelsa ham (dars tugaguncha) — mos', () => expect(matchingGroups(slots, at('2026-11-30T10:59:00Z'))).toEqual(['ds']));
  it('dars tugagandan keyin — mos emas', () => expect(matchingGroups(slots, at('2026-11-30T11:01:00Z'))).toEqual([]));
  it('boshqa kun — mos emas', () => expect(matchingGroups(slots, at('2026-12-01T09:30:00Z'))).toEqual([]));
});

describe('qurilma kaliti', () => {
  it('ajratadi', () => expect(parseDeviceKey('dev1.abc.def')).toEqual({ deviceId: 'dev1', secret: 'abc.def' }));
  it("noto'g'ri", () => {
    expect(parseDeviceKey(undefined)).toBeNull();
    expect(parseDeviceKey('nodot')).toBeNull();
  });
});
