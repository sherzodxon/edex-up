import { randomUUID } from 'node:crypto';
import { prisma } from '@edex/db';
import { uz } from '@edex/shared';
import { audit } from '../lib/audit';
import { HttpError } from '../lib/http';
import { clip, ensureGroupChats } from './chat';
import { notify } from './notify';

/** E'lon har guruh chatiga alohida xabar bo'lib tushadi, `announcementId` bitta (birga o'chirish uchun). */
export async function sendAnnouncement(actorId: string, d: { text: string; imageId?: string | null; groupIds: string[] }) {
  const groupIds = [...new Set(d.groupIds)];
  const groups = await prisma.group.findMany({
    where: { id: { in: groupIds }, status: { not: 'FINISHED' } },
    select: { id: true, name: true, teacherId: true, students: { where: { leftAt: null }, select: { studentId: true } } },
  });
  if (groups.length !== groupIds.length) throw new HttpError(400, uz.errors.notFound);
  // faqat e'lon uchun yuklangan rasm (boshqa fayl id'si bilan begona fayl ochilmasin)
  if (d.imageId && !(await prisma.storedFile.count({ where: { id: d.imageId, uploadedById: actorId, key: { startsWith: 'chat/' } } })))
    throw new HttpError(400, uz.errors.fileRequired);

  await ensureGroupChats(groupIds);
  const chats = await prisma.chat.findMany({ where: { groupId: { in: groupIds } }, select: { id: true, groupId: true } });
  const id = randomUUID();
  const createdAt = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.chatMessage.createMany({
      data: chats.map((c) => ({ chatId: c.id, senderId: actorId, text: d.text, imageId: d.imageId ?? null, announcementId: id, createdAt })),
    });
    await tx.chat.updateMany({ where: { id: { in: chats.map((c) => c.id) } }, data: { lastMessageAt: createdAt } });
    await audit(tx, actorId, 'announcement.create', 'Announcement', id, { groupIds });
  });

  const chatBy = new Map(chats.map((c) => [c.groupId, c.id]));
  void (async () => {
    // ketma-ket: bir nechta guruhdagi odamga bitta bildirishnoma (dedupeKey)
    for (const g of groups)
      await notify(
        [...(g.teacherId ? [g.teacherId] : []), ...g.students.map((s) => s.studentId)],
        {
          kind: 'CHAT',
          title: uz.notify.announcement(g.name),
          body: clip(d.text || uz.chat.photo),
          data: { screen: 'chat', id: chatBy.get(g.id) },
          dedupeKey: `announcement:${id}`,
        },
      );
  })().catch((e) => console.error('[announcement]', e));
  return { id, groups: groups.length };
}
