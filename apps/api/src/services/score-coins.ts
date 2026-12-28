import type { Prisma } from '@edex/db';
import { uz } from '@edex/shared';
import { scoreCoinChange } from './coin-rules';
import { coinBlocked } from './coins';
import { pickExamCoinRule } from './exams/rules';

/**
 * Baho (GRADE) yoki uy vazifasi foizi (HOMEWORK_RESULT) bo'yicha coin. Qaytaradi: yozuvga bog'lanadigan coinTxId.
 * value null — baho o'chirildi (eski coin bekor qilinadi).
 */
export async function applyScoreCoin(
  tx: Prisma.TransactionClient,
  p: { kind: 'GRADE' | 'HOMEWORK_RESULT'; value: number | null; prevTxId: string | null; studentId: string; groupId: string; actorId: string; reason: string },
): Promise<string | null> {
  const [rules, prev] = await Promise.all([
    p.value === null ? [] : tx.coinRule.findMany({ where: { kind: p.kind, isActive: true }, select: { id: true, name: true, amount: true, minPercent: true } }),
    p.prevTxId ? tx.coinTransaction.findUnique({ where: { id: p.prevTxId }, select: { id: true, ruleId: true, voidedAt: true } }) : null,
  ]);
  const next = p.value === null ? null : pickExamCoinRule(rules, p.value);
  const live = prev && !prev.voidedAt ? { txId: prev.id, ruleId: prev.ruleId } : null;
  const change = scoreCoinChange(live, next);
  if (change.voidTxId)
    await tx.coinTransaction.updateMany({ where: { id: change.voidTxId, voidedAt: null }, data: { voidedAt: new Date(), voidReason: uz.coins.scoreChanged } });
  if (!change.create) return change.voidTxId ? null : (live?.txId ?? null);
  // qarzdorga yangi coin yo'q; oldin olgan coini bor baho o'zgarsa — almashtiriladi
  if (change.create.amount > 0 && !change.voidTxId && (await coinBlocked(tx, [p.studentId])).size) return null;
  const t = await tx.coinTransaction.create({
    data: {
      studentId: p.studentId,
      amount: change.create.amount,
      kind: 'RULE',
      reason: `${change.create.name} · ${p.reason}`,
      ruleId: change.create.id,
      groupId: p.groupId,
      actorId: p.actorId,
    },
  });
  return t.id;
}
