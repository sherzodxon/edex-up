import { randomUUID } from 'node:crypto';
import { prisma } from '@edex/db';
import { addMonths, currentMonth, formatMonth, monthOf, monthRange, uz } from '@edex/shared';
import { alertError } from '../lib/alert';
import { paidBy, pickPaymentRule } from './coin-rules';
import { notifyLater } from './notify';

const live = { voidedAt: null };
const awardKey = (studentId: string, month: string) => `pay:${studentId}:${month}`;

/** Fon rejimida: coin xatosi to'lov yoki hisoblashni to'xtatmasin. */
export const coinsLater = (p: Promise<unknown>) => void p.catch((e) => alertError('payment-coins', e));

/**
 * O'quvchining oy bo'yicha qarzi va to'lovlari. Faqat shu oy hisoblanganlar (oylik > 0).
 * Shu oydagi qo'lda yozilgan qo'shimcha hisob (kitob va h.k.) muddatga ta'sir qilmaydi; eski oylar qarzi — ta'sir qiladi.
 */
async function monthFinance(month: string, studentId?: string) {
  const { start, end } = monthRange(month);
  const only = studentId ? { studentId } : {};
  const billed = await prisma.charge.findMany({ where: { ...live, ...only, month, kind: 'MONTHLY', amount: { gt: 0 } }, select: { studentId: true }, distinct: ['studentId'] });
  const ids = billed.flatMap((b) => b.studentId ?? []);
  const [owed, before, inMonth] = await Promise.all([
    prisma.charge.groupBy({
      by: ['studentId'],
      where: { ...live, studentId: { in: ids }, OR: [{ month: { lt: month } }, { month, kind: { in: ['MONTHLY', 'EXCUSED', 'FROZEN'] } }] },
      _sum: { amount: true },
    }),
    prisma.payment.groupBy({ by: ['studentId'], where: { ...live, studentId: { in: ids }, paidAt: { lt: start } }, _sum: { amount: true } }),
    prisma.payment.findMany({ where: { ...live, studentId: { in: ids }, paidAt: { gte: start, lt: end } }, select: { studentId: true, amount: true, paidAt: true } }),
  ]);
  const paidBefore = new Map(before.map((b) => [b.studentId, b._sum.amount ?? 0]));
  return owed.map((o) => ({
    studentId: o.studentId!,
    owed: (o._sum.amount ?? 0) - (paidBefore.get(o.studentId) ?? 0),
    payments: inMonth.filter((p) => p.studentId === o.studentId).map((p) => ({ amount: p.amount, at: p.paidAt })),
  }));
}

/** Muddatigacha to'laganlarga coin — oyiga bir marta (`dedupeKey`), eng erta mos muddat bo'yicha. Takror chaqirish xavfsiz. */
export async function syncPaymentCoins(month: string, studentId?: string) {
  const rules = await prisma.coinRule.findMany({
    where: { kind: 'PAYMENT_ON_TIME', isActive: true },
    select: { id: true, name: true, amount: true, minPercent: true, createdAt: true },
  });
  if (!rules.length) return;
  const awards = (await monthFinance(month, studentId)).flatMap((s) => {
    const rule = pickPaymentRule(rules, month, s.owed, s.payments);
    return rule ? [{ studentId: s.studentId, rule }] : [];
  });
  if (!awards.length) return;
  const made = await prisma.coinTransaction.createManyAndReturn({
    data: awards.map(({ studentId: sid, rule }) => ({
      id: randomUUID(),
      studentId: sid,
      amount: rule.amount,
      kind: 'RULE' as const,
      reason: `${rule.name} · ${formatMonth(month)}`,
      ruleId: rule.id,
      dedupeKey: awardKey(sid, month),
    })),
    skipDuplicates: true,
    select: { studentId: true, amount: true, reason: true },
  });
  for (const t of made)
    notifyLater([t.studentId], { kind: 'COIN', title: uz.notify.coinTitle(t.amount), body: t.reason, data: { screen: 'coins' } });
}

/** To'lov yozildi: to'lov oyi va joriy oy (oldingi sana bilan kiritilgan to'lov eski qarzni yopishi mumkin). */
export async function paymentCoinsAfterPayment(studentId: string, paidAt: Date) {
  for (const m of new Set([monthOf(paidAt), currentMonth()])) await syncPaymentCoins(m, studentId);
}

/** To'lov bekor qilindi: endi muddatida to'lamagan bo'lib qolgan oylar coini ham bekor bo'ladi. */
export async function paymentCoinsAfterVoid(paymentId: string) {
  const p = await prisma.payment.findUnique({ where: { id: paymentId }, select: { studentId: true, paidAt: true } });
  if (!p?.studentId) return;
  const { studentId } = p;
  const last = addMonths(currentMonth(), 1);
  for (let m = monthOf(p.paidAt); m <= last; m = addMonths(m, 1)) {
    const award = await prisma.coinTransaction.findUnique({
      where: { dedupeKey: awardKey(studentId, m) },
      select: { id: true, voidedAt: true, rule: { select: { minPercent: true } } },
    });
    // admin o'zi bekor qilgan bo'lsa — qayta berilmaydi
    if (!award || award.voidedAt) continue;
    const [s] = await monthFinance(m, studentId);
    if (!s || paidBy(m, award.rule?.minPercent ?? 31, s.owed, s.payments)) continue;
    await prisma.coinTransaction.updateMany({
      where: { id: award.id, voidedAt: null },
      data: { voidedAt: new Date(), voidReason: uz.coins.paymentVoided, dedupeKey: null },
    });
    await syncPaymentCoins(m, studentId);
  }
}
