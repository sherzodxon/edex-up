import { Router } from 'express';
import { prisma } from '@edex/db';
import { uz } from '@edex/shared';
import { audit } from '../../lib/audit';
import { HttpError, notFound } from '../../lib/http';
import { generatePassword, hashPassword } from '../../lib/password';
import { revokeAllSessions } from '../../services/users';
import { coinsAdminRouter } from './coins';
import { coursesRouter } from './courses';
import { faceAdminRouter } from './face';
import { financeRouter } from './finance';
import { groupsRouter } from './groups';
import { roomsRouter } from './rooms';
import { scheduleRouter } from './schedule';
import { studentsRouter } from './students';
import { teachersRouter } from './teachers';

export const adminRouter = Router();

adminRouter.get('/stats', async (_req, res) => {
  const [students, activeStudents, activeGroups, teachers] = await Promise.all([
    prisma.user.count({ where: { role: 'STUDENT' } }),
    prisma.user.count({ where: { role: 'STUDENT', isActive: true, studentProfile: { status: 'ACTIVE' } } }),
    prisma.group.count({ where: { status: 'ACTIVE' } }),
    prisma.user.count({ where: { role: 'TEACHER' } }),
  ]);
  res.json({ students, activeStudents, activeGroups, teachers });
});

adminRouter.post('/users/:id/reset-password', async (req, res) => {
  const id = req.params.id;
  const user = await prisma.user.findUnique({ where: { id }, select: { id: true, username: true, phone: true } });
  if (!user) throw notFound();
  if (id === req.auth!.userId) throw new HttpError(400, uz.errors.forbidden);

  const password = generatePassword();
  const passwordHash = await hashPassword(password);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data: { passwordHash, failedLoginCount: 0, lockedUntil: null } });
    await revokeAllSessions(tx, id);
    await audit(tx, req.auth!.userId, 'user.resetPassword', 'User', id);
  });
  res.json({ password, login: user.phone ?? user.username });
});

adminRouter.use('/students', studentsRouter);
adminRouter.use('/teachers', teachersRouter);
adminRouter.use('/courses', coursesRouter);
adminRouter.use('/rooms', roomsRouter);
adminRouter.use('/groups', groupsRouter);
adminRouter.use('/schedule', scheduleRouter);
adminRouter.use('/finance', financeRouter);
adminRouter.use('/coins', coinsAdminRouter);
adminRouter.use('/face', faceAdminRouter);
