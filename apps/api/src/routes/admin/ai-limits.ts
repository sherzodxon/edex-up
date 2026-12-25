import { Router } from 'express';
import { prisma } from '@edex/db';
import { aiLimitsSchema, aiUserLimitSchema, aiWeek, type AiLimits } from '@edex/shared';
import { audit } from '../../lib/audit';
import { notFound } from '../../lib/http';
import { branchSettings } from '../../services/checkin';

/** Haftalik AI so'rovlari: rol bo'yicha standart, foydalanuvchiga alohida istisno, shu haftadagi sarf. */
export const aiLimitsRouter = Router();

aiLimitsRouter.get('/', async (_req, res) => {
  const { from, to } = aiWeek(new Date());
  const [b, users, used] = await Promise.all([
    branchSettings(),
    prisma.user.findMany({
      where: { role: { in: ['STUDENT', 'TEACHER'] }, isActive: true },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      select: { id: true, role: true, firstName: true, lastName: true, aiWeeklyLimit: true },
    }),
    prisma.aiUsage.groupBy({ by: ['userId'], where: { createdAt: { gte: from } }, _count: true }),
  ]);
  const by = new Map(used.map((u) => [u.userId, u._count]));
  const body: AiLimits = {
    teacher: b.aiTeacherWeekly,
    student: b.aiStudentWeekly,
    resetsAt: to.toISOString(),
    users: users.map(({ aiWeeklyLimit, ...u }) => ({ ...u, own: aiWeeklyLimit, used: by.get(u.id) ?? 0 })),
  };
  res.json(body);
});

aiLimitsRouter.put('/', async (req, res) => {
  const d = aiLimitsSchema.parse(req.body);
  const data = { aiTeacherWeekly: d.teacher, aiStudentWeekly: d.student };
  await prisma.branchSettings.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
  await audit(prisma, req.auth!.userId, 'ai.limits', 'BranchSettings', '1', d);
  res.status(204).end();
});

aiLimitsRouter.put('/:userId', async (req, res) => {
  const { limit } = aiUserLimitSchema.parse(req.body);
  const id = req.params.userId;
  const { count } = await prisma.user.updateMany({ where: { id, role: { in: ['STUDENT', 'TEACHER'] } }, data: { aiWeeklyLimit: limit } });
  if (!count) throw notFound();
  await audit(prisma, req.auth!.userId, 'ai.userLimit', 'User', id, { limit });
  res.status(204).end();
});
