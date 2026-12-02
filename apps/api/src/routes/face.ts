import { Router, type Request } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { prisma } from '@edex/db';
import { uz } from '@edex/shared';
import { HttpError } from '../lib/http';
import { hashesEqual, hashRefresh } from '../lib/tokens';
import { processFaceEvent } from '../services/face';
import { recordTerminalEvent } from '../services/face/events';
import { parsePushEvent } from '../services/face/hikvision';
import { parseDeviceKey } from '../services/face/rules';

/**
 * Terminal → server: umumiy format. Hikvision o'z formatida yuborsa, adapter shu formatga o'giradi.
 * Auth: `X-Device-Key: <deviceId>.<secret>` (admin terminal qo'shganda bir marta beriladi).
 */
export const faceRouter = Router();

const eventSchema = z.object({
  personId: z.string().min(1).max(64),
  occurredAt: z.string().datetime({ offset: true }).optional(),
});

async function deviceByKey(raw: string | undefined) {
  const key = parseDeviceKey(raw);
  const device = key && (await prisma.faceDevice.findUnique({ where: { id: key.deviceId } }));
  if (!key || !device || !device.isActive || !hashesEqual(device.secretHash, hashRefresh(key.secret)))
    throw new HttpError(401, uz.errors.unauthorized);
  return device;
}

faceRouter.post('/events', async (req, res) => {
  const device = await deviceByKey(req.get('x-device-key'));

  const d = eventSchema.parse(req.body);
  await prisma.faceDevice.update({ where: { id: device.id }, data: { lastSeenAt: new Date() } });
  const event = await processFaceEvent({
    deviceId: device.id,
    personId: d.personId,
    occurredAt: d.occurredAt ? new Date(d.occurredAt) : new Date(),
  });
  res.json({ result: event.result, groups: event.groups });
});

/**
 * Hikvision "HTTP Listening" (push): terminal sarlavha qo'sha olmaydi, shuning uchun kalit manzilda:
 * `POST /face/hik/<deviceId>.<secret>`. Tana — multipart (`event_log` + rasm) yoki JSON.
 * Rasm qismlari saqlanmaydi.
 */
const pushBody = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 4, fields: 20 } }).any();
const parseMultipart = (req: Request, res: Parameters<typeof pushBody>[1]) =>
  new Promise<void>((resolve, reject) => pushBody(req, res, (e: unknown) => (e ? reject(new HttpError(400, uz.errors.unknown)) : resolve())));

faceRouter.post('/hik/:key', async (req, res) => {
  const device = await deviceByKey(String(req.params.key));
  if (req.is('multipart/form-data')) await parseMultipart(req, res);
  const { event, heartbeat } = parsePushEvent(req.body);
  await prisma.faceDevice.update({ where: { id: device.id }, data: { lastSeenAt: new Date() } });
  if (!event) return res.json({ ok: true, heartbeat });
  try {
    const r = await recordTerminalEvent(device.id, event);
    res.json({ ok: true, result: r.result });
  } catch (e) {
    // terminal qayta-qayta yubormasin: xato logga, javob 200
    console.warn('[face:push]', device.id, (e as Error).message);
    res.json({ ok: false });
  }
});
