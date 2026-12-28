import { Router } from 'express';
import { prisma, type Prisma } from '@edex/db';
import { adminCan, listQuerySchema, teacherCreateSchema, teacherUpdateSchema } from '@edex/shared';
import { audit } from '../../lib/audit';
import { paged, personSearch } from '../../lib/http';
import { generatePassword, hashPassword } from '../../lib/password';
import { savePassword } from '../../services/passwords';
import { teacherSelect } from '../../lib/selects';
import { assertIdentity, assertUserRole, revokeAllSessions, withPhoto } from '../../services/users';

export const teachersRouter = Router();

teachersRouter.get('/', async (req, res) => {
  const q = listQuerySchema.parse(req.query);
  // ?assistant=1 — yordamchilar, ?assistant=0 — asosiy ustozlar, yo'q — hammasi
  const kind = req.query.assistant === '1' ? true : req.query.assistant === '0' ? false : undefined;
  const where: Prisma.UserWhereInput = {
    role: 'TEACHER',
    ...(kind !== undefined && { teacherProfile: kind ? { isAssistant: true } : { OR: [{ isAssistant: false }] } }),
    AND: personSearch(q.q, (w) => [{ username: { contains: w.toLowerCase() } }]),
  };
  res.json(
    await paged(
      q,
      async (p) => (await prisma.user.findMany({ where, select: teacherSelect, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...p })).map((u) => {
        const row = withPhoto(u, req.auth!.userId);
        // guruh formasi uchun ro'yxat kerak, ustoz foizi va izoh emas
        return adminCan(req.auth, 'TEACHERS') ? row : { ...row, teacherProfile: row.teacherProfile && { isAssistant: row.teacherProfile.isAssistant } };
      }),
      () => prisma.user.count({ where }),
    ),
  );
});

teachersRouter.post('/', async (req, res) => {
  const d = teacherCreateSchema.parse(req.body);
  assertIdentity('TEACHER', d);
  const password = d.password ?? generatePassword();
  const passwordHash = await hashPassword(password);

  const user = await prisma.$transaction(async (tx) => {
    const u = await tx.user.create({
      data: {
        role: 'TEACHER',
        username: d.username,
        firstName: d.firstName,
        lastName: d.lastName,
        passwordHash,
        teacherProfile: { create: { salaryPercent: d.salaryPercent, note: d.note, isAssistant: d.isAssistant, permissions: d.isAssistant ? d.permissions : [] } },
      },
      select: teacherSelect,
    });
    await savePassword(tx, u.id, password);
    await audit(tx, req.auth!.userId, 'teacher.create', 'User', u.id, { salaryPercent: d.salaryPercent, isAssistant: d.isAssistant, permissions: d.permissions });
    return u;
  });
  res.status(201).json({ ...user, password: d.password ? undefined : password });
});

teachersRouter.patch('/:id', async (req, res) => {
  const id = req.params.id;
  const d = teacherUpdateSchema.parse(req.body);
  await assertUserRole(id, 'TEACHER');

  const profile = { salaryPercent: d.salaryPercent, note: d.note, isAssistant: d.isAssistant, permissions: d.permissions };
  const user = await prisma.$transaction(async (tx) => {
    const u = await tx.user.update({
      where: { id },
      data: {
        firstName: d.firstName,
        lastName: d.lastName,
        username: d.username,
        isActive: d.isActive,
        teacherProfile: { upsert: { create: profile, update: profile } },
      },
      select: teacherSelect,
    });
    if (d.isActive === false) await revokeAllSessions(tx, id);
    await audit(tx, req.auth!.userId, 'teacher.update', 'User', id, {
      fields: Object.keys(d),
      ...(d.salaryPercent !== undefined && { salaryPercent: d.salaryPercent }),
      ...(d.permissions !== undefined && { permissions: d.permissions }),
    });
    return u;
  });
  res.json(user);
});

teachersRouter.delete('/:id', async (req, res) => {
  const id = req.params.id;
  await assertUserRole(id, 'TEACHER');
  // Ustoz guruhlari qoladi, faqat ustozsiz bo'ladi (SetNull).
  await prisma.$transaction(async (tx) => {
    await tx.user.delete({ where: { id } });
    await audit(tx, req.auth!.userId, 'teacher.delete', 'User', id);
  });
  res.status(204).end();
});
