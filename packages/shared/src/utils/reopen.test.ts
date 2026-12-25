import { describe, expect, it } from 'vitest';
import { reopenError } from './reopen';

describe('testni qayta ochish', () => {
  it('ustoz — faqat birinchisini', () => {
    expect(reopenError(0, 'TEACHER')).toBeNull();
    expect(reopenError(1, 'TEACHER')).toBe('adminOnly');
  });
  it('admin — ikkinchisini ham, undan ko\'p hech kim', () => {
    expect(reopenError(0, 'ADMIN')).toBeNull();
    expect(reopenError(1, 'ADMIN')).toBeNull();
    expect(reopenError(2, 'ADMIN')).toBe('limit');
    expect(reopenError(2, 'TEACHER')).toBe('limit');
  });
});
