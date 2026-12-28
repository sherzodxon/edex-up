import { prisma, type Prisma } from '@edex/db';
import { studying } from '../../lib/selects';
import type { AdminPermission, NotificationData, NotificationKind } from '@edex/shared';
import { adminsWith } from '../admin-access';
import { isExpoToken, sendExpoPush } from './expo';

export type NotifyInput = {
  kind: NotificationKind;
  title: string;
  body: string;
  data?: NotificationData;
  /** Bir foydalanuvchiga bir marta (masalan dars eslatmasi): `${key}:${userId}` */
  dedupeKey?: string;
};

/**
 * Bildirishnoma: ilova ichidagi ro'yxatga yoziladi va qurilmalarga push yuboriladi.
 * Foydalanuvchi o'chirgan turlar yuborilmaydi (o'quvchi o'chira olmaydi — hammasi yuboriladi). Yuboruvchining o'ziga yuborilmaydi (chaqiruvchi filtrlaydi).
 */
export async function notify(userIds: string[], n: NotifyInput) {
  const ids = [...new Set(userIds)];
  if (!ids.length) return 0;
  const users = await prisma.user.findMany({
    where: { id: { in: ids }, isActive: true, OR: [{ role: 'STUDENT' }, { NOT: { mutedNotifications: { has: n.kind } } }] },
    select: { id: true },
  });
  if (!users.length) return 0;

  const rows = users.map((u) => ({
    userId: u.id,
    kind: n.kind,
    title: n.title,
    body: n.body,
    data: (n.data ?? undefined) as Prisma.InputJsonValue | undefined,
    dedupeKey: n.dedupeKey ? `${n.dedupeKey}:${u.id}` : null,
  }));
  let targets = users.map((u) => u.id);
  if (n.dedupeKey) {
    const existing = await prisma.notification.findMany({
      where: { dedupeKey: { in: rows.map((r) => r.dedupeKey!) } },
      select: { userId: true },
    });
    const done = new Set(existing.map((e) => e.userId));
    targets = targets.filter((id) => !done.has(id));
  }
  if (!targets.length) return 0;
  await prisma.notification.createMany({ data: rows.filter((r) => targets.includes(r.userId)), skipDuplicates: true });

  const devices = await prisma.pushDevice.findMany({ where: { userId: { in: targets } }, select: { token: true } });
  const messages = devices
    .filter((d) => isExpoToken(d.token))
    .map((d) => ({ to: d.token, title: n.title, body: n.body, data: n.data, sound: 'default' as const, channelId: 'default' }));
  if (messages.length && process.env.PUSH_DISABLED !== '1') {
    const bad = await sendExpoPush(messages);
    if (bad.length) await prisma.pushDevice.deleteMany({ where: { token: { in: bad } } });
  }
  return targets.length;
}

/** Fon rejimida: asosiy amalni sekinlashtirmaydi va uning xatosiga aylanmaydi. */
export function notifyLater(userIds: string[], n: NotifyInput) {
  notify(userIds, n).catch((e) => console.error('[notify]', n.kind, e));
}

/** Shu bo'limga ruxsati bor adminlar */
export const adminIds = async (p: AdminPermission) =>
  (await prisma.user.findMany({ where: adminsWith(p), select: { id: true } })).map((u) => u.id);

/** Guruhning faol o'quvchilariga (fon rejimida). */
export function notifyGroupStudents(groupId: string, n: NotifyInput) {
  void prisma.groupStudent
    .findMany({ where: { groupId, ...studying }, select: { studentId: true } })
    .then((rows) => notify(rows.map((r) => r.studentId), n))
    .catch((e) => console.error('[notify]', n.kind, e));
}
