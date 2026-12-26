import { Router } from 'express';
import { prisma } from '@edex/db';
import { staffTaskCreateSchema, staffTaskDoneSchema, staffTaskListSchema, staffTaskUpdateSchema } from '@edex/shared';
import { audit } from '../lib/audit';
import { allTasks, giveTask, myTasks, setTaskDone, staffTaskSelect, toTaskRow } from '../services/staff-tasks';

/** Ustoz va admin: o'ziga berilgan vazifalar */
export const staffTasksRouter = Router();

staffTasksRouter.get('/', async (req, res) => {
  res.json(await myTasks(req.auth!.userId));
});

staffTasksRouter.put('/:id/done', async (req, res) => {
  res.json(await setTaskDone(req.params.id, staffTaskDoneSchema.parse(req.body).done, req.auth!));
});

/** Admin: vazifa berish va nazorat */
export const staffTasksAdminRouter = Router();

staffTasksAdminRouter.get('/', async (req, res) => {
  res.json(await allTasks(staffTaskListSchema.parse(req.query).done));
});

staffTasksAdminRouter.post('/', async (req, res) => {
  const created = await giveTask(staffTaskCreateSchema.parse(req.body), req.auth!.userId);
  res.status(201).json({ created });
});

staffTasksAdminRouter.patch('/:id', async (req, res) => {
  const { dueDate, ...d } = staffTaskUpdateSchema.parse(req.body);
  const row = await prisma.staffTask.update({ where: { id: req.params.id }, data: { ...d, ...(dueDate && { dueDate: new Date(dueDate) }) }, select: staffTaskSelect });
  res.json(toTaskRow(row));
});

staffTasksAdminRouter.delete('/:id', async (req, res) => {
  const row = await prisma.staffTask.delete({ where: { id: req.params.id } });
  await audit(prisma, req.auth!.userId, 'staffTask.delete', 'StaffTask', row.id, { title: row.title, assigneeId: row.assigneeId });
  res.status(204).end();
});
