/**
 * Video saqlash. `VIDEO_DRIVER`: `local` (standart — oddiy fayl, storage orqali, /media) | `bunny` (Bunny Stream, HLS).
 * Bunny'da StoredFile.key = `bunny/<guid>`; tomosha havolasi CDN token bilan imzolanadi (papka tokeni — HLS bo'laklari ham ochiladi).
 * shortcut: video API orqali Bunny'ga uzatiladi (o'qituvchi → Render → Bunny); katta fayllar ko'p bo'lsa TUS bilan to'g'ridan-to'g'ri yuklash.
 */
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';

export const BUNNY_PREFIX = 'bunny/';
export const videoDriver = process.env.VIDEO_DRIVER === 'bunny' ? 'bunny' : 'local';

/** Bunny Stream holati: 4 Finished, 5 Error, 6 UploadFailed (qolganlari — hali tayyor emas). */
export type BunnyState = 'ready' | 'processing' | 'failed';
export function bunnyState(status: number): BunnyState {
  if (status === 4) return 'ready';
  if (status === 5 || status === 6) return 'failed';
  return 'processing';
}

/**
 * Bunny CDN token (papka, URL yo'lida): sha256(key + signPath + expires + "token_path=<dir>") → base64url, "=" siz.
 * Yo'ldagi token bilan playlist ichidagi nisbiy bo'laklar ham shu tokenni oladi.
 */
export function signBunnyUrl(host: string, securityKey: string, filePath: string, dir: string, expires: number) {
  const params = `token_path=${dir}`;
  const token = createHash('sha256').update(`${securityKey}${dir}${expires}${params}`).digest('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `https://${host}/bcdn_token=${token}&token_path=${encodeURIComponent(dir)}&expires=${expires}${filePath}`;
}

function need(k: string) {
  const v = process.env[k];
  if (!v) throw new Error(`${k} env o'zgaruvchisi o'rnatilmagan (VIDEO_DRIVER=bunny)`);
  return v;
}

let cached: ReturnType<typeof make> | null = null;
export const bunny = () => (cached ??= make());

function make() {
  const lib = need('BUNNY_LIBRARY_ID');
  const apiKey = need('BUNNY_API_KEY');
  const host = need('BUNNY_CDN_HOST').replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const tokenKey = process.env.BUNNY_TOKEN_KEY; // Pull Zone → Security → Token Authentication
  const base = (process.env.BUNNY_API_URL ?? 'https://video.bunnycdn.com').replace(/\/+$/, '');

  async function call(method: string, path: string, init: { json?: unknown; body?: RequestInit['body']; length?: number } = {}) {
    const res = await fetch(`${base}/library/${lib}${path}`, {
      method,
      headers: {
        AccessKey: apiKey,
        Accept: 'application/json',
        ...(init.json !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(init.body ? { 'Content-Type': 'application/octet-stream', 'Content-Length': String(init.length) } : {}),
      },
      body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
      ...(init.body ? { duplex: 'half' } : {}),
    } as RequestInit);
    if (!res.ok) throw new Error(`Bunny ${method} ${path}: ${res.status} ${(await res.text()).slice(0, 200)}`);
    return res;
  }

  return {
    /** Faylni Bunny'ga yuklaydi, StoredFile kaliti `bunny/<guid>` ni qaytaradi. */
    async upload(tmpPath: string, title: string) {
      const { guid } = (await (await call('POST', '/videos', { json: { title: title.slice(0, 200) || 'video' } })).json()) as { guid: string };
      try {
        const { size } = await stat(tmpPath);
        await call('PUT', `/videos/${guid}`, { body: createReadStream(tmpPath) as unknown as RequestInit['body'], length: size });
      } catch (e) {
        await call('DELETE', `/videos/${guid}`).catch(() => undefined);
        throw e;
      }
      return `${BUNNY_PREFIX}${guid}`;
    },

    /** Tomosha: tayyor bo'lsa imzolangan HLS havolasi. */
    async playback(key: string, ttlSec: number): Promise<{ state: BunnyState; url?: string }> {
      const guid = key.slice(BUNNY_PREFIX.length);
      const v = (await (await call('GET', `/videos/${guid}`)).json()) as { status: number };
      const state = bunnyState(v.status);
      if (state !== 'ready') return { state };
      const file = `/${guid}/playlist.m3u8`;
      if (!tokenKey) return { state, url: `https://${host}${file}` };
      return { state, url: signBunnyUrl(host, tokenKey, file, `/${guid}/`, Math.floor(Date.now() / 1000) + ttlSec) };
    },

    async remove(key: string) {
      await call('DELETE', `/videos/${key.slice(BUNNY_PREFIX.length)}`).catch((e: Error) => {
        if (!/: 404 /.test(e.message)) throw e;
      });
    },
  };
}
