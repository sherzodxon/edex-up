import { Router } from 'express';
import { prisma, type Prisma } from '@edex/db';
import { assertAssistants } from '../../services/assistants';
import { adminCan, groupCreateSchema, groupListQuerySchema, groupStudentAddSchema, groupStudentTermsSchema, groupUpdateSchema, uz } from '@edex/shared';
import { audit } from '../../lib/audit';
import { sweepLater } from '../../services/storage';
import { dateOrNull, HttpError, notFound, paged } from '../../lib/http';
import { groupInclude, personSelect, slotsInclude } from '../../lib/selects';
import { ensureGroupSlot } from '../../services/exams/core';
import { assertGroupSlotsFree } from '../../services/schedule';
import { resyncStudentParents } from '../../services/telegram/links';
import { assertUserRole } from '../../services/users';

export const groupsRouter = Router();

const notTeacher = () => new HttpError(400, uz.errors.notTeacher);

groupsRouter.get('/', async (req, res) => {
  const q = groupListQuerySchema.parse(req.query);
  const where: Prisma.GroupWhereInput = {
    ...(q.q && { name: { contains: q.q, mode: 'insensitive' } }),
    ...(q.courseId && { courseId: q.courseId }),
    ...(q.teacherId && { teacherId: q.teacherId }),
    ...(q.status && { status: q.status }),
  };
  res.json(
    await paged(
      q,
      (p) => prisma.group.findMany({ where, include: groupInclude, orderBy: [{ status: 'asc' }, { name: 'asc' }], ...p }),
      () => prisma.group.count({ where }),
    ),
  );
});

groupsRouter.get('/:id', async (req, res) => {
  const group = await prisma.group.findUnique({
    where: { id: req.params.id },
    include: {
      ...groupInclude,
      slots: slotsInclude(),
      students: {
        where: { leftAt: null },
        orderBy: { joinedAt: 'asc' },
        select: { studentId: true, joinedAt: true, discountPercent: true, teacherPercent: true, student: { select: { ...personSelect, phone: true } } },
      },
    },
  });
  if (!group) throw notFound();
  res.json(adminCan(req.auth, 'FINANCE') ? group : { ...group, students: group.students.map((s) => ({ ...s, teacherPercent: null })) });
});

groupsRouter.post('/', async (req, res) => {
  const { assistantIds, ...d } = groupCreateSchema.parse(req.body);
  await assertUserRole(d.teacherId, 'TEACHER', notTeacher);
  await assertAssistants(assistantIds ?? []);
  const course = await prisma.course.findUnique({ where: { id: d.courseId } });
  if (!course) throw notFound();

  const group = await prisma.$transaction(async (tx) => {
    const g = await tx.group.create({
      data: {
        ...d,
        monthlyPrice: d.monthlyPrice ?? course.monthlyPrice,
        startDate: new Date(d.startDate),
        endDate: dateOrNull(d.endDate),
        ...(assistantIds?.length && { assistants: { create: assistantIds.map((userId) => ({ userId })) } }),
      },
      include: groupInclude,
    });
    await audit(tx, req.auth!.userId, 'group.create', 'Group', g.id, { ...d, assistantIds });
    return g;
  });
  await ensureGroupSlot(group.id);
  res.status(201).json(group);
});

groupsRouter.patch('/:id', async (req, res) => {
  const id = req.params.id;
  const { assistantIds, ...d } = groupUpdateSchema.parse(req.body);
  const current = await prisma.group.findUnique({ where: { id } });
  if (!current) throw notFound();
  if (d.teacherId) await assertUserRole(d.teacherId, 'TEACHER', notTeacher);
  if (assistantIds) await assertAssistants(assistantIds);

  const teacherId = d.teacherId ?? current.teacherId;
  const roomId = d.roomId === undefined ? current.roomId : d.roomId;
  const status = d.status ?? current.status;
  const changed = teacherId !== current.teacherId || roomId !== current.roomId || status !== current.status;
  if (status === 'ACTIVE' && changed) await assertGroupSlotsFree(id, teacherId, roomId);

  const group = await prisma.$transaction(async (tx) => {
    if (assistantIds) {
      // to'liq almashtiriladi; olib tashlangan yordamchi o'tadigan darslar guruh ustoziga qaytadi
      await tx.groupAssistant.deleteMany({ where: { groupId: id, userId: { notIn: assistantIds } } });
      await tx.scheduleSlot.updateMany({ where: { groupId: id, assistantId: { notIn: assistantIds } }, data: { assistantId: null } });
      await tx.groupAssistant.createMany({ data: assistantIds.map((userId) => ({ groupId: id, userId })), skipDuplicates: true });
    }
    const g = await tx.group.update({
      where: { id },
      data: { ...d, startDate: dateOrNull(d.startDate) ?? undefined, endDate: dateOrNull(d.endDate) },
      include: groupInclude,
    });
    await audit(tx, req.auth!.userId, 'group.update', 'Group', id, { ...d, ...(assistantIds && { assistantIds }) });
    return g;
  });
  res.json(group);
});

groupsRouter.delete('/:id', async (req, res) => {
  await prisma.$transaction(async (tx) => {
    await tx.group.delete({ where: { id: req.params.id } });
    await audit(tx, req.auth!.userId, 'group.delete', 'Group', req.params.id);
  });
  sweepLater(); // topshiriq/video fayllari
  res.status(204).end();
});

groupsRouter.post('/:id/students', async (req, res) => {
  const groupId = req.params.id;
  const d = groupStudentAddSchema.parse(req.body);
  if (d.discountPercent > 0 && !adminCan(req.auth, 'FINANCE')) throw new HttpError(403, uz.staff.noDiscount);
  if (!(await prisma.group.findUnique({ where: { id: groupId }, select: { id: true } }))) throw notFound();
  await assertUserRole(d.studentId, 'STUDENT', () => new HttpError(400, uz.errors.notStudent));
  const joinedAt = d.joinedAt ? new Date(`${d.joinedAt}T00:00:00+05:00`) : new Date();

  await prisma.$transaction(async (tx) => {
    await tx.groupStudent.upsert({
      where: { groupId_studentId: { groupId, studentId: d.studentId } },
      create: { groupId, studentId: d.studentId, discountPercent: d.discountPercent, joinedAt },
      update: { leftAt: null, joinedAt, discountPercent: d.discountPercent },
    });
    // ketgan o'quvchi qaytdi: holati «Ketgan» qolsa oylik hisoblanmaydi
    await tx.studentProfile.updateMany({ where: { userId: d.studentId, status: 'LEFT' }, data: { status: 'ACTIVE' } });
    await audit(tx, req.auth!.userId, 'group.addStudent', 'Group', groupId, d);
  });
  await resyncStudentParents(d.studentId);
  res.status(201).json({ ok: true });
});

/** Imtiyoz: chegirma / to'lovdan ozod va shu o'quvchi uchun ustoz ulushi. Keyingi hisoblash va to'lovlarga ta'sir qiladi (eskilari o'zgarmaydi). */
groupsRouter.patch('/:id/students/:studentId', async (req, res) => {
  const { id: groupId, studentId } = req.params;
  const d = groupStudentTermsSchema.parse(req.body);
  await prisma.$transaction(async (tx) => {
    const r = await tx.groupStudent.updateMany({ where: { groupId, studentId, leftAt: null }, data: d });
    if (!r.count) throw notFound();
    await audit(tx, req.auth!.userId, 'group.studentTerms', 'Group', groupId, { studentId, ...d });
  });
  res.status(204).end();
});

// Guruhdan chiqarish — faqat sabab bilan: POST /admin/students/:id/leave
