import { describe, expect, it } from 'vitest';
import {
  FOUNDATION_COUNT,
  FOUNDATION_RETAKE_AFTER_MS,
  type FoundationSection,
  foundationAllows,
  foundationCanStart,
  foundationFinal,
  foundationVerdict,
  pickFoundationQuestions,
  scoreFoundation,
  showPersonalFoundation,
} from './foundation';

const bank = (lit: number, prog: number, cyber: number) => [
  ...Array.from({ length: lit }, (_, i) => ({ id: `l${i}`, section: 'LITERACY' as FoundationSection })),
  ...Array.from({ length: prog }, (_, i) => ({ id: `p${i}`, section: 'PROGRAMMING' as FoundationSection })),
  ...Array.from({ length: cyber }, (_, i) => ({ id: `c${i}`, section: 'CYBER' as FoundationSection })),
];

describe('savol tanlash', () => {
  it('5 / 10 / 10, takrorsiz', () => {
    const r = pickFoundationQuestions(bank(10, 20, 20), []);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.questions).toHaveLength(25);
    expect(new Set(r.questions.map((q) => q.id)).size).toBe(25);
    for (const s of ['LITERACY', 'PROGRAMMING', 'CYBER'] as const)
      expect(r.questions.filter((q) => q.section === s)).toHaveLength(FOUNDATION_COUNT[s]);
  });
  it('qayta topshirishda eski savollar tushmaydi', () => {
    const b = bank(10, 20, 20);
    const first = pickFoundationQuestions(b, []);
    if (!first.ok) throw new Error();
    const second = pickFoundationQuestions(b, first.questions.map((q) => q.id));
    if (!second.ok) throw new Error();
    const old = new Set(first.questions.map((q) => q.id));
    expect(second.questions.some((q) => old.has(q.id))).toBe(false);
  });
  it('yetmasa — qaysi bo\'lim', () => {
    expect(pickFoundationQuestions(bank(5, 9, 10), [])).toEqual({ ok: false, section: 'PROGRAMMING', need: 10, have: 9 });
    const b = bank(5, 10, 10);
    expect(pickFoundationQuestions(b, ['l0'])).toEqual({ ok: false, section: 'LITERACY', need: 5, have: 4 });
  });
});

describe('ball', () => {
  const qs = bank(5, 10, 10).map((q) => ({ ...q, options: [{ id: `${q.id}a`, isCorrect: true }, { id: `${q.id}b`, isCorrect: false }] }));
  it('bo\'limlar va jami (25 dan)', () => {
    const answers: Record<string, string> = {};
    for (const q of qs) answers[q.id] = q.id.startsWith('p') ? `${q.id}a` : q.id === 'l0' ? `${q.id}a` : `${q.id}b`;
    expect(scoreFoundation(qs, answers)).toEqual({ literacy: 20, programming: 100, cyber: 0, total: 44 });
  });
  it('javobsiz va boshqa savol varianti — noto\'g\'ri', () => {
    expect(scoreFoundation(qs, { l0: 'p0a' }).total).toBe(0);
  });
});

describe('xulosa', () => {
  it('≥70 — o\'tdi, yuqori yo\'nalish', () => {
    expect(foundationVerdict({ total: 70, programming: 80, cyber: 60 })).toEqual({ verdict: 'PASSED', tracks: ['PROGRAMMING'] });
    expect(foundationVerdict({ total: 92, programming: 90, cyber: 100 })).toEqual({ verdict: 'PASSED', tracks: ['CYBER'] });
    expect(foundationVerdict({ total: 80, programming: 80, cyber: 80 })).toEqual({ verdict: 'PASSED', tracks: ['PROGRAMMING', 'CYBER'] });
  });
  it('60..69 va bir yo\'nalish ≥70 — shartli', () => {
    expect(foundationVerdict({ total: 60, programming: 70, cyber: 50 })).toEqual({ verdict: 'CONDITIONAL', tracks: ['PROGRAMMING'] });
    expect(foundationVerdict({ total: 68, programming: 60, cyber: 90 })).toEqual({ verdict: 'CONDITIONAL', tracks: ['CYBER'] });
    expect(foundationVerdict({ total: 64, programming: 80, cyber: 70 })).toEqual({ verdict: 'CONDITIONAL', tracks: ['PROGRAMMING'] });
  });
  it('o\'tmadi', () => {
    expect(foundationVerdict({ total: 69, programming: 69, cyber: 69 })).toEqual({ verdict: 'FAILED', tracks: [] });
    expect(foundationVerdict({ total: 59, programming: 100, cyber: 20 })).toEqual({ verdict: 'FAILED', tracks: [] });
  });
});

describe('urinishlar', () => {
  const exam = { startsAt: new Date('2026-12-10T05:00:00Z'), endsAt: new Date('2026-12-10T13:00:00Z') };
  const fin = new Date('2026-12-10T06:00:00Z');
  const a1 = (total: number) => ({ number: 1, finished: true, finishedAt: fin, total });

  it('1-urinish faqat oyna ichida', () => {
    expect(foundationCanStart(exam, [], new Date('2026-12-10T04:59:00Z'))).toMatchObject({ ok: false, reason: 'notOpen' });
    expect(foundationCanStart(exam, [], new Date('2026-12-10T08:00:00Z'))).toEqual({ ok: true, number: 1 });
    expect(foundationCanStart(exam, [], new Date('2026-12-10T13:01:00Z'))).toEqual({ ok: false, reason: 'closed' });
  });
  it('davom etayotgan urinish bo\'lsa yangisi yo\'q', () => {
    expect(foundationCanStart(exam, [{ number: 1, finished: false, finishedAt: null, total: null }], fin)).toEqual({ ok: false, reason: 'inProgress' });
  });
  it('≥70 olgan qayta topshirmaydi', () => {
    expect(foundationCanStart(exam, [a1(70)], new Date('2026-12-12T00:00:00Z'))).toEqual({ ok: false, reason: 'passed' });
  });
  it('qayta — 12 soatdan keyin, oynadan keyin ham, bir marta', () => {
    const at = new Date(fin.getTime() + FOUNDATION_RETAKE_AFTER_MS);
    expect(foundationCanStart(exam, [a1(65)], new Date(at.getTime() - 1000))).toEqual({ ok: false, reason: 'wait', at });
    expect(foundationCanStart(exam, [a1(40)], at)).toEqual({ ok: true, number: 2 });
    expect(foundationCanStart(exam, [a1(40), { number: 2, finished: true, finishedAt: at, total: 50 }], new Date('2026-12-20T00:00:00Z'))).toEqual({ ok: false, reason: 'used' });
  });
  it('qoidabuzarlik bilan yopilgan test 12 soatdan keyin ham o\'zi ochilmaydi', () => {
    expect(foundationCanStart(exam, [{ ...a1(40), finishReason: 'VIOLATION' }], new Date('2026-12-12T00:00:00Z'))).toEqual({ ok: false, reason: 'violation' });
  });
  it('natija — oxirgi urinish (pastroq bo\'lsa ham)', () => {
    const a2 = { number: 2, finished: true, finishedAt: fin, total: 30 };
    expect(foundationFinal([a1(65), a2])).toBe(a2);
    expect(foundationFinal([a1(65), { ...a2, finished: false }])?.number).toBe(1);
    expect(foundationFinal([])).toBeNull();
  });
});

describe("yo'nalish guruhiga qo'shish sharti", () => {
  it("o'tgan — istalgan yo'nalishga, shartli — faqat tavsiya qilinganiga", () => {
    expect(foundationAllows([{ verdict: 'PASSED', tracks: ['CYBER'] }], 'PROGRAMMING')).toBe(true);
    const cond = [{ verdict: 'CONDITIONAL', tracks: ['CYBER'] }];
    expect(foundationAllows(cond, 'CYBER')).toBe(true);
    expect(foundationAllows(cond, 'PROGRAMMING')).toBe(false);
  });
  it("o'tmagan yoki topshirmagan — yo'q; bir imtihondan o'tgani yetarli", () => {
    expect(foundationAllows([], 'CYBER')).toBe(false);
    expect(foundationAllows([{ verdict: 'FAILED', tracks: [] }], 'CYBER')).toBe(false);
    expect(foundationAllows([{ verdict: 'FAILED', tracks: [] }, { verdict: 'PASSED', tracks: ['PROGRAMMING'] }], 'CYBER')).toBe(true);
  });
  it("guruhsiz imtihon kartasi: guruhda o'qiyotganga faqat qilinadigan ishi bo'lsa", () => {
    const done = { exam: {}, canStart: { ok: false as const, reason: 'passed' } };
    expect(showPersonalFoundation(undefined, false)).toBe(false);
    expect(showPersonalFoundation({ exam: null }, false)).toBe(false);
    expect(showPersonalFoundation(done, false)).toBe(true);
    expect(showPersonalFoundation(done, true)).toBe(false);
    expect(showPersonalFoundation({ exam: {}, canStart: { ok: true } }, true)).toBe(true);
  });
});
