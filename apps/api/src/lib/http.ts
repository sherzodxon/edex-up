import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '@edex/db';
import { uz } from '@edex/shared';
import { alertError } from './alert';

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const notFound = () => new HttpError(404, uz.errors.notFound);

function toResponse(err: unknown): [number, Record<string, unknown>] {
  if (err instanceof HttpError) return [err.status, { error: err.message }];
  if (err instanceof ZodError) return [400, { error: uz.errors.validation, details: err.flatten().fieldErrors }];
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') return [409, { error: uz.errors.duplicate }];
    if (err.code === 'P2025') return [404, { error: uz.errors.notFound }];
    if (err.code === 'P2003') return [409, { error: uz.errors.inUse }];
  }
  if ((err as { type?: string }).type === 'entity.parse.failed') return [400, { error: uz.errors.validation }];
  alertError('http', err);
  return [500, { error: uz.errors.server }];
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const [status, body] = toResponse(err);
  res.status(status).json(body);
};

/** Ro'yxat + jami son, bitta formatda. */
export async function paged<T>(
  q: { page: number; pageSize: number },
  find: (args: { skip: number; take: number }) => Promise<T[]>,
  count: () => Promise<number>,
) {
  const [items, total] = await Promise.all([find({ skip: (q.page - 1) * q.pageSize, take: q.pageSize }), count()]);
  return { items, total, page: q.page, pageSize: q.pageSize };
}

/** Har bir so'z ism, familiya, telefon (yoki qo'shimcha maydon) bo'yicha mos kelishi kerak. */
export function personSearch(q: string | undefined, extra: (word: string) => Prisma.UserWhereInput[] = () => []) {
  const words = q?.split(/\s+/).filter(Boolean) ?? [];
  return words.map((w): Prisma.UserWhereInput => {
    // «EN-1» dagi 1 telefon emas — aks holda deyarli hamma o'quvchi mos kelardi
    const digits = /\p{L}/u.test(w) ? '' : w.replace(/\D/g, '');
    return {
      OR: [
        { firstName: { contains: w, mode: 'insensitive' } },
        { lastName: { contains: w, mode: 'insensitive' } },
        ...(digits ? [{ phone: { contains: digits } }] : []),
        ...extra(w),
      ],
    };
  });
}

/** "YYYY-MM-DD" | null | undefined → Date | null | undefined (Prisma update semantikasi) */
export function dateOrNull(v: string | null | undefined) {
  return v === undefined ? undefined : v === null ? null : new Date(v);
}

/** URL parametri (mergeParams bilan Express tiplari `{}`/`string[]` beradi). */
export const param = (req: { params: object }, name: string) => String((req.params as Record<string, unknown>)[name]);

/** ":date" (YYYY-MM-DD) → UTC yarim tun Date (@db.Date ustunlari uchun) */
export const dayParam = (req: { params: object }) => {
  const d = param(req, 'date');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(new Date(d).getTime())) throw new HttpError(400, uz.errors.validation);
  return new Date(d);
};
