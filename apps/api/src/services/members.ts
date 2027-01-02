/** Guruhga a'zolik: qo'shish, faollashtirish, muzlatish (o'quvchi yoki butun guruh). Chiqarish — `retention.ts`. */
import { Prisma, prisma } from '@edex/db';
import { dateOf, dayOf, formatDateOnly, todayTashkent, uz, type FreezeRow, type freezeSchema, type memberActivateSchema, type memberFreezeSchema } from '@edex/shared';
import type { z } from 'zod';
import { audit } from '../lib/audit';
import { HttpError, notFound } from '../lib/http';
import { personSelect, studying } from '../lib/selects';
import { rebill } from './charges';
import { assertFoundation } from './foundation';
import { notifyLater } from './notify';
import { coinsLater, syncPaymentCoins } from './payment-coins';
import { assertGroupSlotsFree } from './schedule';

const e = uz.freeze.errors;
type Tx = Prisma.TransactionClient;

/** Yangi yoki qaytgan o'quvchi faollashtirilmagan holda qo'shiladi: oylik faqat faollashtirilgan kundan hisoblanadi. */
export async function joinGroup(tx: Tx, d: { groupId: string; studentId: string; joinedAt: Date; discountPercent?: number }) {
  const key = { groupId: d.groupId, studentId: d.studentId };
  const old = await tx.groupStudent.findUnique({ where: { groupId_studentId: key }, select: { leftAt: true } });
  if (old && !old.leftAt) throw new HttpError(409, uz.leads.errors.alreadyInGroup);
  await assertFoundation(tx, d.groupId, d.studentId);
  const data = { joinedAt: d.joinedAt, leftAt: null, status: 'PENDING' as const, activatedAt: null, ...(d.discountPercent !== undefined && { discountPercent: d.discountPercent }) };
  await tx.groupStudent.upsert({ where: { groupId_studentId: key }, create: { ...key, ...data }, update: data });
  // muzlatilgan holda chiqib ketgan bo'lsa, eski muzlatish qaytgan kunidan tugaydi
  const back = new Date(dateOf(d.joinedAt));
  await tx.freeze.updateMany({ where: { ...key, toDate: null, fromDate: { lte: back } }, data: { toDate: back } });
  await tx.freeze.deleteMany({ where: { ...key, toDate: null } });
  // ketgan yoki muzlatilgan o'quvchi qaytdi: holati eskicha qolsa oylik hisoblanmaydi
  await tx.studentProfile.updateMany({ where: { userId: d.studentId, status: { not: 'ACTIVE' } }, data: { status: 'ACTIVE' } });
}

/** O'quvchining umumiy holati guruhlaridan kelib chiqadi: hozirgi guruhlarining hammasida muzlatilgan bo'lsa — FROZEN. «Ketgan»ga tegilmaydi. */
export async function syncProfiles(tx: Tx, studentIds: string[]) {
  await tx.$executeRaw`
    UPDATE "StudentProfile" p SET status = x.status FROM (
      SELECT p."userId" AS id, (CASE WHEN count(m.id) > 0 AND bool_and(m.status = 'FROZEN') THEN 'FROZEN' ELSE 'ACTIVE' END)::"StudentStatus" AS status
      FROM "StudentProfile" p LEFT JOIN (
        SELECT gs."studentId" AS id, gs.status FROM "GroupStudent" gs JOIN "Group" g ON g.id = gs."groupId" AND g.status <> 'FINISHED' WHERE gs."leftAt" IS NULL
      ) m ON m.id = p."userId"
      WHERE p."userId" IN (${Prisma.join(studentIds)}) GROUP BY p."userId"
    ) x WHERE p."userId" = x.id AND p.status <> 'LEFT' AND p.status <> x.status`;
}

/** Guruh qatori qulflanadi: ikki marta bosilsa ikkinchisi yangi holatni ko'radi. */
export async function lockGroup(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM "Group" WHERE id = ${id} FOR UPDATE`;
  const g = await tx.group.findUnique({ where: { id }, select: { id: true, name: true, status: true, startDate: true, teacherId: true, roomId: true } });
  if (!g) throw notFound();
  return g;
}

// ko'p oy qayta hisoblansa Prisma'ning 5 soniyalik chegarasiga urilmasin
const LONG = { timeout: 30_000, maxWait: 10_000 };
const coins = (date: string, studentId?: string) => {
  if (date.slice(0, 7) <= todayTashkent().slice(0, 7)) coinsLater(syncPaymentCoins(todayTashkent().slice(0, 7), studentId));
};

/** Faollashtirish: yangi o'quvchida — oylik boshlanadigan kun, muzlatilganda — darslar qayta boshlanadigan kun. */
export async function activateMembers(groupId: string, actorId: string, d: z.infer<typeof memberActivateSchema>) {
  await prisma.$transaction(async (tx) => {
    await lockGroup(tx, groupId);
    const studentIds = [...new Set(d.studentIds)];
    const rows = await tx.groupStudent.findMany({ where: { groupId, studentId: { in: studentIds }, leftAt: null }, select: { studentId: true, status: true, joinedAt: true } });
    if (rows.length !== studentIds.length) throw notFound();
    if (rows.some((r) => r.status === 'ACTIVE')) throw new HttpError(409, e.alreadyActive);
    const date = new Date(d.date);
    const frozen = rows.filter((r) => r.status === 'FROZEN').map((r) => r.studentId);
    const fresh = rows.filter((r) => r.status === 'PENDING');
    const early = fresh.find((r) => dateOf(r.joinedAt) > d.date);
    if (early) throw new HttpError(400, e.beforeJoin(formatDateOnly(dateOf(early.joinedAt))));
    if (frozen.length) {
      if (d.date > todayTashkent()) throw new HttpError(400, e.future);
      const open = { groupId, studentId: { in: frozen }, toDate: null };
      const late = await tx.freeze.findFirst({ where: { ...open, fromDate: { gt: date } }, select: { fromDate: true } });
      if (late) throw new HttpError(400, e.beforeFreeze(formatDateOnly(dayOf(late.fromDate))));
      await tx.freeze.updateMany({ where: open, data: { toDate: date } });
    }
    await tx.groupStudent.updateMany({ where: { groupId, studentId: { in: frozen } }, data: { status: 'ACTIVE' } });
    await tx.groupStudent.updateMany({ where: { groupId, studentId: { in: fresh.map((r) => r.studentId) } }, data: { status: 'ACTIVE', activatedAt: date } });
    await syncProfiles(tx, studentIds);
    await rebill(tx, d.date, actorId, { groupId, studentIds });
    await audit(tx, actorId, 'group.activateStudents', 'Group', groupId, { studentIds, date: d.date });
  }, LONG);
  coins(d.date);
}

export async function freezeMember(groupId: string, actorId: string, { studentId, date, reason }: z.infer<typeof memberFreezeSchema>) {
  await prisma.$transaction(async (tx) => {
    await lockGroup(tx, groupId);
    const m = await tx.groupStudent.findFirst({ where: { groupId, studentId, leftAt: null }, select: { status: true, activatedAt: true } });
    if (!m) throw notFound();
    if (m.status !== 'ACTIVE') throw new HttpError(409, m.status === 'FROZEN' ? e.alreadyFrozen : e.notActivated);
    if (date < dayOf(m.activatedAt!)) throw new HttpError(400, e.beforeActivation(formatDateOnly(dayOf(m.activatedAt!))));
    await tx.freeze.create({ data: { groupId, studentId, fromDate: new Date(date), reason, actorId } });
    await tx.groupStudent.update({ where: { groupId_studentId: { groupId, studentId } }, data: { status: 'FROZEN' } });
    await syncProfiles(tx, [studentId]);
    await rebill(tx, date, actorId, { groupId, studentIds: [studentId] });
    await audit(tx, actorId, 'group.freezeStudent', 'Group', groupId, { studentId, date, reason });
  }, LONG);
  coins(date, studentId);
}

/** Butun guruh: darslar jadvaldan tushadi (xona va ustoz bo'shaydi), hech kimga shu kunlar uchun oylik yozilmaydi. */
export async function freezeGroup(groupId: string, actorId: string, { date, reason }: z.infer<typeof freezeSchema>) {
  const g = await prisma.$transaction(async (tx) => {
    const group = await lockGroup(tx, groupId);
    if (group.status !== 'ACTIVE') throw new HttpError(409, group.status === 'FROZEN' ? e.groupFrozen : e.groupFinished);
    if (date < dayOf(group.startDate)) throw new HttpError(400, e.beforeStart(formatDateOnly(dayOf(group.startDate))));
    await tx.freeze.create({ data: { groupId, fromDate: new Date(date), reason, actorId } });
    await tx.group.update({ where: { id: groupId }, data: { status: 'FROZEN' } });
    await rebill(tx, date, actorId, { groupId });
    await audit(tx, actorId, 'group.freeze', 'Group', groupId, { date, reason });
    return group;
  }, LONG);
  coins(date);
  await tellGroup(groupId, g.teacherId, uz.freeze.pausedTitle(g.name), uz.freeze.pausedBody(reason));
}

export async function unfreezeGroup(groupId: string, actorId: string, { date }: { date: string }) {
  const current = await prisma.group.findUnique({ where: { id: groupId }, select: { teacherId: true, roomId: true } });
  if (!current) throw notFound();
  // muzlatilgan paytda xona yoki ustoz vaqti boshqa guruhga berilgan bo'lishi mumkin
  await assertGroupSlotsFree(groupId, current.teacherId, current.roomId);
  const g = await prisma.$transaction(async (tx) => {
    const group = await lockGroup(tx, groupId);
    if (group.status !== 'FROZEN') throw new HttpError(409, e.alreadyActive);
    const open = await tx.freeze.findFirst({ where: { groupId, studentId: null, toDate: null }, select: { id: true, fromDate: true } });
    if (open && date < dayOf(open.fromDate)) throw new HttpError(400, e.beforeFreeze(formatDateOnly(dayOf(open.fromDate))));
    if (open) await tx.freeze.update({ where: { id: open.id }, data: { toDate: new Date(date) } });
    await tx.group.update({ where: { id: groupId }, data: { status: 'ACTIVE' } });
    await rebill(tx, date, actorId, { groupId });
    await audit(tx, actorId, 'group.unfreeze', 'Group', groupId, { date });
    return group;
  }, LONG);
  coins(date);
  await tellGroup(groupId, g.teacherId, uz.freeze.resumedTitle(g.name), uz.freeze.resumedBody(formatDateOnly(date)));
}

async function tellGroup(groupId: string, teacherId: string | null, title: string, body: string) {
  const [students, assistants] = await Promise.all([
    prisma.groupStudent.findMany({ where: { groupId, ...studying }, select: { studentId: true } }),
    prisma.groupAssistant.findMany({ where: { groupId }, select: { userId: true } }),
  ]);
  notifyLater([...(teacherId ? [teacherId] : []), ...assistants.map((a) => a.userId), ...students.map((s) => s.studentId)], { kind: 'SCHEDULE', title, body, data: { screen: 'group', id: groupId } });
}

export const freezeInclude = { student: { select: personSelect }, actor: { select: personSelect }, group: { select: { name: true } } } satisfies Prisma.FreezeInclude;
export const toFreezeRow = (f: Prisma.FreezeGetPayload<{ include: typeof freezeInclude }>): FreezeRow => ({
  id: f.id,
  student: f.student,
  group: f.group.name,
  from: dayOf(f.fromDate),
  to: f.toDate && dayOf(f.toDate),
  reason: f.reason,
  by: f.actor && `${f.actor.firstName} ${f.actor.lastName}`,
});

/** Guruh muzlatilgan kunlar (sana bo'yicha tekshirish uchun). Ochiq davr — `until` gacha. */
export async function groupOffDays(groupIds: string[], from: string, until: string) {
  const rows = await prisma.freeze.findMany({
    where: { groupId: { in: groupIds }, studentId: null, fromDate: { lte: new Date(until) }, OR: [{ toDate: null }, { toDate: { gt: new Date(from) } }] },
    select: { groupId: true, fromDate: true, toDate: true },
  });
  const out = new Map<string, Set<string>>();
  for (const r of rows) {
    const days = out.get(r.groupId) ?? new Set<string>();
    const end = r.toDate ? r.toDate.getTime() : new Date(until).getTime() + 86_400_000;
    for (let t = Math.max(r.fromDate.getTime(), new Date(from).getTime()); t < end; t += 86_400_000) days.add(new Date(t).toISOString().slice(0, 10));
    out.set(r.groupId, days);
  }
  return out;
}
