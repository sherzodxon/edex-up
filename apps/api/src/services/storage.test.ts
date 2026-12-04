import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// ---------- Soxta S3 (R2) va Bunny Stream serverlari ----------
const objects = new Map<string, Buffer>();
const bunnyVideos = new Map<string, { status: number; bytes?: Buffer }>();
const bunnyCalls: string[] = [];
let s3: http.Server;
let bn: http.Server;
let s3Url = '';
let bnUrl = '';

const body = (req: http.IncomingMessage) =>
  new Promise<Buffer>((r) => {
    const c: Buffer[] = [];
    req.on('data', (x: Buffer) => c.push(x));
    req.on('end', () => r(Buffer.concat(c)));
  });

beforeAll(async () => {
  s3 = http.createServer(async (req, res) => {
    const u = new URL(req.url!, 'http://x');
    const key = decodeURIComponent(u.pathname);
    const data = await body(req);
    if (req.method === 'PUT') {
      if (!String(req.headers.authorization ?? '').startsWith('AWS4-HMAC-SHA256')) return res.writeHead(403).end();
      objects.set(key, data);
      return res.writeHead(200, { ETag: '"x"' }).end();
    }
    if (req.method === 'DELETE') {
      objects.delete(key);
      return res.writeHead(204).end();
    }
    const obj = objects.get(key);
    if (!obj) return res.writeHead(404, { 'Content-Type': 'application/xml' }).end('<Error><Code>NoSuchKey</Code></Error>');
    const headers: Record<string, string> = { 'Content-Type': u.searchParams.get('response-content-type') ?? 'application/octet-stream' };
    const disp = u.searchParams.get('response-content-disposition');
    if (disp) headers['Content-Disposition'] = disp;
    const m = /bytes=(\d+)-(\d+)/.exec(String(req.headers.range ?? ''));
    if (m) {
      const part = obj.subarray(Number(m[1]), Number(m[2]) + 1);
      return res.writeHead(206, { ...headers, 'Content-Length': String(part.length), 'Content-Range': `bytes ${m[1]}-${m[2]}/${obj.length}` }).end(part);
    }
    res.writeHead(200, { ...headers, 'Content-Length': String(obj.length) }).end(obj);
  });
  bn = http.createServer(async (req, res) => {
    const data = await body(req);
    bunnyCalls.push(`${req.method} ${req.url}`);
    if (req.headers.accesskey !== 'bunny-key') return res.writeHead(401).end();
    const m = /^\/library\/77\/videos(?:\/([\w-]+))?$/.exec(req.url!);
    if (!m) return res.writeHead(404).end();
    const json = (code: number, b: unknown) => res.writeHead(code, { 'Content-Type': 'application/json' }).end(JSON.stringify(b));
    if (req.method === 'POST' && !m[1]) {
      const guid = `g${bunnyVideos.size + 1}`;
      bunnyVideos.set(guid, { status: 0 });
      return json(200, { guid, title: JSON.parse(data.toString()).title });
    }
    const v = m[1] ? bunnyVideos.get(m[1]) : undefined;
    if (!v) return json(404, { success: false });
    if (req.method === 'PUT') {
      v.bytes = data;
      v.status = 3;
      return json(200, { success: true });
    }
    if (req.method === 'GET') return json(200, { guid: m[1], status: v.status });
    if (req.method === 'DELETE') {
      bunnyVideos.delete(m[1]!);
      return json(200, { success: true });
    }
  });
  await Promise.all([s3, bn].map((s) => new Promise<void>((r) => s.listen(0, '127.0.0.1', r))));
  s3Url = `http://127.0.0.1:${(s3.address() as AddressInfo).port}`;
  bnUrl = `http://127.0.0.1:${(bn.address() as AddressInfo).port}`;
  Object.assign(process.env, {
    STORAGE_DRIVER: 'r2',
    R2_ENDPOINT: s3Url,
    R2_BUCKET: 'edex',
    R2_ACCESS_KEY_ID: 'ak',
    R2_SECRET_ACCESS_KEY: 'sk',
    VIDEO_DRIVER: 'bunny',
    BUNNY_API_URL: bnUrl,
    BUNNY_LIBRARY_ID: '77',
    BUNNY_API_KEY: 'bunny-key',
    BUNNY_CDN_HOST: 'vz-test.b-cdn.net',
    BUNNY_TOKEN_KEY: 'tok-key',
  });
});
afterAll(() => Promise.all([s3, bn].map((s) => new Promise<void>((r) => s.close(() => r())))));

async function tmpFile(content: Buffer) {
  const p = path.join(await mkdtemp(path.join(tmpdir(), 'edex-')), 'f.bin');
  await writeFile(p, content);
  return p;
}

describe('R2 saqlash (S3 API)', () => {
  it('yuklaydi, o\'qiydi (Range bilan), imzolangan havola beradi, o\'chiradi', async () => {
    const { storage } = await import('./storage');
    expect(storage.driver).toBe('r2');
    const data = Buffer.from('0123456789abcdef');
    const tmp = await tmpFile(data);
    await storage.put(tmp, 'submissions/a.zip', 'application/zip');
    expect(objects.get('/edex/submissions/a.zip')).toEqual(data);
    await expect(readFile(tmp)).rejects.toThrow(); // vaqtinchalik fayl o'chirildi

    expect(await storage.readBuffer('submissions/a.zip')).toEqual(data);
    const chunks: Buffer[] = [];
    for await (const c of storage.read('submissions/a.zip', { start: 2, end: 5 })) chunks.push(Buffer.from(c));
    expect(Buffer.concat(chunks).toString()).toBe('2345');

    const url = await storage.signedUrl('submissions/a.zip', { ttlSec: 300, mime: 'application/zip', disposition: 'attachment; filename="a.zip"' });
    expect(url).toContain('X-Amz-Signature=');
    expect(url).toContain('X-Amz-Expires=300');
    const res = await fetch(url!);
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="a.zip"');
    expect(Buffer.from(await res.arrayBuffer())).toEqual(data);

    await storage.remove('submissions/a.zip');
    expect(objects.has('/edex/submissions/a.zip')).toBe(false);
  });
});

describe('Bunny Stream', () => {
  it('holat kodlari', async () => {
    const { bunnyState } = await import('./video');
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(bunnyState)).toEqual(['processing', 'processing', 'processing', 'processing', 'ready', 'failed', 'failed', 'processing']);
  });

  it('papka tokeni: yo\'lda, base64url, = siz', async () => {
    const { signBunnyUrl } = await import('./video');
    const url = signBunnyUrl('vz-test.b-cdn.net', 'k', '/g1/playlist.m3u8', '/g1/', 1_900_000_000);
    expect(url).toMatch(/^https:\/\/vz-test\.b-cdn\.net\/bcdn_token=[A-Za-z0-9_-]{43}&token_path=%2Fg1%2F&expires=1900000000\/g1\/playlist\.m3u8$/);
    expect(signBunnyUrl('vz-test.b-cdn.net', 'boshqa', '/g1/playlist.m3u8', '/g1/', 1_900_000_000)).not.toBe(url);
  });

  it('yuklash → tayyorlanmoqda → tayyor (imzolangan HLS) → o\'chirish', async () => {
    const { bunny } = await import('./video');
    const { storage } = await import('./storage');
    const tmp = await tmpFile(Buffer.from('fake-mp4'));
    const key = await bunny().upload(tmp, 'Dars 1');
    expect(key).toBe('bunny/g1');
    expect(bunnyVideos.get('g1')?.bytes?.toString()).toBe('fake-mp4');

    expect(await bunny().playback(key, 3600)).toEqual({ state: 'processing' });
    bunnyVideos.get('g1')!.status = 4;
    const p = await bunny().playback(key, 3600);
    expect(p.state).toBe('ready');
    expect(p.url).toMatch(/^https:\/\/vz-test\.b-cdn\.net\/bcdn_token=.+&token_path=%2Fg1%2F&expires=\d+\/g1\/playlist\.m3u8$/);

    await storage.remove(key); // sweepOrphanFiles shu yo'l bilan o'chiradi
    expect(bunnyVideos.has('g1')).toBe(false);
    await storage.remove(key); // 404 — xato emas
  });
});
