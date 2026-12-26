import type { Request, RequestHandler } from 'express';
import { prisma } from '@edex/db';
import { canDo, canEditDate, EDIT_WINDOW_DAYS, todayTashkent, uz, type AssistantPermission } from '@edex/shared';
import { allows, permsOf } from '../../services/assistants';
import { HttpError, notFound, param } from '../../lib/http';

/** /groups/:gid/* uchun ruxsat: admin va guruh ustozi — staff, guruhdagi faol o'quvchi — member. */
export const groupAccess: RequestHandler = async (req, _res, next) => {
  const gid = param(req, 'gid');
  const group = await prisma.group.findUnique({ where: { id: gid }, select: { teacherId: true } });
  if (!group) throw notFound();
  const { role, userId } = req.auth!;

  if (role === 'ADMIN' || (role === 'TEACHER' && group.teacherId === userId)) req.groupAccess = 'staff';
  else if (role === 'TEACHER' && (await prisma.groupAssistant.findUnique({ where: { groupId_userId: { groupId: gid, userId } } }))) {
    // yordamchi ustoz — staff, lekin faqat ruxsat berilgan bo'limlar (`need`)
    req.groupAccess = 'staff';
    req.perms = (await permsOf(userId)) ?? [];
  } else if (
    role === 'STUDENT' &&
    (await prisma.groupStudent.findFirst({ where: { groupId: gid, studentId: userId, leftAt: null }, select: { groupId: true } }))
  )
    req.groupAccess = 'member';
  else throw new HttpError(403, uz.errors.forbidden);
  next();
};

/** Yordamchi ustozda shu yoki cheklangan adminda bo'lim ruxsati bo'lmasa — 403 (o'quvchi va asosiy ustozga ta'sir qilmaydi). */
export const need =
  (p: AssistantPermission): RequestHandler =>
  (req, _res, next) => {
    if (req.groupAccess === 'staff' && (!allows(req.perms ?? null, p) || !canDo(req.auth, p))) throw new HttpError(403, uz.assistant.noPermission);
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

/** Ustoz o'tgan kunni faqat EDIT_WINDOW_DAYS ichida o'zgartiradi (admin — doim). Kelajak — hech kim. */
export function assertEditableDate(req: Request, date: string) {
  const today = todayTashkent();
  if (date > today) throw new HttpError(400, uz.attendance.futureDate);
  if (!canEditDate(date, today, req.auth!.role === 'ADMIN')) throw new HttpError(403, uz.attendance.editWindow(EDIT_WINDOW_DAYS));
}
