import { randomUUID } from 'node:crypto';
import { rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { prisma } from '@edex/db';
import { dateOf, sessionDates, todayTashkent } from '@edex/shared';
import { storage } from '../storage';
import { movesSelect } from '../../lib/selects';

/** Buferni saqlash (storage.put fayl yo'li bilan ishlaydi) → StoredFile. */
export async function storeBuffer(buf: Buffer, key: string, name: string, mime: string, uploadedById: string) {
  const tmp = path.join(storage.tmpDir, randomUUID());
  await writeFile(tmp, buf);
  try {
    await storage.put(tmp, key);
  } finally {
    await rm(tmp, { force: true });
  }
  return prisma.storedFile.create({ data: { key, originalName: name, mime, size: buf.length, uploadedById } });
}

/** Rasm qayta kodlanadi: JPEG, ≤2000px, EXIF/metama'lumot va yashirin qo'shimchalarsiz. */
export const reencodeImage = (input: Buffer | string) =>
  sharp(input, { limitInputPixels: 50_000_000 }).rotate().resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();

/** Guruh jadvalidagi keyingi dars kuni (ertadan boshlab, dam olish kunlarisiz); jadval bo'lmasa null. */
export async function nextLessonDate(groupId: string) {
  const [slots, holidays] = await Promise.all([
    prisma.scheduleSlot.findMany({ where: { groupId }, select: { weekday: true, moves: movesSelect } }),
    prisma.holiday.findMany({ where: { date: { gt: new Date() } }, select: { date: true } }),
  ]);
  const tomorrow = new Date(`${todayTashkent()}T00:00:00Z`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  return sessionDates(slots, tomorrow.toISOString().slice(0, 10), 1, new Set(holidays.map((h) => dateOf(h.date))))[0] ?? null;
}
