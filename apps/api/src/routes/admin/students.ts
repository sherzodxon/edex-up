import { Router } from 'express';
import { prisma, type Prisma } from '@edex/db';
import { currentMonth, monthQuerySchema, studentContactSchema, studentCreateSchema, studentLeaveSchema, studentListQuerySchema, studentUpdateSchema, uz } from '@edex/shared';
import { audit } from '../../lib/audit';
import { sweepLater } from '../../services/storage';
import { dateOrNull, HttpError, notFound, paged, personSearch } from '../../lib/http';
import { generatePassword, hashPassword } from '../../lib/password';
import { studentSelect } from '../../lib/selects';
import { botEnabled, botUsername, esc, sendMessage } from '../../services/telegram/api';
import { createLinkCode, resyncStudentParents } from '../../services/telegram/links';
import { addContact, leaveStudent, studentContacts, studentToLead } from '../../services/retention';
import { studentActivity, studentOverview } from '../../services/student-page';
import { assertIdentity, assertUserRole, createStudent, revokeAllSessions, withPhoto } from '../../services/users';

export const studentsRouter = Router();

studentsRouter.get('/', async (req, res) => {
  const q = studentListQuerySchema.parse(req.query);
  const where: Prisma.UserWhereInput = {
    role: 'STUDENT',
    AND: personSearch(q.q),
    ...(q.status && { studentProfile: { status: q.status } }),
    ...((q.groupId || q.member) && { studentGroups: { some: { groupId: q.groupId, status: q.member, leftAt: null, ...(q.member && { group: { status: { not: 'FINISHED' } } }) } } }),
  };
  res.json(
    await paged(
      q,
      async (p) => (await prisma.user.findMany({ where, select: studentSelect, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...p })).map((u) => withPhoto(u, req.auth!.userId)),
      () => prisma.user.count({ where }),
    ),
  );
});

studentsRouter.get('/:id', async (req, res) => {
  await assertUserRole(req.params.id, 'STUDENT');
  res.json(await prisma.user.findUnique({ where: { id: req.params.id }, select: studentSelect }));
});

studentsRouter.get('/:id/overview', async (req, res) => {
  res.json(await studentOverview(req.params.id, req.auth!.userId));
});

studentsRouter.get('/:id/activity', async (req, res) => {
  await assertUserRole(req.params.id, 'STUDENT');
  res.json(await studentActivity(req.params.id, monthQuerySchema.parse(req.query).month ?? currentMonth()));
});

studentsRouter.post('/', async (req, res) => {
  const d = studentCreateSchema.parse(req.body);
  assertIdentity('STUDENT', d);
  const password = d.password ?? generatePassword();
  const passwordHash = await hashPassword(password);

  const user = await prisma.$transaction((tx) => createStudent(tx, req.auth!.userId, d, password, passwordHash));

  await resyncStudentParents(user.id);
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
    // «Ketgan» holatiga faqat sabab bilan o'tiladi (`/:id/leave`)
    if (d.status === 'FROZEN' && !(await tx.studentProfile.count({ where: { userId: id, status: 'FROZEN' } }))) throw new HttpError(400, uz.freeze.errors.useGroup);
    if (d.status === 'LEFT' && !(await tx.studentProfile.count({ where: { userId: id, status: 'LEFT' } }))) throw new HttpError(400, uz.retention.useLeave);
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
  await resyncStudentParents(id);
  res.json(user);
});

/** Guruhdan yoki markazdan ketish (sabab majburiy) */
studentsRouter.post('/:id/leave', async (req, res) => {
  const id = req.params.id;
  await leaveStudent(id, req.auth!.userId, studentLeaveSchema.parse(req.body));
  await resyncStudentParents(id);
  res.status(204).end();
});

/** Lidlar doskasiga qaytarish (guruhda o'qimayotgan o'quvchi) */
studentsRouter.post('/:id/to-lead', async (req, res) => {
  res.status(201).json(await studentToLead(req.params.id, req.auth!.userId));
});

studentsRouter.get('/:id/contacts', async (req, res) => {
  res.json(await studentContacts(req.params.id));
});

studentsRouter.post('/:id/contacts', async (req, res) => {
  await addContact(req.params.id, req.auth!.userId, studentContactSchema.parse(req.body));
  res.status(201).json({ ok: true });
});

/** Ota-ona Telegram bog'lanishlari */
studentsRouter.get('/:id/parents', async (req, res) => {
  const id = req.params.id;
  await assertUserRole(id, 'STUDENT');
  const [links, code] = await Promise.all([
    prisma.parentLink.findMany({
      where: { studentId: id },
      select: { id: true, via: true, createdAt: true, chat: { select: { firstName: true, username: true, phone: true, blockedAt: true } } },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.parentLinkCode.findFirst({ where: { studentId: id, usedAt: null, expiresAt: { gt: new Date() } }, select: { expiresAt: true } }),
  ]);
  res.json({ links, activeCodeUntil: code?.expiresAt ?? null, botEnabled: botEnabled(), botUsername: botUsername() });
});

/** Bir martalik kod: faqat shu javobda ko'rinadi */
studentsRouter.post('/:id/parent-code', async (req, res) => {
  const id = req.params.id;
  await assertUserRole(id, 'STUDENT');
  const { code, expiresAt } = await createLinkCode(id);
  await audit(prisma, req.auth!.userId, 'parent.code', 'User', id);
  const bot = botUsername();
  res.status(201).json({ code, expiresAt, link: bot ? `https://t.me/${bot}?start=${code}` : null });
});

studentsRouter.delete('/:id/parents/:linkId', async (req, res) => {
  const { id, linkId } = req.params;
  const link = await prisma.parentLink.findFirst({
    where: { id: linkId, studentId: id },
    select: { chatId: true, student: { select: { firstName: true, lastName: true } } },
  });
  if (!link) throw notFound();
  await prisma.$transaction(async (tx) => {
    await tx.parentLink.delete({ where: { id: linkId } });
    await audit(tx, req.auth!.userId, 'parent.unlink', 'User', id, { chatId: link.chatId });
  });
  void sendMessage(link.chatId, esc(uz.parentBot.unlinkedByAdmin(`${link.student.firstName} ${link.student.lastName}`)));
  res.status(204).end();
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
