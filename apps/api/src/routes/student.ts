import { Router } from 'express';
import { prisma } from '@edex/db';
import { audit } from '../lib/audit';
import { personSelect, slotsInclude, studentSelect, studying } from '../lib/selects';
import { addDays, dateOf, listQuerySchema, shopOrderCreateSchema, submissionsClosed, todayTashkent, uz, type MyCoins, type StudentTodo } from '@edex/shared';
import { HttpError, paged } from '../lib/http';
import { coinBalance, coinBlocked, coinTxSelect, lockStudent, shopBlocked, shopItemView } from '../services/coins';
import { studentFinance } from '../services/finance';
import { adminIds, notifyLater } from '../services/notify';

/** O'quvchi faqat o'z ma'lumotlarini ko'radi. */
export const studentRouter = Router();

studentRouter.get('/me', async (req, res) => {
  res.json(await prisma.user.findUnique({ where: { id: req.auth!.userId }, select: studentSelect }));
});

studentRouter.get('/groups', async (req, res) => {
  const items = await prisma.groupStudent.findMany({
    where: { studentId: req.auth!.userId, leftAt: null },
    select: {
      joinedAt: true,
      status: true,
      group: {
        select: {
          status: true,
          id: true,
          name: true,
          course: { select: { name: true } },
          teacher: { select: personSelect },
          room: true,
          slots: slotsInclude(),
        },
      },
    },
    orderBy: { joinedAt: 'asc' },
  });
  // muzlatilgan (o'zi yoki guruhi): darslari jadvalda ko'rinmaydi, o'tilganlari ochiq qoladi
  res.json(
    items.map(({ status, group: { status: groupStatus, ...group }, ...m }) => {
      const frozen = status === 'FROZEN' || groupStatus === 'FROZEN';
      return { ...m, frozen, group: { ...group, slots: frozen ? [] : group.slots } };
    }),
  );
});

/** Bosh sahifa: topshirilmagan vazifalar (muddati o'tganiga 2 haftadan oshmagan) va oxirgi 5 ta baho. */
studentRouter.get('/todo', async (req, res) => {
  const studentId = req.auth!.userId;
  const group = { status: 'ACTIVE' as const, students: { some: { studentId, ...studying } } };
  const today = todayTashkent();
  const since = new Date(addDays(today, -14));
  const sel = { select: { id: true, name: true } };
  const [assignments, homeworks, grades] = await Promise.all([
    prisma.assignment.findMany({
      where: { group, checkMode: { not: 'IN_CLASS' }, submissions: { none: { studentId } }, OR: [{ dueAt: null }, { dueAt: { gte: since } }] },
      select: { id: true, title: true, dueAt: true, acceptLate: true, group: sel },
    }),
    prisma.homework.findMany({
      where: { group, date: { gte: new Date(today) }, results: { none: { studentId } } },
      select: { id: true, title: true, date: true, group: sel },
    }),
    prisma.lessonGrade.findMany({ where: { studentId, group }, select: { date: true, score: true, group: sel }, orderBy: [{ date: 'desc' }, { id: 'desc' }], take: 5 }),
  ]);
  const of = (g: { id: string; name: string }) => ({ groupId: g.id, groupName: g.name });
  const tasks: StudentTodo['tasks'] = [
    ...assignments.filter((a) => !submissionsClosed(a)).map((a) => ({ id: a.id, title: a.title, ...of(a.group), dueAt: a.dueAt?.toISOString() ?? null, checkDate: null })),
    ...homeworks.map((h) => ({ id: h.id, title: h.title, ...of(h.group), dueAt: null, checkDate: dateOf(h.date) })),
  ];
  // eng yaqin muddat tepada, muddatsizlari oxirida
  const at = (x: StudentTodo['tasks'][number]) => x.dueAt ?? x.checkDate ?? '9999';
  const body: StudentTodo = {
    tasks: tasks.sort((a, b) => at(a).localeCompare(at(b))),
    grades: grades.map((g) => ({ ...of(g.group), date: dateOf(g.date), score: g.score })),
  };
  res.json(body);
});

/** O'quvchi o'z balansini, hisoblangan oyliklarini va to'lovlarini ko'radi. */
studentRouter.get('/finance', async (req, res) => {
  res.json(await studentFinance(req.auth!.userId));
});

studentRouter.get('/coins', async (req, res) => {
  const id = req.auth!.userId;
  const [balance, coin, shop] = await Promise.all([coinBalance(prisma, id), coinBlocked(prisma, [id]), shopBlocked(prisma, id)]);
  res.json({ balance, coinBlocked: coin.has(id), shopBlocked: shop } satisfies MyCoins);
});

studentRouter.get('/coins/history', async (req, res) => {
  const where = { studentId: req.auth!.userId };
  res.json(
    await paged(
      listQuerySchema.parse(req.query),
      (p) => prisma.coinTransaction.findMany({ where, select: coinTxSelect, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...p }),
      () => prisma.coinTransaction.count({ where }),
    ),
  );
});

studentRouter.get('/shop/items', async (req, res) => {
  const items = await prisma.shopItem.findMany({ where: { isActive: true }, orderBy: { price: 'asc' } });
  res.json(items.map((i) => shopItemView(i, req.auth!.userId)));
});

studentRouter.get('/shop/orders', async (req, res) => {
  res.json(
    await prisma.shopOrder.findMany({
      where: { studentId: req.auth!.userId },
      select: { id: true, itemName: true, price: true, status: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    }),
  );
});

/** Xarid: balans tekshiruvi va yechish bitta tranzaksiyada, o'quvchi bo'yicha qulf bilan. */
studentRouter.post('/shop/orders', async (req, res) => {
  const { itemId } = shopOrderCreateSchema.parse(req.body);
  const studentId = req.auth!.userId;
  const order = await prisma.$transaction(async (tx) => {
    await lockStudent(tx, studentId);
    const item = await tx.shopItem.findFirst({ where: { id: itemId, isActive: true } });
    if (!item || item.stock === 0) throw new HttpError(409, uz.errors.itemUnavailable);
    if (await shopBlocked(tx, studentId)) throw new HttpError(409, `${uz.coins.blockedTitle}. ${uz.coins.blockedShop}`);
    const balance = await coinBalance(tx, studentId);
    if (balance < item.price) throw new HttpError(409, uz.errors.notEnoughCoins(balance));
    if (item.stock !== null) {
      const r = await tx.shopItem.updateMany({ where: { id: item.id, stock: { gt: 0 } }, data: { stock: { decrement: 1 } } });
      if (!r.count) throw new HttpError(409, uz.errors.itemUnavailable);
    }
    const coinTx = await tx.coinTransaction.create({
      data: { studentId, amount: -item.price, kind: 'PURCHASE', reason: item.name, actorId: studentId },
    });
    const o = await tx.shopOrder.create({
      data: { itemId: item.id, itemName: item.name, price: item.price, studentId, coinTxId: coinTx.id },
      select: { id: true, itemName: true, price: true, status: true, createdAt: true },
    });
    await audit(tx, studentId, 'shopOrder.create', 'ShopOrder', o.id, { price: item.price });
    return o;
  });
  const me = await prisma.user.findUnique({ where: { id: studentId }, select: { firstName: true, lastName: true } });
  notifyLater(await adminIds('COINS'), {
    kind: 'ORDER',
    title: uz.notify.orderNewTitle,
    body: uz.notify.orderNewBody(me ? `${me.firstName} ${me.lastName}` : '', order.itemName),
    data: { screen: 'orders' },
  });
  res.status(201).json(order);
});
