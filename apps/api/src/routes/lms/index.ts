import { Router } from 'express';
import { prisma } from '@edex/db';
import { notFound, param } from '../../lib/http';
import { personSelect } from '../../lib/selects';
import { groupAccess, need } from './access';
import { assignmentsRouter } from './assignments';
import { attendanceRouter } from './attendance';
import { coinsRouter } from './coins';
import { gradesRouter } from './grades';
import { lessonsRouter } from './lessons';
import { movesRouter } from './moves';
import { planRouter } from './plan';
import { unitsRouter } from './units';
import { viewsRouter } from './views';
import { groupFoundationRouter } from '../foundation';

/** /groups/:gid/* — admin, guruh ustozi va guruh o'quvchilari uchun umumiy LMS API. */
export const lmsRouter = Router({ mergeParams: true });

lmsRouter.use(groupAccess);

lmsRouter.get('/', async (req, res) => {
  const group = await prisma.group.findUnique({
    where: { id: param(req, 'gid') },
    select: { id: true, name: true, course: { select: { name: true, type: true, isFoundation: true } }, teacher: { select: personSelect }, _count: { select: { lessons: true } } },
  });
  if (!group) throw notFound();
  const { _count, ...info } = group;
  res.json({ ...info, access: req.groupAccess, oldLessons: _count.lessons });
});

// yordamchi ustoz — faqat ruxsat berilgan bo'limlar
lmsRouter.use('/lessons', need('LESSONS'), lessonsRouter);
lmsRouter.use('/plan', need('PLAN'), planRouter);
lmsRouter.use('/assignments', need('LESSONS'), assignmentsRouter);
lmsRouter.use('/attendance', need('ATTENDANCE'), attendanceRouter);
lmsRouter.use('/moves', movesRouter);
lmsRouter.use('/coins', need('COINS'), coinsRouter);
lmsRouter.use('/views', need('LESSONS'), viewsRouter);
lmsRouter.use('/foundation', groupFoundationRouter);
lmsRouter.use(['/grades', '/scores'], need('GRADES'));
lmsRouter.use('/homework', need('HOMEWORK'));
lmsRouter.use(['/units', '/topics', '/vocab', '/questions'], need('LESSONS'));
lmsRouter.use('/', gradesRouter);
lmsRouter.use('/', unitsRouter);
