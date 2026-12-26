import { prisma, type Role } from '@edex/db';
import { normalizePhone, uz, type AuthResponse, type LoginInput } from '@edex/shared';
import { HttpError } from '../lib/http';
import { hashPassword, verifyPassword } from '../lib/password';
import { authUserSelect } from '../lib/selects';
import { hashesEqual, hashRefresh, newRefreshSecret, parseRefreshToken, REFRESH_TTL_MS, signAccess } from '../lib/tokens';
import {
  FailCounter,
  looksLikePhone,
  MAX_FAILS_PER_IP,
  MAX_FAILS_PER_LOGIN,
  sessionsToRevoke,
  STUDENT_SESSION_LIMIT,
} from './auth-rules';
import { rememberPassword } from './passwords';

const loginFails = new FailCounter(MAX_FAILS_PER_LOGIN);
const ipFails = new FailCounter(MAX_FAILS_PER_IP);
/** mavjud bo'lmagan foydalanuvchi uchun ham bcrypt ishlasin (vaqt farqi bo'lmasin) */
const dummyHash = hashPassword('edex-dummy-password');

/** menyu ruxsatlari: kirish javobida ham bo'lsin, aks holda cheklangan xodim birinchi sahifada hamma bo'limni ko'radi */
const profiles = { teacherProfile: authUserSelect.teacherProfile, adminProfile: authUserSelect.adminProfile };

type ClientMeta = { userAgent: string | null; ip: string | null; deviceName: string | null };

const unauthorized = () => new HttpError(401, uz.errors.sessionExpired);

export async function login(input: LoginInput, meta: ClientMeta): Promise<AuthResponse> {
  const phone = looksLikePhone(input.login) ? normalizePhone(input.login) : null;
  const username = input.login.trim().toLowerCase();
  const loginKey = phone ?? username;
  const ipKey = meta.ip ?? 'unknown';
  const wait = Math.max(loginFails.blockedMinutes(loginKey), ipFails.blockedMinutes(ipKey));
  if (wait) throw new HttpError(429, uz.errors.locked(wait));

  const user = phone
    ? await prisma.user.findFirst({ where: { phone, role: 'STUDENT' }, include: profiles })
    : await prisma.user.findFirst({ where: { username, role: { in: ['ADMIN', 'TEACHER'] } }, include: profiles });
  // foydalanuvchi bo'lmasa ham parol tekshiriladi — javob vaqti va matni bir xil (akkaunt borligi bilinmaydi)
  const ok = await verifyPassword(input.password, user?.passwordHash ?? (await dummyHash));
  if (!user || !ok) {
    loginFails.fail(loginKey);
    ipFails.fail(ipKey);
    throw new HttpError(401, uz.errors.badCredentials);
  }
  loginFails.clear(loginKey);
  const now = new Date();

  if (!user.isActive) throw new HttpError(403, uz.errors.inactive);
  if (user.role !== 'ADMIN') await rememberPassword(user.id, input.password);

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
      user: { id: user.id, role: user.role, firstName: user.firstName, lastName: user.lastName, username: user.username, phone: user.phone, teacherProfile: user.teacherProfile, adminProfile: user.adminProfile },
    };
  });
}

/** Refresh rotatsiyasi: har chaqiruvda yangi secret, eskisi darhol yaroqsiz. `role` berilsa boshqa rolning sessiyasi tegilmaydi. */
export async function refresh(token: string | undefined, role?: Role): Promise<AuthResponse> {
  const parsed = token ? parseRefreshToken(token) : null;
  if (!parsed) throw unauthorized();

  const now = new Date();
  const session = await prisma.session.findUnique({
    where: { id: parsed.sessionId },
    include: { user: { select: { ...authUserSelect, isActive: true } } },
  });
  if (!session || session.revokedAt || session.expiresAt <= now || !session.user.isActive) throw unauthorized();
  if (role && session.user.role !== role) throw unauthorized();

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
