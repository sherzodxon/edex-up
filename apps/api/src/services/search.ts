/** Admin panelidagi umumiy qidiruv (⌘K). */
import { prisma, type Prisma } from '@edex/db';
import type { SearchResults } from '@edex/shared';
import { personSearch } from '../lib/http';
import { personSelect } from '../lib/selects';
import { withPhoto } from './users';

const LIMIT = 6;

export async function searchAll(q: string, viewerId: string): Promise<SearchResults> {
  const words = q.split(/\s+/).filter(Boolean);
  const like = (w: string) => ({ contains: w, mode: 'insensitive' as const });
  const parentPhone = (w: string) => {
    const digits = /\p{L}/u.test(w) ? '' : w.replace(/\D/g, '');
    return digits ? [{ parentPhone: { contains: digits } }] : [];
  };
  const leadWords = words.map((w): Prisma.LeadWhereInput => ({
    OR: [{ firstName: like(w) }, { lastName: like(w) }, ...parentPhone(w), ...parentPhone(w).map((p) => ({ phone: p.parentPhone }))],
  }));
  const [students, groups, teachers, leads] = await Promise.all([
    prisma.user.findMany({
      // ota-ona telefoni bo'yicha ham: qo'ng'iroq qilgan raqam kimniki?
      where: { role: 'STUDENT', AND: personSearch(q, (w) => parentPhone(w).map((p) => ({ studentProfile: p }))) },
      orderBy: [{ studentProfile: { status: 'asc' } }, { firstName: 'asc' }, { lastName: 'asc' }],
      take: LIMIT,
      select: {
        ...personSelect,
        phone: true,
        avatarFileId: true,
        studentProfile: { select: { status: true, facePhotoId: true } },
        studentGroups: { where: { leftAt: null }, select: { group: { select: { name: true } } } },
      },
    }),
    prisma.group.findMany({
      where: { AND: words.map((w) => ({ OR: [{ name: like(w) }, { course: { name: like(w) } }] })) },
      orderBy: [{ status: 'asc' }, { name: 'asc' }],
      take: LIMIT,
      select: { id: true, name: true, status: true, course: { select: { name: true } }, teacher: { select: personSelect } },
    }),
    prisma.user.findMany({
      where: { role: 'TEACHER', AND: personSearch(q, (w) => [{ username: like(w) }]) },
      orderBy: [{ isActive: 'desc' }, { firstName: 'asc' }],
      take: LIMIT,
      select: { ...personSelect, avatarFileId: true, teacherProfile: { select: { isAssistant: true } } },
    }),
    prisma.lead.findMany({ where: { status: 'OPEN', AND: leadWords }, orderBy: { createdAt: 'desc' }, take: LIMIT, select: { ...personSelect, phone: true } }),
  ]);
  return {
    students: students.map((s) => {
      const { photoPath } = withPhoto(s, viewerId);
      return { id: s.id, firstName: s.firstName, lastName: s.lastName, phone: s.phone, photoPath, status: s.studentProfile?.status ?? null, groups: s.studentGroups.map((g) => g.group.name) };
    }),
    groups: groups.map((g) => ({ id: g.id, name: g.name, course: g.course?.name ?? null, teacher: g.teacher && `${g.teacher.firstName} ${g.teacher.lastName}`, active: g.status === 'ACTIVE' })),
    teachers: teachers.map((t) => ({ id: t.id, firstName: t.firstName, lastName: t.lastName, photoPath: withPhoto({ avatarFileId: t.avatarFileId }, viewerId).photoPath, isAssistant: !!t.teacherProfile?.isAssistant })),
    leads,
  };
}
