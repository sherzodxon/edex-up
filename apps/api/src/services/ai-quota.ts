import { prisma, type AiJobKind } from '@edex/db';
import { aiLimitOf, aiWeek, formatDateTimeTashkent, uz, type AiQuota } from '@edex/shared';
import { HttpError } from '../lib/http';
import { branchSettings } from './checkin';
import { lockStudent } from './coins';

/**
 * AI haftalik limiti: bitta amal = bitta so'rov (savol tuzishda ichki chaqiruvlar soni hisobga olinmaydi).
 * Oylik imtihon loyihasining tekshiruvi o'quvchi limitidan yechilmaydi: u majburiy va oyda bir marta.
 */
async function limitOf(userId: string) {
  const [user, b] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { role: true, aiWeeklyLimit: true } }),
    branchSettings(),
  ]);
  return aiLimitOf(user.role, user.aiWeeklyLimit, { teacher: b.aiTeacherWeekly, student: b.aiStudentWeekly });
}

export async function aiQuota(userId: string, now = new Date()): Promise<AiQuota> {
  const { from, to } = aiWeek(now);
  const [limit, used] = await Promise.all([limitOf(userId), prisma.aiUsage.count({ where: { userId, createdAt: { gte: from } } })]);
  return { limit, used, resetsAt: to.toISOString() };
}

/** Joy band qiladi; limit tugagan bo'lsa null. Parallel so'rovlar limitdan oshmasin — foydalanuvchi bo'yicha qulf. */
export async function reserveAi(userId: string, kind: AiJobKind, targetId: string): Promise<string | null> {
  const limit = await limitOf(userId);
  const { from } = aiWeek(new Date());
  return prisma.$transaction(async (tx) => {
    await lockStudent(tx, userId);
    if (limit !== null && (await tx.aiUsage.count({ where: { userId, createdAt: { gte: from } } })) >= limit) return null;
    return (await tx.aiUsage.create({ data: { userId, kind, targetId }, select: { id: true } })).id;
  });
}

export const quotaError = () => new HttpError(429, uz.aiLimit.exceeded(formatDateTimeTashkent(aiWeek(new Date()).to)));

/** Limit bilan AI chaqiruvi: javob kelmasa so'rov qaytariladi. */
export async function withAiQuota<T>(userId: string, kind: AiJobKind, targetId: string, call: () => Promise<T>): Promise<T> {
  const id = await reserveAi(userId, kind, targetId);
  if (!id) throw quotaError();
  try {
    return await call();
  } catch (e) {
    await prisma.aiUsage.deleteMany({ where: { id } });
    throw e;
  }
}

/** Navbatdagi ish butunlay yiqildi — oxirgi so'rov qaytariladi. */
export async function refundAi(kind: AiJobKind, targetId: string) {
  const last = await prisma.aiUsage.findFirst({ where: { kind, targetId }, orderBy: { createdAt: 'desc' }, select: { id: true } });
  if (last) await prisma.aiUsage.deleteMany({ where: { id: last.id } });
}
