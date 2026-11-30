import { Router } from 'express';
import { prisma, type Prisma } from '@edex/db';
import { courseCreateSchema, courseUpdateSchema, listQuerySchema } from '@edex/shared';
import { audit } from '../../lib/audit';
import { paged } from '../../lib/http';

export const coursesRouter = Router();

coursesRouter.get('/', async (req, res) => {
  const q = listQuerySchema.parse(req.query);
  const where: Prisma.CourseWhereInput = q.q ? { name: { contains: q.q, mode: 'insensitive' } } : {};
  res.json(
    await paged(
      q,
      (p) => prisma.course.findMany({ where, orderBy: { name: 'asc' }, ...p }),
      () => prisma.course.count({ where }),
    ),
  );
});

coursesRouter.post('/', async (req, res) => {
  const d = courseCreateSchema.parse(req.body);
  const course = await prisma.$transaction(async (tx) => {
    const c = await tx.course.create({ data: d });
    await audit(tx, req.auth!.userId, 'course.create', 'Course', c.id, d);
    return c;
  });
  res.status(201).json(course);
});

coursesRouter.patch('/:id', async (req, res) => {
  const d = courseUpdateSchema.parse(req.body);
  const course = await prisma.$transaction(async (tx) => {
    const c = await tx.course.update({ where: { id: req.params.id }, data: d });
    await audit(tx, req.auth!.userId, 'course.update', 'Course', c.id, d);
    return c;
  });
  res.json(course);
});

coursesRouter.delete('/:id', async (req, res) => {
  await prisma.$transaction(async (tx) => {
    await tx.course.delete({ where: { id: req.params.id } });
    await audit(tx, req.auth!.userId, 'course.delete', 'Course', req.params.id);
  });
  res.status(204).end();
});
