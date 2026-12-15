/**
 * Telegram Bot API klienti. `TELEGRAM_BOT_TOKEN` bo'lmasa so'rov yuborilmaydi — xabar `outbox`ga yoziladi
 * (lokal ishlab chiqish va testlar uchun). Token va URL logga chiqmaydi.
 */
export type TgResult = { ok: boolean; status: number; description?: string; retryAfter?: number };

export const outbox: { method: string; body: Record<string, unknown> }[] = [];

export const botEnabled = () => !!process.env.TELEGRAM_BOT_TOKEN;
export const botUsername = () => process.env.TELEGRAM_BOT_USERNAME?.replace(/^@/, '') || null;

export async function tg(method: string, body: Record<string, unknown>): Promise<TgResult> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    outbox.push({ method, body });
    if (outbox.length > 200) outbox.shift();
    return { ok: true, status: 200 };
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string; parameters?: { retry_after?: number } };
    return { ok: !!data.ok, status: res.status, description: data.description, retryAfter: data.parameters?.retry_after };
  } catch {
    return { ok: false, status: 0, description: 'network' };
  }
}

/** HTML parse_mode uchun matnni xavfsiz qilish */
export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function sendMessage(chatId: string, text: string, extra: Record<string, unknown> = {}) {
  return tg('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true, ...extra });
}
