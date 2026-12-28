import { aiEnabled } from './ai-config';
import { prisma, type Prisma } from '@edex/db';
import { currentMonth, dateOf, monthRange, uz } from '@edex/shared';
import { groupBy } from '../../lib/group-by';
import { HttpError, notFound } from '../../lib/http';
import { personSelect } from '../../lib/selects';
import { isFrozen } from '../finance-rules';
import { signMedia } from '../../lib/tokens';
import { allows, permsOf } from '../assistants';
import { defaultKind, effectiveLimit } from './rules';

/** Oy uchun barcha faol guruhlarga slot (takror chaqirilsa ham dublikat yo'q: unique(groupId, month)). */
export async function ensureMonthSlots(month = currentMonth()) {
  const groups = await prisma.group.findMany({ where: { status: 'ACTIVE' }, select: { id: true, course: { select: { examType: true } } } });
  if (!groups.length) return 0;
  const r = await prisma.monthlyExam.createMany({
    data: groups.map((g) => ({ groupId: g.id, month, kind: defaultKind(g.course?.examType) })),
    skipDuplicates: true,
  });
  return r.count;
}

/** Oy o'rtasida yaratilgan guruh uchun darhol. */
export async function ensureGroupSlot(groupId: string, month = currentMonth()) {
  const g = await prisma.group.findUnique({ where: { id: groupId }, select: { status: true, course: { select: { examType: true } } } });
  if (!g || g.status !== 'ACTIVE') return;
  await prisma.monthlyExam.createMany({ data: [{ groupId, month, kind: defaultKind(g.course?.examType) }], skipDuplicates: true });
}

export const summarySelect = {
  id: true,
  month: true,
  kind: true,
  status: true,
  title: true,
  startsAt: true,
  endsAt: true,
  group: { select: { id: true, name: true, course: { select: { name: true } }, teacher: { select: personSelect } } },
} satisfies Prisma.MonthlyExamSelect;

const fileMeta = { select: { id: true, originalName: true, size: true } } as const;

export async function questionLimit(teacherId: string | null, courseId: string | null) {
  const [rules, settings] = await Promise.all([
    prisma.questionLimitRule.findMany({
      where: { OR: [{ teacherId: teacherId ?? '-' }, { courseId: courseId ?? '-' }] },
    }),
    prisma.examSettings.findUnique({ where: { id: 1 } }),
  ]);
  return effectiveLimit(rules, teacherId, courseId, { min: settings?.defaultMinQuestions ?? 10, max: settings?.defaultMaxQuestions ?? null });
}

/** Ustoz o'zgartira oladigan holat: boshlanmagan. */
export function isEditable(exam: { status: string; startsAt: Date | null }, now = new Date()) {
  if (['NOT_CREATED', 'DRAFT'].includes(exam.status)) return true;
  return exam.status === 'SCHEDULED' && !!exam.startsAt && exam.startsAt > now;
}

export const imagePath = (fileId: string | null, uid: string) => (fileId ? `/media/${signMedia({ fid: fileId, uid }, 6 * 3600)}` : null);

/** Ustoz/admin uchun to'liq ko'rinish (to'g'ri javoblar bilan). */
export async function examDetail(id: string, uid: string) {
  const e = await prisma.monthlyExam.findUnique({
    where: { id },
    select: {
      ...summarySelect,
      group: { select: { ...summarySelect.group.select, teacherId: true, courseId: true } },
      testWeight: true,
      projectTask: true,
      figmaUrl: true,
      aiReview: true,
      maxZipMb: true,
      offlineScale: true,
      mockupFile: fileMeta,
      referenceFile: fileMeta,
      starterFile: fileMeta,
      questions: {
        orderBy: { position: 'asc' },
        select: {
          id: true,
          position: true,
          content: true,
          text: true,
          topic: true,
          imageFileId: true,
          options: { orderBy: { position: 'asc' }, select: { id: true, content: true, text: true, isCorrect: true } },
        },
      },
      criteria: { orderBy: { position: 'asc' }, select: { id: true, name: true, description: true, maxPoints: true } },
    },
  });
  if (!e) throw notFound();
  const { group, questions, ...rest } = e;
  const { teacherId, courseId, ...g } = group;
  return {
    ...rest,
    group: g,
    teacherId,
    questions: questions.map((q) => ({ ...q, imagePath: imagePath(q.imageFileId, uid) })),
    limit: await questionLimit(teacherId, courseId),
    editable: isEditable(e),
    aiEnabled: aiEnabled(),
  };
}

/** Ustoz faqat o'z guruhining imtihoni; admin — hammasi. */
export async function assertExamAccess(id: string, auth: { userId: string; role: string }) {
  const e = await prisma.monthlyExam.findUnique({ where: { id }, include: { group: { select: { teacherId: true, name: true } } } });
  if (!e) throw notFound();
  if (auth.role !== 'ADMIN' && e.group.teacherId !== auth.userId) {
    // yordamchi ustoz — guruhga biriktirilgan va EXAMS ruxsati bo'lsa
    const assistant = await prisma.groupAssistant.findUnique({ where: { groupId_userId: { groupId: e.groupId, userId: auth.userId } } });
    if (!assistant || !allows(await permsOf(auth.userId), 'EXAMS')) throw new HttpError(403, uz.errors.forbidden);
  }
  return e;
}

export async function assertEditable(id: string, auth: { userId: string; role: string }) {
  if (auth.role === 'ADMIN') throw new HttpError(403, uz.exam.adminReadOnly);
  const e = await assertExamAccess(id, auth);
  if (!isEditable(e)) throw new HttpError(409, uz.exam.locked);
  // Birinchi saqlashda slot qoralamaga o'tadi
  if (e.status === 'NOT_CREATED') await prisma.monthlyExam.update({ where: { id }, data: { status: 'DRAFT', createdById: auth.userId } });
  return e;
}

type RosterExam = { groupId: string; startsAt: Date | null; month: string };

/** Imtihon vaqtida guruhda bo'lgan o'quvchilar (keyin qo'shilganlar "qatnashmadi" hisoblanmaydi). Hamma imtihon bitta so'rovda, tartibi kirishdagidek. */
export async function examRosters(exams: RosterExam[]) {
  const rows = await prisma.groupStudent.findMany({
    where: { groupId: { in: [...new Set(exams.map((e) => e.groupId))] } },
    select: { groupId: true, studentId: true, joinedAt: true, leftAt: true, student: { select: personSelect } },
    orderBy: [{ student: { firstName: 'asc' } }, { student: { lastName: 'asc' } }],
  });
  const freezes = groupBy(await prisma.freeze.findMany({ where: { groupId: { in: exams.map((e) => e.groupId) }, studentId: { not: null } } }), (f) => `${f.groupId}:${f.studentId}`);
  const byGroup = groupBy(rows, (r) => r.groupId);
  return exams.map((e) => {
    const at = e.startsAt ?? monthRange(e.month).end;
    return (byGroup.get(e.groupId) ?? []).filter((r) => r.joinedAt <= at && (!r.leftAt || r.leftAt >= at) && !isFrozen(freezes.get(`${r.groupId}:${r.studentId}`) ?? [], dateOf(at))).map((r) => r.student);
  });
}

export const examRoster = async (exam: RosterExam) => (await examRosters([exam]))[0];
