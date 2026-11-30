import { open, rm } from 'node:fs/promises';
import type { Request, Response } from 'express';
import multer from 'multer';
import { uz } from '@edex/shared';
import { storage } from '../services/storage';
import { detectFileKind, type FileKind } from './file-type';
import { HttpError } from './http';

export const MB = 1024 * 1024;

/** multipart "file" maydonini vaqtinchalik papkaga qabul qiladi; hajm oshsa 413. */
export function receiveFile(req: Request, res: Response, maxBytes: number): Promise<Express.Multer.File> {
  const handler = multer({ dest: storage.tmpDir, limits: { fileSize: maxBytes, files: 1 } }).single('file');
  return new Promise((resolve, reject) =>
    handler(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE')
        return reject(new HttpError(413, uz.errors.fileTooLarge(Math.round(maxBytes / MB))));
      if (err) return reject(err);
      if (!req.file) return reject(new HttpError(400, uz.errors.fileRequired));
      resolve(req.file);
    }),
  );
}

/** Fayl turini tekshiradi; mos kelmasa vaqtinchalik faylni o'chirib, xato beradi. */
export async function assertKind(file: Express.Multer.File, allowed: FileKind[], error: string): Promise<FileKind> {
  const fh = await open(file.path, 'r');
  const head = Buffer.alloc(12);
  try {
    await fh.read(head, 0, 12, 0);
  } finally {
    await fh.close();
  }
  const kind = detectFileKind(head);
  if (!kind || !allowed.includes(kind)) {
    await rm(file.path, { force: true });
    throw new HttpError(400, error);
  }
  return kind;
}

export const MIME: Record<FileKind, string> = {
  zip: 'application/zip',
  mp4: 'video/mp4',
  webm: 'video/webm',
  jpg: 'image/jpeg',
  png: 'image/png',
};
