import { Router } from 'express';
import { prisma, type Prisma } from '@edex/db';
import { assertAssistants } from '../../services/assistants';
import { adminCan, freezeSchema, groupCreateSchema, groupImportSchema, groupListQuerySchema, groupStudentAddSchema, groupStudentTermsSchema, groupUpdateSchema, memberActivateSchema, memberFreezeSchema, todayTashkent, unfreezeSchema, uz } from '@edex/shared';
import { audit } from '../../lib/audit';
import { sweepLater } from '../../services/storage';
import { dateOrNull, HttpError, notFound, paged } from '../../lib/http';
import { groupInclude, personSelect, slotsInclude } from '../../lib/selects';
import { activateMembers, freezeGroup, freezeInclude, freezeMember, joinGroup, toFreezeRow, unfreezeGroup } from '../../services/members';
import { importGroup, parseGroupFile, sendGroupTemplate } from '../../services/group-import';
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
      // ochiqlari hammasi, tugaganlari ham (tarix)
      freezes: { orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], include: freezeInclude },
      students: {
        where: { leftAt: null },
        orderBy: [{ student: { firstName: 'asc' } }, { student: { lastName: 'asc' } }],
        select: { studentId: true, joinedAt: true, status: true, activatedAt: true, discountPercent: true, teacherPercent: true, student: { select: { ...personSelect, phone: true } } },
      },
    },
  });
  if (!group) throw notFound();
  const { freezes, ...g } = group;
  const body = { ...g, freezes: freezes.map(toFreezeRow) };
  res.json(adminCan(req.auth, 'FINANCE') ? body : { ...body, students: group.students.map((s) => ({ ...s, teacherPercent: null })) });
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
  // muzlatish va qaytarish — faqat sana (va sabab) bilan: /freeze, /unfreeze
  if (current.status === 'FROZEN' && d.status === 'ACTIVE') throw new HttpError(400, uz.freeze.errors.useActivate);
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
    // tugatilgan guruh qayta ochilsa eski muzlatish davom etib qolmasin
    if (current.status === 'FROZEN' && status === 'FINISHED') await tx.freeze.updateMany({ where: { groupId: id, studentId: null, toDate: null }, data: { toDate: new Date(todayTashkent()) } });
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
    await joinGroup(tx, { groupId, studentId: d.studentId, joinedAt, discountPercent: d.discountPercent });
    await audit(tx, req.auth!.userId, 'group.addStudent', 'Group', groupId, d);
  });
  await resyncStudentParents(d.studentId);
  res.status(201).json({ ok: true });
});

/** EdEx Up'dan oldin boshlangan guruhni kiritish: shablon → tekshirish (saqlamaydi) → saqlash. Parollar faqat shu javobda. */
groupsRouter.get('/:id/import/template.xlsx', async (_req, res) => {
  await sendGroupTemplate(res);
});
groupsRouter.post('/:id/import/parse', async (req, res) => {
  res.json(await parseGroupFile(req.params.id, req, res));
});
groupsRouter.post('/:id/import', async (req, res) => {
  res.set('Cache-Control', 'no-store').status(201).json(await importGroup(req.params.id, req.auth!.userId, groupImportSchema.parse(req.body)));
});

/** Butun guruhni muzlatish (sabab majburiy) va qayta boshlash */
groupsRouter.post('/:id/freeze', async (req, res) => {
  await freezeGroup(req.params.id, req.auth!.userId, freezeSchema.parse(req.body));
  res.status(204).end();
});
groupsRouter.post('/:id/unfreeze', async (req, res) => {
  await unfreezeGroup(req.params.id, req.auth!.userId, unfreezeSchema.parse(req.body));
  res.status(204).end();
});

/** O'quvchini faollashtirish (yangi yoki muzlatilgan, bir nechtasi birga) va muzlatish */
groupsRouter.post('/:id/students/activate', async (req, res) => {
  await activateMembers(req.params.id, req.auth!.userId, memberActivateSchema.parse(req.body));
  res.status(204).end();
});
groupsRouter.post('/:id/students/freeze', async (req, res) => {
  await freezeMember(req.params.id, req.auth!.userId, memberFreezeSchema.parse(req.body));
  res.status(204).end();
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
