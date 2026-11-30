import { Router } from 'express';
import { prisma, type Prisma } from '@edex/db';
import { listQuerySchema, roomCreateSchema, roomUpdateSchema } from '@edex/shared';
import { audit } from '../../lib/audit';
import { paged } from '../../lib/http';

export const roomsRouter = Router();

roomsRouter.get('/', async (req, res) => {
  const q = listQuerySchema.parse(req.query);
  const where: Prisma.RoomWhereInput = q.q ? { name: { contains: q.q, mode: 'insensitive' } } : {};
  res.json(
    await paged(
      q,
      (p) => prisma.room.findMany({ where, orderBy: { name: 'asc' }, ...p }),
      () => prisma.room.count({ where }),
    ),
  );
});

roomsRouter.post('/', async (req, res) => {
  const d = roomCreateSchema.parse(req.body);
  const room = await prisma.$transaction(async (tx) => {
    const r = await tx.room.create({ data: d });
    await audit(tx, req.auth!.userId, 'room.create', 'Room', r.id, d);
    return r;
  });
  res.status(201).json(room);
});

roomsRouter.patch('/:id', async (req, res) => {
  const d = roomUpdateSchema.parse(req.body);
  const room = await prisma.$transaction(async (tx) => {
    const r = await tx.room.update({ where: { id: req.params.id }, data: d });
    await audit(tx, req.auth!.userId, 'room.update', 'Room', r.id, d);
    return r;
  });
  res.json(room);
});

roomsRouter.delete('/:id', async (req, res) => {
  await prisma.$transaction(async (tx) => {
    await tx.room.delete({ where: { id: req.params.id } });
    await audit(tx, req.auth!.userId, 'room.delete', 'Room', req.params.id);
  });
  res.status(204).end();
});
