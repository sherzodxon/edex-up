import { Router } from 'express';
import { prisma } from '@edex/db';
import { directChatSchema, messageCreateSchema, messagesQuerySchema } from '@edex/shared';
import { personSelect } from '../lib/selects';
import { assertChatAccess, contacts, listChats, markRead, notifyChatMessage, openDirect, readReceipts } from '../services/chat';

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

chatRouter.get('/:id/messages', async (req, res) => {
  const chat = await assertChatAccess(me(req), String(req.params.id));
  const { before } = messagesQuerySchema.parse(req.query);
  const rows = await prisma.chatMessage.findMany({
    where: { chatId: chat.id, ...(before && { createdAt: { lt: new Date(before) } }) },
    select: { id: true, text: true, createdAt: true, senderId: true, sender: { select: personSelect } },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  await markRead(me(req), chat.id);
  const receipt = await readReceipts(chat, me(req).userId);
  res.json(rows.reverse().map(({ senderId, ...m }) => (senderId === me(req).userId ? { ...m, mine: true, receipt: receipt(m.createdAt) } : { ...m, mine: false })));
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
  res.status(201).json({ ...msg, mine: true, receipt: { readCount: 0, total: 0, readers: [] } });
});
