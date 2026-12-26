import { describe, expect, it } from 'vitest';
import { adminRule } from './admin-access';

describe('adminRule', () => {
  it("jadvalda yo'q yo'l yoki metod — null (yopiq)", () => {
    expect(adminRule('GET', '/admin/yangi')).toBeNull();
    expect(adminRule('POST', '/admin/stats')).toBeNull();
    expect(adminRule('GET', '/admin/groups/1/students')).toBeNull();
    expect(adminRule('GET', '/admin/studentsx')).toBeNull();
  });
  it("qattiq yo'l yozilishini o'zgartirib aylanib o'tib bo'lmaydi", () => {
    for (const p of ['/admin/finance/payments/1/void', '/admin/finance/payments/1/void/', '/Admin/Finance/PAYMENTS/1/Void'])
      expect(adminRule('POST', p)).toEqual(['FINANCE']);
    for (const p of ['/admin/exams/limits', '/admin/exams/limits/', '/ADMIN/exams/Limits']) expect(adminRule('GET', p)).toBe('DIRECTOR');
    expect(adminRule('HEAD', '/admin/passwords')).toBe('DIRECTOR');
  });
  it("sir va pul: xarajat, oylik, umumiy hisobot — FINANCE; xodimlar va parollar — direktor", () => {
    for (const p of ['expenses', 'salaries', 'summary']) expect(adminRule('GET', `/admin/finance/${p}`)).toEqual(['FINANCE']);
    for (const p of ['staff', 'staff/1', 'passwords/reveal', 'ai-limits']) expect(adminRule('POST', `/admin/${p}`)).toBe('DIRECTOR');
    expect(adminRule('PATCH', '/admin/groups/1/students/2')).toEqual(['FINANCE']);
  });
});
