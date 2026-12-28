import { prisma, type Role } from '@edex/db';
import { uz } from '@edex/shared';
import { HttpError, notFound } from '../lib/http';
import { personSelect } from '../lib/selects';
import { adminsWith } from './admin-access';
import { allows, permsOf, teacherGroupsWhere } from './assistants';
import { notifyLater } from './notify';

/**
 * Chat ruxsatlari:
 * - DIRECT: admin — hamma bilan; ustoz — admin, ustozlar, o'z guruhlari o'quvchilari; o'quvchi — admin va o'z ustozlari.
 * - GROUP: guruh ustozi, guruhdagi faol o'quvchilar va adminlar.
 */
type Me = { userId: string; role: Role };

/** Shu foydalanuvchi ko'ra oladigan guruhlar (kursi bilan — kurs chatlari shundan) */
async function myGroups(me: Me) {
  const select = { id: true, courseId: true } as const;
  if (me.role === 'ADMIN') return prisma.group.findMany({ where: { status: { not: 'FINISHED' } }, select });
  if (me.role === 'TEACHER') {
    // yordamchi ustoz — faqat CHAT ruxsati bo'lsa (o'z guruhlari)
    if (!allows(await permsOf(me.userId), 'CHAT')) return [];
    return prisma.group.findMany({ where: { ...teacherGroupsWhere(me.userId), status: { not: 'FINISHED' } }, select });
  }
  return prisma.group.findMany({ where: { students: { some: { studentId: me.userId, leftAt: null } } }, select });
}

/** Kurs chatlari: ko'rinadigan guruhlarning kurslari. */
const coursesOf = (groups: { courseId: string | null }[]) => [...new Set(groups.flatMap((g) => (g.courseId ? [g.courseId] : [])))];

/** Kurs chati a'zolari: kursning faol guruhlari ustozlari, yordamchilari va o'quvchilari. */
async function courseMembers(courseId: string) {
  const groups = await prisma.group.findMany({
    where: { courseId, status: { not: 'FINISHED' } },
    select: {
      teacher: { select: personSelect },
      assistants: { select: { user: { select: personSelect } } },
      students: { where: { leftAt: null }, select: { student: { select: personSelect } } },
    },
  });
  const all = groups.flatMap((g) => [...(g.teacher ? [g.teacher] : []), ...g.assistants.map((a) => a.user), ...g.students.map((s) => s.student)]);
  return [...new Map(all.map((p) => [p.id, p])).values()];
}

export async function canDirect(me: Me, otherId: string) {
  if (otherId === me.userId) return false;
  const other = await prisma.user.findFirst({ where: { id: otherId, isActive: true, OR: [{ role: { not: 'ADMIN' } }, adminsWith('CHAT')] }, select: { role: true } });
  if (!other) return false;
  if (me.role === 'ADMIN' || other.role === 'ADMIN') return true;
  if (me.role === 'TEACHER' && other.role === 'TEACHER') return true;
  const [teacherId, studentId] = me.role === 'TEACHER' ? [me.userId, otherId] : [otherId, me.userId];
  if (me.role === other.role) return false; // o'quvchi ↔ o'quvchi yo'q
  // ustoz yoki yordamchi (CHAT ruxsati bilan) — o'z guruhining o'quvchisi bilan
  if (!allows(await permsOf(teacherId), 'CHAT')) return false;
  return !!(await prisma.groupStudent.findFirst({ where: { studentId, leftAt: null, group: { ...teacherGroupsWhere(teacherId), status: { not: 'FINISHED' } } } }));
}

export async function assertChatAccess(me: Me, chatId: string) {
  const chat = await prisma.chat.findUnique({ where: { id: chatId }, include: { members: { select: { userId: true } } } });
  if (!chat) throw notFound();
  const ok =
    chat.kind === 'DIRECT'
      ? chat.members.some((m) => m.userId === me.userId)
      : chat.kind === 'COURSE'
        ? !!chat.courseId && coursesOf(await myGroups(me)).includes(chat.courseId)
        : !!chat.groupId && (await myGroups(me)).some((g) => g.id === chat.groupId);
  if (!ok) throw new HttpError(403, uz.errors.forbidden);
  return chat;
}

/** Guruh chatlari kerak bo'lganda yaratiladi. */
export async function ensureGroupChats(groupIds: string[]) {
  const existing = await prisma.chat.findMany({ where: { groupId: { in: groupIds } }, select: { groupId: true } });
  const have = new Set(existing.map((c) => c.groupId));
  const missing = groupIds.filter((g) => !have.has(g));
  if (missing.length) await prisma.chat.createMany({ data: missing.map((groupId) => ({ kind: 'GROUP' as const, groupId })), skipDuplicates: true });
}

async function ensureCourseChats(courseIds: string[]) {
  const existing = await prisma.chat.findMany({ where: { courseId: { in: courseIds } }, select: { courseId: true } });
  const have = new Set(existing.map((c) => c.courseId));
  const missing = courseIds.filter((c) => !have.has(c));
  if (missing.length) await prisma.chat.createMany({ data: missing.map((courseId) => ({ kind: 'COURSE' as const, courseId })), skipDuplicates: true });
}

/** Ro'yxatdagi qisqa matn (rasmli e'londa matn bo'lmasligi mumkin) */
const previewText = (m: { text: string; announcementId: string | null }) => (m.announcementId ? uz.chat.announcePreview(m.text || uz.chat.photo) : m.text);

export const clip = (text: string) => (text.length > 140 ? `${text.slice(0, 137)}…` : text);

/** Chatlarning oxirgi xabari va o'qilmaganlari soni. Prisma'ning ichki `take: 1`i har chatning hamma xabarini yuklaydi, shuning uchun SQL. */
async function chatTails(chatIds: string[], userId: string) {
  type Tail = { chatId: string; unread: number; text: string | null; createdAt: Date | null; senderId: string | null; announcementId: string | null };
  const rows = await prisma.$queryRaw<Tail[]>`
    SELECT c.id AS "chatId", l.text, l."createdAt", l."senderId", l."announcementId",
      (SELECT count(*)::int FROM "ChatMessage" m
        WHERE m."chatId" = c.id AND m."senderId" <> ${userId} AND (r."lastReadAt" IS NULL OR m."createdAt" > r."lastReadAt")) AS unread
    FROM "Chat" c
    LEFT JOIN "ChatMember" r ON r."chatId" = c.id AND r."userId" = ${userId}
    LEFT JOIN LATERAL (SELECT * FROM "ChatMessage" m WHERE m."chatId" = c.id ORDER BY m."createdAt" DESC LIMIT 1) l ON true
    WHERE c.id = ANY(${chatIds})`;
  return new Map(rows.map((r) => [r.chatId, r]));
}

export async function listChats(me: Me) {
  const groups = await myGroups(me);
  const groupIds = groups.map((g) => g.id);
  const courseIds = coursesOf(groups);
  await Promise.all([ensureGroupChats(groupIds), ensureCourseChats(courseIds)]);
  const chats = await prisma.chat.findMany({
    where: {
      OR: [
        { kind: 'DIRECT', members: { some: { userId: me.userId } } },
        { kind: 'GROUP', groupId: { in: groupIds } },
        { kind: 'COURSE', courseId: { in: courseIds } },
      ],
    },
    include: {
      group: { select: { name: true, course: { select: { name: true } } } },
      course: { select: { name: true } },
      // guruh va kurs chatida a'zolar ko'p, ro'yxatga kerak emas
      members: { where: { chat: { kind: 'DIRECT' }, userId: { not: me.userId } }, select: { lastReadAt: true, user: { select: { ...personSelect, role: true, phone: true } } } },
    },
    orderBy: { lastMessageAt: 'desc' },
  });

  const tails = await chatTails(chats.map((c) => c.id), me.userId);
  return chats.map((c) => {
    const other = c.members[0]?.user;
    const last = tails.get(c.id);
    // o'qildi belgisi (DIRECT): ikkinchi tomon oxirgi xabarimni o'qiganmi
    const otherRead = c.members[0]?.lastReadAt;
    return {
      id: c.id,
      kind: c.kind,
      groupId: c.groupId,
      title: c.kind === 'GROUP' ? (c.group?.name ?? '') : c.kind === 'COURSE' ? (c.course?.name ?? '') : other ? `${other.firstName} ${other.lastName}` : '',
      subtitle: c.kind === 'GROUP' ? (c.group?.course?.name ?? null) : c.kind === 'COURSE' ? uz.chat.courseChatHint : other ? uz.roles[other.role] : null,
      lastMessage: last?.createdAt
        ? { text: previewText({ text: last.text ?? '', announcementId: last.announcementId }), createdAt: last.createdAt, mine: last.senderId === me.userId, read: c.kind === 'DIRECT' && !!otherRead && otherRead >= last.createdAt }
        : null,
      unread: last?.unread ?? 0,
      // ustoz/admin o'quvchiga qo'ng'iroq qilishi uchun
      phone: c.kind === 'DIRECT' && me.role !== 'STUDENT' && other?.role === 'STUDENT' ? other.phone : null,
    };
  });
}

export async function unreadTotal(me: Me) {
  return (await listChats(me)).reduce((s, c) => s + c.unread, 0);
}

export async function contacts(me: Me) {
  const groupIds = (await myGroups(me)).map((g) => g.id);
  const [staff, students, groups, groupChats] = await Promise.all([
    prisma.user.findMany({
      where: {
        isActive: true,
        id: { not: me.userId },
        OR: [adminsWith('CHAT'), ...(me.role === 'STUDENT' ? [] : [{ role: 'TEACHER' as const }])],
      },
      select: { ...personSelect, role: true },
      orderBy: [{ role: 'asc' }, { lastName: 'asc' }],
    }),
    me.role === 'STUDENT'
      ? Promise.resolve([])
      : prisma.user.findMany({
          where: { role: 'STUDENT', isActive: true, studentGroups: { some: { groupId: { in: groupIds }, leftAt: null } } },
          select: personSelect,
          orderBy: { lastName: 'asc' },
        }),
    prisma.group.findMany({ where: { id: { in: groupIds } }, select: { id: true, name: true, teacher: { select: { ...personSelect, role: true } } } }),
    prisma.chat.findMany({ where: { groupId: { in: groupIds } }, select: { id: true, groupId: true } }),
  ]);
  // O'quvchi o'z ustozlariga ham yoza oladi
  const myTeachers = me.role === 'STUDENT' ? groups.flatMap((g) => (g.teacher ? [g.teacher] : [])) : [];
  const chatBy = new Map(groupChats.map((c) => [c.groupId, c.id]));
  const uniq = <T extends { id: string }>(xs: T[]) => [...new Map(xs.map((x) => [x.id, x])).values()];
  return {
    staff: uniq([...staff, ...myTeachers]),
    students,
    groups: groups.map((g) => ({ id: g.id, name: g.name, chatId: chatBy.get(g.id) ?? null })),
  };
}

export async function openDirect(me: Me, otherId: string) {
  if (!(await canDirect(me, otherId))) throw new HttpError(403, uz.errors.chatForbidden);
  const existing = await prisma.chat.findFirst({
    where: { kind: 'DIRECT', AND: [{ members: { some: { userId: me.userId } } }, { members: { some: { userId: otherId } } }] },
    select: { id: true },
  });
  if (existing) return existing.id;
  const chat = await prisma.chat.create({
    data: { kind: 'DIRECT', members: { create: [{ userId: me.userId }, { userId: otherId }] } },
  });
  return chat.id;
}

export async function markRead(me: Me, chatId: string) {
  await prisma.chatMember.upsert({
    where: { chatId_userId: { chatId, userId: me.userId } },
    create: { chatId, userId: me.userId, lastReadAt: new Date() },
    update: { lastReadAt: new Date() },
  });
}

/** Yangi xabar: DIRECT — ikkinchi a'zoga; GROUP — ustoz va guruh o'quvchilariga (yuboruvchidan tashqari). */
export function notifyChatMessage(
  chat: { id: string; kind: 'DIRECT' | 'GROUP' | 'COURSE'; groupId: string | null; courseId: string | null; members: { userId: string }[] },
  sender: { firstName: string; lastName: string } | null,
  text: string,
  senderId: string,
) {
  (async () => {
    const who = sender ? `${sender.firstName} ${sender.lastName}` : '';
    let to = chat.members.map((m) => m.userId);
    let title = who;
    if (chat.kind === 'GROUP' && chat.groupId) {
      const g = await prisma.group.findUnique({
        where: { id: chat.groupId },
        select: { name: true, teacherId: true, students: { where: { leftAt: null }, select: { studentId: true } } },
      });
      if (!g) return;
      to = [...(g.teacherId ? [g.teacherId] : []), ...g.students.map((s) => s.studentId)];
      title = uz.notify.chatGroup(g.name, who);
    }
    if (chat.kind === 'COURSE' && chat.courseId) {
      const c = await prisma.course.findUnique({ where: { id: chat.courseId }, select: { name: true } });
      to = (await courseMembers(chat.courseId)).map((p) => p.id);
      title = uz.notify.chatGroup(c?.name ?? '', who);
    }
    notifyLater(
      to.filter((id) => id !== senderId),
      { kind: 'CHAT', title, body: clip(text), data: { screen: 'chat', id: chat.id } },
    );
  })().catch((e) => console.error('[notify chat]', e));
}

/**
 * O'qildi belgilari (Telegram kabi): mening xabarimni kimlar o'qidi.
 * DIRECT — ikkinchi a'zo; GROUP — guruh ustozi va faol o'quvchilari (adminlar hisobga kirmaydi). O'qish = `ChatMember.lastReadAt` ≥ xabar vaqti.
 */
export async function readReceipts(chat: { id: string; kind: 'DIRECT' | 'GROUP' | 'COURSE'; groupId: string | null; courseId: string | null }, meId: string) {
  const reads = await prisma.chatMember.findMany({ where: { chatId: chat.id }, select: { userId: true, lastReadAt: true, user: { select: personSelect } } });
  let people: { id: string; firstName: string; lastName: string }[];
  if (chat.kind === 'GROUP' && chat.groupId) {
    const g = await prisma.group.findUnique({
      where: { id: chat.groupId },
      select: { teacher: { select: personSelect }, students: { where: { leftAt: null }, select: { student: { select: personSelect } } } },
    });
    people = [...(g?.teacher ? [g.teacher] : []), ...(g?.students.map((x) => x.student) ?? [])];
  } else if (chat.kind === 'COURSE' && chat.courseId) people = await courseMembers(chat.courseId);
  else people = reads.map((r) => r.user);
  people = people.filter((p) => p.id !== meId);
  const lastRead = new Map(reads.map((r) => [r.userId, r.lastReadAt]));
  return (createdAt: Date) => {
    const readers = people.filter((p) => {
      const at = lastRead.get(p.id);
      return !!at && at >= createdAt;
    });
    return { readCount: readers.length, total: people.length, readers: readers.slice(0, 30).map((p) => `${p.firstName} ${p.lastName}`) };
  };
}
