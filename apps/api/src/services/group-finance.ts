/** Bitta guruhning moliyasi: oy bo'yicha hisoblangan va tushgan, o'quvchilar balansi (faqat shu guruh yozuvlari bo'yicha). */
import type { z } from 'zod';
import { Prisma, prisma } from '@edex/db';
import { addMonths, dayOf, monthRange, uz, type GroupFinance, type MemberStatus, type monthlySumsSchema } from '@edex/shared';
import { audit } from '../lib/audit';
import { HttpError, notFound } from '../lib/http';
import { generateCharges } from './charges';
import { coinsLater, syncPaymentCoins } from './payment-coins';

type Row = {
  id: string; firstName: string; lastName: string; current: boolean; status: MemberStatus; activatedAt: Date | null; discountPercent: number; teacherPercent: number | null;
  monthly: number | null; charged: number; paid: number; balance: number;
};

export async function groupFinance(groupId: string, month: string, full: boolean): Promise<GroupFinance> {
  const { start, end } = monthRange(month);
  const inMonth = Prisma.sql`"paidAt" >= ${start.toISOString()}::timestamp AND "paidAt" < ${end.toISOString()}::timestamp`;
  const [group, rows, [money]] = await Promise.all([
    prisma.group.findUnique({ where: { id: groupId }, select: { id: true } }),
    // guruhdan chiqqanlar — faqat shu oyda yozuvi yoki yopilmagan hisobi bo'lsa
    prisma.$queryRaw<Row[]>`
      WITH c AS (
        SELECT "studentId", sum(amount) FILTER (WHERE month = ${month} AND kind = 'MONTHLY')::float8 AS monthly,
          coalesce(sum(amount) FILTER (WHERE month = ${month} AND kind <> 'OPENING'), 0)::float8 AS charged, sum(amount)::float8 AS total
        FROM "Charge" WHERE "groupId" = ${groupId} AND "voidedAt" IS NULL GROUP BY 1
      ), p AS (
        SELECT "studentId", coalesce(sum(amount) FILTER (WHERE ${inMonth}), 0)::float8 AS paid, sum(amount)::float8 AS total
        FROM "Payment" WHERE "groupId" = ${groupId} AND "voidedAt" IS NULL GROUP BY 1
      )
      SELECT u.id, u."firstName", u."lastName", gs."leftAt" IS NULL AS current, gs.status::text AS status, gs."activatedAt", gs."discountPercent", gs."teacherPercent",
        c.monthly, coalesce(c.charged, 0) AS charged, coalesce(p.paid, 0) AS paid, coalesce(p.total, 0) - coalesce(c.total, 0) AS balance
      FROM "GroupStudent" gs JOIN "User" u ON u.id = gs."studentId" LEFT JOIN c ON c."studentId" = u.id LEFT JOIN p ON p."studentId" = u.id
      WHERE gs."groupId" = ${groupId} AND (gs."leftAt" IS NULL OR coalesce(c.charged, 0) <> 0 OR coalesce(p.paid, 0) <> 0 OR coalesce(p.total, 0) <> coalesce(c.total, 0))
      ORDER BY (gs."leftAt" IS NULL) DESC, u."firstName", u."lastName", u.id`,
    prisma.$queryRaw<{ charged: number; paid: number; share: number }[]>`
      SELECT (SELECT coalesce(sum(amount), 0)::float8 FROM "Charge" WHERE "groupId" = ${groupId} AND "voidedAt" IS NULL AND month = ${month} AND kind <> 'OPENING') AS charged,
        coalesce(sum(amount), 0)::float8 AS paid, coalesce(sum(floor(amount::float8 * "teacherPercent" / 100)), 0)::float8 AS share
      FROM "Payment" WHERE "groupId" = ${groupId} AND "voidedAt" IS NULL AND ${inMonth}`,
  ]);
  if (!group) throw notFound();
  const debts = rows.filter((r) => r.balance < 0);
  return {
    month,
    charged: money.charged,
    paid: money.paid,
    debt: -debts.reduce((s, r) => s + r.balance, 0),
    debtors: debts.length,
    teacherShare: full ? money.share : null,
    rows: rows.map(({ id, firstName, lastName, activatedAt, teacherPercent, ...r }) => ({
      ...r,
      student: { id, firstName, lastName },
      activatedAt: activatedAt && dayOf(activatedAt),
      teacherPercent: full ? teacherPercent : null,
    })),
  };
}

/**
 * Oylik summasini o'zgartirish: yozuv tahrirlanmaydi — eskisi sababi bilan bekor bo'ladi, yangisi yoziladi.
 * Muzlatilgan kunlar ayirmasi yangi summadan qayta hisoblanadi, sababli darslarniki o'zgarmaydi.
 */
export async function setMonthlySums(groupId: string, actorId: string, d: z.infer<typeof monthlySumsSchema>) {
  const ids = d.items.map((i) => i.studentId);
  if (new Set(ids).size !== ids.length) throw new HttpError(400, uz.errors.validation);
  await prisma.$transaction(
    async (tx) => {
      // oyni hisoblash bilan bir vaqtda ketsa oylik ikkilanib qolmasin
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('charges'))`;
      const next = new Date(`${addMonths(d.month, 1)}-01`);
      const [group, members, old] = await Promise.all([
        tx.group.findUnique({ where: { id: groupId }, select: { name: true } }),
        tx.groupStudent.findMany({ where: { groupId, studentId: { in: ids }, activatedAt: { lt: next } }, select: { studentId: true, discountPercent: true } }),
        tx.charge.findMany({ where: { groupId, studentId: { in: ids }, month: d.month, kind: 'MONTHLY', voidedAt: null }, select: { id: true, studentId: true, amount: true } }),
      ]);
      if (!group) throw notFound();
      if (members.length !== ids.length) throw new HttpError(400, uz.groupFinance.notActivated);
      const discountOf = new Map(members.map((m) => [m.studentId, m.discountPercent]));
      const oldOf = new Map(old.map((c) => [c.studentId, c]));
      const changed = d.items.filter((i) => oldOf.get(i.studentId)?.amount !== i.amount);
      if (!changed.length) return;
      const studentIds = changed.map((i) => i.studentId);
      await tx.charge.updateMany({
        where: { groupId, studentId: { in: studentIds }, month: d.month, kind: { in: ['MONTHLY', 'FROZEN'] }, voidedAt: null },
        data: { voidedAt: new Date(), voidReason: d.reason },
      });
      await tx.charge.createMany({
        data: changed.map((i) => ({
          kind: 'MONTHLY' as const, studentId: i.studentId, groupId, groupName: group.name, month: d.month, amount: i.amount,
          // 100% imtiyozli o'quvchiga qo'lda yozilgan summa — chegirmasiz
          discountPercent: discountOf.get(i.studentId)! % 100, note: d.reason, createdById: actorId,
        })),
      });
      await generateCharges(tx, d.month, actorId, { groupId, studentIds });
      await audit(tx, actorId, 'charge.setMonthly', 'Group', groupId, { month: d.month, reason: d.reason, items: changed.map((i) => ({ ...i, from: oldOf.get(i.studentId)?.amount ?? null })) });
    },
    { timeout: 30_000, maxWait: 10_000 },
  );
  coinsLater(syncPaymentCoins(d.month));
}
