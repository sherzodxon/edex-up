import { describe, expect, it } from 'vitest';
import { leadLoseSchema, leadUpdateSchema } from '../schemas';
import { placeBefore } from './leads';

describe('placeBefore', () => {
  const ids = ['a', 'b', 'c', 'd'];
  it('ustun ichida', () => {
    expect(placeBefore(ids, 'd', 'a')).toEqual(['d', 'a', 'b', 'c']);
    expect(placeBefore(ids, 'a', 'd')).toEqual(['b', 'c', 'a', 'd']);
    expect(placeBefore(ids, 'b', null)).toEqual(['a', 'c', 'd', 'b']);
    expect(placeBefore(ids, 'b', 'b')).toEqual(ids);
  });
  it("boshqa ustundan; qo'shnisi yo'qolgan bo'lsa oxiriga", () => {
    expect(placeBefore(ids, 'x', 'c')).toEqual(['a', 'b', 'x', 'c', 'd']);
    expect(placeBefore([], 'x', null)).toEqual(['x']);
    expect(placeBefore(ids, 'x', 'gone')).toEqual([...ids, 'x']);
  });
});

it("lid sxemalari: yuborilmagan maydon o'zgarmaydi, «Boshqa» sababga izoh shart", () => {
  expect(leadUpdateSchema.parse({ school: '5-maktab' })).toEqual({ school: '5-maktab' });
  expect(leadUpdateSchema.parse({ lastName: null })).toEqual({ lastName: '' });
  expect(leadLoseSchema.safeParse({ reason: 'OTHER' }).success).toBe(false);
  expect(leadLoseSchema.safeParse({ reason: 'PRICE' }).success).toBe(true);
});
