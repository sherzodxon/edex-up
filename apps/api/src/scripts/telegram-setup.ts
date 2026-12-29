/**
 * Ota-onalar botini qo'lda sozlash (prod'da API o'zi sozlaydi — `services/telegram/setup.ts`).
 *   pnpm --filter @edex/api tg:setup          — o'rnatish
 *   pnpm --filter @edex/api tg:setup --check  — holatni ko'rish
 * Kerak: TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, API_PUBLIC_URL (masalan https://edex-api.onrender.com).
 * Token chiqarilmaydi.
 */
import '../env';
import { setupBot } from '../services/telegram/setup';

const token = process.env.TELEGRAM_BOT_TOKEN;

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
  console.log('Webhook:', await setupBot());
}
