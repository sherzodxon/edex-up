import { prisma, type Prisma } from '@edex/db';
import { uz, type AssistantPermission } from '@edex/shared';
import { HttpError } from '../lib/http';

/**
 * Yordamchi ustoz = TEACHER + TeacherProfile.isAssistant. Guruhlarga `GroupAssistant` orqali biriktiriladi,
 * faqat `permissions` dagi bo'limlarni ko'radi. Asosiy ustoz va admin uchun cheklov yo'q (null).
 */

/** Ustoz ko'radigan guruhlar: o'zi ustoz yoki yordamchi bo'lgan guruhlar. */
export const teacherGroupsWhere = (uid: string): Prisma.GroupWhereInput => ({
  OR: [{ teacherId: uid }, { assistants: { some: { userId: uid } } }],
});

/** null — cheklovsiz; massiv — yordamchi ruxsatlari. */
export async function permsOf(uid: string): Promise<AssistantPermission[] | null> {
  const p = await prisma.teacherProfile.findUnique({ where: { userId: uid }, select: { isAssistant: true, permissions: true } });
  return p?.isAssistant ? (p.permissions as AssistantPermission[]) : null;
}

export const allows = (perms: AssistantPermission[] | null, p: AssistantPermission) => !perms || perms.includes(p);

/** Faqat yordamchi ustozlar (TEACHER + isAssistant) — aks holda 400. */
export async function assertAssistants(ids: string[]) {
  if (!ids.length) return;
  const n = await prisma.user.count({ where: { id: { in: ids }, role: 'TEACHER', teacherProfile: { isAssistant: true } } });
  if (n !== new Set(ids).size) throw new HttpError(400, uz.errors.notTeacher);
}

/** Jadvaldagi darsni faqat shu guruhga biriktirilgan yordamchi o'tadi. */
export async function assertGroupAssistant(groupId: string, userId: string) {
  const a = await prisma.groupAssistant.findUnique({ where: { groupId_userId: { groupId, userId } } });
  if (!a) throw new HttpError(400, uz.errors.notTeacher);
}
