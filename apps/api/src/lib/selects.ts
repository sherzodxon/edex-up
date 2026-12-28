import type { Prisma } from '@edex/db';
import { addDays, todayTashkent, weekdayOf } from '@edex/shared';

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
  teacherProfile: { select: { salaryPercent: true, note: true, isAssistant: true, permissions: true } },
  _count: { select: { teachingGroups: { where: { status: 'ACTIVE' } }, assistingGroups: true } },
} satisfies Prisma.UserSelect;

export const groupInclude = {
  course: true,
  teacher: { select: personSelect },
  room: true,
  assistants: { select: { user: { select: personSelect } } },
  _count: { select: { students: { where: { leftAt: null } } } },
  // faollashtirilmaganlar (ro'yxatda soni ko'rsatiladi)
  students: { where: { leftAt: null, status: 'PENDING' }, select: { studentId: true } },
} satisfies Prisma.GroupInclude;

/** `lessonsOn` uchun: slotning barcha ko'chirilgan darslari */
export const movesSelect = { select: { fromDate: true, toDate: true, startTime: true, endTime: true, roomId: true, room: true } } satisfies Prisma.ScheduleSlot$movesArgs;

/** Shu kuni darsi bo'lishi mumkin slotlar (jadval kuni yoki shu kunga ko'chirilgan); aniq ro'yxat — `lessonsOn` */
export const slotsOnDay = (date: string) =>
  ({ OR: [{ weekday: weekdayOf(date) }, { moves: { some: { toDate: new Date(date) } } }] }) satisfies Prisma.ScheduleSlotWhereInput;

/** Jadval ko'rinishi: slotlar va shu haftadan boshlab ko'chirilgan darslar */
export const slotsInclude = () =>
  ({
    include: {
      room: true,
      assistant: { select: personSelect },
      moves: {
        where: { OR: ['fromDate', 'toDate'].map((k) => ({ [k]: { gte: new Date(addDays(todayTashkent(), -7)) } })) },
        select: { id: true, reason: true, ...movesSelect.select },
        orderBy: { toDate: 'asc' },
      },
    },
    orderBy: [{ weekday: 'asc' }, { startTime: 'asc' }],
  }) satisfies Prisma.Group$slotsArgs;

export const authUserSelect = {
  id: true,
  role: true,
  firstName: true,
  lastName: true,
  username: true,
  phone: true,
  teacherProfile: { select: { isAssistant: true, permissions: true } },
  adminProfile: { select: { position: true, permissions: true } },
} satisfies Prisma.UserSelect;

/** Shu kuni guruhda bo'lgan va muzlatilmagan o'quvchilar (davomat va baho ro'yxati) */
export const memberOn = (groupId: string, date: string) =>
  ({
    groupId,
    joinedAt: { lte: new Date(`${date}T23:59:59.999+05:00`) },
    OR: [{ leftAt: null }, { leftAt: { gte: new Date(`${date}T00:00:00+05:00`) } }],
    student: { freezes: { none: { groupId, fromDate: { lte: new Date(date) }, OR: [{ toDate: null }, { toDate: { gt: new Date(date) } }] } } },
  }) satisfies Prisma.GroupStudentWhereInput;

/** Hozir darsga keladigan a'zo: chiqmagan va muzlatilmagan (faollashtirilmagani ham keladi — sinov darsi) */
export const studying = { leftAt: null, status: { not: 'FROZEN' as const } } satisfies Prisma.GroupStudentWhereInput;
