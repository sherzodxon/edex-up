/** EdEx Up'dan oldin boshlangan guruhni Excel'dan kiritish: akkauntlar, a'zolik, boshlang'ich qoldiq va coin — bitta tranzaksiyada. */
import { randomUUID } from 'node:crypto';
import { readFile, rm } from 'node:fs/promises';
import ExcelJS from 'exceljs';
import type { Request, Response } from 'express';
import type { z } from 'zod';
import { prisma, type Prisma } from '@edex/db';
import {
  addMonths, currentMonth, dateOf, formatDateOnly, groupImportEntrySchema, groupImportRange, monthRange, uz,
  type GroupImportEntry, type GroupImportResult, type GroupImportRow, type groupImportSchema,
} from '@edex/shared';
import { audit } from '../lib/audit';
import { HttpError, notFound } from '../lib/http';
import { generatePassword, hashPassword } from '../lib/password';
import { MB, receiveFile } from '../lib/upload';
import { rebill } from './charges';
import { cellText } from './exams/excel';
import { lockGroup } from './members';
import { passwordWrites } from './passwords';
import { coinsLater, syncPaymentCoins } from './payment-coins';
import { resyncStudentParents } from './telegram/links';

const t = uz.groupImport;
const e = t.errors;
const MAX_ROWS = 100;
const COLUMN: Record<string, string> = Object.fromEntries(
  ['firstName', 'lastName', 'phone', 'parentPhone', 'joinedAt', 'discountPercent', 'debt', 'prepaid', 'coins'].map((k, i) => [k, t.headers[i]]),
);

type Cell = { value: ExcelJS.CellValue; numFmt?: string };
const nameOf = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`.trim();
const midnight = (date: string) => new Date(`${date}T00:00:00+05:00`);

/** Excel sanasi yoki "15.09.2026", "15/9/2026", "2026-09-15" → YYYY-MM-DD; bo'sh — null, noto'g'ri — undefined */
function readDate(v: ExcelJS.CellValue): string | null | undefined {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? undefined : v.toISOString().slice(0, 10);
  const s = cellText(v).trim();
  if (!s) return null;
  const dmy = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(s);
  const iso = dmy ? `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}` : s;
  const d = new Date(`${iso}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(iso) ? iso : undefined;
}

/** 300000, "300 000", "300,000 so'm", "20%", foiz katagi (0,2) → butun son; bo'sh — 0, noto'g'ri — undefined */
function readInt({ value, numFmt }: Cell): number | undefined {
  if (typeof value === 'number') {
    const n = numFmt?.includes('%') ? Math.round(value * 10_000) / 100 : value;
    return Number.isInteger(n) ? n : undefined;
  }
  const s = cellText(value).replace(/(so['‘’ʻ`]?m|%)\s*$/i, '').trim();
  if (!s) return 0;
  return /^\d+$|^\d{1,3}([\s.,]\d{3})+$/.test(s) ? Number(s.replace(/\D/g, '')) : undefined;
}

/** Bitta qator (A–I kataklar). Hammasi bo'sh — null */
export function readImportRow(row: number, cells: Cell[]): GroupImportRow | null {
  const txt = cells.map((c) => cellText(c?.value).trim());
  if (!txt.some(Boolean)) return null;
  const base = { row, name: `${txt[0]} ${txt[1]}`.trim(), phone: txt[2], kind: null };
  const fail = (error: string): GroupImportRow => ({ ...base, error, data: null });
  const joinedAt = readDate(cells[4].value);
  if (joinedAt === undefined) return fail(e.date);
  const numbers = [5, 6, 7, 8].map((i) => readInt(cells[i]));
  const wrong = numbers.findIndex((n) => n === undefined);
  if (wrong >= 0) return fail(e.number(t.headers[5 + wrong]));
  const [discountPercent, debt, prepaid, coins] = numbers;
  const p = groupImportEntrySchema.safeParse({ row, firstName: txt[0], lastName: txt[1], phone: txt[2], parentPhone: txt[3] || null, joinedAt, discountPercent, debt, prepaid, coins });
  if (!p.success) return fail(e.field(COLUMN[String(p.error.issues[0].path[0])] ?? '', p.error.issues[0].message));
  return { ...base, phone: p.data.phone, error: null, data: p.data };
}

async function readWorkbook(buffer: Buffer): Promise<GroupImportRow[]> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    throw new HttpError(400, e.badFile);
  }
  const rows: GroupImportRow[] = [];
  wb.worksheets[0]?.eachRow((r, n) => {
    if (n === 1) return; // sarlavha
    const row = readImportRow(n, Array.from({ length: 9 }, (_, i) => ({ value: r.getCell(i + 1).value, numFmt: r.getCell(i + 1).numFmt })));
    if (row) rows.push(row);
  });
  if (!rows.length) throw new HttpError(400, e.empty);
  if (rows.length > MAX_ROWS) throw new HttpError(400, e.tooMany);
  return rows;
}

/** Har raqam bo'yicha bazadagi holat: yangi, akkaunti bor, guruhda bor. Xato qatorlarga tegilmaydi. */
async function checkRows(groupId: string, rows: GroupImportRow[], db: Prisma.TransactionClient = prisma): Promise<(GroupImportRow & { studentId?: string })[]> {
  const users = await db.user.findMany({
    where: { phone: { in: rows.flatMap((r) => r.data?.phone ?? []) } },
    select: {
      id: true, phone: true, role: true, firstName: true, lastName: true, isActive: true,
      studentGroups: { where: { groupId }, select: { leftAt: true } },
      charges: { where: { groupId, kind: 'OPENING', voidedAt: null }, select: { id: true } },
    },
  });
  const byPhone = new Map(users.map((u) => [u.phone, u]));
  const seen = new Map<string, number>();
  return rows.map((r) => {
    if (!r.data) return r;
    const before = seen.get(r.data.phone);
    if (before) return { ...r, error: e.twice(before) };
    seen.set(r.data.phone, r.row);
    const u = byPhone.get(r.data.phone);
    if (!u) return { ...r, kind: 'NEW' as const };
    const name = nameOf(u);
    if (u.role !== 'STUDENT') return { ...r, error: e.notStudent };
    if (!u.isActive) return { ...r, error: e.blocked(name) };
    const member = u.studentGroups[0];
    if (member?.leftAt) return { ...r, error: e.leftGroup(name) };
    const kind = !member ? ('ACCOUNT' as const) : (r.data.debt || r.data.prepaid) && !u.charges.length ? ('MEMBER' as const) : ('SAME' as const);
    return { ...r, name, kind, studentId: u.id };
  });
}

export async function parseGroupFile(groupId: string, req: Request, res: Response): Promise<GroupImportRow[]> {
  if (!(await prisma.group.count({ where: { id: groupId } }))) throw notFound();
  const file = await receiveFile(req, res, 2 * MB);
  try {
    return (await checkRows(groupId, await readWorkbook(await readFile(file.path)))).map(({ studentId: _s, ...r }) => r);
  } finally {
    await rm(file.path, { force: true });
  }
}

const rowsOf = (entries: GroupImportEntry[]): GroupImportRow[] => entries.map((d) => ({ row: d.row, name: nameOf(d), phone: d.phone, error: null, kind: null, data: d }));

/**
 * Saqlash. O'quvchilar darhol faol, oylik `date` dan. Foundation sharti tekshirilmaydi: ular allaqachon shu yo'nalishda o'qiyapti.
 * Qoldiq — OPENING hisob (o'tishdan oldingi oyga). Bildirishnoma va ota-ona xabari yo'q.
 */
export async function importGroup(groupId: string, actorId: string, d: z.infer<typeof groupImportSchema>): Promise<GroupImportResult> {
  // xesh sekin: tranzaksiyadan oldin, faqat yangi akkauntlarga
  const draft = await checkRows(groupId, rowsOf(d.rows));
  const secrets = new Map(
    await Promise.all(
      draft.filter((r) => r.kind === 'NEW').map(async (r) => {
        const password = generatePassword();
        return [r.phone, { id: randomUUID(), password, hash: await hashPassword(password) }] as const;
      }),
    ),
  );

  const result = await prisma.$transaction(
    async (tx) => {
      const g = await lockGroup(tx, groupId);
      if (g.status !== 'ACTIVE') throw new HttpError(409, e.notActive);
      // ikki marta bosilsa: qulfdan keyin qayta tekshiriladi, kiritilganlari SAME bo'ladi
      const rows = await checkRows(groupId, rowsOf(d.rows), tx);
      const bad = rows.find((r) => r.error);
      if (bad) throw new HttpError(400, e.rowError(bad.row, bad.error!));

      const start = dateOf(g.startDate);
      const { importedFrom } = await tx.group.findUniqueOrThrow({ where: { id: groupId }, select: { importedFrom: true } });
      const date = importedFrom ? dateOf(importedFrom) : d.date;
      if (!importedFrom) {
        const { min, max } = groupImportRange(start);
        if (date < min || date > max) throw new HttpError(400, e.dateRange(formatDateOnly(min), formatDateOnly(max)));
        await tx.group.update({ where: { id: groupId }, data: { importedFrom: new Date(date) } });
      }

      const fresh = rows.flatMap((r) => (r.kind === 'NEW' ? [{ ...r.data!, ...secrets.get(r.phone)! }] : []));
      const joining = rows.flatMap((r) => (r.kind === 'NEW' || r.kind === 'ACCOUNT' ? [{ ...r.data!, id: r.studentId ?? secrets.get(r.phone)!.id }] : []));
      const owing = [...joining, ...rows.flatMap((r) => (r.kind === 'MEMBER' ? [{ ...r.data!, id: r.studentId! }] : []))].filter((s) => s.debt || s.prepaid);
      const joinedOf = (s: GroupImportEntry) => s.joinedAt ?? start;

      if (fresh.length) {
        // createdAt — haqiqiy kelgan kuni: aks holda eski o'quvchilar shu oyning «Yangi o'quvchilar»iga tushadi
        await tx.user.createMany({ data: fresh.map((s) => ({ id: s.id, role: 'STUDENT' as const, phone: s.phone, firstName: s.firstName, lastName: s.lastName, passwordHash: s.hash, createdAt: midnight(joinedOf(s)) })) });
        await tx.studentProfile.createMany({ data: fresh.map((s) => ({ userId: s.id, parentPhone: s.parentPhone })) });
        for (const write of passwordWrites(tx, fresh)) await write;
        await tx.auditLog.createMany({ data: fresh.map((s) => ({ actorId, action: 'student.create', entity: 'User', entityId: s.id, meta: { import: groupId } })) });
      }
      const ids = joining.map((s) => s.id);
      if (ids.length) {
        await tx.groupStudent.createMany({
          data: joining.map((s) => {
            const joined = joinedOf(s);
            return { groupId, studentId: s.id, joinedAt: midnight(joined), discountPercent: s.discountPercent, status: 'ACTIVE' as const, activatedAt: new Date(joined > date ? joined : date) };
          }),
        });
        await tx.studentProfile.updateMany({ where: { userId: { in: ids }, status: { not: 'ACTIVE' } }, data: { status: 'ACTIVE' } });
      }
      const month = addMonths(date.slice(0, 7), -1);
      if (owing.length)
        await tx.charge.createMany({
          data: owing.map((s) => ({ kind: 'OPENING' as const, studentId: s.id, groupId, groupName: g.name, month, amount: s.debt || -s.prepaid, note: s.debt ? t.debtNote : t.prepaidNote, createdById: actorId })),
        });
      const coins = joining.filter((s) => s.coins);
      if (coins.length) {
        // o'tishdan oldingi oyga yoziladi: shu oyning coin reytingi buzilmaydi
        const before = monthRange(date.slice(0, 7)).start.getTime() - 1000;
        await tx.coinTransaction.createMany({
          data: coins.map((s) => ({ studentId: s.id, amount: s.coins, kind: 'ADJUST' as const, reason: t.coinNote, groupId, actorId, createdAt: new Date(Math.min(before, Date.now())) })),
        });
      }
      await audit(tx, actorId, 'group.import', 'Group', groupId, { date, created: fresh.length, added: ids.length, opening: owing.reduce((n, s) => n + s.debt - s.prepaid, 0), openingRows: owing.length, coins: coins.length });
      // markazda shu oy allaqachon hisoblangan bo'lsa, ularga ham yoziladi
      if (ids.length) await rebill(tx, date, actorId, { groupId, studentIds: ids });
      return {
        joined: ids,
        added: ids.length,
        issued: fresh.map((s) => ({ id: s.id, name: nameOf(s), login: s.phone, password: s.password })),
      };
    },
    { timeout: 30_000, maxWait: 10_000 },
  );
  for (const id of result.joined) await resyncStudentParents(id);
  coinsLater(syncPaymentCoins(currentMonth()));
  return { added: result.added, issued: result.issued };
}

export async function groupTemplate() {
  const wb = new ExcelJS.Workbook();
  const sheet = (name: string) => {
    const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.columns = t.headers.map((header, i) => ({ header, width: [16, 18, 18, 18, 14, 13, 14, 14, 10][i] }));
    ws.getRow(1).font = { bold: true };
    ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE1F6CC' } };
    // telefon matn bo'lib tursin: Excel uni 9,98E+11 ko'rinishiga aylantirib qo'ymaydi
    for (const c of [3, 4]) ws.getColumn(c).numFmt = '@';
    return ws;
  };
  sheet(t.sheet);
  const sample = sheet(t.sampleSheet);
  sample.addRow(['Ali', 'Valiyev', '90 123 45 67', '93 123 45 67', '15.09.2026', 10, 300_000, null, 120]);
  sample.addRow(['Laylo', 'Karimova', '+998901234568', null, null, null, null, 500_000, null]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function sendGroupTemplate(res: Response) {
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="guruh-shablon.xlsx"');
  res.send(await groupTemplate());
}
