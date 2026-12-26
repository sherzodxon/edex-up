import { Router } from 'express';
import { prisma, type Prisma } from '@edex/db';
import { listQuerySchema, staffCreateSchema, staffUpdateSchema, uz } from '@edex/shared';
import { audit } from '../../lib/audit';
import { HttpError, paged, personSearch } from '../../lib/http';
import { generatePassword, hashPassword } from '../../lib/password';
import { personSelect } from '../../lib/selects';
import { assertUserRole, revokeAllSessions } from '../../services/users';

/** Admin panel xodimlari — faqat direktor (`admin-access.ts`). Admin paroli hech qayerda ochiq saqlanmaydi. */
export const staffRouter = Router();

const select = { ...personSelect, username: true, isActive: true, createdAt: true, adminProfile: { select: { position: true, permissions: true } } } satisfies Prisma.UserSelect;

staffRouter.get('/', async (req, res) => {
  const q = listQuerySchema.parse(req.query);
  const where: Prisma.UserWhereInput = { role: 'ADMIN', AND: personSearch(q.q, (w) => [{ username: { contains: w.toLowerCase() } }]) };
  res.json(
    await paged(
      q,
      (p) => prisma.user.findMany({ where, select, orderBy: { createdAt: 'asc' }, ...p }),
      () => prisma.user.count({ where }),
    ),
  );
});

staffRouter.post('/', async (req, res) => {
  const { password: given, position, permissions, ...d } = staffCreateSchema.parse(req.body);
  const password = given ?? generatePassword();
  const passwordHash = await hashPassword(password);
  const user = await prisma.$transaction(async (tx) => {
    const u = await tx.user.create({ data: { ...d, role: 'ADMIN', passwordHash, adminProfile: { create: { position, permissions } } }, select });
    await audit(tx, req.auth!.userId, 'staff.create', 'User', u.id, { position, permissions });
    return u;
  });
  res.status(201).json({ ...user, password: given ? undefined : password });
});

staffRouter.patch('/:id', async (req, res) => {
  const id = req.params.id;
  const { position, permissions, ...d } = staffUpdateSchema.parse(req.body);
  await assertUserRole(id, 'ADMIN');
  // o'zini tushirib qo'ysa markaz direktorsiz qolishi mumkin
  if (id === req.auth!.userId && ((position && position !== 'DIRECTOR') || d.isActive === false)) throw new HttpError(400, uz.staff.self);
  const user = await prisma.$transaction(async (tx) => {
    const u = await tx.user.update({
      where: { id },
      data: { ...d, ...((position || permissions) && { adminProfile: { upsert: { create: { position: position ?? 'OTHER', permissions }, update: { position, permissions } } } }) },
      select,
    });
    if (d.isActive === false) await revokeAllSessions(tx, id);
    await audit(tx, req.auth!.userId, 'staff.update', 'User', id, { fields: Object.keys(req.body as object), ...(position && { position }), ...(permissions && { permissions }) });
    return u;
  });
  res.json(user);
});

staffRouter.delete('/:id', async (req, res) => {
  const id = req.params.id;
  await assertUserRole(id, 'ADMIN');
  if (id === req.auth!.userId) throw new HttpError(400, uz.staff.self);
  await prisma.$transaction(async (tx) => {
    await tx.user.delete({ where: { id } });
    await audit(tx, req.auth!.userId, 'staff.delete', 'User', id);
  });
  res.status(204).end();
});
