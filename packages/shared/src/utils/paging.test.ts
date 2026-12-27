import { describe, expect, it } from 'vitest';
import { CHAT_PAGE, mergeMessages, pageNumbers, uniqById } from './paging';

describe('pageNumbers', () => {
  it('kam sahifa — hammasi', () => {
    expect(pageNumbers(1, 1)).toEqual([1]);
    expect(pageNumbers(2, 3)).toEqual([1, 2, 3]);
  });
  it('ko‘p sahifa — chekkalar va atrofi', () => {
    expect(pageNumbers(1, 20)).toEqual([1, 2, null, 20]);
    expect(pageNumbers(10, 20)).toEqual([1, null, 9, 10, 11, null, 20]);
    expect(pageNumbers(20, 20)).toEqual([1, null, 19, 20]);
  });
  it('bitta raqam o‘rniga «…» qo‘yilmaydi', () => expect(pageNumbers(4, 20)).toEqual([1, 2, 3, 4, 5, null, 20]));
});

it('uniqById', () => expect(uniqById([{ id: 'a' }, { id: 'b' }, { id: 'a' }])).toEqual([{ id: 'a' }, { id: 'b' }]));

describe('mergeMessages', () => {
  const msgs = (from: number, n: number) => Array.from({ length: n }, (_, i) => ({ id: `m${from + i}`, createdAt: new Date(1e12 + (from + i) * 1000).toISOString() }));
  it('eskilari saqlanadi, orada bo‘shliq va takror yo‘q', () => {
    expect(mergeMessages(msgs(0, 100), msgs(53, CHAT_PAGE))).toEqual(msgs(0, 103));
  });
  it('o‘chirilgan xabar qolmaydi', () => {
    const latest = msgs(49, CHAT_PAGE + 1).filter((m) => m.id !== 'm70');
    expect(mergeMessages(msgs(0, 100), latest).some((m) => m.id === 'm70')).toBe(false);
  });
  it('tutashmasa — faqat yangilari', () => expect(mergeMessages(msgs(0, 50), msgs(200, CHAT_PAGE))).toEqual(msgs(200, CHAT_PAGE)));
  it('qisqa chat — hammasi shu', () => expect(mergeMessages(msgs(0, 10), msgs(0, 9))).toEqual(msgs(0, 9)));
});
