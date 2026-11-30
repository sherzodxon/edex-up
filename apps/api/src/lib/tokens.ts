import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { Role } from '@edex/db';
import { env } from '../env';

export const ACCESS_TTL_SEC = 15 * 60;
export const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export type AccessPayload = { sub: string; role: Role; sid: string };

export const signAccess = (p: AccessPayload) => jwt.sign(p, env.JWT_ACCESS_SECRET, { expiresIn: ACCESS_TTL_SEC });

export const verifyAccess = (token: string) => jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessPayload;

/** Refresh token: `${sessionId}.${secret}`; bazada faqat secret'ning HMAC'i saqlanadi. */
export const newRefreshSecret = () => crypto.randomBytes(32).toString('base64url');

export const hashRefresh = (secret: string) =>
  crypto.createHmac('sha256', env.JWT_REFRESH_SECRET).update(secret).digest('hex');

export function hashesEqual(a: string, b: string) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

export function parseRefreshToken(token: string) {
  const i = token.indexOf('.');
  return i > 0 ? { sessionId: token.slice(0, i), secret: token.slice(i + 1) } : null;
}

/** Video/fayl havolasi uchun qisqa muddatli token (<video src> sarlavha yubora olmaydi). */
export type MediaPayload = { fid: string; uid: string; dl?: boolean };
const mediaSecret = () => `${env.JWT_ACCESS_SECRET}:media`;

export const signMedia = (p: MediaPayload, ttlSec: number) => jwt.sign(p, mediaSecret(), { expiresIn: ttlSec });
export const verifyMedia = (token: string) => jwt.verify(token, mediaSecret()) as MediaPayload;
