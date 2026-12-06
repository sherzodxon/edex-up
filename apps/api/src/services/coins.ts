import { prisma, type Prisma } from '@edex/db';
import { personSelect } from '../lib/selects';
import { signMedia } from '../lib/tokens';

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
