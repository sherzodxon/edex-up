/**
 * Hikvision qaydlarini olish: push (terminal o'zi yuboradi) va pull (server har 30 soniyada so'raydi).
 * Ikkalasi ham bir xil `externalId` bilan yoziladi — takror yozilmaydi; pull internet uzilgandagi qaydlarni ham to'ldiradi.
 */
import { prisma } from '@edex/db';
import { processFaceEvent } from '.';
import { fetchEvents, targetOf, type TerminalEvent } from './hikvision';
import { alertError } from '../../lib/alert';

const PULL_EVERY_MS = 30_000;
/** Birinchi pull va qayta ulanishda shuncha orqaga qaraladi */
const FIRST_LOOKBACK_MS = 15 * 60_000;
/** Kursor biroz orqada qoladi: terminal qaydni kechikib yozsa ham o'tkazib yuborilmaydi */
const OVERLAP_MS = 2 * 60_000;

export const externalIdOf = (e: TerminalEvent) => e.serialNo ?? `${e.employeeNo}@${e.occurredAt.toISOString()}`;

export async function recordTerminalEvent(deviceId: string, e: TerminalEvent) {
  return processFaceEvent({ deviceId, personId: e.employeeNo, occurredAt: e.occurredAt, externalId: externalIdOf(e) });
}

export async function pullDevice(device: Parameters<typeof targetOf>[0] & { eventCursor: Date | null }, now = new Date()) {
  const since = new Date(Math.max(device.eventCursor?.getTime() ?? 0, now.getTime() - FIRST_LOOKBACK_MS) - OVERLAP_MS);
  const events = await fetchEvents(targetOf(device), since, now);
  for (const e of events) {
    try {
      await recordTerminalEvent(device.id, e);
    } catch (err) {
      console.warn('[face:pull] qayd', device.id, (err as Error).message);
    }
  }
  await prisma.faceDevice.update({ where: { id: device.id }, data: { eventCursor: now, lastSeenAt: now } });
  return events.length;
}

let running = false;
async function tick() {
  if (running) return;
  running = true;
  try {
    const devices = await prisma.faceDevice.findMany({
      where: { isActive: true, host: { not: null }, isapiUser: { not: null }, isapiPasswordEnc: { not: null } },
    });
    for (const d of devices) await pullDevice(d).catch((e) => console.warn('[face:pull]', d.name, (e as Error).message));
  } finally {
    running = false;
  }
}

/** Faqat FACE_ADAPTER=hikvision bo'lsa; FACE_PULL_DISABLED=1 bilan o'chiriladi. */
export function startFacePullJob() {
  if (process.env.FACE_ADAPTER !== 'hikvision' || process.env.FACE_PULL_DISABLED === '1') return;
  setInterval(() => void tick().catch((e) => alertError('face:pull', e)), PULL_EVERY_MS).unref();
}
