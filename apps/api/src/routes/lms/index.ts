import { Router } from 'express';
import { prisma } from '@edex/db';
import { notFound, param } from '../../lib/http';
import { personSelect } from '../../lib/selects';
import { groupAccess } from './access';
import { assignmentsRouter } from './assignments';
import { attendanceRouter } from './attendance';
import { coinsRouter } from './coins';
import { gradesRouter } from './grades';
import { lessonsRouter } from './lessons';
import { planRouter } from './plan';
import { unitsRouter } from './units';
import { viewsRouter } from './views';

/** /groups/:gid/* — admin, guruh ustozi va guruh o'quvchilari uchun umumiy LMS API. */
export const lmsRouter = Router({ mergeParams: true });

lmsRouter.use(groupAccess);

lmsRouter.get('/', async (req, res) => {
  const group = await prisma.group.findUnique({
    where: { id: param(req, 'gid') },
    select: { id: true, name: true, course: { select: { name: true, type: true } }, teacher: { select: personSelect } },
  });
  if (!group) throw notFound();
  res.json({ ...group, access: req.groupAccess });
});

lmsRouter.use('/lessons', lessonsRouter);
lmsRouter.use('/plan', planRouter);
lmsRouter.use('/assignments', assignmentsRouter);
lmsRouter.use('/attendance', attendanceRouter);
lmsRouter.use('/coins', coinsRouter);
lmsRouter.use('/views', viewsRouter);
lmsRouter.use('/', gradesRouter);
lmsRouter.use('/', unitsRouter);
