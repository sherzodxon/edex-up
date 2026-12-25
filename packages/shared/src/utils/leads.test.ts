import { describe, expect, it } from 'vitest';
import { leadApplySchema, leadLoseSchema, leadUpdateSchema } from '../schemas';
import { leadFunnel, placeBefore } from './leads';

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

describe('leadFunnel', () => {
  const S = ['a', 'b', 'c'];
  const counts = (r: ReturnType<typeof leadFunnel>) => r.map((x) => [x.reached, x.lost]);
  it("eng uzoq borgan bosqich sanaladi: o'tkazib yuborilgan va orqaga qaytgan ham", () => {
    expect(counts(leadFunnel(S, [{ status: 'OPEN', stageId: 'c', visited: ['a', 'c'] }]))).toEqual([[1, 0], [1, 0], [1, 0]]);
    expect(counts(leadFunnel(S, [{ status: 'OPEN', stageId: 'a', visited: ['a', 'b'] }]))).toEqual([[1, 0], [1, 0], [0, 0]]);
  });
  it("yutilgan — hamma bosqichda, yo'qotilgan — to'xtagan joyida", () => {
    const r = leadFunnel(S, [
      { status: 'WON', stageId: 'a', visited: ['a'] },
      { status: 'LOST', stageId: 'b', visited: ['a', 'b'] },
      { status: 'LOST', stageId: null, visited: ['ochirilgan'] },
    ]);
    expect(counts(r)).toEqual([[3, 1], [2, 1], [1, 0]]);
  });
  it("bo'sh", () => expect(counts(leadFunnel(S, []))).toEqual([[0, 0], [0, 0], [0, 0]]));
});

it("ariza: noma'lum manba — SITE, telefon normallashadi", () => {
  const d = leadApplySchema.parse({ firstName: 'Ali', phone: '90 123 45 67', source: 'xyz' });
  expect([d.source, d.phone, d.lastName]).toEqual(['SITE', '+998901234567', '']);
  expect(leadApplySchema.parse({ firstName: 'Ali', phone: '901234567' }).source).toBe('SITE');
});
