import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '@edex/db';
import { uz } from '@edex/shared';
import { HttpError } from '../lib/http';
import { hashesEqual, hashRefresh } from '../lib/tokens';
import { processFaceEvent } from '../services/face';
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

faceRouter.post('/events', async (req, res) => {
  const key = parseDeviceKey(req.get('x-device-key'));
  const device = key && (await prisma.faceDevice.findUnique({ where: { id: key.deviceId } }));
  if (!key || !device || !device.isActive || !hashesEqual(device.secretHash, hashRefresh(key.secret)))
    throw new HttpError(401, uz.errors.unauthorized);

  const d = eventSchema.parse(req.body);
  await prisma.faceDevice.update({ where: { id: device.id }, data: { lastSeenAt: new Date() } });
  const event = await processFaceEvent({
    deviceId: device.id,
    personId: d.personId,
    occurredAt: d.occurredAt ? new Date(d.occurredAt) : new Date(),
  });
  res.json({ result: event.result, groups: event.groups });
});
