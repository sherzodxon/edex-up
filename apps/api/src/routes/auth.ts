import { Router, type CookieOptions } from 'express';
import { prisma } from '@edex/db';
import { loginSchema, ROLES, uz, type Role, type SupportInfo } from '@edex/shared';
import { env } from '../env';
import { HttpError, notFound } from '../lib/http';
import { authUserSelect } from '../lib/selects';
import { REFRESH_TTL_MS } from '../lib/tokens';
import { requireAuth } from '../middleware/auth';
import { login, logout, refresh } from '../services/auth';
import { branchSettings } from '../services/checkin';

/** Har rolga alohida cookie: bitta brauzerda admin, ustoz va o'quvchi birga ochiq turadi. */
const cookieName = (role: Role) => `edex_rt_${role.toLowerCase()}`;
/** Eski umumiy cookie: birinchi yangilashda rol cookie'siga o'tadi (hech kim tizimdan chiqib ketmaydi) */
const LEGACY = 'edex_rt';
const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.isProd,
  sameSite: 'lax',
  path: '/',
  maxAge: REFRESH_TTL_MS,
};

type RefreshReq = { cookies?: Record<string, string>; body?: { refreshToken?: unknown; role?: unknown } };
/** Mobil: body'dagi refreshToken (ustun: tizim cookie'si eski bo'lib qolishi mumkin). */
const bodyToken = (req: RefreshReq) => (typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : undefined);
const roleOf = (req: RefreshReq) => ROLES.find((r) => r === req.body?.role);
/** Web: so'ralgan rol cookie'si; rol aytilmasa (bosh sahifa, /login) — hammasi navbat bilan. */
const webCookies = (req: RefreshReq) => {
  const role = roleOf(req);
  return [...(role ? [role] : ROLES).map(cookieName), LEGACY].filter((name) => req.cookies?.[name]);
};

export const authRouter = Router();

authRouter.post('/login', async (req, res) => {
  const input = loginSchema.parse(req.body);
  const result = await login(input, {
    userAgent: req.get('user-agent') ?? null,
    ip: req.ip ?? null,
    deviceName: input.deviceName ?? null,
  });
  res.cookie(cookieName(result.user.role), result.refreshToken, cookieOptions);
  res.json(result);
});

/** Kirmagan foydalanuvchi uchun: parolni unutganda kimga yozish (faqat admin kiritgan username) */
authRouter.get('/support', async (_req, res) => {
  res.json({ telegram: (await branchSettings()).supportTelegram } satisfies SupportInfo);
});

authRouter.post('/refresh', async (req, res) => {
  const token = bodyToken(req);
  if (token) return void res.json(await refresh(token));
  for (const name of webCookies(req)) {
    try {
      const result = await refresh(req.cookies[name], roleOf(req));
      if (name === LEGACY) res.clearCookie(LEGACY, { path: '/' });
      res.cookie(cookieName(result.user.role), result.refreshToken, cookieOptions);
      return void res.json(result);
    } catch (e) {
      if (!(e instanceof HttpError)) throw e; // baza uzilsa cookie o'chmasin
      if (name !== LEGACY) res.clearCookie(name, { path: '/' }); // eski cookie boshqa rolniki bo'lishi mumkin
    }
  }
  throw new HttpError(401, uz.errors.sessionExpired);
});

authRouter.post('/logout', async (req, res) => {
  const token = bodyToken(req);
  if (token) await logout(token);
  else
    for (const name of webCookies(req)) {
      await logout(req.cookies[name]);
      res.clearCookie(name, { path: '/' });
    }
  res.status(204).end();
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.auth!.userId }, select: authUserSelect });
  if (!user) throw notFound();
  res.json(user);
});
