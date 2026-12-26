import { prisma } from '@edex/db';
import { monthRange, type PaymentReceipt } from '@edex/shared';
import { notFound } from '../lib/http';
import { personSelect } from '../lib/selects';
import { accrueSalary, mergeBalances } from './finance-rules';

const notVoided = { voidedAt: null };

export const paymentSelect = {
  id: true,
  studentId: true,
  studentName: true,
  groupName: true,
  amount: true,
  method: true,
  paidAt: true,
  note: true,
  voidedAt: true,
  voidReason: true,
} as const;

export const chargeSelect = {
  id: true,
  kind: true,
  studentId: true,
  student: { select: personSelect },
  groupName: true,
  month: true,
  amount: true,
  discountPercent: true,
  note: true,
  voidedAt: true,
  voidReason: true,
} as const;

const sumMap = (rows: { studentId: string | null; _sum: { amount: number | null } }[]) =>
  new Map(rows.filter((r) => r.studentId).map((r) => [r.studentId!, r._sum.amount ?? 0]));

/** Barcha o'quvchilar balansi (faqat mavjud o'quvchilar). */
export async function allBalances() {
  const [charged, paid] = await Promise.all([
    prisma.charge.groupBy({ by: ['studentId'], where: notVoided, _sum: { amount: true } }),
    prisma.payment.groupBy({ by: ['studentId'], where: { ...notVoided, studentId: { not: null } }, _sum: { amount: true } }),
  ]);
  return mergeBalances(sumMap(charged), sumMap(paid));
}

export async function studentBalance(studentId: string) {
  const where = { studentId, ...notVoided };
  const [charged, paid] = await Promise.all([
    prisma.charge.aggregate({ where, _sum: { amount: true } }),
    prisma.payment.aggregate({ where, _sum: { amount: true } }),
  ]);
  return (paid._sum.amount ?? 0) - (charged._sum.amount ?? 0);
}

export async function paymentReceipt(id: string): Promise<PaymentReceipt> {
  const p = await prisma.payment.findUnique({ where: { id }, select: { ...paymentSelect, number: true, createdById: true } });
  if (!p) throw notFound();
  const { createdById, ...row } = p;
  const [by, balance] = await Promise.all([
    createdById ? prisma.user.findUnique({ where: { id: createdById }, select: personSelect }) : null,
    p.studentId ? studentBalance(p.studentId) : null,
  ]);
  return { ...row, paidAt: row.paidAt.toISOString(), voidedAt: row.voidedAt?.toISOString() ?? null, receivedBy: by && `${by.firstName} ${by.lastName}`, balance };
}

export async function studentFinance(studentId: string) {
  const [student, charges, payments, excused] = await Promise.all([
    prisma.user.findUnique({ where: { id: studentId }, select: { ...personSelect, phone: true } }),
    prisma.charge.findMany({ where: { studentId }, select: chargeSelect, orderBy: [{ month: 'desc' }, { createdAt: 'desc' }] }),
    prisma.payment.findMany({ where: { studentId }, select: paymentSelect, orderBy: { paidAt: 'desc' } }),
    prisma.excusedAbsence.findMany({
      where: { studentId },
      select: {
        id: true,
        date: true,
        reason: true,
        voidedAt: true,
        voidReason: true,
        group: { select: { id: true, name: true } },
        creditCharge: { select: { amount: true, voidedAt: true } },
      },
      orderBy: { date: 'desc' },
    }),
  ]);
  const charged = charges.filter((c) => !c.voidedAt).reduce((s, c) => s + c.amount, 0);
  const paid = payments.filter((p) => !p.voidedAt).reduce((s, p) => s + p.amount, 0);
  return { student, charged, paid, balance: paid - charged, charges, payments, excused };
}

/** Ustozlar oyligi: shu oy (Tashkent) to'lovlaridan hisoblangan va shu oy uchun to'langan. */
export async function salaries(month: string, teacherId?: string) {
  const { start, end } = monthRange(month);
  const [teachers, payments, payouts, adjustments] = await Promise.all([
    prisma.user.findMany({
      where: { role: 'TEACHER', ...(teacherId && { id: teacherId }) },
      select: { ...personSelect, teacherProfile: { select: { salaryPercent: true } } },
      orderBy: { lastName: 'asc' },
    }),
    prisma.payment.findMany({
      where: { ...notVoided, paidAt: { gte: start, lt: end }, teacherId: teacherId ?? { not: null } },
      select: { teacherId: true, amount: true, teacherPercent: true },
    }),
    prisma.teacherPayout.findMany({
      where: { month, ...(teacherId && { teacherId }) },
      orderBy: { paidAt: 'asc' },
    }),
    prisma.teacherAdjustment.findMany({
      where: { month, ...(teacherId && { teacherId }) },
      orderBy: { createdAt: 'asc' },
    }),
  ]);

  return teachers.map(({ teacherProfile, ...teacher }) => {
    const { fromPayments, accrued } = accrueSalary(payments.filter((p) => p.teacherId === teacher.id));
    const own = payouts.filter((p) => p.teacherId === teacher.id);
    const paid = own.filter((p) => !p.voidedAt).reduce((s, p) => s + p.amount, 0);
    const adj = adjustments.filter((a) => a.teacherId === teacher.id);
    const sumKind = (k: 'BONUS' | 'FINE') => adj.filter((a) => a.kind === k && !a.voidedAt).reduce((s, a) => s + a.amount, 0);
    const bonuses = sumKind('BONUS');
    const fines = sumKind('FINE');
    const total = accrued + bonuses - fines;
    return {
      teacher,
      percent: teacherProfile?.salaryPercent ?? 0,
      fromPayments,
      accrued,
      bonuses,
      fines,
      total,
      paid,
      remaining: total - paid,
      payouts: own,
      adjustments: adj,
    };
  });
}
