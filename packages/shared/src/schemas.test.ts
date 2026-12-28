import { describe, expect, it } from 'vitest';
import { coinRuleCreateSchema, coinRuleUpdateSchema, passwordSheetSchema, phoneSchema, staffTaskCreateSchema, staffTaskUpdateSchema, submissionPartsSchema, leadConvertSchema, studentLeaveSchema } from './schemas';
import { uz } from './messages/uz';

describe('zod 4 sxemalar', () => {
  it("PATCH: yuborilmagan maydonga default qo'yilmaydi", () => {
    expect(coinRuleUpdateSchema.parse({ amount: 5 })).toEqual({ amount: 5 });
  });
  it("yaratishda default qo'yiladi", () => {
    expect(coinRuleCreateSchema.parse({ name: 'x', amount: 5 })).toMatchObject({ kind: 'MANUAL', isActive: true });
  });
  it("maydon yo'q — «majburiy», noto'g'ri tur — butun son xatosi", () => {
    const r = coinRuleCreateSchema.safeParse({ amount: 'a' });
    expect(r.success).toBe(false);
    const f = r.error!.flatten().fieldErrors as Record<string, string[]>;
    expect(f.name?.[0]).toBe(uz.errors.required);
    expect(f.amount?.[0]).toBe(uz.errors.integer);
  });
  it('telefon normallashadi', () => expect(phoneSchema.parse('90 111 22 01')).toBe('+998901112201'));
  it('havola faqat http(s)', () => {
    expect(submissionPartsSchema.safeParse({ url: 'javascript:alert(1)' }).success).toBe(false);
    expect(submissionPartsSchema.safeParse({ url: 'https://figma.com/x' }).success).toBe(true);
  });
});

describe("zod: yo'q maydon", () => {
  it("custom xatosiz maydonda ham o'zbekcha", async () => {
    const { loginSchema } = await import('./schemas');
    const f = loginSchema.safeParse({}).error!.flatten().fieldErrors as Record<string, string[]>;
    expect(f.password?.[0]).toBe(uz.errors.required);
  });
});

describe('passwordSheetSchema', () => {
  it("takror id bitta, bo'sh va 100 dan ko'p — rad", () => {
    expect(passwordSheetSchema.parse({ userIds: ['a', 'a', 'b'] }).userIds).toEqual(['a', 'b']);
    expect(passwordSheetSchema.safeParse({ userIds: [] }).success).toBe(false);
    expect(passwordSheetSchema.safeParse({ userIds: Array.from({ length: 101 }, (_, i) => `u${i}`) }).success).toBe(false);
  });
});

describe('xodim vazifasi', () => {
  const task = { title: 'x', dueDate: '2099-01-01', assigneeIds: ['a'] };
  it("berishda muddat o'tgan kun bo'lmaydi va kamida bitta xodim kerak", () => {
    expect(staffTaskCreateSchema.safeParse(task).success).toBe(true);
    expect(staffTaskCreateSchema.safeParse({ ...task, dueDate: '2020-01-01' }).success).toBe(false);
    expect(staffTaskCreateSchema.safeParse({ ...task, assigneeIds: [] }).success).toBe(false);
  });
  it("tahrirlashda muddati o'tgan vazifaning nomini ham saqlash mumkin", () => {
    expect(staffTaskUpdateSchema.parse({ title: 'y', dueDate: '2020-01-01' })).toEqual({ title: 'y', dueDate: '2020-01-01' });
  });
});

describe('lid va guruhdan chiqish', () => {
  it("familiyasiz lid ham guruhga qo'shiladi", () => {
    expect(leadConvertSchema.parse({ groupId: 'g', firstName: 'Ali', phone: '901234567' })).toMatchObject({ firstName: 'Ali', lastName: '' });
  });
  it("lidlarga qaytarish faqat so'ralganda", () => {
    const d = { groupId: 'g', fromCenter: false, reason: 'EXAM_FAILED' };
    expect(studentLeaveSchema.parse(d).toLead).toBe(false);
    expect(studentLeaveSchema.parse({ ...d, toLead: true }).toLead).toBe(true);
  });
});
