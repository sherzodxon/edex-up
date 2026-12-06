import type { Prisma } from '@edex/db';

export const personSelect = { id: true, firstName: true, lastName: true } satisfies Prisma.UserSelect;

export const studentSelect = {
  id: true,
  firstName: true,
  lastName: true,
  phone: true,
  isActive: true,
  createdAt: true,
  avatarFileId: true,
  studentProfile: { select: { birthDate: true, parentName: true, parentPhone: true, note: true, status: true, facePhotoId: true } },
  studentGroups: { where: { leftAt: null }, select: { group: { select: { id: true, name: true } } } },
} satisfies Prisma.UserSelect;

export const teacherSelect = {
  id: true,
  firstName: true,
  lastName: true,
  username: true,
  isActive: true,
  createdAt: true,
  avatarFileId: true,
  teacherProfile: { select: { salaryPercent: true, note: true } },
  _count: { select: { teachingGroups: { where: { status: 'ACTIVE' } } } },
} satisfies Prisma.UserSelect;

export const groupInclude = {
  course: true,
  teacher: { select: personSelect },
  room: true,
  _count: { select: { students: { where: { leftAt: null } } } },
} satisfies Prisma.GroupInclude;

export const slotsInclude = {
  include: { room: true },
  orderBy: [{ weekday: 'asc' }, { startTime: 'asc' }],
} satisfies Prisma.Group$slotsArgs;

export const authUserSelect = {
  id: true,
  role: true,
  firstName: true,
  lastName: true,
  username: true,
  phone: true,
} satisfies Prisma.UserSelect;
