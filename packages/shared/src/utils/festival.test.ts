import { describe, expect, it } from 'vitest';
import { uz } from '../messages/uz';
import { festivalMessageSchema } from '../schemas';
import { festivalOn } from './festival';

const none = { ramazon: null, qurbon: null };

describe('festivalOn', () => {
  it('yangi yil — 25-dekabrdan 2-yanvargacha, yil almashsa ham', () => {
    expect(['2026-12-24', '2026-12-25', '2026-12-31', '2027-01-02', '2027-01-03'].map((d) => festivalOn(d, none))).toEqual([null, 'NEW_YEAR', 'NEW_YEAR', 'NEW_YEAR', null]);
  });
  it('sanasi doimiy bayramlar', () => {
    expect(['2027-03-08', '2027-03-21', '2027-05-09', '2027-09-01', '2027-10-01', '2027-12-08', '2027-07-15'].map((d) => festivalOn(d, none))).toEqual([
      'WOMEN', 'NAVROZ', 'MEMORY', 'INDEPENDENCE', 'TEACHERS', 'CONSTITUTION', null,
    ]);
  });
  it('hayit kiritilgan kundan 3 kun, boshqa bayramdan ustun', () => {
    const h = { ramazon: '2027-03-20', qurbon: '2027-05-31' };
    expect(['2027-03-19', '2027-03-20', '2027-03-22', '2027-03-23'].map((d) => festivalOn(d, h))).toEqual(['NAVROZ', 'RAMAZON', 'RAMAZON', null]);
    expect(['2027-05-30', '2027-06-02', '2027-06-03'].map((d) => festivalOn(d, h))).toEqual([null, 'QURBON', null]);
  });
});

describe('bayram matni', () => {
  it('standart matnlar admin formasi chegarasiga sig\'adi, bo\'sh matn rad', () => {
    for (const { title, text } of Object.values(uz.festival)) expect(festivalMessageSchema.parse({ title, text })).toEqual({ title, text });
    expect(festivalMessageSchema.safeParse({ title: '  ', text: 'a' }).success).toBe(false);
  });
});
