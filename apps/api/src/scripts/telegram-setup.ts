/**
 * Ota-onalar botini sozlash: webhook (sir bilan) va buyruqlar ro'yxati.
 *   pnpm --filter @edex/api tg:setup          — o'rnatish
 *   pnpm --filter @edex/api tg:setup --check  — holatni ko'rish
 * Kerak: TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, API_PUBLIC_URL (masalan https://edex-api.onrender.com).
 * Token chiqarilmaydi.
 */
import '../env';
import { tg } from '../services/telegram/api';

const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
const base = process.env.API_PUBLIC_URL?.replace(/\/+$/, '');

if (!token) throw new Error("TELEGRAM_BOT_TOKEN o'rnatilmagan");

if (process.argv.includes('--check')) {
  const res = await fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`);
  const { result } = (await res.json()) as { result?: Record<string, unknown> };
  console.log({
    url: result?.url,
    pending: result?.pending_update_count,
    lastError: result?.last_error_message ?? null,
    lastErrorAt: result?.last_error_date ? new Date(Number(result.last_error_date) * 1000).toISOString() : null,
  });
} else {
  if (!secret || secret.length < 16) throw new Error('TELEGRAM_WEBHOOK_SECRET kamida 16 belgi bo\'lsin');
  if (!base?.startsWith('https://')) throw new Error('API_PUBLIC_URL https:// bilan boshlansin');
  const hook = await tg('setWebhook', { url: `${base}/telegram/webhook`, secret_token: secret, allowed_updates: ['message', 'callback_query'] });
  console.log('setWebhook:', hook.ok ? 'OK' : hook.description);
  const cmds = await tg('setMyCommands', {
    commands: [
      { command: 'holat', description: 'Farzandlar holati: balans, coin, davomat' },
      { command: 'sozlama', description: 'Qaysi xabarlar kelishi' },
      { command: 'start', description: "Bog'lanish" },
      { command: 'uzish', description: "Bog'lanishni uzish" },
      { command: 'yordam', description: 'Yordam' },
    ],
  });
  console.log('setMyCommands:', cmds.ok ? 'OK' : cmds.description);
}
