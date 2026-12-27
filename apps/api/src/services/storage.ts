import { createReadStream } from 'node:fs';
import { mkdir, readFile, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { prisma } from '@edex/db';
import { bunny, BUNNY_PREFIX } from './video';

/**
 * Fayl saqlash qatlami. `STORAGE_DRIVER`: `local` (standart, UPLOAD_DIR yoki repo/uploads) | `r2` (Cloudflare R2, S3 API).
 * Kalitlar (key) ikkalasida bir xil. `bunny/<guid>` kalitli fayllar — Bunny Stream videolari (services/video.ts).
 * multer vaqtinchalik fayllari doim lokal diskda (`tmpDir`).
 */
const ROOT = path.resolve(process.env.UPLOAD_DIR ?? fileURLToPath(new URL('../../../../uploads', import.meta.url)));
const full = (key: string) => path.join(ROOT, key);

type Range = { start: number; end: number };
type Driver = {
  put(tmpPath: string, key: string, mime: string): Promise<void>;
  readBuffer(key: string): Promise<Buffer>;
  read(key: string, range?: Range): Readable;
  remove(key: string): Promise<void>;
  /** To'g'ridan-to'g'ri havola (R2 presigned). null — API o'zi uzatadi (/media). */
  signedUrl(key: string, o: { ttlSec: number; mime: string; disposition: string }): Promise<string | null>;
};

const local: Driver = {
  async put(tmpPath, key) {
    await mkdir(path.dirname(full(key)), { recursive: true });
    await rename(tmpPath, full(key));
  },
  readBuffer: (key) => readFile(full(key)),
  read: (key, range) => createReadStream(full(key), range),
  async remove(key) {
    await rm(full(key), { force: true });
  },
  signedUrl: async () => null,
};

function r2Driver(): Driver {
  const need = (k: string) => {
    const v = process.env[k];
    if (!v) throw new Error(`${k} env o'zgaruvchisi o'rnatilmagan (STORAGE_DRIVER=r2)`);
    return v;
  };
  const Bucket = need('R2_BUCKET');
  const client = new S3Client({
    region: 'auto',
    // R2: https://<account_id>.r2.cloudflarestorage.com; lokal sinovda MinIO manzili
    endpoint: process.env.R2_ENDPOINT ?? `https://${need('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com`,
    forcePathStyle: true,
    // R2 SDK'ning yangi standart checksum'larini (aws-chunked) qo'llamaydi — Cloudflare tavsiyasi
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    credentials: { accessKeyId: need('R2_ACCESS_KEY_ID'), secretAccessKey: need('R2_SECRET_ACCESS_KEY') },
  });
  const get = (key: string, range?: Range) =>
    client.send(new GetObjectCommand({ Bucket, Key: key, Range: range && `bytes=${range.start}-${range.end}` }));
  return {
    async put(tmpPath, key, mime) {
      const { size } = await stat(tmpPath);
      await client.send(new PutObjectCommand({ Bucket, Key: key, Body: createReadStream(tmpPath), ContentLength: size, ContentType: mime }));
      await rm(tmpPath, { force: true });
    },
    async readBuffer(key) {
      const r = await get(key);
      return Buffer.from(await r.Body!.transformToByteArray());
    },
    read(key, range) {
      // Oqim kech ochiladi: Express pipeline'iga darhol Readable qaytariladi
      return Readable.from(
        (async function* () {
          const r = await get(key, range);
          yield* r.Body as Readable;
        })(),
      );
    },
    async remove(key) {
      await client.send(new DeleteObjectCommand({ Bucket, Key: key }));
    },
    signedUrl: (key, o) =>
      getSignedUrl(client, new GetObjectCommand({ Bucket, Key: key, ResponseContentType: o.mime, ResponseContentDisposition: o.disposition }), {
        expiresIn: Math.max(60, Math.min(o.ttlSec, 7 * 24 * 3600)),
      }),
  };
}

const driver: Driver = process.env.STORAGE_DRIVER === 'r2' ? r2Driver() : local;

export const storage = {
  tmpDir: path.join(ROOT, 'tmp'),
  driver: process.env.STORAGE_DRIVER === 'r2' ? 'r2' : 'local',

  /** Vaqtinchalik faylni doimiy joyga ko'chiradi (lokal: rename, R2: yuklab, keyin o'chiradi). */
  put: (tmpPath: string, key: string, mime = 'application/octet-stream') => driver.put(tmpPath, key, mime),

  /** multer'ning vaqtinchalik fayli (to'liq yo'l) */
  readTmp(fullPath: string) {
    return readFile(fullPath);
  },

  readBuffer: (key: string) => driver.readBuffer(key),
  read: (key: string, range?: Range) => driver.read(key, range),
  signedUrl: (key: string, o: { ttlSec: number; mime: string; disposition: string }) => driver.signedUrl(key, o),

  async remove(key: string) {
    if (key.startsWith(BUNNY_PREFIX)) return bunny().remove(key);
    await driver.remove(key);
  },
};

/** Hech qaysi dars/topshiriq/yuz rasmi ishlatmayotgan fayllarni (bazadan va diskdan) o'chiradi. */
export async function sweepOrphanFiles() {
  const orphans = await prisma.storedFile.findMany({
    where: {
      lessonVideo: { is: null },
      planLessonVideo: { is: null },
      extraLessonVideo: { is: null },
      lessonEditVideo: { is: null },
      submission: { is: null },
      submissionImage: { is: null },
      assignmentAttachment: { is: null },
      facePhotoOf: { is: null },
      avatarOf: { is: null },
      shopItemImage: { is: null },
      projectSubmission: { is: null },
      examQuestionImage: { none: {} },
      bankQuestionImage: { none: {} },
      foundationQuestionImage: { none: {} },
      chatImage: { none: {} },
      examMockup: { none: {} },
      examReference: { none: {} },
      examStarter: { none: {} },
      // yangi yuklangan, hali savolga/imtihonga biriktirilmagan fayllar o'chmasin
      createdAt: { lt: new Date(Date.now() - 60 * 60 * 1000) },
    },
    select: { id: true, key: true },
  });
  if (!orphans.length) return;
  await prisma.storedFile.deleteMany({ where: { id: { in: orphans.map((o) => o.id) } } });
  await Promise.all(orphans.map((o) => storage.remove(o.key)));
}

/** O'chirishdan keyin chaqiriladi; xato javobni buzmasin. */
export function sweepLater() {
  sweepOrphanFiles().catch((e) => console.error('sweepOrphanFiles', e));
}
