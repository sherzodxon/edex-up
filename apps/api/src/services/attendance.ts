import type { Prisma } from '@edex/db';
import { uz } from '@edex/shared';
import { attendanceCoinChange, type AttendanceStatus } from './coin-rules';
import { attendanceRules, coinBlocked } from './coins';

/**
 * Davomatni yozish (qo'lda ham, Face ID ham shu yerdan): coin qoidalari bilan.
 * onlyIfEmpty — mavjud belgini o'zgartirmaydi (Face ID ustoz belgisini bosib ketmasin).
 * Qaytaradi: haqiqatda yozilgan o'quvchilar.
 */
export async function markAttendance(
  tx: Prisma.TransactionClient,
  p: {
    groupId: string;
    date: string;
    records: { studentId: string; status: AttendanceStatus | null }[];
    actorId: string | null;
    source: 'MANUAL' | 'FACE' | 'GEO';
    onlyIfEmpty?: boolean;
  },
) {
  const date = new Date(p.date);
  const rules = await attendanceRules(tx);
  const existing = await tx.attendance.findMany({ where: { groupId: p.groupId, date, studentId: { in: p.records.map((r) => r.studentId) } } });
  const prevBy = new Map(existing.map((e) => [e.studentId, e]));
  const blocked = Object.values(rules).some((r) => r.amount > 0) ? await coinBlocked(tx, p.records.map((r) => r.studentId)) : new Set<string>();
  const now = new Date();
  const written: string[] = [];

  for (const r of p.records) {
    const prev = prevBy.get(r.studentId) ?? null;
    if (prev ? p.onlyIfEmpty || prev.status === r.status : !r.status) continue;
    const change = attendanceCoinChange(prev, r.status, rules);

    if (change.voidTxId)
      await tx.coinTransaction.updateMany({
        where: { id: change.voidTxId, voidedAt: null },
        data: { voidedAt: now, voidReason: r.status ? uz.attendanceStatus[r.status] : uz.attendance.cleared },
      });
    if (!r.status) {
      await tx.attendance.delete({ where: { id: prev!.id } });
      written.push(r.studentId);
      continue;
    }
    // qarzdorga yangi coin yo'q; oldin olgan coini bor belgi tuzatilsa — almashtiriladi
    const coinTx = change.create && (change.create.amount < 0 || change.voidTxId || !blocked.has(r.studentId))
      ? await tx.coinTransaction.create({
          data: {
            studentId: r.studentId,
            amount: change.create.amount,
            kind: 'ATTENDANCE',
            reason: `${change.create.name} · ${p.date}`,
            ruleId: change.create.id,
            groupId: p.groupId,
            actorId: p.actorId,
          },
        })
      : null;
    await tx.attendance.upsert({
      where: { groupId_studentId_date: { groupId: p.groupId, studentId: r.studentId, date } },
      create: { groupId: p.groupId, studentId: r.studentId, date, status: r.status, source: p.source, coinTxId: coinTx?.id, markedById: p.actorId },
      update: { status: r.status, source: p.source, coinTxId: coinTx?.id ?? null, markedById: p.actorId },
    });
    written.push(r.studentId);
  }
  return written;
}
