/**
 * Hikvision ISAPI HTTP mijozi: Digest autentifikatsiya (MD5 / SHA-256, qop=auth), JSON va multipart so'rovlar.
 * Terminal manzili — statik IP: `http(s)://<ip>:<port>`. Ko'p terminallarda HTTPS sertifikati o'zi imzolagan,
 * shuning uchun HTTPS'da sertifikat tekshirilmaydi (Digest parolni ochiq yubormaydi).
 * shortcut: sertifikat tekshirilmaydi — MITM xavfi bor; kerak bo'lsa sertifikat barmoq izini (fingerprint) bog'lash.
 */
import { createHash, randomBytes } from 'node:crypto';
import http from 'node:http';
import https from 'node:https';

export type IsapiTarget = { host: string; user: string; password: string };
export type IsapiResponse = { status: number; body: Buffer; contentType: string };

export class IsapiError extends Error {
  constructor(
    message: string,
    public status: number,
    public subStatusCode?: string,
  ) {
    super(message);
  }
}

const TIMEOUT_MS = 15_000;

// ---------- Digest ----------
export type DigestChallenge = { realm: string; nonce: string; qop?: string; opaque?: string; algorithm?: string };

/** `WWW-Authenticate: Digest realm="…", nonce="…", qop="auth", …` */
export function parseDigestChallenge(header: string | undefined): DigestChallenge | null {
  if (!header || !/^Digest\s/i.test(header)) return null;
  const out: Record<string, string> = {};
  for (const m of header.slice(7).matchAll(/(\w+)=(?:"([^"]*)"|([^,\s]+))/g)) out[m[1].toLowerCase()] = m[2] ?? m[3];
  if (!out.realm || !out.nonce) return null;
  return { realm: out.realm, nonce: out.nonce, qop: out.qop, opaque: out.opaque, algorithm: out.algorithm };
}

/** RFC 7616 Authorization sarlavhasi. cnonce testlar uchun beriladi. */
export function digestAuthorization(
  ch: DigestChallenge,
  p: { method: string; uri: string; user: string; password: string; nc?: number; cnonce?: string },
) {
  const algo = (ch.algorithm ?? 'MD5').toUpperCase();
  const h = (s: string) => createHash(algo.startsWith('SHA-256') ? 'sha256' : 'md5').update(s).digest('hex');
  const cnonce = p.cnonce ?? randomBytes(8).toString('hex');
  const nc = (p.nc ?? 1).toString(16).padStart(8, '0');
  let ha1 = h(`${p.user}:${ch.realm}:${p.password}`);
  if (algo.endsWith('-SESS')) ha1 = h(`${ha1}:${ch.nonce}:${cnonce}`);
  const ha2 = h(`${p.method}:${p.uri}`);
  const qop = ch.qop?.split(',').map((x) => x.trim()).includes('auth') ? 'auth' : undefined;
  const response = qop ? h(`${ha1}:${ch.nonce}:${nc}:${cnonce}:${qop}:${ha2}`) : h(`${ha1}:${ch.nonce}:${ha2}`);
  const parts = [
    `username="${p.user}"`,
    `realm="${ch.realm}"`,
    `nonce="${ch.nonce}"`,
    `uri="${p.uri}"`,
    `response="${response}"`,
    ch.algorithm && `algorithm=${ch.algorithm}`,
    ch.opaque && `opaque="${ch.opaque}"`,
    qop && `qop=${qop}`,
    qop && `nc=${nc}`,
    qop && `cnonce="${cnonce}"`,
  ];
  return `Digest ${parts.filter(Boolean).join(', ')}`;
}

// ---------- So'rov ----------
function send(target: IsapiTarget, method: string, path: string, body: Buffer | undefined, headers: Record<string, string>): Promise<IsapiResponse & { auth?: string }> {
  const url = new URL(path, target.host);
  const lib = url.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const req = lib.request(
      url,
      {
        method,
        headers: { ...headers, ...(body ? { 'Content-Length': String(body.length) } : {}) },
        timeout: TIMEOUT_MS,
        ...(url.protocol === 'https:' ? { rejectUnauthorized: false } : {}),
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () =>
          resolve({
            status: res.statusCode ?? 0,
            body: Buffer.concat(chunks),
            contentType: String(res.headers['content-type'] ?? ''),
            auth: res.headers['www-authenticate'] as string | undefined,
          }),
        );
      },
    );
    req.on('timeout', () => req.destroy(new IsapiError("Terminal javob bermadi (vaqt tugadi)", 0)));
    req.on('error', (e) => reject(e instanceof IsapiError ? e : new IsapiError(e.message, 0)));
    if (body) req.write(body);
    req.end();
  });
}

/** ISAPI xato javobidan matn: JSON {statusString, subStatusCode, errorMsg} yoki XML <ResponseStatus>. */
export function isapiErrorInfo(body: Buffer): { message: string; subStatusCode?: string } {
  const text = body.toString('utf8');
  try {
    const j = JSON.parse(text) as { statusString?: string; subStatusCode?: string; errorMsg?: string };
    return { message: [j.statusString, j.subStatusCode, j.errorMsg].filter(Boolean).join(': ') || text.slice(0, 200), subStatusCode: j.subStatusCode };
  } catch {
    const pick = (tag: string) => text.match(new RegExp(`<${tag}>([^<]*)</${tag}>`))?.[1];
    const sub = pick('subStatusCode');
    return { message: [pick('statusString'), sub].filter(Boolean).join(': ') || text.slice(0, 200), subStatusCode: sub };
  }
}

/**
 * Digest bilan so'rov: birinchi urinish 401 + challenge qaytaradi, ikkinchisi imzolangan.
 * shortcut: nonce keshlanmaydi — har so'rov 2 ta HTTP chaqiruv; terminal yuklamasi sezilsa keshga o'tish.
 */
export async function isapiRequest(
  target: IsapiTarget,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  payload?: { json?: unknown; multipart?: { boundary: string; body: Buffer } },
): Promise<IsapiResponse> {
  const body = payload?.multipart?.body ?? (payload?.json !== undefined ? Buffer.from(JSON.stringify(payload.json)) : undefined);
  const headers: Record<string, string> = {
    Accept: 'application/json, application/xml',
    ...(payload?.multipart
      ? { 'Content-Type': `multipart/form-data; boundary=${payload.multipart.boundary}` }
      : payload?.json !== undefined
        ? { 'Content-Type': 'application/json' }
        : {}),
  };
  let res = await send(target, method, path, body, headers);
  if (res.status === 401) {
    const ch = parseDigestChallenge(res.auth);
    if (!ch) throw new IsapiError("Terminal Digest autentifikatsiyani so'ramadi", 401);
    const uri = new URL(path, target.host);
    res = await send(target, method, path, body, {
      ...headers,
      Authorization: digestAuthorization(ch, { method, uri: uri.pathname + uri.search, user: target.user, password: target.password }),
    });
    if (res.status === 401) throw new IsapiError("Terminal login yoki paroli noto'g'ri", 401);
  }
  if (res.status >= 400) {
    const info = isapiErrorInfo(res.body);
    throw new IsapiError(`ISAPI ${res.status}: ${info.message}`, res.status, info.subStatusCode);
  }
  return res;
}

export const jsonOf = <T>(res: IsapiResponse): T => JSON.parse(res.body.toString('utf8')) as T;

/** multipart/form-data: JSON qism + rasm (Hikvision FDSetUp formati). */
export function buildMultipart(parts: { name: string; contentType: string; data: Buffer; filename?: string }[]) {
  const boundary = `----EdexBoundary${randomBytes(12).toString('hex')}`;
  const chunks: Buffer[] = [];
  for (const p of parts) {
    const disp = `form-data; name="${p.name}"${p.filename ? `; filename="${p.filename}"` : ''}`;
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: ${disp}\r\nContent-Type: ${p.contentType}\r\nContent-Length: ${p.data.length}\r\n\r\n`));
    chunks.push(p.data, Buffer.from('\r\n'));
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return { boundary, body: Buffer.concat(chunks) };
}
