import { afterEach, describe, expect, it, vi } from 'vitest';
import { setupBot, webhookUrl } from './setup';

const SECRET = 'x'.repeat(24);
const reply = (body: object, status = 200) => new Response(JSON.stringify(body), { status });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('bot sozlash', () => {
  it("Render manzili ustun, oxiridagi '/' olib tashlanadi", () => {
    vi.stubEnv('RENDER_EXTERNAL_URL', '');
    vi.stubEnv('API_PUBLIC_URL', 'https://api.example.uz/');
    expect(webhookUrl()).toBe('https://api.example.uz/telegram/webhook');
    vi.stubEnv('RENDER_EXTERNAL_URL', 'https://edex.onrender.com');
    expect(webhookUrl()).toBe('https://edex.onrender.com/telegram/webhook');
  });

  it("webhook sir bilan o'rnatiladi, Telegram rad etsa xato chiqadi", async () => {
    vi.stubEnv('TELEGRAM_BOT_TOKEN', 'test');
    vi.stubEnv('TELEGRAM_WEBHOOK_SECRET', SECRET);
    vi.stubEnv('RENDER_EXTERNAL_URL', 'https://edex.onrender.com');
    const send = vi.fn(async (_url: string, _init: RequestInit) => reply({ ok: true }));
    vi.stubGlobal('fetch', send);
    await expect(setupBot()).resolves.toBe('https://edex.onrender.com/telegram/webhook');
    expect(JSON.parse(String(send.mock.calls[0]![1].body))).toMatchObject({ url: 'https://edex.onrender.com/telegram/webhook', secret_token: SECRET });

    vi.stubGlobal('fetch', async () => reply({ ok: false, description: 'Unauthorized' }, 401));
    await expect(setupBot()).rejects.toThrow('Unauthorized');
  });

  it("sir yo'q yoki qisqa bo'lsa so'rov yuborilmaydi", async () => {
    vi.stubEnv('TELEGRAM_BOT_TOKEN', 'test');
    vi.stubEnv('TELEGRAM_WEBHOOK_SECRET', 'qisqa');
    const send = vi.fn();
    vi.stubGlobal('fetch', send);
    await expect(setupBot()).rejects.toThrow('TELEGRAM_WEBHOOK_SECRET');
    expect(send).not.toHaveBeenCalled();
  });
});
