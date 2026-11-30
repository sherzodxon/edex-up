import { createReadStream } from 'node:fs';
import { mkdir, readFile, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { prisma } from '@edex/db';

/**
 * Fayl saqlash qatlami. Hozir lokal disk (UPLOAD_DIR, standart: repo/uploads).
 * R2/Bunny'ga o'tishda faqat shu modul almashtiriladi; kalitlar (key) o'zgarmaydi.
 */
const ROOT = path.resolve(process.env.UPLOAD_DIR ?? fileURLToPath(new URL('../../../../uploads', import.meta.url)));
const full = (key: string) => path.join(ROOT, key);

export const storage = {
  tmpDir: path.join(ROOT, 'tmp'),

  async put(tmpPath: string, key: string) {
    await mkdir(path.dirname(full(key)), { recursive: true });
    await rename(tmpPath, full(key));
  },

  /** multer'ning vaqtinchalik fayli (to'liq yo'l) */
  readTmp(fullPath: string) {
    return readFile(fullPath);
  },

  readBuffer(key: string) {
    return readFile(full(key));
  },

  read(key: string, range?: { start: number; end: number }) {
    return createReadStream(full(key), range);
  },

  async remove(key: string) {
    await rm(full(key), { force: true });
  },
};

/** Hech qaysi dars/topshiriq/yuz rasmi ishlatmayotgan fayllarni (bazadan va diskdan) o'chiradi. */
export async function sweepOrphanFiles() {
  const orphans = await prisma.storedFile.findMany({
    where: {
      lessonVideo: { is: null },
      submission: { is: null },
      facePhotoOf: { is: null },
      avatarOf: { is: null },
      projectSubmission: { is: null },
      examQuestionImage: { none: {} },
      bankQuestionImage: { none: {} },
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
