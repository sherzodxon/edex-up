import { prisma } from '@edex/db';
import { normalizePhone, uz, type AuthResponse, type LoginInput } from '@edex/shared';
import { HttpError } from '../lib/http';
import { verifyPassword } from '../lib/password';
import { authUserSelect } from '../lib/selects';
import { hashesEqual, hashRefresh, newRefreshSecret, parseRefreshToken, REFRESH_TTL_MS, signAccess } from '../lib/tokens';
import {
  afterFailedLogin,
  isLocked,
  lockMinutesLeft,
  looksLikePhone,
  sessionsToRevoke,
  STUDENT_SESSION_LIMIT,
} from './auth-rules';

type ClientMeta = { userAgent: string | null; ip: string | null; deviceName: string | null };

const unauthorized = () => new HttpError(401, uz.errors.sessionExpired);

export async function login(input: LoginInput, meta: ClientMeta): Promise<AuthResponse> {
  const phone = looksLikePhone(input.login) ? normalizePhone(input.login) : null;
  const user = phone
    ? await prisma.user.findFirst({ where: { phone, role: 'STUDENT' } })
    : await prisma.user.findFirst({ where: { username: input.login.trim().toLowerCase(), role: { in: ['ADMIN', 'TEACHER'] } } });
  if (!user) throw new HttpError(401, uz.errors.badCredentials);

  const now = new Date();
  if (user.lockedUntil && isLocked(user.lockedUntil, now)) {
    throw new HttpError(423, uz.errors.locked(lockMinutesLeft(user.lockedUntil, now)));
  }

  if (!(await verifyPassword(input.password, user.passwordHash))) {
    const next = afterFailedLogin(user.failedLoginCount, now);
    await prisma.user.update({ where: { id: user.id }, data: next });
    throw next.lockedUntil
      ? new HttpError(423, uz.errors.locked(lockMinutesLeft(next.lockedUntil, now)))
      : new HttpError(401, uz.errors.badCredentials);
  }

  if (!user.isActive) throw new HttpError(403, uz.errors.inactive);

  return prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { failedLoginCount: 0, lockedUntil: null } });

    if (user.role === 'STUDENT') {
      const active = await tx.session.findMany({
        where: { userId: user.id, revokedAt: null, expiresAt: { gt: now } },
        select: { id: true, createdAt: true },
      });
      const ids = sessionsToRevoke(active, STUDENT_SESSION_LIMIT);
      if (ids.length) await tx.session.updateMany({ where: { id: { in: ids } }, data: { revokedAt: now } });
    }

    const secret = newRefreshSecret();
    const session = await tx.session.create({
      data: {
        userId: user.id,
        refreshTokenHash: hashRefresh(secret),
        deviceName: meta.deviceName,
        userAgent: meta.userAgent,
        ip: meta.ip,
        lastUsedAt: now,
        expiresAt: new Date(now.getTime() + REFRESH_TTL_MS),
      },
    });

    return {
      accessToken: signAccess({ sub: user.id, role: user.role, sid: session.id }),
      refreshToken: `${session.id}.${secret}`,
      user: { id: user.id, role: user.role, firstName: user.firstName, lastName: user.lastName, username: user.username, phone: user.phone },
    };
  });
}

/** Refresh rotatsiyasi: har chaqiruvda yangi secret, eskisi darhol yaroqsiz. */
export async function refresh(token: string | undefined): Promise<AuthResponse> {
  const parsed = token ? parseRefreshToken(token) : null;
  if (!parsed) throw unauthorized();

  const now = new Date();
  const session = await prisma.session.findUnique({
    where: { id: parsed.sessionId },
    include: { user: { select: { ...authUserSelect, isActive: true } } },
  });
  if (!session || session.revokedAt || session.expiresAt <= now || !session.user.isActive) throw unauthorized();

  if (!hashesEqual(session.refreshTokenHash, hashRefresh(parsed.secret))) {
    // Eski (allaqachon almashtirilgan) token qayta ishlatildi — o'g'irlangan bo'lishi mumkin, sessiyani yopamiz.
    await prisma.session.update({ where: { id: session.id }, data: { revokedAt: now } });
    throw unauthorized();
  }

  const secret = newRefreshSecret();
  await prisma.session.update({
    where: { id: session.id },
    data: { refreshTokenHash: hashRefresh(secret), lastUsedAt: now },
  });

  const { isActive: _isActive, ...user } = session.user;
  return {
    accessToken: signAccess({ sub: user.id, role: user.role, sid: session.id }),
    refreshToken: `${session.id}.${secret}`,
    user,
  };
}

export async function logout(token: string | undefined, sessionId?: string) {
  const id = sessionId ?? (token ? parseRefreshToken(token)?.sessionId : undefined);
  if (id) await prisma.session.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: new Date() } });
}
