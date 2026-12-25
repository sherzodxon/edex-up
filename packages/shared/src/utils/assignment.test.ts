import { describe, expect, it } from 'vitest';
import { submissionsClosed } from './assignment';

describe('submissionsClosed', () => {
  const now = new Date('2026-12-25T10:00:00Z');
  const past = '2026-12-25T09:59:59Z';
  const future = '2026-12-25T10:00:01Z';
  it('kechikkan qabul qilinsa hech qachon yopilmaydi', () => {
    expect(submissionsClosed({ acceptLate: true, dueAt: past }, now)).toBe(false);
    expect(submissionsClosed({ acceptLate: true, dueAt: null }, now)).toBe(false);
  });
  it('qabul qilinmasa — faqat muddatdan keyin, muddatsizda darhol', () => {
    expect(submissionsClosed({ acceptLate: false, dueAt: future }, now)).toBe(false);
    expect(submissionsClosed({ acceptLate: false, dueAt: new Date(past) }, now)).toBe(true);
    expect(submissionsClosed({ acceptLate: false, dueAt: null }, now)).toBe(true);
  });
});
