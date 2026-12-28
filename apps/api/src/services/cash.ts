import { Prisma, prisma } from '@edex/db';
import { formatSum, PAYMENT_METHODS, periodRange, uz, type CashDay, type CashLine, type PaymentMethod } from '@edex/shared';
import { audit } from '../lib/audit';
import { HttpError } from '../lib/http';
import { personSelect } from '../lib/selects';

type Tx = Prisma.TransactionClient;
const ts = (d: Date) => Prisma.sql`${d.toISOString()}::timestamp`;
const lockCash = (tx: Tx) => tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('cash'))::text`;
const cash = { voidedAt: null, method: 'CASH' } as const;

/** Kassadagi naqd pul: jami va `before` paytigacha. */
async function cashSums(db: Tx, before: Date) {
  const [r] = await db.$queryRaw<{ total: bigint | null; opening: bigint | null }[]>`
    SELECT sum(amount) AS total, sum(amount) FILTER (WHERE at < ${ts(before)}) AS opening FROM (
      SELECT amount::bigint AS amount, "paidAt" AS at FROM "Payment" WHERE method = 'CASH' AND "voidedAt" IS NULL
      UNION ALL SELECT -amount::bigint, "spentAt" FROM "Expense" WHERE method = 'CASH' AND "voidedAt" IS NULL
      UNION ALL SELECT -amount::bigint, "paidAt" FROM "TeacherPayout" WHERE method = 'CASH' AND "voidedAt" IS NULL
      UNION ALL SELECT amount::bigint, "createdAt" FROM "CashEntry" WHERE "voidedAt" IS NULL
    ) x`;
  return { total: Number(r.total ?? 0), opening: Number(r.opening ?? 0) };
}

/** Kunning jami: sanashdagi farq kirim-chiqimga qo'shilmaydi. */
export function dayTotals(opening: number, lines: Pick<CashLine, 'kind' | 'amount'>[]) {
  let income = 0;
  let outcome = 0;
  let difference = 0;
  for (const l of lines) {
    if (l.kind === 'COUNT') difference += l.amount;
    else if (l.amount > 0) income += l.amount;
    else outcome -= l.amount;
  }
  return { income, outcome, difference, closing: opening + income - outcome + difference };
}

/** Bitta kun (Tashkent) bo'yicha kassa. */
export async function cashDay(date: string): Promise<CashDay> {
  const { start, end } = periodRange({ from: date, to: date });
  const inDay = { gte: start, lt: end };
  const [sums, payments, expenses, payouts, entries, methods, last] = await Promise.all([
    cashSums(prisma, start),
    prisma.payment.findMany({ where: { ...cash, paidAt: inDay }, select: { id: true, amount: true, paidAt: true, studentName: true, groupName: true, note: true } }),
    prisma.expense.findMany({ where: { ...cash, spentAt: inDay }, select: { id: true, amount: true, spentAt: true, category: true, note: true } }),
    prisma.teacherPayout.findMany({ where: { ...cash, paidAt: inDay }, select: { id: true, amount: true, paidAt: true, teacherName: true, note: true } }),
    prisma.cashEntry.findMany({ where: { voidedAt: null, createdAt: inDay } }),
    prisma.payment.groupBy({ by: ['method'], where: { voidedAt: null, paidAt: inDay }, _sum: { amount: true } }),
    prisma.cashEntry.findFirst({ where: { voidedAt: null, kind: 'COUNT' }, orderBy: { createdAt: 'desc' } }),
  ]);
  const lines: CashLine[] = [
    ...payments.map((p) => ({ id: p.id, kind: 'PAYMENT' as const, amount: p.amount, at: p.paidAt.toISOString(), title: `${p.studentName} · ${p.groupName}`, note: p.note, counted: null })),
    ...expenses.map((x) => ({ id: x.id, kind: 'EXPENSE' as const, amount: -x.amount, at: x.spentAt.toISOString(), title: uz.expenseCategory[x.category], note: x.note, counted: null })),
    ...payouts.map((p) => ({ id: p.id, kind: 'PAYOUT' as const, amount: -p.amount, at: p.paidAt.toISOString(), title: p.teacherName, note: p.note, counted: null })),
    ...entries.map((x) => ({ id: x.id, kind: x.kind, amount: x.amount, at: x.createdAt.toISOString(), title: '', note: x.note, counted: x.counted })),
  ].sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id));
  const by = last?.createdById ? await prisma.user.findUnique({ where: { id: last.createdById }, select: personSelect }) : null;
  return {
    date,
    opening: sums.opening,
    ...dayTotals(sums.opening, lines),
    balance: sums.total,
    lastCount: last && { at: last.createdAt.toISOString(), by: by && `${by.firstName} ${by.lastName}`, difference: last.amount },
    byMethod: Object.fromEntries(PAYMENT_METHODS.map((m) => [m, methods.find((x) => x.method === m)?._sum.amount ?? 0])) as Record<PaymentMethod, number>,
    lines,
  };
}

/** Kassaga qo'shish yoki undan olish. Hisobdagidan ko'p olib bo'lmaydi. */
export function addCashMove(userId: string, d: { kind: 'IN' | 'OUT'; amount: number; note: string }) {
  return prisma.$transaction(async (tx) => {
    await lockCash(tx);
    if (d.kind === 'OUT') {
      const { total } = await cashSums(tx, new Date());
      if (d.amount > total) throw new HttpError(409, uz.cash.notEnough(formatSum(total)));
    }
    const x = await tx.cashEntry.create({ data: { kind: d.kind, amount: d.kind === 'IN' ? d.amount : -d.amount, note: d.note, createdById: userId } });
    await audit(tx, userId, 'cash.move', 'CashEntry', x.id, { kind: d.kind, amount: d.amount });
  });
}

/** Sanash: farq alohida yozuv bo'ladi, shundan keyin hisob sanalgan summaga teng. */
export function countCash(userId: string, d: { counted: number; expected: number; note?: string | null }) {
  return prisma.$transaction(async (tx) => {
    await lockCash(tx);
    const { total } = await cashSums(tx, new Date());
    if (total !== d.expected) throw new HttpError(409, uz.cash.changed);
    const amount = d.counted - total;
    if (Math.abs(amount) > 2_000_000_000) throw new HttpError(400, uz.cash.diffTooBig); // Int ustuni
    const x = await tx.cashEntry.create({ data: { kind: 'COUNT', amount, counted: d.counted, note: d.note, createdById: userId } });
    await audit(tx, userId, 'cash.count', 'CashEntry', x.id, { counted: d.counted, expected: total });
  });
}
