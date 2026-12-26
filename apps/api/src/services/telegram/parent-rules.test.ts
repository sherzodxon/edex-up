import { describe, expect, it } from 'vitest';
import { debtReminderDate, MAX_ATTEMPTS, sendOutcome, wantsAttendance, wantsMove } from './parent-rules';

describe('yuborish natijasi', () => {
  it('muvaffaqiyat', () => expect(sendOutcome({ ok: true, status: 200 }, 1)).toEqual({ kind: 'SENT' }));
  it('bot bloklangan yoki chat yo\'q', () => {
    expect(sendOutcome({ ok: false, status: 403 }, 1).kind).toBe('BLOCKED');
    expect(sendOutcome({ ok: false, status: 400, description: 'Bad Request: chat not found' }, 1).kind).toBe('BLOCKED');
  });
  it("429 — Telegram aytgan vaqtcha butun navbat kutadi, urinishlar tugasa ham yo'qolmaydi", () =>
    expect(sendOutcome({ ok: false, status: 429, retryAfter: 7 }, MAX_ATTEMPTS + 1)).toEqual({ kind: 'RETRY', afterMs: 7000, pause: true }));
  it('tarmoq va 5xx — kechiktirib qayta, oxirida to\'xtaydi', () => {
    expect(sendOutcome({ ok: false, status: 0 }, 1)).toEqual({ kind: 'RETRY', afterMs: 60_000, pause: false });
    expect(sendOutcome({ ok: false, status: 502 }, 4)).toEqual({ kind: 'RETRY', afterMs: 7_200_000, pause: false });
    expect(sendOutcome({ ok: false, status: 502 }, MAX_ATTEMPTS).kind).toBe('FAILED');
  });
  it('boshqa 4xx — qayta urinilmaydi', () => expect(sendOutcome({ ok: false, status: 400, description: "can't parse" }, 1).kind).toBe('FAILED'));
});

describe('davomat xabari', () => {
  it('kelmadi, kechikdi — yuboriladi; takrori — yo\'q', () => {
    expect(wantsAttendance('ABSENT', false, 'a', undefined)).toBe(true);
    expect(wantsAttendance('LATE', false, 'l', 'a')).toBe(true);
    expect(wantsAttendance('ABSENT', false, 'a', 'a')).toBe(false);
  });
  it("keldi — Face ID/lokatsiyada, ustoz qo'ysa faqat tuzatish sifatida", () => {
    expect(wantsAttendance('PRESENT', true, 'p', undefined)).toBe(true);
    expect(wantsAttendance('PRESENT', false, 'p', undefined)).toBe(false);
    expect(wantsAttendance('PRESENT', false, 'p', 'a')).toBe(true);
  });
});

describe("dars ko'chirilgani haqida xabar", () => {
  it("ko'chirish — yuboriladi, takrori — yo'q", () => {
    expect(wantsMove(false, 'a', undefined)).toBe(true);
    expect(wantsMove(false, 'b', 'a')).toBe(true);
    expect(wantsMove(false, 'a', 'a')).toBe(false);
  });
  it("bekor qilish — faqat avval xabar olganlarga", () => {
    expect(wantsMove(true, 'c', undefined)).toBe(false);
    expect(wantsMove(true, 'c', 'a')).toBe(true);
    expect(wantsMove(true, 'c', 'c')).toBe(false);
  });
});

describe('qarz eslatmasi (Tashkent vaqti)', () => {
  it('5, 15, 25 — 10:00 dan 20:00 gacha', () => {
    expect(debtReminderDate(new Date('2026-12-15T05:00:00Z'))).toBe('2026-12-15');
    expect(debtReminderDate(new Date('2026-12-15T04:59:00Z'))).toBeNull();
    expect(debtReminderDate(new Date('2026-12-15T15:00:00Z'))).toBeNull();
    expect(debtReminderDate(new Date('2026-12-14T21:00:00Z'))).toBeNull();
    expect(debtReminderDate(new Date('2026-12-16T06:00:00Z'))).toBeNull();
  });
});
