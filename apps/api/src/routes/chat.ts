import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { Router } from 'express';
import { prisma } from '@edex/db';
import { announcementSchema, CHAT_PAGE, directChatSchema, messageCreateSchema, messagesQuerySchema, uz } from '@edex/shared';
import { audit } from '../lib/audit';
import { HttpError, notFound, param } from '../lib/http';
import { personSelect } from '../lib/selects';
import { signMedia } from '../lib/tokens';
import { assertKind, MB, receiveFile } from '../lib/upload';
import { requireRole } from '../middleware/auth';
import { sendAnnouncement } from '../services/announcements';
import { assertChatAccess, contacts, listChats, markRead, notifyChatMessage, openDirect, readReceipts } from '../services/chat';
import { sweepLater } from '../services/storage';
import { reencodeImage, storeBuffer } from '../services/tasks/files';

/** /chats — barcha rollar uchun (ruxsatlar services/chat.ts'da). Real vaqt: ilovalar 5 soniyada so'raydi. */
export const chatRouter = Router();
const me = (req: { auth?: { userId: string; role: 'ADMIN' | 'TEACHER' | 'STUDENT' } }) => req.auth!;

chatRouter.get('/', async (req, res) => {
  res.json(await listChats(me(req)));
});

chatRouter.get('/contacts', async (req, res) => {
  res.json(await contacts(me(req)));
});

chatRouter.post('/direct', async (req, res) => {
  const { userId } = directChatSchema.parse(req.body);
  res.json({ id: await openDirect(me(req), userId) });
});

const imagePath = (fileId: string | null, uid: string) => (fileId ? `/media/${signMedia({ fid: fileId, uid }, 6 * 3600)}` : null);

/** Admin: e'lon rasmi (qayta kodlanadi). Avval yuklanadi, keyin e'longa `imageId` bilan beriladi. */
chatRouter.post('/announcements/image', requireRole('ADMIN'), async (req, res) => {
  const uid = me(req).userId;
  const file = await receiveFile(req, res, 10 * MB);
  let jpeg: Buffer;
  try {
    await assertKind(file, ['jpg', 'png'], uz.face.invalidPhoto);
    jpeg = await reencodeImage(file.path);
  } catch (e) {
    throw e instanceof HttpError ? e : new HttpError(400, uz.face.invalidPhoto);
  } finally {
    await rm(file.path, { force: true });
  }
  const stored = await storeBuffer(jpeg, `chat/${randomUUID()}.jpg`, file.originalname, 'image/jpeg', uid);
  res.status(201).json({ id: stored.id, path: imagePath(stored.id, uid) });
});

/** Admin: bitta e'lon — tanlangan guruhlar chatiga. */
chatRouter.post('/announcements', requireRole('ADMIN'), async (req, res) => {
  res.status(201).json(await sendAnnouncement(me(req).userId, announcementSchema.parse(req.body)));
});

/** Admin: e'lonni yuborilgan barcha guruhlardan (va bildirishnomalar ro'yxatidan) o'chirish. */
chatRouter.delete('/announcements/:id', requireRole('ADMIN'), async (req, res) => {
  const id = param(req, 'id');
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.chatMessage.deleteMany({ where: { announcementId: id } });
    if (!count) throw notFound();
    await tx.notification.deleteMany({ where: { dedupeKey: { startsWith: `announcement:${id}:` } } });
    await audit(tx, me(req).userId, 'announcement.delete', 'Announcement', id, { groups: count });
  });
  sweepLater();
  res.status(204).end();
});

chatRouter.get('/:id/messages', async (req, res) => {
  const chat = await assertChatAccess(me(req), String(req.params.id));
  const { before } = messagesQuerySchema.parse(req.query);
  const rows = await prisma.chatMessage.findMany({
    where: { chatId: chat.id, ...(before && { createdAt: { lt: new Date(before) } }) },
    select: { id: true, text: true, createdAt: true, senderId: true, announcementId: true, imageId: true, sender: { select: personSelect } },
    orderBy: { createdAt: 'desc' },
    take: CHAT_PAGE,
  });
  await markRead(me(req), chat.id);
  const receipt = await readReceipts(chat, me(req).userId);
  const { userId } = me(req);
  res.json(
    rows.reverse().map(({ senderId, imageId, ...m }) => ({
      ...m,
      imagePath: imagePath(imageId, userId),
      mine: senderId === userId,
      ...(senderId === userId && { receipt: receipt(m.createdAt) }),
    })),
  );
});

chatRouter.post('/:id/messages', async (req, res) => {
  const chat = await assertChatAccess(me(req), String(req.params.id));
  const { text } = messageCreateSchema.parse(req.body);
  const msg = await prisma.$transaction(async (tx) => {
    const m = await tx.chatMessage.create({
      data: { chatId: chat.id, senderId: me(req).userId, text },
      select: { id: true, text: true, createdAt: true, sender: { select: personSelect } },
    });
    await tx.chat.update({ where: { id: chat.id }, data: { lastMessageAt: m.createdAt } });
    return m;
  });
  await markRead(me(req), chat.id);
  notifyChatMessage(chat, msg.sender, text, me(req).userId);
  res.status(201).json({ ...msg, announcementId: null, imagePath: null, mine: true, receipt: { readCount: 0, total: 0, readers: [] } });
});
