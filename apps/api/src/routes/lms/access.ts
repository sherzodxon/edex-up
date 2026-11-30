import type { RequestHandler } from 'express';
import { prisma } from '@edex/db';
import { uz } from '@edex/shared';
import { HttpError, notFound, param } from '../../lib/http';

/** /groups/:gid/* uchun ruxsat: admin va guruh ustozi — staff, guruhdagi faol o'quvchi — member. */
export const groupAccess: RequestHandler = async (req, _res, next) => {
  const gid = param(req, 'gid');
  const group = await prisma.group.findUnique({ where: { id: gid }, select: { teacherId: true } });
  if (!group) throw notFound();
  const { role, userId } = req.auth!;

  if (role === 'ADMIN' || (role === 'TEACHER' && group.teacherId === userId)) req.groupAccess = 'staff';
  else if (
    role === 'STUDENT' &&
    (await prisma.groupStudent.findFirst({ where: { groupId: gid, studentId: userId, leftAt: null }, select: { groupId: true } }))
  )
    req.groupAccess = 'member';
  else throw new HttpError(403, uz.errors.forbidden);
  next();
};

export const staffOnly: RequestHandler = (req, _res, next) => {
  if (req.groupAccess !== 'staff') throw new HttpError(403, uz.errors.forbidden);
  next();
};

export const memberOnly: RequestHandler = (req, _res, next) => {
  if (req.groupAccess !== 'member') throw new HttpError(403, uz.errors.forbidden);
  next();
};

/** Yangi element tartib raqami: oxiriga */
export const nextPosition = (count: number, given?: number) => given ?? count;
