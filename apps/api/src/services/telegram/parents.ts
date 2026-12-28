/** Ota-onalarga xabar: navbatga qo'yish (`ParentMessage`) va fon ishi bilan yuborish. */
import { prisma } from '@edex/db';
import { canEditDate, formatDateOnly, formatSum, todayTashkent, uz, type ParentNoticeKind } from '@edex/shared';
import { alertError } from '../../lib/alert';
import type { AttendanceStatus } from '../coin-rules';
import { allBalances, studentBalance } from '../finance';
import { esc, sendMessage } from './api';
import { debtReminderDate, MANUAL_DELAY_MS, MAX_AGE_MS, sendOutcome, wantsAttendance, wantsMove } from './parent-rules';

const t = uz.parentBot;
const unsent = { sentAt: null, failedAt: null };

type Notice = {
  kind: ParentNoticeKind;
  topic: (studentId: string) => string;
  /** name — HTML uchun tayyor; qolgan qiymatlarni chaqiruvchi `esc` qiladi */
  text: (name: string, studentId: string) => string;
  /** shu topic bo'yicha chatga faqat bir marta */
  once?: boolean;
  delayMs?: number;
  skip?: (chatId: string, studentId: string, text: string) => boolean;
};

/** O'quvchilarning ota-onalariga: bloklamagan va shu turni o'chirmagan chatlar. */
export async function queueParents(studentIds: string[], n: Notice) {
  const links = await prisma.parentLink.findMany({
    where: { studentId: { in: studentIds }, student: { isActive: true }, chat: { blockedAt: null, NOT: { muted: { has: n.kind } } } },
    select: { chatId: true, studentId: true, student: { select: { firstName: true, lastName: true } } },
  });
  const sendAfter = new Date(Date.now() + (n.delayMs ?? 0));
  const data = links
    .map((l) => ({
      chatId: l.chatId,
      studentId: l.studentId,
      kind: n.kind,
      text: n.text(`<b>${esc(`${l.student.firstName} ${l.student.lastName}`)}</b>`, l.studentId),
      topic: n.topic(l.studentId),
      dedupeKey: n.once ? `${n.topic(l.studentId)}:${l.chatId}` : null,
      sendAfter,
    }))
    .filter((m) => !n.skip?.(m.chatId, m.studentId, m.text));
  if (data.length) await prisma.parentMessage.createMany({ data, skipDuplicates: true });
}

/** Fon rejimida: asosiy amal (davomat, to'lov) xabar xatosidan to'xtamaydi. */
export const later = (p: Promise<unknown>) => void p.catch((e) => alertError('parent-notify', e));

/** Hali yuborilmagan xabarni bekor qilish (coin qaytarib olindi va h.k.). */
export const cancelParents = (topic: string) => prisma.parentMessage.deleteMany({ where: { topic, ...unsent } });

/** Shu voqealar bo'yicha yuborilmagan xabarlarni o'chiradi; qaytaradi: `topic:chatId` → oxirgi yuborilgan matn. */
async function supersede(topics: string[]) {
  await prisma.parentMessage.deleteMany({ where: { topic: { in: topics }, ...unsent } });
  const sent = await prisma.parentMessage.findMany({
    where: { topic: { in: topics }, sentAt: { not: null } },
    select: { topic: true, chatId: true, text: true },
    orderBy: { sentAt: 'asc' },
  });
  return new Map(sent.map((m) => [`${m.topic}:${m.chatId}`, m.text]));
}

const attTopic = (groupId: string, date: string, studentId: string) => `att:${groupId}:${date}:${studentId}`;

/** Davomat. at berilsa — avtomatik qayd (Face ID / lokatsiya) vaqti, aks holda ustoz belgilagan. */
export async function parentAttendance(p: { groupId: string; date: string; records: { studentId: string; status: AttendanceStatus | null }[]; at?: Date }) {
  // admin eski sanalarni tuzatsa ota-onaga xabar ketmaydi
  if (!p.records.length || !canEditDate(p.date, todayTashkent(), false)) return;
  const g = await prisma.group.findUnique({ where: { id: p.groupId }, select: { name: true } });
  if (!g) return;
  const last = await supersede(p.records.map((r) => attTopic(p.groupId, p.date, r.studentId)));
  // belgi olib tashlangan bo'lsa: kutayotgan xabar bekor bo'ldi (supersede), yangisi yozilmaydi
  const status = new Map(p.records.flatMap((r) => (r.status ? [[r.studentId, r.status] as const] : [])));
  const time = p.at?.toLocaleTimeString('en-GB', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit' });
  await queueParents([...status.keys()], {
    kind: 'ATTENDANCE',
    topic: (id) => attTopic(p.groupId, p.date, id),
    text: (name, id) => t.attendance(name, uz.attendanceStatus[status.get(id)!], esc(g.name), formatDateOnly(p.date), time),
    delayMs: p.at ? 0 : MANUAL_DELAY_MS,
    skip: (chatId, id, text) => !wantsAttendance(status.get(id)!, !!p.at, text, last.get(`${attTopic(p.groupId, p.date, id)}:${chatId}`)),
  });
}

/** Bitta dars ko'chirildi (yoki ko'chirish bekor qilindi). fromDate — darsning asl sanasi. */
export async function parentMove(p: { slotId: string; fromDate: string; studentIds: string[]; title: string; body: string; cancelled: boolean }) {
  const topic = (studentId: string) => `move:${p.slotId}:${p.fromDate}:${studentId}`;
  const last = await supersede(p.studentIds.map(topic));
  await queueParents(p.studentIds, {
    kind: 'SCHEDULE',
    topic,
    text: (name) => t.move(name, esc(p.title), esc(p.body)),
    delayMs: MANUAL_DELAY_MS,
    skip: (chatId, id, text) => !wantsMove(p.cancelled, text, last.get(`${topic(id)}:${chatId}`)),
  });
}

export async function parentCoin(txs: { id: string; studentId: string }[], amount: number, reason: string) {
  const by = new Map(txs.map((x) => [x.studentId, x.id]));
  await queueParents([...by.keys()], {
    kind: 'COIN',
    topic: (id) => `coin:${by.get(id)}`,
    text: (name) => t.coin(name, amount, esc(reason)),
    delayMs: MANUAL_DELAY_MS,
  });
}

export async function parentPayment(p: { id: string; studentId: string; amount: number; groupName: string }) {
  const balance = await studentBalance(p.studentId);
  await queueParents([p.studentId], {
    kind: 'PAYMENT',
    topic: () => `pay:${p.id}`,
    text: (name) => t.payment(name, formatSum(p.amount), esc(p.groupName), formatSum(balance)),
    delayMs: MANUAL_DELAY_MS,
  });
}

/** To'lov bekor qilindi: yuborilmagan xabar o'chadi, xabar olgan chatlarga tuzatish ketadi. */
export async function parentPaymentVoided(paymentId: string) {
  const topic = `pay:${paymentId}`;
  await cancelParents(topic);
  const [p, sent] = await Promise.all([
    prisma.payment.findUnique({ where: { id: paymentId }, select: { studentId: true, amount: true, groupName: true } }),
    prisma.parentMessage.findMany({ where: { topic, sentAt: { not: null } }, select: { chatId: true } }),
  ]);
  if (!p?.studentId || !sent.length) return;
  const balance = await studentBalance(p.studentId);
  const got = new Set(sent.map((m) => m.chatId));
  await queueParents([p.studentId], {
    kind: 'PAYMENT',
    topic: () => `pay-void:${paymentId}`,
    text: (name) => t.paymentVoided(name, formatSum(p.amount), esc(p.groupName), formatSum(balance)),
    once: true,
    skip: (chatId) => !got.has(chatId),
  });
}

/** percent null — imtihonda qatnashmagan */
export const parentExam = (studentId: string, examId: string, title: string, percent: number | null) =>
  queueParents([studentId], { kind: 'EXAM', topic: () => `exam:${examId}`, text: (name) => t.exam(name, esc(title), percent) });

/** 5, 15 va 25-kunlari soat 10:00 dan: qarzi bor o'quvchilarning ota-onalariga (kuniga bir marta). */
export async function runDebtReminders(now = new Date()) {
  const date = debtReminderDate(now);
  if (!date) return;
  const balances = await allBalances();
  const debts = new Map(balances.filter((b) => b.balance < 0).map((b) => [b.studentId, -b.balance]));
  if (!debts.size) return;
  await queueParents([...debts.keys()], {
    kind: 'PAYMENT',
    topic: (id) => `debt:${date}:${id}`,
    text: (name, id) => t.debtReminder(name, formatSum(debts.get(id)!)),
    once: true,
  });
}

const BATCH = 50;
let running = false;
let pausedUntil = 0;

/** Navbatdagi xabarlarni yuborish (har 5 soniyada). */
export async function sendQueued(now = new Date()) {
  if (running || now.getTime() < pausedUntil) return;
  running = true;
  try {
    const rows = await prisma.parentMessage.findMany({
      where: { ...unsent, sendAfter: { lte: now }, createdAt: { gt: new Date(now.getTime() - MAX_AGE_MS) }, chat: { blockedAt: null } },
      orderBy: { sendAfter: 'asc' },
      take: BATCH,
      select: { id: true, chatId: true, studentId: true, kind: true, text: true, attempts: true },
    });
    for (const m of rows) if (await sendOne(m)) break;
  } finally {
    running = false;
  }
}

/** true — umumiy limit (429), navbat to'xtasin. */
async function sendOne(m: { id: string; chatId: string; studentId: string; kind: string; text: string; attempts: number }) {
  // band qilish: ikkinchi API nusxasi shu xabarni olmaydi; jarayon o'lsa 2 daqiqadan keyin qayta uriniladi
  const claimed = await prisma.parentMessage.updateMany({
    where: { id: m.id, attempts: m.attempts, ...unsent },
    data: { attempts: m.attempts + 1, sendAfter: new Date(Date.now() + 2 * 60_000) },
  });
  if (!claimed.count) return false;
  // navbatda turganda uzilgan, bloklangan yoki o'chirilgan bo'lishi mumkin
  const ok = await prisma.parentLink.count({
    where: { chatId: m.chatId, studentId: m.studentId, chat: { blockedAt: null, NOT: { muted: { has: m.kind } } } },
  });
  const set = (data: { sentAt?: Date; failedAt?: Date; sendAfter?: Date }) => prisma.parentMessage.updateMany({ where: { id: m.id }, data });
  if (!ok) {
    await set({ failedAt: new Date() });
    return false;
  }
  const out = sendOutcome(await sendMessage(m.chatId, m.text), m.attempts + 1);
  if (out.kind === 'SENT') await set({ sentAt: new Date() });
  else if (out.kind === 'FAILED') await set({ failedAt: new Date() });
  else if (out.kind === 'BLOCKED') {
    await prisma.parentChat.updateMany({ where: { chatId: m.chatId }, data: { blockedAt: new Date() } });
    // blokdan chiqqanda eski xabarlar birdan kelmasin
    await prisma.parentMessage.updateMany({ where: { chatId: m.chatId, ...unsent }, data: { failedAt: new Date() } });
  } else {
    await set({ sendAfter: new Date(Date.now() + out.afterMs) });
    if (out.pause) pausedUntil = Date.now() + out.afterMs;
    return out.pause;
  }
  return false;
}

export function startParentJobs() {
  setInterval(() => sendQueued().catch((e) => alertError('parent-send', e)), 5_000).unref();
  if (process.env.REMINDERS_DISABLED !== '1') setInterval(() => runDebtReminders().catch((e) => alertError('parent-debt', e)), 10 * 60_000).unref();
}
