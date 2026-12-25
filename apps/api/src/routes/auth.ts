import { Router, type CookieOptions } from 'express';
import { prisma } from '@edex/db';
import { loginSchema, type SupportInfo } from '@edex/shared';
import { env } from '../env';
import { notFound } from '../lib/http';
import { authUserSelect } from '../lib/selects';
import { REFRESH_TTL_MS } from '../lib/tokens';
import { requireAuth } from '../middleware/auth';
import { login, logout, refresh } from '../services/auth';
import { branchSettings } from '../services/checkin';

const COOKIE = 'edex_rt';
const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.isProd,
  sameSite: 'lax',
  path: '/',
  maxAge: REFRESH_TTL_MS,
};

/** Web: httpOnly cookie. Mobil: body'dagi refreshToken. */
// Body ustun: mobil ilovaning tizim cookie'si eski bo'lib qolishi mumkin.
const readRefresh = (req: { cookies?: Record<string, string>; body?: { refreshToken?: unknown } }) =>
  (typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : undefined) ?? req.cookies?.[COOKIE];

export const authRouter = Router();

authRouter.post('/login', async (req, res) => {
  const input = loginSchema.parse(req.body);
  const result = await login(input, {
    userAgent: req.get('user-agent') ?? null,
    ip: req.ip ?? null,
    deviceName: input.deviceName ?? null,
  });
  res.cookie(COOKIE, result.refreshToken, cookieOptions);
  res.json(result);
});

/** Kirmagan foydalanuvchi uchun: parolni unutganda kimga yozish (faqat admin kiritgan username) */
authRouter.get('/support', async (_req, res) => {
  res.json({ telegram: (await branchSettings()).supportTelegram } satisfies SupportInfo);
});

authRouter.post('/refresh', async (req, res) => {
  try {
    const result = await refresh(readRefresh(req));
    res.cookie(COOKIE, result.refreshToken, cookieOptions);
    res.json(result);
  } catch (e) {
    res.clearCookie(COOKIE, { path: '/' });
    throw e;
  }
});

authRouter.post('/logout', async (req, res) => {
  await logout(readRefresh(req));
  res.clearCookie(COOKIE, { path: '/' });
  res.status(204).end();
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.auth!.userId }, select: authUserSelect });
  if (!user) throw notFound();
  res.json(user);
});
