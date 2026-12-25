import { rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { prisma } from '@edex/db';
import { uz, type VideoLink } from '@edex/shared';
import { HttpError } from '../lib/http';
import { signMedia } from '../lib/tokens';
import { assertKind, MB, MIME, receiveFile } from '../lib/upload';
import { storage } from './storage';
import { bunny, BUNNY_PREFIX, videoDriver } from './video';

const MAX_VIDEO_MB = Number(process.env.MAX_VIDEO_MB ?? 1024);
const VIDEO_URL_TTL_SEC = 3 * 60 * 60;

/** Dars videosini qabul qilib saqlaydi (R2/lokal yoki Bunny). Qaytgan maydonlar bilan `StoredFile` yaratiladi. */
export async function receiveVideo(req: Request, res: Response, title: string) {
  const file = await receiveFile(req, res, MAX_VIDEO_MB * MB);
  const kind = await assertKind(file, ['mp4', 'webm'], uz.errors.invalidVideo);
  let key = `videos/${randomUUID()}.${kind}`;
  try {
    if (videoDriver === 'bunny') key = await bunny().upload(file.path, title);
    else await storage.put(file.path, key, MIME[kind]);
  } finally {
    await rm(file.path, { force: true });
  }
  return { key, originalName: file.originalname, mime: MIME[kind], size: file.size, uploadedById: req.auth!.userId };
}

/** Qisqa muddatli tomosha havolasi. Ruxsatni chaqiruvchi route tekshiradi. */
export async function videoLink(fileId: string, userId: string): Promise<VideoLink> {
  const file = await prisma.storedFile.findUniqueOrThrow({ where: { id: fileId }, select: { key: true } });
  if (file.key.startsWith(BUNNY_PREFIX)) {
    // HLS (Bunny Stream): `url` to'liq manzil, `path` yo'q
    const p = await bunny().playback(file.key, VIDEO_URL_TTL_SEC);
    if (p.state === 'processing') throw new HttpError(409, uz.errors.videoProcessing);
    if (p.state === 'failed') throw new HttpError(409, uz.errors.videoFailed);
    return { url: p.url, hls: true };
  }
  return { path: `/media/${signMedia({ fid: fileId, uid: userId }, VIDEO_URL_TTL_SEC)}` };
}
