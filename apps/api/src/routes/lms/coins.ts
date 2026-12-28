import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { prisma } from '@edex/db';
import { coinAwardSchema, dateOf, todayTashkent, uz, type AwardResult, type GroupCoins } from '@edex/shared';
import { audit } from '../../lib/audit';
import { HttpError, notFound, param } from '../../lib/http';
import { personSelect, studying } from '../../lib/selects';
import { coinBalances, coinBlocked, coinSettings } from '../../services/coins';
import { notifyLater } from '../../services/notify';
import { cancelParents, later, parentCoin } from '../../services/telegram/parents';
import { staffOnly } from './access';

/** /groups/:gid/coins — ustoz (va admin) qoida bo'yicha coin beradi. Mentor ilovasi ham shuni ishlatadi. */
export const coinsRouter = Router({ mergeParams: true });
coinsRouter.use(staffOnly);

coinsRouter.get('/', async (req, res) => {
  const groupId = param(req, 'gid');
  const [settings, rules, members] = await Promise.all([
    coinSettings(),
    prisma.coinRule.findMany({ where: { isActive: true, kind: 'MANUAL' }, orderBy: [{ amount: 'desc' }, { name: 'asc' }] }),
    prisma.groupStudent.findMany({
      where: { groupId, ...studying },
      select: { student: { select: personSelect } },
      orderBy: [{ student: { firstName: 'asc' } }, { student: { lastName: 'asc' } }],
    }),
  ]);
  const ids = members.map((m) => m.student.id);
  const [balances, blocked] = await Promise.all([coinBalances(ids), coinBlocked(prisma, ids)]);
  const canGive = req.auth!.role === 'ADMIN' || settings.teacherCoins;
  const body: GroupCoins = {
    canGive,
    rules: canGive ? rules : [],
    students: members.map((m) => ({ student: m.student, balance: balances.get(m.student.id) ?? 0, blocked: blocked.has(m.student.id) })),
  };
  res.json(body);
});

coinsRouter.post('/', async (req, res) => {
  const groupId = param(req, 'gid');
  const d = coinAwardSchema.parse(req.body);
  if (req.auth!.role !== 'ADMIN' && !(await coinSettings()).teacherCoins) throw new HttpError(403, uz.coins.teacherOff);
  const rule = await prisma.coinRule.findFirst({ where: { id: d.ruleId, isActive: true, kind: 'MANUAL' } });
  if (!rule) throw notFound();
  const members = await prisma.groupStudent.findMany({ where: { groupId, ...studying, studentId: { in: d.studentIds } }, select: { student: { select: personSelect } } });
  if (members.length !== new Set(d.studentIds).size) throw new HttpError(400, uz.errors.notMember);
  const blocked = rule.amount > 0 ? await coinBlocked(prisma, d.studentIds) : new Set<string>();
  const ids = members.map((m) => m.student.id).filter((id) => !blocked.has(id));
  if (!ids.length) throw new HttpError(409, uz.coins.allBlocked);

  const actorId = req.auth!.userId;
  const txs = await prisma.$transaction(async (tx) => {
    const rows = ids.map((studentId) => ({ id: randomUUID(), studentId }));
    await tx.coinTransaction.createMany({
      data: rows.map((r) => ({ ...r, amount: rule.amount, kind: 'RULE' as const, reason: rule.name, ruleId: rule.id, groupId, actorId })),
    });
    await audit(tx, actorId, 'coin.award', 'Group', groupId, { ruleId: rule.id, count: rows.length });
    return rows;
  });
  notifyLater(ids, {
    kind: 'COIN',
    title: uz.notify.coinTitle(rule.amount),
    body: rule.name,
    data: { screen: 'coins' },
  });
  later(parentCoin(txs, rule.amount, rule.name));
  const body: AwardResult = { txIds: txs.map((x) => x.id), amount: rule.amount, skipped: members.map((m) => m.student).filter((s) => blocked.has(s.id)) };
  res.status(201).json(body);
});

/** Xato bosilganini bekor qilish: ustoz faqat o'zi bugun berganini, admin istalganini. */
coinsRouter.post('/:txId/undo', async (req, res) => {
  const t = await prisma.coinTransaction.findFirst({ where: { id: param(req, 'txId'), groupId: param(req, 'gid'), kind: 'RULE' } });
  if (!t) throw notFound();
  if (t.voidedAt) throw new HttpError(409, uz.errors.alreadyVoided);
  if (req.auth!.role !== 'ADMIN' && (t.actorId !== req.auth!.userId || dateOf(t.createdAt) !== todayTashkent()))
    throw new HttpError(403, uz.errors.undoExpired);
  await prisma.coinTransaction.update({ where: { id: t.id }, data: { voidedAt: new Date(), voidReason: uz.coins.undone } });
  await audit(prisma, req.auth!.userId, 'coin.undo', 'CoinTransaction', t.id);
  await cancelParents(`coin:${t.id}`);
  res.status(204).end();
});
