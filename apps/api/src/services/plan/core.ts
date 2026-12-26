import { prisma } from '@edex/db';
import {
  dateOf,
  layoutPlan,
  mergeExtras,
  sessionDates,
  todayTashkent,
  type FileMeta,
  type GroupPlan,
  type GroupPlanItem,
  type PlanLessonRow,
  type PlanLessonText,
  type PlanReportRow,
  type TodayTopic,
  uz,
} from '@edex/shared';
import { aiEnabled } from '../exams/ai-config';
import { teacherGroupsWhere } from '../assistants';
import { groupBy } from '../../lib/group-by';
import { notFound } from '../../lib/http';
import { movesSelect } from '../../lib/selects';

/** Darslar tartibi: oy, keyin oy ichidagi o'rin. Guruh dars kunlari shu tartibda taqsimlanadi. */
export const planOrder = [{ month: 'asc' as const }, { position: 'asc' as const }];

export const videoInclude = { videoFile: { select: { id: true, originalName: true, size: true } } } as const;

type HeadDb = { id: string; month: number; position: number; title: string; videoFile: FileMeta | null; updatedAt: Date };
type TextDb = { content: string; terms: unknown };

const toHead = (l: HeadDb): Omit<PlanLessonRow, keyof PlanLessonText> => ({
  id: l.id,
  month: l.month,
  position: l.position,
  title: l.title,
  videoFile: l.videoFile,
  updatedAt: l.updatedAt.toISOString(),
});
const toText = (l: TextDb): PlanLessonText => ({ content: l.content, terms: Array.isArray(l.terms) ? (l.terms as PlanLessonRow['terms']) : [] });
export const toRow = (l: HeadDb & TextDb): PlanLessonRow => ({ ...toHead(l), ...toText(l) });

/** Darslar konspekti va terminlari (reja va qo'shimcha darslar id'si bo'yicha). `groupPlans` ularni yuklamaydi. */
export async function lessonTexts(ids: string[]): Promise<Map<string, PlanLessonText>> {
  const query = { where: { id: { in: ids } }, select: { id: true, content: true, terms: true } };
  const rows = await Promise.all([prisma.planLesson.findMany(query), prisma.groupExtraLesson.findMany(query)]);
  return new Map(rows.flat().map((l) => [l.id, toText(l)]));
}

type ReportDb = {
  date: Date;
  itemId: string;
  itemTitle: string;
  status: 'DONE' | 'PARTIAL';
  note: string;
  leftover: string;
  advice: string | null;
  updatedAt: Date;
  author: { firstName: string; lastName: string } | null;
};
export const reportInclude = { author: { select: { firstName: true, lastName: true } } } as const;
export const toReport = (r: ReportDb): PlanReportRow => ({
  date: dateOf(r.date),
  itemId: r.itemId,
  itemTitle: r.itemTitle,
  status: r.status,
  note: r.note,
  leftover: r.leftover,
  advice: r.advice,
  authorName: r.author ? `${r.author.firstName} ${r.author.lastName}` : null,
  updatedAt: r.updatedAt.toISOString(),
});

type PlanOpts = {
  /** o'quvchi: kelajakdagi darslar qulflangan (`lockedItem`) */
  onlyPassed?: boolean;
  today?: string;
};

export const groupPlan = async (groupId: string, opts: PlanOpts = {}): Promise<GroupPlan> => {
  const plan = (await groupPlans([groupId], opts)).get(groupId);
  if (!plan) throw notFound();
  return plan;
};

/**
 * Kurs rejasi + guruh qo'shimcha darslari → guruh dars kunlari (dam olish kunlarisiz).
 * Ustoz hisobotlari: PARTIAL bo'lsa mavzu keyingi darsga davom etadi (`layoutPlan`).
 * Guruhlar soni qancha bo'lsa ham so'rovlar soni bir xil: ko'p guruhga `groupPlan`ni siklda chaqirmang.
 * Konspekt va terminlar yuklanmaydi — kerak darslar uchun `lessonTexts`.
 */
export async function groupPlans(groupIds: string[], opts: PlanOpts = {}): Promise<Map<string, GroupPlan>> {
  const groups = await prisma.group.findMany({
    where: { id: { in: groupIds } },
    select: { id: true, startDate: true, endDate: true, course: { select: { id: true, name: true } }, slots: { select: { weekday: true, moves: movesSelect } } },
  });
  const courseIds = [...new Set(groups.flatMap((g) => (g.course ? [g.course.id] : [])))];
  const omit = { content: true, terms: true } as const;
  const [lessons, extras, reports, holidays] = await Promise.all([
    prisma.planLesson.findMany({ where: { courseId: { in: courseIds } }, orderBy: planOrder, include: videoInclude, omit }),
    prisma.groupExtraLesson.findMany({ where: { groupId: { in: groupIds } }, orderBy: { createdAt: 'asc' }, include: videoInclude, omit }),
    prisma.groupLessonReport.findMany({ where: { groupId: { in: groupIds } }, orderBy: { date: 'asc' }, include: reportInclude }),
    prisma.holiday.findMany({ select: { date: true } }),
  ]);
  const lessonsOf = groupBy(lessons, (l) => l.courseId);
  const extrasOf = groupBy(extras, (e) => e.groupId);
  const reportsOf = groupBy(reports, (r) => r.groupId);
  const days = new Set(holidays.map((h) => dateOf(h.date)));
  return new Map(
    groups.map((g) => [g.id, buildPlan(g, lessonsOf.get(g.course?.id ?? '') ?? [], extrasOf.get(g.id) ?? [], reportsOf.get(g.id) ?? [], days, opts)]),
  );
}

type LessonDb = Omit<HeadDb, 'month' | 'position'>;

function buildPlan(
  group: { startDate: Date; endDate: Date | null; course: { id: string; name: string } | null; slots: Parameters<typeof sessionDates>[0] },
  lessons: (LessonDb & { month: number; position: number })[],
  extras: (LessonDb & { afterLessonId: string | null })[],
  reports: ReportDb[],
  holidays: Set<string>,
  opts: PlanOpts,
): GroupPlan {
  const base = { hasSchedule: group.slots.length > 0, aiEnabled: aiEnabled() };
  if (!group.course) return { ...base, course: null, total: 0, done: 0, items: [] };

  const start = dateOf(group.startDate);
  const monthOf = new Map(lessons.map((l) => [l.id, l.month]));
  const lastMonth = lessons.at(-1)?.month ?? 1;
  const seq = mergeExtras(
    lessons.map((l) => ({ ...toHead(l), kind: 'plan' as const, afterLessonId: null })),
    extras.map((e) => ({
      ...toHead({ ...e, month: (e.afterLessonId && monthOf.get(e.afterLessonId)) || lastMonth, position: 0 }),
      kind: 'extra' as const,
      afterLessonId: e.afterLessonId,
    })),
  );
  const rows = reports.map(toReport);
  const scheduled = sessionDates(
    group.slots,
    start,
    seq.length + rows.length + 1,
    holidays,
    group.endDate ? dateOf(group.endDate) : null,
  );
  // jadvaldan tashqari kunga yozilgan hisobot ham dars kuni hisoblanadi
  const dates = [...new Set([...scheduled, ...rows.map((r) => r.date).filter((d) => d >= start)])].sort();
  const today = opts.today ?? todayTashkent();
  const laid = layoutPlan(seq.map((x) => x.id), dates, rows, today);
  const byDate = new Map(rows.map((r) => [r.date, r]));

  const items: GroupPlanItem[] = seq.map((x, i) => {
    const { dates: ds, state } = laid[i];
    const mine = ds.map((d) => byDate.get(d)).filter((r): r is PlanReportRow => !!r);
    const prev = ds.filter((d) => d < today).map((d) => byDate.get(d)).at(-1);
    return { ...x, date: ds[0] ?? null, dates: ds, state, reports: mine, carry: prev?.status === 'PARTIAL' ? prev.leftover : null };
  });
  const view = opts.onlyPassed
    ? items.map((x) => (x.state === 'upcoming' ? lockedItem(x) : { ...x, reports: [], carry: null }))
    : items;
  return { ...base, course: group.course, total: items.length, done: items.filter((x) => x.state === 'done').length, items: view };
}

/** O'quvchi uchun kelajakdagi dars: faqat o'rni va sanasi — mavzu nomi, konspekt, terminlar va video ketmaydi. */
const lockedItem = (x: GroupPlanItem): GroupPlanItem => ({ ...x, title: uz.plan.lockedLesson, videoFile: null, reports: [], carry: null });

/** Ustoz (o'z guruhlari) yoki o'quvchi (a'zo guruhlari) uchun bugungi mavzular. */
export async function todayTopics(userId: string, role: string): Promise<TodayTopic[]> {
  const where =
    role === 'TEACHER'
      ? { ...teacherGroupsWhere(userId), status: 'ACTIVE' as const }
      : role === 'STUDENT'
        ? { status: 'ACTIVE' as const, students: { some: { studentId: userId, leftAt: null } } }
        : null;
  if (!where) return [];
  const groups = await prisma.group.findMany({ where, select: { id: true, name: true, course: { select: { name: true } } }, orderBy: { name: 'asc' } });
  const today = todayTashkent();
  const plans = await groupPlans(groups.map((g) => g.id), { today });
  const todayOf = (groupId: string) => plans.get(groupId)?.items.find((x) => x.state === 'today') ?? null;
  const texts = await lessonTexts(groups.flatMap((g) => todayOf(g.id)?.id ?? []));
  return groups.map((g) => {
    const items = plans.get(g.id)?.items ?? [];
    const item = todayOf(g.id);
    const lesson = item && { ...item, terms: texts.get(item.id)?.terms ?? [] };
    const next = items.find((x) => x.date && x.date > today) ?? null;
    // o'quvchi keyingi darsning faqat sanasini ko'radi, hisobotlarni ko'rmaydi
    const student = role === 'STUDENT';
    const nextView = next && student ? lockedItem(next) : next;
    const lessonView = lesson && student ? { ...lesson, reports: [], carry: null } : lesson;
    return { groupId: g.id, groupName: g.name, courseName: g.course?.name ?? null, date: today, lesson: lessonView, next: nextView };
  });
}
