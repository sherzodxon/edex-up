/**
 * Telegram webhook (ochiq route): `X-Telegram-Bot-Api-Secret-Token` timing-safe tekshiriladi,
 * `update_id` bo'yicha idempotent. Javob doim tez 200 — Telegram qayta yubormasin.
 */
import { Router } from 'express';
import { Prisma, prisma } from '@edex/db';
import { alertError } from '../lib/alert';
import { hashesEqual } from '../lib/tokens';
import { handleUpdate, type TgUpdate } from '../services/telegram/bot';

export const telegramRouter = Router();

telegramRouter.post('/webhook', async (req, res) => {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  const got = req.get('x-telegram-bot-api-secret-token') ?? '';
  if (!secret || !hashesEqual(got, secret)) {
    res.status(401).end();
    return;
  }
  const update = req.body as TgUpdate;
  if (!Number.isSafeInteger(update?.update_id)) {
    res.status(200).end();
    return;
  }
  try {
    await prisma.telegramUpdate.create({ data: { updateId: BigInt(update.update_id) } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      res.status(200).end(); // takror
      return;
    }
    throw e;
  }
  res.status(200).end();
  handleUpdate(update).catch((e) => alertError('telegram', e));
});
