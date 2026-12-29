/**
 * Ota-onalar botini sozlash: webhook (sir bilan) va buyruqlar ro'yxati. Takror chaqirish xavfsiz.
 * Prod'da API har ishga tushganda o'zi chaqiradi (`index.ts`), qo'lda — `tg:setup`.
 */
import { tg } from './api';

/** Render'da manzilni platforma beradi (`RENDER_EXTERNAL_URL`), boshqa serverda — `API_PUBLIC_URL`. */
export function webhookUrl() {
  const base = (process.env.RENDER_EXTERNAL_URL || process.env.API_PUBLIC_URL || '').trim().replace(/\/+$/, '');
  if (!base.startsWith('https://')) throw new Error('API_PUBLIC_URL https:// bilan boshlansin');
  return `${base}/telegram/webhook`;
}

/** O'rnatilgan webhook manzilini qaytaradi, sozlama yetishmasa yoki Telegram rad etsa — xato. */
export async function setupBot() {
  if (!process.env.TELEGRAM_BOT_TOKEN) throw new Error("TELEGRAM_BOT_TOKEN o'rnatilmagan");
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || secret.length < 16) throw new Error("TELEGRAM_WEBHOOK_SECRET kamida 16 belgi bo'lsin");
  const url = webhookUrl();
  const hook = await tg('setWebhook', { url, secret_token: secret, allowed_updates: ['message', 'callback_query'] });
  if (!hook.ok) throw new Error(`setWebhook: ${hook.description ?? hook.status}`);
  const cmds = await tg('setMyCommands', {
    commands: [
      { command: 'holat', description: 'Farzandlar holati: balans, coin, davomat' },
      { command: 'sozlama', description: 'Qaysi xabarlar kelishi' },
      { command: 'start', description: "Bog'lanish" },
      { command: 'uzish', description: "Bog'lanishni uzish" },
      { command: 'yordam', description: 'Yordam' },
    ],
  });
  if (!cmds.ok) throw new Error(`setMyCommands: ${cmds.description ?? cmds.status}`);
  return url;
}
