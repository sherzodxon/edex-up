import { Router } from 'express';
import { prisma } from '@edex/db';
import { passwordSheetSchema, type PasswordList } from '@edex/shared';
import { notFound } from '../../lib/http';
import { secretBoxReady } from '../../lib/secret-box';
import { openPassword } from '../../services/passwords';

/** Joriy parollar: faqat admin; ro'yxatda parol yo'q, ko'rish alohida so'rov va AuditLog'ga yoziladi. */
export const passwordsRouter = Router();

passwordsRouter.get('/', async (_req, res) => {
  const users = await prisma.user.findMany({
    where: { role: { in: ['STUDENT', 'TEACHER'] } },
    orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    select: {
      id: true, role: true, firstName: true, lastName: true, username: true, phone: true, isActive: true,
      password: { select: { userId: true } },
      studentGroups: { select: { group: { select: { id: true, name: true } } } },
    },
  });
  const body: PasswordList = {
    ready: secretBoxReady(),
    items: users.map(({ password, studentGroups, username, phone, ...u }) => ({
      ...u,
      login: phone ?? username ?? '',
      groups: studentGroups.map((g) => g.group),
      saved: !!password,
    })),
  };
  res.json(body);
});

passwordsRouter.post('/reveal', async (req, res) => {
  const { userIds } = passwordSheetSchema.parse(req.body);
  const rows = await prisma.userPassword.findMany({
    where: { userId: { in: userIds }, user: { role: { in: ['STUDENT', 'TEACHER'] } } },
  });
  if (!rows.length) throw notFound();
  await prisma.auditLog.createMany({
    data: rows.map((r) => ({ actorId: req.auth!.userId, action: 'user.viewPassword', entity: 'User', entityId: r.userId })),
  });
  res.set('Cache-Control', 'no-store').json(rows.map((r) => ({ id: r.userId, password: openPassword(r.sealed) })));
});
