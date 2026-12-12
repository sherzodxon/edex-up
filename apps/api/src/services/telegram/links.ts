/** Ota-ona ↔ o'quvchi bog'lanishi: telefon (kontakt) yoki admin bergan bir martalik kod. */
import crypto from 'node:crypto';
import { prisma } from '@edex/db';
import { env } from '../../env';

export const CODE_TTL_MS = 72 * 60 * 60 * 1000;
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // 0/O, 1/I/L yo'q
const CODE_LEN = 10;

/** Foydalanuvchi yozgan kodni bir xil ko'rinishga keltirish (bo'shliq, chiziqcha, kichik harf). */
export const normalizeCode = (raw: string) => raw.toUpperCase().replace(/[\s-]/g, '');
export const looksLikeCode = (raw: string) => new RegExp(`^[${ALPHABET}]{${CODE_LEN}}$`).test(normalizeCode(raw));
const hashCode = (code: string) => crypto.createHmac('sha256', env.JWT_REFRESH_SECRET).update(`parent-code:${code}`).digest('hex');

export function generateCode() {
  const bytes = crypto.randomBytes(CODE_LEN);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

/** Yangi kod: shu o'quvchining ishlatilmagan eski kodlari o'chiriladi. Kodning o'zi saqlanmaydi. */
export async function createLinkCode(studentId: string, now = new Date()) {
  const code = generateCode();
  const expiresAt = new Date(now.getTime() + CODE_TTL_MS);
  await prisma.$transaction([
    prisma.parentLinkCode.deleteMany({ where: { studentId, usedAt: null } }),
    prisma.parentLinkCode.create({ data: { studentId, codeHash: hashCode(code), expiresAt } }),
  ]);
  return { code, expiresAt };
}

type ChatInfo = { chatId: string; firstName?: string | null; username?: string | null };

const upsertChat = (c: ChatInfo, phone?: string) =>
  prisma.parentChat.upsert({
    where: { chatId: c.chatId },
    create: { chatId: c.chatId, firstName: c.firstName ?? null, username: c.username ?? null, phone: phone ?? null },
    update: { firstName: c.firstName ?? null, username: c.username ?? null, blockedAt: null, ...(phone ? { phone } : {}) },
  });

/** Kodni ishlatish. Muvaffaqiyatli bo'lsa o'quvchi ismi, aks holda null. */
export async function redeemCode(c: ChatInfo, raw: string, now = new Date()) {
  const row = await prisma.parentLinkCode.findUnique({
    where: { codeHash: hashCode(normalizeCode(raw)) },
    select: { id: true, usedAt: true, expiresAt: true, student: { select: { id: true, firstName: true, lastName: true, isActive: true } } },
  });
  if (!row || row.usedAt || row.expiresAt <= now || !row.student.isActive) return null;
  // bir martalik: parallel so'rovda ham faqat bittasi o'tadi
  const used = await prisma.parentLinkCode.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: now } });
  if (used.count !== 1) return null;
  await upsertChat(c);
  await prisma.parentLink.upsert({
    where: { chatId_studentId: { chatId: c.chatId, studentId: row.student.id } },
    create: { chatId: c.chatId, studentId: row.student.id, via: 'CODE' },
    update: {},
  });
  return `${row.student.firstName} ${row.student.lastName}`;
}

/** Ota-ona telefoni shu raqam bo'lgan (faol, ketmagan) o'quvchilar */
const studentsByParentPhone = (phone: string) =>
  prisma.user.findMany({
    where: { role: 'STUDENT', isActive: true, studentProfile: { parentPhone: phone, status: { not: 'LEFT' } } },
    select: { id: true },
  });

/**
 * Kontakt bo'yicha bog'lash: telefon mos o'quvchilar qo'shiladi, endi mos kelmaydigan CONTACT bog'lanishlar olib tashlanadi
 * (admin ota-ona telefonini tuzatgan bo'lsa). CODE bog'lanishlari tegilmaydi.
 */
export async function syncChatByPhone(c: ChatInfo, phone: string) {
  await upsertChat(c, phone);
  const ids = (await studentsByParentPhone(phone)).map((s) => s.id);
  await prisma.parentLink.deleteMany({ where: { chatId: c.chatId, via: 'CONTACT', studentId: { notIn: ids } } });
  if (ids.length)
    await prisma.parentLink.createMany({
      data: ids.map((studentId) => ({ chatId: c.chatId, studentId, via: 'CONTACT' })),
      skipDuplicates: true,
    });
  return chatChildren(c.chatId);
}

/** Admin o'quvchi kartasini saqlaganda: CONTACT bog'lanishlar yangi ota-ona telefoniga moslanadi. */
export async function resyncStudentParents(studentId: string) {
  const s = await prisma.user.findUnique({
    where: { id: studentId },
    select: { isActive: true, studentProfile: { select: { parentPhone: true, status: true } } },
  });
  const phone = s?.isActive && s.studentProfile?.status !== 'LEFT' ? (s.studentProfile?.parentPhone ?? null) : null;
  await prisma.parentLink.deleteMany({
    where: { studentId, via: 'CONTACT', ...(phone ? { chat: { phone: { not: phone } } } : {}) },
  });
  if (!phone) return;
  const chats = await prisma.parentChat.findMany({ where: { phone }, select: { chatId: true } });
  if (chats.length)
    await prisma.parentLink.createMany({
      data: chats.map((ch) => ({ chatId: ch.chatId, studentId, via: 'CONTACT' })),
      skipDuplicates: true,
    });
}

export const chatChildren = (chatId: string) =>
  prisma.parentLink
    .findMany({
      where: { chatId },
      select: { student: { select: { id: true, firstName: true, lastName: true, isActive: true } } },
      orderBy: { createdAt: 'asc' },
    })
    .then((rows) => rows.map((r) => r.student));
