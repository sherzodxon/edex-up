import ExcelJS from 'exceljs';
import { prisma, Prisma } from '@edex/db';
import { formatDateTimeTashkent, monthRange, uz, type CoinRatingRow, type CoinTotals } from '@edex/shared';
import { personSelect } from '../lib/selects';
import { coinBalances, coinTxSelect } from './coins';

const t = uz.coins;
const ts = (d: Date) => Prisma.sql`${d.toISOString()}::timestamp`;
const nameOf = (p: { firstName: string; lastName: string } | null) => (p ? `${p.firstName} ${p.lastName}` : null);

type TxFilter = { studentId?: string; month?: string; groupId?: string; kind?: Prisma.CoinTransactionWhereInput['kind']; sign?: 'plus' | 'minus'; q?: string };

/** Guruh — o'quvchining hozirgi guruhi: to'lov coini va admin tuzatishi guruhga yozilmaydi, ular ham ko'rinsin */
export function coinTxWhere(f: TxFilter): Prisma.CoinTransactionWhereInput {
  const r = f.month ? monthRange(f.month) : null;
  const like = { contains: f.q, mode: 'insensitive' as const };
  return {
    ...(f.studentId && { studentId: f.studentId }),
    ...(f.kind && { kind: f.kind }),
    ...(f.sign && { amount: f.sign === 'plus' ? { gt: 0 } : { lt: 0 } }),
    ...(r && { createdAt: { gte: r.start, lt: r.end } }),
    student: {
      ...(f.groupId && { studentGroups: { some: { groupId: f.groupId, leftAt: null } } }),
      ...(f.q && { OR: [{ firstName: like }, { lastName: like }] }),
    },
  };
}

export async function coinTotals(where: Prisma.CoinTransactionWhereInput): Promise<CoinTotals> {
  const live = { AND: [where, { voidedAt: null }] };
  const [byKind, plus] = await Promise.all([
    prisma.coinTransaction.groupBy({ by: ['kind'], where: live, _sum: { amount: true } }),
    prisma.coinTransaction.aggregate({ where: { AND: [where, { voidedAt: null, amount: { gt: 0 } }] }, _sum: { amount: true } }),
  ]);
  const given = plus._sum.amount ?? 0;
  const spent = -(byKind.find((k) => k.kind === 'PURCHASE')?._sum.amount ?? 0);
  const net = byKind.reduce((s, k) => s + (k._sum.amount ?? 0), 0);
  return { given, spent, fined: given - spent - net };
}

/** Reyting: davrda yig'ilgan coin (jarima ayirilgan, xaridlarsiz). Teng natija — bir xil o'rin. */
export async function coinRating(f: { month?: string; groupId?: string }, page?: { skip: number; take: number }) {
  const r = f.month ? monthRange(f.month) : null;
  const rows = await prisma.$queryRaw<{ id: string; firstName: string; lastName: string; given: number; total: number; place: number; count: number }[]>`
    WITH e AS (
      SELECT t."studentId" AS id, sum(t.amount)::int AS total, coalesce(sum(t.amount) FILTER (WHERE t.amount > 0), 0)::int AS given
      FROM "CoinTransaction" t
      WHERE t."voidedAt" IS NULL AND t.kind <> 'PURCHASE'
        ${r ? Prisma.sql`AND t."createdAt" >= ${ts(r.start)} AND t."createdAt" < ${ts(r.end)}` : Prisma.empty}
        ${f.groupId ? Prisma.sql`AND t."studentId" IN (SELECT "studentId" FROM "GroupStudent" WHERE "groupId" = ${f.groupId} AND "leftAt" IS NULL)` : Prisma.empty}
      GROUP BY 1
    )
    SELECT u.id, u."firstName", u."lastName", e.given, e.total, rank() OVER (ORDER BY e.total DESC)::int AS place, count(*) OVER ()::int AS count
    FROM e JOIN "User" u ON u.id = e.id
    ORDER BY e.total DESC, u."firstName", u.id
    ${page ? Prisma.sql`LIMIT ${page.take} OFFSET ${page.skip}` : Prisma.empty}`;
  const balances = await coinBalances(rows.map((x) => x.id));
  const items = rows.map(
    ({ id, firstName, lastName, given, total, place }): CoinRatingRow => ({ place, student: { id, firstName, lastName }, given, fined: given - total, total, balance: balances.get(id) ?? 0 }),
  );
  return { items, total: rows[0]?.count ?? 0 };
}

export async function coinWorkbook(f: TxFilter) {
  const [txs, rating] = await Promise.all([
    prisma.coinTransaction.findMany({
      where: { AND: [coinTxWhere(f), { voidedAt: null }] },
      select: { ...coinTxSelect, student: { select: personSelect } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    }),
    coinRating(f),
  ]);
  const wb = new ExcelJS.Workbook();
  const sheet = (title: string, columns: [string, number][], rows: (string | number | null)[][]) => {
    const ws = wb.addWorksheet(title, { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.columns = columns.map(([header, width]) => ({ header, width }));
    ws.addRows(rows);
    ws.getRow(1).font = { bold: true };
    ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE1F6CC' } };
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: columns.length } };
  };
  sheet(
    t.tabs.ledger,
    [[uz.finance.spentAt, 18], [t.student, 28], [t.amount, 14], [uz.finance.category, 18], [t.reason, 46], [t.by, 26]],
    txs.map((x) => [formatDateTimeTashkent(x.createdAt), nameOf(x.student), x.amount, uz.coinTxKind[x.kind], x.reason, nameOf(x.actor)]),
  );
  sheet(
    t.tabs.rating,
    [[t.place, 8], [t.student, 28], [t.totals.given, 12], [t.totals.fined, 12], [t.ratingTotal, 12], [t.balance, 14]],
    rating.items.map((x) => [x.place, nameOf(x.student), x.given, x.fined, x.total, x.balance]),
  );
  return Buffer.from(await wb.xlsx.writeBuffer());
}
