// Qayta o'qiladigan maxfiy qiymatlar (terminal ISAPI paroli, admin ko'radigan parollar) uchun AES-256-GCM.
// Parolni hash qilib bo'lmaydi: Digest autentifikatsiya uchun asl qiymat kerak.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { env } from '../env';

function key(): Buffer {
  const raw = process.env.FACE_SECRET_KEY;
  if (raw) {
    const k = Buffer.from(raw, 'base64');
    if (k.length !== 32) throw new Error("FACE_SECRET_KEY base64 ko'rinishidagi 32 bayt bo'lishi kerak");
    return k;
  }
  if (env.isProd) throw new Error("FACE_SECRET_KEY env o'zgaruvchisi o'rnatilmagan");
  // Lokal dev: JWT sirdan hosil qilinadi
  return createHash('sha256').update(`${env.JWT_ACCESS_SECRET}:face-secret-box`).digest();
}

/** Prod'da kalit o'rnatilganmi (lokalda doim bor) */
export function secretBoxReady(): boolean {
  try {
    key();
    return true;
  } catch {
    return false;
  }
}

export function seal(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), ct.toString('base64')].join('.');
}

export function unseal(sealed: string): string {
  const [v, iv, tag, ct] = sealed.split('.');
  if (v !== 'v1' || !iv || !tag || !ct) throw new Error('secret-box: format xato');
  const d = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'));
  d.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(ct, 'base64')), d.final()]).toString('utf8');
}
