/**
 * Server xatosi haqida xabar: konsolga yoziladi va `ALERT_WEBHOOK_URL` bo'lsa webhook'ga yuboriladi
 * (Slack `text`, Discord `content` — ikkalasi ham bor). Bir xil xato 10 daqiqada bir marta yuboriladi.
 * Xabarda faqat joy va xato matni — so'rov tanasi, token, parol yuborilmaydi.
 */
const SAME_ERROR_MS = 10 * 60 * 1000;
const sent = new Map<string, number>();

export function alertError(where: string, err: unknown) {
  console.error(`[${where}]`, err);
  const url = process.env.ALERT_WEBHOOK_URL;
  if (!url) return;
  const message = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  const key = `${where}|${message}`;
  const now = Date.now();
  if ((sent.get(key) ?? 0) > now - SAME_ERROR_MS) return;
  sent.set(key, now);
  if (sent.size > 500) for (const [k, t] of sent) if (t <= now - SAME_ERROR_MS) sent.delete(k);
  const text = `EdEx Up API xatosi (${where}): ${message}`.slice(0, 1500);
  void fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text, content: text }),
    signal: AbortSignal.timeout(5000),
  }).catch(() => {
    /* xabar yuborilmasa ham asosiy ish to'xtamaydi */
  });
}
