import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { Router } from 'express';
import { prisma, type Prisma } from '@edex/db';
import {
  coinAdjustSchema,
  coinRuleCreateSchema,
  coinRuleUpdateSchema,
  coinSettingsSchema,
  coinTxQuerySchema,
  currentMonth,
  shopItemCreateSchema,
  shopItemUpdateSchema,
  shopOrderQuerySchema,
  uz,
  voidSchema,
} from '@edex/shared';
import { audit } from '../../lib/audit';
import { HttpError, notFound, paged } from '../../lib/http';
import { personSelect } from '../../lib/selects';
import { coinRating, coinTotals, coinTxWhere, coinWorkbook } from '../../services/coin-report';
import { coinSettings, coinTxSelect, shopItemView } from '../../services/coins';
import { ruleThresholdError } from '../../services/coin-rules';
import { coinsLater, syncPaymentCoins } from '../../services/payment-coins';
import { storage, sweepLater } from '../../services/storage';
import { assertKind, MB, MIME, receiveFile } from '../../lib/upload';
import { notifyLater } from '../../services/notify';
import { cancelParents, later, parentCoin } from '../../services/telegram/parents';
import { assertUserRole } from '../../services/users';

/** Admin: coin qoidalari, ledger, do'kon va buyurtmalar. */
export const coinsAdminRouter = Router();

// ----- Qoidalar -----
coinsAdminRouter.get('/rules', async (_req, res) => {
  const items = await prisma.coinRule.findMany({ orderBy: [{ kind: 'asc' }, { amount: 'desc' }] });
  res.json({ items, total: items.length, page: 1, pageSize: items.length || 1 });
});
function assertThreshold(kind: string, minPercent: number | null | undefined) {
  const err = ruleThresholdError(kind, minPercent);
  if (err) throw new HttpError(400, { grade: uz.coins.thresholdGrade, percent: uz.coins.thresholdPercent, day: uz.coins.thresholdDay }[err]);
}

coinsAdminRouter.post('/rules', async (req, res) => {
  const d = coinRuleCreateSchema.parse(req.body);
  assertThreshold(d.kind, d.minPercent);
  const rule = await prisma.coinRule.create({ data: d });
  await audit(prisma, req.auth!.userId, 'coinRule.create', 'CoinRule', rule.id, d);
  if (rule.kind === 'PAYMENT_ON_TIME') coinsLater(syncPaymentCoins(currentMonth()));
  res.status(201).json(rule);
});
coinsAdminRouter.patch('/rules/:id', async (req, res) => {
  const d = coinRuleUpdateSchema.parse(req.body);
  const cur = await prisma.coinRule.findUnique({ where: { id: String(req.params.id) }, select: { kind: true, minPercent: true } });
  if (!cur) throw notFound();
  assertThreshold(d.kind ?? cur.kind, d.minPercent !== undefined ? d.minPercent : cur.minPercent);
  const rule = await prisma.coinRule.update({ where: { id: String(req.params.id) }, data: d });
  await audit(prisma, req.auth!.userId, 'coinRule.update', 'CoinRule', rule.id, d);
  if (rule.kind === 'PAYMENT_ON_TIME') coinsLater(syncPaymentCoins(currentMonth()));
  res.json(rule);
});
coinsAdminRouter.delete('/rules/:id', async (req, res) => {
  // Berilgan coinlar qoladi (ruleId → null)
  await prisma.coinRule.delete({ where: { id: String(req.params.id) } });
  await audit(prisma, req.auth!.userId, 'coinRule.delete', 'CoinRule', String(req.params.id));
  res.status(204).end();
});

// ----- Ledger -----
coinsAdminRouter.get('/transactions', async (req, res) => {
  const q = coinTxQuerySchema.parse(req.query);
  const where = coinTxWhere(q);
  const [list, totals] = await Promise.all([
    paged(
      q,
      (p) =>
        prisma.coinTransaction.findMany({
          where,
          select: { ...coinTxSelect, student: { select: personSelect } },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          ...p,
        }),
      () => prisma.coinTransaction.count({ where }),
    ),
    coinTotals(where),
  ]);
  res.json({ ...list, totals });
});

coinsAdminRouter.get('/rating', async (req, res) => {
  const { page, pageSize, month, groupId } = coinTxQuerySchema.parse(req.query);
  res.json({ ...(await coinRating({ month, groupId }, { skip: (page - 1) * pageSize, take: pageSize })), page, pageSize });
});

/** Ikki varaq: yozuvlar (tanlangan filtr bilan) va reyting. Butun tarix juda katta — oy yoki o'quvchi shart. */
coinsAdminRouter.get('/export', async (req, res) => {
  const q = coinTxQuerySchema.parse(req.query);
  if (!q.month && !q.studentId) throw new HttpError(400, uz.coins.excelNeedsMonth);
  const file = await coinWorkbook(q);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="coin-${q.month ?? 'tarix'}.xlsx"`);
  res.send(file);
});

// ----- Cheklovlar -----
coinsAdminRouter.get('/settings', async (_req, res) => {
  res.json(await coinSettings());
});
coinsAdminRouter.put('/settings', async (req, res) => {
  const d = coinSettingsSchema.parse(req.body);
  await prisma.$transaction(async (tx) => {
    await tx.branchSettings.upsert({ where: { id: 1 }, create: { id: 1, ...d }, update: d });
    await audit(tx, req.auth!.userId, 'coinSettings.update', 'BranchSettings', '1', d);
  });
  res.json(d);
});

coinsAdminRouter.post('/transactions', async (req, res) => {
  const d = coinAdjustSchema.parse(req.body);
  await assertUserRole(d.studentId, 'STUDENT', () => new HttpError(400, uz.errors.notStudent));
  const t = await prisma.coinTransaction.create({
    data: { studentId: d.studentId, amount: d.amount, kind: 'ADJUST', reason: d.reason, actorId: req.auth!.userId },
    select: coinTxSelect,
  });
  await audit(prisma, req.auth!.userId, 'coin.adjust', 'CoinTransaction', t.id, { amount: d.amount });
  notifyLater([d.studentId], { kind: 'COIN', title: uz.notify.coinTitle(d.amount), body: d.reason, data: { screen: 'coins' } });
  later(parentCoin([{ id: t.id, studentId: d.studentId }], d.amount, d.reason));
  res.status(201).json(t);
});

/** Xaridlar bu yerda emas — buyurtmani bekor qilish orqali. */
coinsAdminRouter.post('/transactions/:id/void', async (req, res) => {
  const { reason } = voidSchema.parse(req.body);
  const t = await prisma.coinTransaction.findUnique({ where: { id: String(req.params.id) } });
  if (!t || t.kind === 'PURCHASE') throw notFound();
  if (t.voidedAt) throw new HttpError(409, uz.errors.alreadyVoided);
  await prisma.coinTransaction.update({ where: { id: t.id }, data: { voidedAt: new Date(), voidReason: reason } });
  await audit(prisma, req.auth!.userId, 'coin.void', 'CoinTransaction', t.id, { reason });
  await cancelParents(`coin:${t.id}`);
  res.status(204).end();
});

// ----- Do'kon -----
coinsAdminRouter.get('/shop/items', async (req, res) => {
  const q = shopOrderQuerySchema.pick({ page: true, pageSize: true, q: true }).parse(req.query);
  const where: Prisma.ShopItemWhereInput = q.q ? { name: { contains: q.q, mode: 'insensitive' } } : {};
  res.json(
    await paged(
      q,
      async (p) => (await prisma.shopItem.findMany({ where, orderBy: [{ isActive: 'desc' }, { price: 'asc' }], ...p })).map((i) => shopItemView(i, req.auth!.userId)),
      () => prisma.shopItem.count({ where }),
    ),
  );
});
coinsAdminRouter.post('/shop/items', async (req, res) => {
  const d = shopItemCreateSchema.parse(req.body);
  const item = await prisma.shopItem.create({ data: d });
  await audit(prisma, req.auth!.userId, 'shopItem.create', 'ShopItem', item.id, d);
  res.status(201).json(shopItemView(item, req.auth!.userId));
});
coinsAdminRouter.patch('/shop/items/:id', async (req, res) => {
  const d = shopItemUpdateSchema.parse(req.body);
  const item = await prisma.shopItem.update({ where: { id: String(req.params.id) }, data: d });
  await audit(prisma, req.auth!.userId, 'shopItem.update', 'ShopItem', item.id, d);
  res.json(shopItemView(item, req.auth!.userId));
});

/** Mahsulot rasmi: JPG/PNG ≤5 MB, eskisi `sweepOrphanFiles` bilan o'chadi. */
coinsAdminRouter.post('/shop/items/:id/image', async (req, res) => {
  const id = String(req.params.id);
  if (!(await prisma.shopItem.findUnique({ where: { id }, select: { id: true } }))) throw notFound();
  const file = await receiveFile(req, res, 5 * MB);
  const kind = await assertKind(file, ['jpg', 'png'], uz.face.invalidPhoto);
  const key = `shop/${randomUUID()}.${kind}`;
  try {
    await storage.put(file.path, key);
  } finally {
    await rm(file.path, { force: true });
  }
  const stored = await prisma.storedFile.create({ data: { key, originalName: file.originalname, mime: MIME[kind], size: file.size, uploadedById: req.auth!.userId } });
  const item = await prisma.shopItem.update({ where: { id }, data: { imageFileId: stored.id } });
  await audit(prisma, req.auth!.userId, 'shopItem.image', 'ShopItem', id);
  sweepLater();
  res.json(shopItemView(item, req.auth!.userId));
});
coinsAdminRouter.delete('/shop/items/:id/image', async (req, res) => {
  const item = await prisma.shopItem.update({ where: { id: String(req.params.id) }, data: { imageFileId: null } }).catch(() => {
    throw notFound();
  });
  sweepLater();
  res.json(shopItemView(item, req.auth!.userId));
});
coinsAdminRouter.delete('/shop/items/:id', async (req, res) => {
  await prisma.shopItem.delete({ where: { id: String(req.params.id) } });
  await audit(prisma, req.auth!.userId, 'shopItem.delete', 'ShopItem', String(req.params.id));
  res.status(204).end();
});

coinsAdminRouter.get('/shop/orders', async (req, res) => {
  const q = shopOrderQuerySchema.parse(req.query);
  const where: Prisma.ShopOrderWhereInput = {
    ...(q.status && { status: q.status }),
    ...(q.q && { itemName: { contains: q.q, mode: 'insensitive' } }),
  };
  res.json(
    await paged(
      q,
      (p) =>
        prisma.shopOrder.findMany({
          where,
          select: { id: true, itemName: true, price: true, status: true, createdAt: true, student: { select: personSelect } },
          orderBy: [{ status: 'asc' }, { createdAt: 'desc' }, { id: 'desc' }],
          ...p,
        }),
      () => prisma.shopOrder.count({ where }),
    ),
  );
});

coinsAdminRouter.post('/shop/orders/:id/deliver', async (req, res) => {
  const r = await prisma.shopOrder.updateMany({ where: { id: String(req.params.id), status: 'PENDING' }, data: { status: 'DELIVERED' } });
  if (!r.count) throw new HttpError(409, uz.errors.orderClosed);
  const order = await prisma.shopOrder.findUnique({ where: { id: String(req.params.id) }, select: { studentId: true, itemName: true } });
  if (order)
    notifyLater([order.studentId], {
      kind: 'ORDER',
      title: uz.notify.orderReadyTitle,
      body: uz.notify.orderReadyBody(order.itemName),
      data: { screen: 'orders' },
    });
  await audit(prisma, req.auth!.userId, 'shopOrder.deliver', 'ShopOrder', String(req.params.id));
  res.status(204).end();
});

/** Bekor: coin qaytadi (xarid tranzaksiyasi bekor), zaxira tiklanadi. */
coinsAdminRouter.post('/shop/orders/:id/cancel', async (req, res) => {
  const order = await prisma.shopOrder.findUnique({ where: { id: String(req.params.id) } });
  if (!order) throw notFound();
  await prisma.$transaction(async (tx) => {
    const r = await tx.shopOrder.updateMany({ where: { id: order.id, status: 'PENDING' }, data: { status: 'CANCELLED' } });
    if (!r.count) throw new HttpError(409, uz.errors.orderClosed);
    await tx.coinTransaction.update({ where: { id: order.coinTxId }, data: { voidedAt: new Date(), voidReason: uz.orderStatus.CANCELLED } });
    if (order.itemId)
      await tx.shopItem.updateMany({ where: { id: order.itemId, stock: { not: null } }, data: { stock: { increment: 1 } } });
    await audit(tx, req.auth!.userId, 'shopOrder.cancel', 'ShopOrder', order.id);
  });
  res.status(204).end();
});

