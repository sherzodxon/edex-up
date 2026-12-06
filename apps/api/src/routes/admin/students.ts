import { Router } from 'express';
import { prisma, type Prisma } from '@edex/db';
import { studentCreateSchema, studentListQuerySchema, studentUpdateSchema } from '@edex/shared';
import { audit } from '../../lib/audit';
import { sweepLater } from '../../services/storage';
import { dateOrNull, paged, personSearch } from '../../lib/http';
import { generatePassword, hashPassword } from '../../lib/password';
import { studentSelect } from '../../lib/selects';
import { assertIdentity, assertUserRole, revokeAllSessions, withPhoto } from '../../services/users';

export const studentsRouter = Router();

studentsRouter.get('/', async (req, res) => {
  const q = studentListQuerySchema.parse(req.query);
  const where: Prisma.UserWhereInput = {
    role: 'STUDENT',
    AND: personSearch(q.q),
    ...(q.status && { studentProfile: { status: q.status } }),
    ...(q.groupId && { studentGroups: { some: { groupId: q.groupId, leftAt: null } } }),
  };
  res.json(
    await paged(
      q,
      async (p) => (await prisma.user.findMany({ where, select: studentSelect, orderBy: { createdAt: 'desc' }, ...p })).map((u) => withPhoto(u, req.auth!.userId)),
      () => prisma.user.count({ where }),
    ),
  );
});

studentsRouter.get('/:id', async (req, res) => {
  await assertUserRole(req.params.id, 'STUDENT');
  res.json(await prisma.user.findUnique({ where: { id: req.params.id }, select: studentSelect }));
});

studentsRouter.post('/', async (req, res) => {
  const d = studentCreateSchema.parse(req.body);
  assertIdentity('STUDENT', d);
  const password = d.password ?? generatePassword();
  const passwordHash = await hashPassword(password);

  const user = await prisma.$transaction(async (tx) => {
    const u = await tx.user.create({
      data: {
        role: 'STUDENT',
        phone: d.phone,
        firstName: d.firstName,
        lastName: d.lastName,
        passwordHash,
        studentProfile: {
          create: {
            birthDate: dateOrNull(d.birthDate),
            parentName: d.parentName,
            parentPhone: d.parentPhone,
            note: d.note,
            status: d.status,
          },
        },
      },
      select: studentSelect,
    });
    await audit(tx, req.auth!.userId, 'student.create', 'User', u.id);
    return u;
  });

  // Generatsiya qilingan parol faqat shu javobda, bir marta.
  res.status(201).json({ ...user, password: d.password ? undefined : password });
});

studentsRouter.patch('/:id', async (req, res) => {
  const id = req.params.id;
  const d = studentUpdateSchema.parse(req.body);
  await assertUserRole(id, 'STUDENT');

  const profile = {
    birthDate: dateOrNull(d.birthDate),
    parentName: d.parentName,
    parentPhone: d.parentPhone,
    note: d.note,
    status: d.status,
  };
  const user = await prisma.$transaction(async (tx) => {
    const u = await tx.user.update({
      where: { id },
      data: {
        firstName: d.firstName,
        lastName: d.lastName,
        phone: d.phone,
        isActive: d.isActive,
        studentProfile: { upsert: { create: profile, update: profile } },
      },
      select: studentSelect,
    });
    if (d.isActive === false) await revokeAllSessions(tx, id);
    await audit(tx, req.auth!.userId, 'student.update', 'User', id, { fields: Object.keys(d) });
    return u;
  });
  res.json(user);
});

studentsRouter.delete('/:id', async (req, res) => {
  const id = req.params.id;
  await assertUserRole(id, 'STUDENT');
  await prisma.$transaction(async (tx) => {
    await tx.user.delete({ where: { id } });
    await audit(tx, req.auth!.userId, 'student.delete', 'User', id);
  });
  sweepLater(); // topshiriq/video fayllari
  res.status(204).end();
});
