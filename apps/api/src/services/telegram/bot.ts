/** Ota-onalar boti: Telegram update'larini ishlash (webhook). Faqat shaxsiy chatlar. */
import { prisma } from '@edex/db';
import { addMonths, currentMonth, formatMonth, formatPhone, formatSum, normalizePhone, uz } from '@edex/shared';
import { FailCounter } from '../auth-rules';
import { coinBalance } from '../coins';
import { alertError } from '../../lib/alert';
import { esc, sendMessage } from './api';
import { chatChildren, looksLikeCode, redeemCode, syncChatByPhone } from './links';

const t = uz.parentBot;

export type TgUpdate = {
  update_id: number;
  message?: {
    chat: { id: number; type: string };
    from?: { id: number; first_name?: string; username?: string; is_bot?: boolean };
    text?: string;
    contact?: { phone_number: string; user_id?: number };
  };
};

/** Noto'g'ri kod: chat bo'yicha 15 daqiqada 5 ta */
const codeFails = new FailCounter(5);

const contactKeyboard = {
  reply_markup: { keyboard: [[{ text: t.shareButton, request_contact: true }]], resize_keyboard: true, one_time_keyboard: true },
};
const noKeyboard = { reply_markup: { remove_keyboard: true } };

const names = (kids: { firstName: string; lastName: string }[]) => kids.map((k) => esc(`${k.firstName} ${k.lastName}`)).join(', ');

export async function handleUpdate(u: TgUpdate) {
  const m = u.message;
  if (!m || m.chat.type !== 'private' || !m.from || m.from.is_bot) return;
  const chat = { chatId: String(m.chat.id), firstName: m.from.first_name ?? null, username: m.from.username ?? null };
  const reply = (text: string, extra?: Record<string, unknown>) => sendMessage(chat.chatId, text, extra);

  // bloklab qaytgan ota-ona yana xabar oladi
  await prisma.parentChat.updateMany({ where: { chatId: chat.chatId, blockedAt: { not: null } }, data: { blockedAt: null } });

  if (m.contact) {
    if (m.contact.user_id !== m.from.id) return reply(t.notOwnContact, contactKeyboard);
    const phone = normalizePhone(m.contact.phone_number);
    const kids = phone ? await syncChatByPhone(chat, phone) : [];
    if (!kids.length) return reply(esc(t.noMatch(formatPhone(phone ?? m.contact.phone_number))), noKeyboard);
    return reply(t.linked(names(kids)), noKeyboard);
  }

  const text = (m.text ?? '').trim();
  const [cmd = '', arg = ''] = text.split(/\s+/, 2);
  const command = cmd.startsWith('/') ? cmd.slice(1).split('@')[0]!.toLowerCase() : '';

  if (command === 'start' && arg && looksLikeCode(arg)) return useCode(arg);
  switch (command) {
    case 'start': {
      const kids = await chatChildren(chat.chatId);
      return kids.length ? reply(`${t.linked(names(kids))}\n\n${esc(t.help)}`) : reply(esc(t.start), contactKeyboard);
    }
    case 'holat':
    case 'status':
      return reply(await statusText(chat.chatId));
    case 'uzish':
    case 'unlink':
      await prisma.parentChat.deleteMany({ where: { chatId: chat.chatId } });
      return reply(t.unlinked, noKeyboard);
    case 'yordam':
    case 'help':
      return reply(esc(t.help));
  }
  if (!command && looksLikeCode(text)) return useCode(text);
  return reply(t.unknown);

  async function useCode(raw: string) {
    const wait = codeFails.blockedMinutes(chat.chatId);
    if (wait) return reply(t.tooMany(wait));
    const name = await redeemCode(chat, raw);
    if (!name) {
      codeFails.fail(chat.chatId);
      return reply(t.codeBad);
    }
    codeFails.clear(chat.chatId);
    return reply(t.linked(esc(name)), noKeyboard);
  }
}

/** /holat: har farzand — balans, coin, shu oy davomati (Tashkent oyi). */
export async function statusText(chatId: string) {
  const kids = (await chatChildren(chatId)).filter((k) => k.isActive);
  if (!kids.length) return t.notLinked;
  const month = currentMonth();
  // Attendance.date — @db.Date (Tashkent kuni), shu sababli oy chegarasi sana bo'yicha
  const range = { gte: new Date(`${month}-01T00:00:00Z`), lt: new Date(`${addMonths(month, 1)}-01T00:00:00Z`) };
  const parts = await Promise.all(
    kids.map(async (k) => {
      const [charged, paid, coins, att] = await Promise.all([
        prisma.charge.aggregate({ where: { studentId: k.id, voidedAt: null }, _sum: { amount: true } }),
        prisma.payment.aggregate({ where: { studentId: k.id, voidedAt: null }, _sum: { amount: true } }),
        coinBalance(prisma, k.id),
        prisma.attendance.groupBy({ by: ['status'], where: { studentId: k.id, date: range }, _count: true }),
      ]);
      const balance = (paid._sum.amount ?? 0) - (charged._sum.amount ?? 0);
      const n = (s: string) => att.find((a) => a.status === s)?._count ?? 0;
      return [
        `<b>${esc(`${k.firstName} ${k.lastName}`)}</b>`,
        `${t.balance}: ${formatSum(balance)}${balance < 0 ? ` (${t.debt})` : ''}`,
        `${t.coins}: ${coins}`,
        `${esc(t.attendanceMonth(formatMonth(month)))}: ${t.attendanceLine(n('PRESENT'), n('LATE'), n('ABSENT'))}`,
      ].join('\n');
    }),
  );
  return `<b>${t.statusTitle}</b>\n\n${parts.join('\n\n')}`;
}

/** Eski update_id yozuvlari (7 kundan oshgan) — soatda bir marta */
export function startTelegramCleanup() {
  const run = () =>
    prisma.telegramUpdate
      .deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } } })
      .catch((e) => alertError('telegram cleanup', e));
  setInterval(run, 60 * 60 * 1000).unref();
}
