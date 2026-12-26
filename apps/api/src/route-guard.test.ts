/**
 * Default-deny: ilovadagi BARCHA route'lar avtomatik yig'iladi va token'siz so'rovga 401 qaytarishi tekshiriladi.
 * Ochiq route faqat PUBLIC ro'yxatida (sababi bilan). Yangi route qo'shilsa, test uni o'zi qamrab oladi.
 */
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const PUBLIC: Record<string, string> = {
  'GET /health': 'holat tekshiruvi',
  'POST /auth/login': 'kirish',
  'GET /auth/support': "kirish sahifasidagi yordam havolasi (admin kiritgan Telegram username)",
  'POST /auth/refresh': 'refresh cookie bilan',
  'POST /auth/logout': 'refresh cookie bilan',
  'GET /apply': "ariza sahifasi: yoqilganmi va faol kurslar nomi",
  'POST /apply': "ariza yuborish (IP va raqam bo'yicha cheklov, admin yoqadi)",
  'GET /media/:token': 'qisqa muddatli imzolangan token',
  'POST /face/events': 'terminal kaliti (X-Device-Key)',
  'POST /face/hik/:key': 'terminal kaliti yo\'lda',
  'POST /telegram/webhook': 'Telegram sir sarlavhasi (X-Telegram-Bot-Api-Secret-Token)',
};

type Layer = {
  route?: { path: string | string[]; methods: Record<string, boolean> };
  handle?: { stack?: Layer[] };
  rawPath?: unknown;
  slash?: boolean;
};

const join = (a: string, b: string) => `${a}/${b}`.replace(/\/+/g, '/').replace(/(.)\/$/, '$1');

function collect(stack: Layer[], prefix = '', out: { method: string; path: string }[] = []) {
  for (const l of stack) {
    if (l.route) {
      const paths = Array.isArray(l.route.path) ? l.route.path : [l.route.path];
      for (const p of paths)
        for (const m of Object.keys(l.route.methods).filter((k) => l.route!.methods[k] && k !== '_all'))
          out.push({ method: m.toUpperCase(), path: join(prefix, p) });
    } else if (l.handle?.stack) {
      collect(l.handle.stack, join(prefix, !l.slash && typeof l.rawPath === 'string' ? l.rawPath : ''), out);
    }
  }
  return out;
}

let server: Server;
let base = '';
let routes: { method: string; path: string }[] = [];

beforeAll(async () => {
  // Bazaga ulanish kerak emas: auth middleware so'rovni DB'dan oldin to'xtatadi
  process.env.DATABASE_URL ??= 'postgresql://test:test@127.0.0.1:1/test';
  process.env.JWT_ACCESS_SECRET ??= 'test-access';
  process.env.JWT_REFRESH_SECRET ??= 'test-refresh';
  const { app } = await import('./app');
  routes = collect((app as unknown as { router: { stack: Layer[] } }).router.stack);
  server = app.listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

describe('admin ruxsatlari', () => {
  it("har /admin route ruxsat jadvalida bor", async () => {
    const { adminRule } = await import('./services/admin-access');
    const admin = routes.filter((r) => r.path.startsWith('/admin'));
    expect(admin.length).toBeGreaterThan(100);
    expect(admin.filter((r) => !adminRule(r.method, r.path)).map((r) => `${r.method} ${r.path}`)).toEqual([]);
  });
});

describe('route guard (default-deny)', () => {
  it("route'lar yig'iladi", () => {
    expect(routes.length).toBeGreaterThan(150);
    for (const key of Object.keys(PUBLIC)) expect(routes.map((r) => `${r.method} ${r.path}`)).toContain(key);
  });

  it("ochiq ro'yxatdan tashqari har route token'siz 401", async () => {
    const open: string[] = [];
    for (const r of routes) {
      const key = `${r.method} ${r.path}`;
      if (PUBLIC[key]) continue;
      const url = base + r.path.replace(/[:*]\w+/g, 'x');
      const res = await fetch(url, {
        method: r.method,
        headers: { 'content-type': 'application/json' },
        body: r.method === 'GET' || r.method === 'HEAD' ? undefined : '{}',
      });
      if (res.status !== 401) open.push(`${key} → ${res.status}`);
    }
    expect(open).toEqual([]);
  });
});
