import { prisma, type Prisma } from '@edex/db';
import { todayTashkent, type CoinSettings } from '@edex/shared';
import { personSelect } from '../lib/selects';
import { signMedia } from '../lib/tokens';
import { debtMonth } from './coin-rules';

type Db = Prisma.TransactionClient | typeof prisma;

export const coinTxSelect = {
  id: true,
  amount: true,
  kind: true,
  reason: true,
  createdAt: true,
  voidedAt: true,
  voidReason: true,
  actor: { select: personSelect },
} as const;

export async function coinBalance(db: Db, studentId: string) {
  const r = await db.coinTransaction.aggregate({ where: { studentId, voidedAt: null }, _sum: { amount: true } });
  return r._sum.amount ?? 0;
}

export async function coinBalances(studentIds: string[]) {
  const rows = await prisma.coinTransaction.groupBy({
    by: ['studentId'],
    where: { studentId: { in: studentIds }, voidedAt: null },
    _sum: { amount: true },
  });
  return new Map(rows.map((r) => [r.studentId, r._sum.amount ?? 0]));
}

export const coinSettings = async (db: Db = prisma): Promise<CoinSettings> =>
  (await db.branchSettings.findUnique({ where: { id: 1 }, select: { coinBlockDay: true, shopBlockDay: true, teacherCoins: true } })) ?? { coinBlockDay: null, shopBlockDay: null, teacherCoins: true };

/** Shu o'quvchilardan qarzdorlari. `day` — cheklov boshlanadigan kun, null — cheklov yo'q. */
async function debtors(db: Db, studentIds: string[], day: number | null) {
  if (day === null || !studentIds.length) return new Set<string>();
  const where = { voidedAt: null, studentId: { in: studentIds } };
  const [charged, paid] = await Promise.all([
    db.charge.groupBy({ by: ['studentId'], where: { ...where, month: { lte: debtMonth(day, todayTashkent()) } }, _sum: { amount: true } }),
    db.payment.groupBy({ by: ['studentId'], where, _sum: { amount: true } }),
  ]);
  const paidBy = new Map(paid.map((p) => [p.studentId, p._sum.amount ?? 0]));
  return new Set(charged.filter((c) => (c._sum.amount ?? 0) > (paidBy.get(c.studentId) ?? 0)).map((c) => c.studentId!));
}

/** Qarzi borligi uchun yangi coin (musbat) yozilmaydiganlar. Jarima, admin tuzatishi va «vaqtida to'lov» coini bunga qaramaydi. */
export const coinBlocked = async (db: Db, studentIds: string[]) => debtors(db, studentIds, (await coinSettings(db)).coinBlockDay);
export const shopBlocked = async (db: Db, studentId: string) => (await debtors(db, [studentId], (await coinSettings(db)).shopBlockDay)).has(studentId);

/** Bir o'quvchi uchun ketma-ket: xarid paytida balans ikki marta ishlatilmasin. */
export async function lockStudent(tx: Prisma.TransactionClient, studentId: string) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${studentId}))::text`;
}

/** Davomat qoidalari: har bir turdan eng oxirgi faol qoida. */
export async function attendanceRules(db: Db) {
  const rules = await db.coinRule.findMany({
    where: { isActive: true, kind: { not: 'MANUAL' } },
    orderBy: { createdAt: 'asc' },
  });
  return Object.fromEntries(rules.map((r) => [r.kind, { id: r.id, name: r.name, amount: r.amount }]));
}

/** Do'kon mahsuloti javobi: rasm — shu foydalanuvchi uchun qisqa muddatli media havola. */
export const shopItemView = <T extends { imageFileId: string | null }>({ imageFileId, ...item }: T, uid: string) => ({
  ...item,
  imagePath: imageFileId ? `/media/${signMedia({ fid: imageFileId, uid }, 6 * 3600)}` : null,
});
