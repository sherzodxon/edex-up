import { Router, type Request } from 'express';
import { prisma, type Prisma } from '@edex/db';
import {
  addMonths,
  adminCan,
  adjustmentCreateSchema,
  cashCountSchema,
  cashDaySchema,
  cashMoveSchema,
  chargeCreateSchema,
  excusedCreateSchema,
  chargeListQuerySchema,
  currentMonth,
  debtByMonth,
  EXPENSE_CATEGORIES,
  expenseCreateSchema,
  expenseListQuerySchema,
  formatMonth,
  formatSum,
  generateChargesSchema,
  monthQuerySchema,
  monthlySumsSchema,
  monthRange,
  PAYMENT_METHODS,
  paymentCreateSchema,
  paymentListQuerySchema,
  todayTashkent,
  payoutCreateSchema,
  uz,
  voidSchema,
  type DebtorRow,
} from '@edex/shared';
import { audit } from '../../lib/audit';
import { groupBy } from '../../lib/group-by';
import { HttpError, notFound, paged } from '../../lib/http';
import { personSelect, movesSelect } from '../../lib/selects';
import { addCashMove, cashDay, countCash } from '../../services/cash';
import { generateCharges } from '../../services/charges';
import { excusedCredit, isFrozen, lessonDates } from '../../services/finance-rules';
import { allBalances, chargeSelect, paymentReceipt, paymentSelect, salaries, studentFinance } from '../../services/finance';
import { groupFinance, setMonthlySums } from '../../services/group-finance';
import { debtContacts } from '../../services/retention';
import { coinsLater, paymentCoinsAfterPayment, paymentCoinsAfterVoid, syncPaymentCoins } from '../../services/payment-coins';
import { assertUserRole } from '../../services/users';
import { notifyLater } from '../../services/notify';
import { later, parentPayment, parentPaymentVoided } from '../../services/telegram/parents';

/**
 * Moliya: barcha yozuvlar faqat qo'shiladi va bekor qilinadi (tahrirlanmaydi, o'chirilmaydi).
 * Har bir amal AuditLog'ga yoziladi.
 */
export const financeRouter = Router();

const notVoided = { voidedAt: null };
const fullName = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`;
const range = (month?: string) => (month ? monthRange(month) : undefined);
const sumOf = (r: { _sum: { amount: number | null } }) => r._sum.amount ?? 0;

/** Bekor qilish: bir marta, sabab bilan. */
async function voidRecord(
  req: Request,
  entity: string,
  update: (where: { id: string; voidedAt: null }, data: { voidedAt: Date; voidReason: string }) => Promise<{ count: number }>,
  exists: (id: string) => Promise<unknown>,
) {
  const { reason } = voidSchema.parse(req.body);
  const id = String(req.params.id);
  const r = await update({ id, voidedAt: null }, { voidedAt: new Date(), voidReason: reason });
  if (!r.count) throw (await exists(id)) ? new HttpError(409, uz.errors.alreadyVoided) : notFound();
  await audit(prisma, req.auth!.userId, `${entity}.void`, entity, id, { reason });
}

// ---------- To'lovlar ----------
financeRouter.get('/payments', async (req, res) => {
  const q = paymentListQuerySchema.parse(req.query);
  const r = range(q.month);
  const where: Prisma.PaymentWhereInput = {
    ...(r && { paidAt: { gte: r.start, lt: r.end } }),
    ...(q.method && { method: q.method }),
    ...(q.groupId && { groupId: q.groupId }),
    ...(q.studentId && { studentId: q.studentId }),
    ...(q.q && { studentName: { contains: q.q, mode: 'insensitive' } }),
  };
  const [list, sum] = await Promise.all([
    paged(
      q,
      (p) => prisma.payment.findMany({ where, select: paymentSelect, orderBy: [{ paidAt: 'desc' }, { id: 'desc' }], ...p }),
      () => prisma.payment.count({ where }),
    ),
    prisma.payment.aggregate({ where: { ...where, ...notVoided }, _sum: { amount: true } }),
  ]);
  res.json({ ...list, sum: sumOf(sum) });
});

financeRouter.post('/payments', async (req, res) => {
  const d = paymentCreateSchema.parse(req.body);
  const membership = await prisma.groupStudent.findUnique({
    where: { groupId_studentId: { groupId: d.groupId, studentId: d.studentId } },
    include: {
      student: { select: { firstName: true, lastName: true, role: true } },
      group: { select: { name: true, teacherId: true, teacher: { select: { teacherProfile: { select: { salaryPercent: true } } } } } },
    },
  });
  if (!membership || membership.student.role !== 'STUDENT') throw new HttpError(400, uz.errors.notMember);
  const { student, group } = membership;

  const payment = await prisma.$transaction(async (tx) => {
    const p = await tx.payment.create({
      data: {
        studentId: d.studentId,
        studentName: fullName(student),
        groupId: d.groupId,
        groupName: group.name,
        teacherId: group.teacherId,
        // o'quvchi uchun alohida ulush bo'lsa — o'sha, aks holda ustozning umumiy foizi
        teacherPercent: membership.teacherPercent ?? group.teacher?.teacherProfile?.salaryPercent ?? 0,
        amount: d.amount,
        method: d.method,
        paidAt: d.paidAt ? new Date(d.paidAt) : undefined,
        note: d.note,
        createdById: req.auth!.userId,
      },
      select: paymentSelect,
    });
    await audit(tx, req.auth!.userId, 'payment.create', 'Payment', p.id, { amount: d.amount, studentId: d.studentId });
    return p;
  });
  notifyLater([d.studentId], {
    kind: 'PAYMENT',
    title: uz.notify.paymentTitle,
    body: uz.notify.paymentBody(formatSum(d.amount), group.name),
    data: { screen: 'finance' },
  });
  later(parentPayment({ id: payment.id, studentId: d.studentId, amount: d.amount, groupName: group.name }));
  coinsLater(paymentCoinsAfterPayment(d.studentId, payment.paidAt));
  res.status(201).json(payment);
});

financeRouter.get('/payments/:id/receipt', async (req, res) => {
  res.json(await paymentReceipt(req.params.id));
});

financeRouter.post('/payments/:id/void', async (req, res) => {
  await voidRecord(req, 'Payment', (where, data) => prisma.payment.updateMany({ where, data }), (id) => prisma.payment.findUnique({ where: { id } }));
  later(parentPaymentVoided(String(req.params.id)));
  coinsLater(paymentCoinsAfterVoid(String(req.params.id)));
  res.status(204).end();
});

// ---------- Hisoblangan oylik (qarz) ----------
financeRouter.get('/charges', async (req, res) => {
  const q = chargeListQuerySchema.parse(req.query);
  const where: Prisma.ChargeWhereInput = {
    ...(q.month && { month: q.month }),
    ...(q.groupId && { groupId: q.groupId }),
    ...(q.q && { student: { OR: [{ firstName: { contains: q.q, mode: 'insensitive' } }, { lastName: { contains: q.q, mode: 'insensitive' } }] } }),
  };
  const [list, sum] = await Promise.all([
    paged(
      q,
      (p) => prisma.charge.findMany({ where, select: chargeSelect, orderBy: [{ month: 'desc' }, { groupName: 'asc' }, { id: 'asc' }], ...p }),
      () => prisma.charge.count({ where }),
    ),
    prisma.charge.aggregate({ where: { ...where, ...notVoided }, _sum: { amount: true } }),
  ]);
  res.json({ ...list, sum: sumOf(sum) });
});

/** Oyni hisoblash (`groupId` — faqat shu guruh). Qoida — `generateCharges`. */
financeRouter.post('/charges/generate', async (req, res) => {
  const { month, groupId } = generateChargesSchema.parse(req.body);
  const r = await prisma.$transaction(
    async (tx) => {
      const x = await generateCharges(tx, month, req.auth!.userId, { groupId });
      await audit(tx, req.auth!.userId, 'charge.generate', 'Charge', null, { month, groupId, created: x.created });
      return x;
    },
    { timeout: 30_000, maxWait: 10_000 },
  );
  // oldindan to'laganlar: coin oylik hisoblangach beriladi
  coinsLater(syncPaymentCoins(month));
  res.json(r);
});

financeRouter.post('/charges', async (req, res) => {
  const d = chargeCreateSchema.parse(req.body);
  const membership = await prisma.groupStudent.findUnique({
    where: { groupId_studentId: { groupId: d.groupId, studentId: d.studentId } },
    include: { group: { select: { name: true } } },
  });
  if (!membership) throw new HttpError(400, uz.errors.notMember);
  const charge = await prisma.$transaction(async (tx) => {
    const c = await tx.charge.create({
      data: { ...d, kind: 'MANUAL', groupName: membership.group.name, createdById: req.auth!.userId },
      select: chargeSelect,
    });
    await audit(tx, req.auth!.userId, 'charge.create', 'Charge', c.id, { amount: d.amount, month: d.month });
    return c;
  });
  res.status(201).json(charge);
});

financeRouter.post('/charges/:id/void', async (req, res) => {
  await voidRecord(req, 'Charge', (where, data) => prisma.charge.updateMany({ where, data }), (id) => prisma.charge.findUnique({ where: { id } }));
  // oylik bekor bo'lsa, uning muzlatilgan kunlar ayirmasi ham (aks holda balans manfiy hisobdan oshib ketadi)
  const c = await prisma.charge.findUniqueOrThrow({ where: { id: String(req.params.id) } });
  if (c.kind === 'MONTHLY')
    await prisma.charge.updateMany({ where: { kind: 'FROZEN', studentId: c.studentId, groupId: c.groupId, month: c.month, voidedAt: null }, data: { voidedAt: c.voidedAt, voidReason: c.voidReason } });
  coinsLater(syncPaymentCoins(currentMonth()));
  res.status(204).end();
});

// ---------- Bitta guruh moliyasi ----------
financeRouter.get('/groups/:id', async (req, res) => {
  res.json(await groupFinance(req.params.id, monthQuerySchema.parse(req.query).month ?? currentMonth(), adminCan(req.auth, 'FINANCE')));
});

/** Oylik summasini hammaga yoki bir nechtasiga qo'lda belgilash (sabab bilan) */
financeRouter.put('/groups/:id/monthly', async (req, res) => {
  await setMonthlySums(req.params.id, req.auth!.userId, monthlySumsSchema.parse(req.body));
  res.status(204).end();
});

// ---------- Sababli darslar ----------
/** Sababli kun: oy hisoblangan bo'lsa darhol manfiy yozuv (EXCUSED), aks holda "Oyni hisoblash" ayiradi. */
financeRouter.post('/excused', async (req, res) => {
  const d = excusedCreateSchema.parse(req.body);
  const membership = await prisma.groupStudent.findUnique({
    where: { groupId_studentId: { groupId: d.groupId, studentId: d.studentId } },
    include: { group: { select: { name: true, monthlyPrice: true, slots: { select: { weekday: true, moves: movesSelect } } } } },
  });
  if (!membership) throw new HttpError(400, uz.errors.notMember);
  const month = d.date.slice(0, 7);
  const lessons = lessonDates(month, membership.group.slots);
  if (!lessons.includes(d.date)) throw new HttpError(400, uz.errors.noLessonOnDate);
  const date = new Date(d.date);
  const freezes = await prisma.freeze.findMany({ where: { groupId: d.groupId, OR: [{ studentId: null }, { studentId: d.studentId }] }, select: { fromDate: true, toDate: true } });
  if (isFrozen(freezes, d.date)) throw new HttpError(400, uz.freeze.errors.excusedFrozen);
  if (await prisma.excusedAbsence.findFirst({ where: { studentId: d.studentId, groupId: d.groupId, date, voidedAt: null } }))
    throw new HttpError(409, uz.errors.duplicate);

  const charged = await prisma.charge.findFirst({
    where: { studentId: d.studentId, groupId: d.groupId, month, kind: 'MONTHLY', voidedAt: null },
  });
  const absence = await prisma.$transaction(async (tx) => {
    const credit = charged
      ? await tx.charge.create({
          data: {
            kind: 'EXCUSED',
            studentId: d.studentId,
            groupId: d.groupId,
            groupName: membership.group.name,
            month,
            amount: -excusedCredit(membership.group.monthlyPrice, charged.discountPercent, lessons, d.date),
            discountPercent: charged.discountPercent,
            note: uz.finance.excusedNote(d.reason),
            createdById: req.auth!.userId,
          },
        })
      : null;
    const a = await tx.excusedAbsence.create({
      data: { studentId: d.studentId, groupId: d.groupId, date, reason: d.reason, creditChargeId: credit?.id, createdById: req.auth!.userId },
    });
    await audit(tx, req.auth!.userId, 'excused.create', 'ExcusedAbsence', a.id, { date: d.date, credit: credit?.amount ?? null });
    return a;
  });
  // qarz kamaydi — muddatida to'lagan bo'lib chiqishi mumkin
  coinsLater(syncPaymentCoins(month, d.studentId));
  res.status(201).json(absence);
});

/** Bekor qilinsa, unga bog'langan ayirma ham bekor qilinadi. */
financeRouter.post('/excused/:id/void', async (req, res) => {
  const { reason } = voidSchema.parse(req.body);
  const a = await prisma.excusedAbsence.findUnique({ where: { id: String(req.params.id) } });
  if (!a) throw notFound();
  if (a.voidedAt) throw new HttpError(409, uz.errors.alreadyVoided);
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.excusedAbsence.update({ where: { id: a.id }, data: { voidedAt: now, voidReason: reason } });
    if (a.creditChargeId)
      await tx.charge.updateMany({ where: { id: a.creditChargeId, voidedAt: null }, data: { voidedAt: now, voidReason: reason } });
    await audit(tx, req.auth!.userId, 'excused.void', 'ExcusedAbsence', a.id, { reason });
  });
  res.status(204).end();
});

// ---------- Xarajatlar ----------
financeRouter.get('/expenses', async (req, res) => {
  const q = expenseListQuerySchema.parse(req.query);
  const r = range(q.month);
  const where: Prisma.ExpenseWhereInput = {
    ...(r && { spentAt: { gte: r.start, lt: r.end } }),
    ...(q.category && { category: q.category }),
    ...(q.q && { note: { contains: q.q, mode: 'insensitive' } }),
  };
  const [list, sum] = await Promise.all([
    paged(q, (p) => prisma.expense.findMany({ where, orderBy: [{ spentAt: 'desc' }, { id: 'desc' }], ...p }), () => prisma.expense.count({ where })),
    prisma.expense.aggregate({ where: { ...where, ...notVoided }, _sum: { amount: true } }),
  ]);
  res.json({ ...list, sum: sumOf(sum) });
});

financeRouter.post('/expenses', async (req, res) => {
  const d = expenseCreateSchema.parse(req.body);
  const expense = await prisma.$transaction(async (tx) => {
    const e = await tx.expense.create({
      data: { ...d, spentAt: d.spentAt ? new Date(d.spentAt) : undefined, createdById: req.auth!.userId },
    });
    await audit(tx, req.auth!.userId, 'expense.create', 'Expense', e.id, { amount: d.amount, category: d.category });
    return e;
  });
  res.status(201).json(expense);
});

financeRouter.post('/expenses/:id/void', async (req, res) => {
  await voidRecord(req, 'Expense', (where, data) => prisma.expense.updateMany({ where, data }), (id) => prisma.expense.findUnique({ where: { id } }));
  res.status(204).end();
});

// ---------- Kassa (naqd pul) ----------
financeRouter.get('/cash', async (req, res) => {
  res.json(await cashDay(cashDaySchema.parse(req.query).date ?? todayTashkent()));
});

financeRouter.post('/cash', async (req, res) => {
  await addCashMove(req.auth!.userId, cashMoveSchema.parse(req.body));
  res.status(204).end();
});

financeRouter.post('/cash/count', async (req, res) => {
  await countCash(req.auth!.userId, cashCountSchema.parse(req.body));
  res.status(204).end();
});

financeRouter.post('/cash/:id/void', async (req, res) => {
  await voidRecord(req, 'CashEntry', (where, data) => prisma.cashEntry.updateMany({ where, data }), (id) => prisma.cashEntry.findUnique({ where: { id } }));
  res.status(204).end();
});

// ---------- Ustoz oyliklari ----------
financeRouter.get('/salaries', async (req, res) => {
  const { month = currentMonth() } = monthQuerySchema.parse(req.query);
  res.json(await salaries(month));
});

financeRouter.post('/payouts', async (req, res) => {
  const d = payoutCreateSchema.parse(req.body);
  await assertUserRole(d.teacherId, 'TEACHER', () => new HttpError(400, uz.errors.notTeacher));
  const teacher = await prisma.user.findUniqueOrThrow({ where: { id: d.teacherId }, select: personSelect });
  const payout = await prisma.$transaction(async (tx) => {
    const p = await tx.teacherPayout.create({
      data: { ...d, teacherName: fullName(teacher), createdById: req.auth!.userId },
    });
    await audit(tx, req.auth!.userId, 'payout.create', 'TeacherPayout', p.id, { amount: d.amount, month: d.month, teacherId: d.teacherId });
    return p;
  });
  notifyLater([d.teacherId], {
    kind: 'SALARY',
    title: uz.notify.payoutTitle,
    body: uz.notify.payoutBody(formatSum(d.amount), formatMonth(d.month)),
    data: { screen: 'salary' },
  });
  res.status(201).json(payout);
});

financeRouter.post('/payouts/:id/void', async (req, res) => {
  await voidRecord(
    req,
    'TeacherPayout',
    (where, data) => prisma.teacherPayout.updateMany({ where, data }),
    (id) => prisma.teacherPayout.findUnique({ where: { id } }),
  );
  res.status(204).end();
});

// ---------- Bonus / jarima ----------
financeRouter.post('/adjustments', async (req, res) => {
  const d = adjustmentCreateSchema.parse(req.body);
  await assertUserRole(d.teacherId, 'TEACHER', () => new HttpError(400, uz.errors.notTeacher));
  const teacher = await prisma.user.findUniqueOrThrow({ where: { id: d.teacherId }, select: personSelect });
  const a = await prisma.teacherAdjustment.create({ data: { ...d, teacherName: fullName(teacher), createdById: req.auth!.userId } });
  await audit(prisma, req.auth!.userId, 'adjustment.create', 'TeacherAdjustment', a.id, { kind: d.kind, amount: d.amount });
  notifyLater([d.teacherId], {
    kind: 'SALARY',
    title: d.kind === 'BONUS' ? uz.notify.bonusTitle : uz.notify.fineTitle,
    body: uz.notify.adjustmentBody(formatSum(d.amount), d.reason),
    data: { screen: 'salary' },
  });
  res.status(201).json(a);
});

financeRouter.post('/adjustments/:id/void', async (req, res) => {
  await voidRecord(
    req,
    'TeacherAdjustment',
    (where, data) => prisma.teacherAdjustment.updateMany({ where, data }),
    (id) => prisma.teacherAdjustment.findUnique({ where: { id } }),
  );
  res.status(204).end();
});

// ---------- Hisobotlar ----------
financeRouter.get('/debtors', async (_req, res) => {
  const balances = (await allBalances()).filter((b) => b.balance < 0);
  const students = await prisma.user.findMany({
    where: { id: { in: balances.map((b) => b.studentId) } },
    select: { ...personSelect, phone: true },
  });
  const byId = new Map(students.map((s) => [s.id, s]));
  const ids = students.map((s) => s.id);
  const [contacts, charges] = await Promise.all([
    debtContacts(ids),
    prisma.charge.groupBy({ by: ['studentId', 'month'], where: { ...notVoided, studentId: { in: ids } }, _sum: { amount: true } }),
  ]);
  const monthsOf = groupBy(charges, (c) => c.studentId!);
  const rows: DebtorRow[] = balances
    .filter((b) => byId.has(b.studentId))
    .map(({ studentId, ...b }) => ({
      student: { ...byId.get(studentId)!, phone: byId.get(studentId)!.phone ?? '' },
      ...b,
      ...(contacts.get(studentId) ?? { contact: null, promise: null }),
      months: debtByMonth((monthsOf.get(studentId) ?? []).map((c) => ({ month: c.month, amount: c._sum.amount ?? 0 })), -b.balance),
    }))
    .filter((d) => d.months.length > 0) // so'rovlar orasida hisob bekor qilingan bo'lsa
    // eng eski qarz birinchi, teng bo'lsa — kattasi
    .sort((a, b) => a.months[0].month.localeCompare(b.months[0].month) || a.balance - b.balance);
  res.json(rows);
});

financeRouter.get('/students/:id', async (req, res) => {
  await assertUserRole(String(req.params.id), 'STUDENT');
  res.json(await studentFinance(String(req.params.id)));
});

async function monthTotals(month: string) {
  const { start, end } = monthRange(month);
  const [income, expenses, payouts] = await Promise.all([
    prisma.payment.aggregate({ where: { ...notVoided, paidAt: { gte: start, lt: end } }, _sum: { amount: true } }),
    prisma.expense.aggregate({ where: { ...notVoided, spentAt: { gte: start, lt: end } }, _sum: { amount: true } }),
    prisma.teacherPayout.aggregate({ where: { ...notVoided, paidAt: { gte: start, lt: end } }, _sum: { amount: true } }),
  ]);
  return { income: sumOf(income), expenses: sumOf(expenses), payouts: sumOf(payouts) };
}

/** Oy hisoboti (pul oqimi): tushum − xarajat − ustozlarga to'langan. */
financeRouter.get('/summary', async (req, res) => {
  const { month = currentMonth() } = monthQuerySchema.parse(req.query);
  const { start, end } = monthRange(month);
  const months = Array.from({ length: 6 }, (_, i) => addMonths(month, i - 5));

  const [totals, charged, byMethod, byCategory, balances, trend] = await Promise.all([
    monthTotals(month),
    prisma.charge.aggregate({ where: { ...notVoided, month }, _sum: { amount: true } }),
    prisma.payment.groupBy({ by: ['method'], where: { ...notVoided, paidAt: { gte: start, lt: end } }, _sum: { amount: true } }),
    prisma.expense.groupBy({ by: ['category'], where: { ...notVoided, spentAt: { gte: start, lt: end } }, _sum: { amount: true } }),
    allBalances(),
    Promise.all(months.map(async (m) => ({ month: m, ...(await monthTotals(m)) }))),
  ]);
  const debts = balances.filter((b) => b.balance < 0);

  res.json({
    month,
    ...totals,
    charged: sumOf(charged),
    profit: totals.income - totals.expenses - totals.payouts,
    totalDebt: -debts.reduce((s, b) => s + b.balance, 0),
    debtorsCount: debts.length,
    byMethod: Object.fromEntries(PAYMENT_METHODS.map((k) => [k, sumOf(byMethod.find((r) => r.method === k) ?? { _sum: { amount: 0 } })])),
    byCategory: Object.fromEntries(
      EXPENSE_CATEGORIES.map((k) => [k, sumOf(byCategory.find((r) => r.category === k) ?? { _sum: { amount: 0 } })]),
    ),
    trend: trend.map((t) => ({ month: t.month, income: t.income, outflow: t.expenses + t.payouts })),
  });
});
