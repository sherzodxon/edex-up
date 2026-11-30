import { pipeline } from 'node:stream/promises';
import { Router } from 'express';
import { prisma } from '@edex/db';
import { uz } from '@edex/shared';
import { HttpError, notFound } from '../lib/http';
import { parseRange } from '../lib/range';
import { verifyMedia } from '../lib/tokens';
import { storage } from '../services/storage';

/** GET /media/:token — token beruvchi endpoint ruxsatni allaqachon tekshirgan. */
export const mediaRouter = Router();

mediaRouter.get('/:token', async (req, res) => {
  let payload;
  try {
    payload = verifyMedia(req.params.token);
  } catch {
    throw new HttpError(403, uz.errors.mediaExpired);
  }
  const file = await prisma.storedFile.findUnique({ where: { id: payload.fid } });
  if (!file) throw notFound();

  res.set({
    'Content-Type': file.mime,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, no-store',
    'Content-Disposition': payload.dl
      ? `attachment; filename*=UTF-8''${encodeURIComponent(file.originalName)}`
      : 'inline',
  });

  const range = parseRange(req.headers.range, file.size);
  if (range === 'invalid') {
    res.status(416).set('Content-Range', `bytes */${file.size}`).end();
    return;
  }
  if (range) {
    res.status(206).set({
      'Content-Range': `bytes ${range.start}-${range.end}/${file.size}`,
      'Content-Length': String(range.end - range.start + 1),
    });
  } else {
    res.set('Content-Length', String(file.size));
  }
  // Mijoz videoni o'tkazib yuborsa oqim uziladi — bu xato emas.
  await pipeline(storage.read(file.key, range ?? undefined), res).catch(() => undefined);
});
