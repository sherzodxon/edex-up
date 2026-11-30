import type { RequestHandler } from 'express';
import { prisma, type Role } from '@edex/db';
import { uz } from '@edex/shared';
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
    select: { id: true, revokedAt: true, expiresAt: true, user: { select: { id: true, role: true, isActive: true } } },
  });
  if (!session || session.revokedAt || session.expiresAt < new Date() || !session.user.isActive) {
    throw new HttpError(401, uz.errors.sessionExpired);
  }

  req.auth = { userId: session.user.id, role: session.user.role, sessionId: session.id };
  next();
};

export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.auth || !roles.includes(req.auth.role)) throw new HttpError(403, uz.errors.forbidden);
    next();
  };
