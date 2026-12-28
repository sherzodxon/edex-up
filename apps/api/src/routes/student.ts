import { Router } from 'express';
import { prisma } from '@edex/db';
import { audit } from '../lib/audit';
import { personSelect, slotsInclude, studentSelect } from '../lib/selects';
import { listQuerySchema, shopOrderCreateSchema, uz } from '@edex/shared';
import { HttpError, paged } from '../lib/http';
import { coinBalance, coinTxSelect, lockStudent, shopItemView } from '../services/coins';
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
      group: {
        select: {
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
  res.json(items);
});

/** O'quvchi o'z balansini, hisoblangan oyliklarini va to'lovlarini ko'radi. */
studentRouter.get('/finance', async (req, res) => {
  res.json(await studentFinance(req.auth!.userId));
});

studentRouter.get('/coins', async (req, res) => {
  res.json({ balance: await coinBalance(prisma, req.auth!.userId) });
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
