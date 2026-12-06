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
  // havola tokenli (qisqa muddatli) — ilovalar (Expo web) boshqa origin'dan video/rasm sifatida ocha olsin
  res.set('Cross-Origin-Resource-Policy', 'cross-origin');
  const disposition = payload.dl ? `attachment; filename*=UTF-8''${encodeURIComponent(file.originalName)}` : 'inline';

  // R2: ruxsat shu yerda tekshirildi — fayl to'g'ridan-to'g'ri bulutdan, token qolgan muddatigacha
  const exp = (payload as { exp?: number }).exp;
  const direct = await storage.signedUrl(file.key, { ttlSec: exp ? exp - Math.floor(Date.now() / 1000) : 300, mime: file.mime, disposition });
  if (direct) {
    res.set('Cache-Control', 'private, no-store').redirect(302, direct);
    return;
  }

  res.set({
    'Content-Type': file.mime,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, no-store',
    'Content-Disposition': disposition,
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
