import type { RequestHandler } from 'express';
import { prisma, type Role } from '@edex/db';
import { adminCan, isDirector, uz, type AdminPermission } from '@edex/shared';
import { adminRule } from '../services/admin-access';
import { HttpError } from '../lib/http';
import { verifyAccess } from '../lib/tokens';

export const requireAuth: RequestHandler = async (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) throw new HttpError(401, uz.errors.unauthorized);

  let payload;
  try {
    payload = verifyAccess(header.slice(7));
  } catch {
    throw new HttpError(401, uz.errors.sessionExpired);
  }

  // Sessiya bekor qilingan bo'lsa (logout, parol tiklash) access token ham darhol ishlamaydi.
  const session = await prisma.session.findUnique({
    where: { id: payload.sid },
    select: { id: true, revokedAt: true, expiresAt: true, user: { select: { id: true, role: true, isActive: true, adminProfile: { select: { position: true, permissions: true } } } } },
  });
  if (!session || session.revokedAt || session.expiresAt < new Date() || !session.user.isActive) {
    throw new HttpError(401, uz.errors.sessionExpired);
  }

  req.auth = { userId: session.user.id, role: session.user.role, sessionId: session.id, adminProfile: session.user.adminProfile };
  next();
};

export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.auth || !roles.includes(req.auth.role)) throw new HttpError(403, uz.errors.forbidden);
    next();
  };

/** /admin/*: ruxsat jadvali bo'yicha (`services/admin-access.ts`); jadvalda yo'q yo'l — yopiq. */
export const adminGate: RequestHandler = (req, _res, next) => {
  const rule = adminRule(req.method, req.baseUrl + req.path);
  const ok = rule === 'ANY' || isDirector(req.auth) || (Array.isArray(rule) && adminCan(req.auth, ...rule));
  if (!rule || !ok) throw new HttpError(403, uz.staff.noAccess);
  next();
};

/** /admin'dan tashqaridagi bo'limlar: adminda shu ruxsat bo'lsin (ustoz va o'quvchiga ta'sir qilmaydi). */
export const adminNeeds =
  (...perms: AdminPermission[]): RequestHandler =>
  (req, _res, next) => {
    if (req.auth?.role === 'ADMIN' && !adminCan(req.auth, ...perms)) throw new HttpError(403, uz.staff.noAccess);
    next();
  };
