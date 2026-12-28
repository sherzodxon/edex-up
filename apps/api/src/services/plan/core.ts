import { prisma, Prisma } from '@edex/db';
import {
  addDays,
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
import { movesSelect, studying } from '../../lib/selects';
import { groupOffDays } from '../members';

/** Darslar tartibi: oy, keyin oy ichidagi o'rin. Guruh dars kunlari shu tartibda taqsimlanadi. */
export const planOrder = [{ month: 'asc' as const }, { position: 'asc' as const }];

/** `sessionDates` ko'pi bilan 3 yil oldinga qaraydi */
const PLAN_AHEAD_DAYS = 3 * 366;

export const videoInclude = { videoFile: { select: { id: true, originalName: true, size: true } } } as const;

/** Matni o'zgartirilgan (faqat videosi borlar emas) */
export const textEdited = { OR: [{ title: { not: null } }, { content: { not: null } }, { terms: { not: Prisma.DbNull } }] } satisfies Prisma.GroupLessonEditWhereInput;

type HeadDb = { id: string; month: number; position: number; title: string; updatedAt: Date };
type TextDb = { content: string; terms: unknown };

const toHead = (l: HeadDb): Omit<PlanLessonRow, keyof PlanLessonText> => ({
  id: l.id,
  month: l.month,
  position: l.position,
  title: l.title,
  updatedAt: l.updatedAt.toISOString(),
});
export const toText = (l: TextDb): PlanLessonText => ({ content: l.content, terms: Array.isArray(l.terms) ? (l.terms as PlanLessonRow['terms']) : [] });
export const toRow = (l: HeadDb & TextDb): PlanLessonRow => ({ ...toHead(l), ...toText(l) });

/**
 * Darslar konspekti va terminlari (reja va qo'shimcha darslar id'si bo'yicha), guruh o'zgartirishlari bilan. `groupPlans` ularni yuklamaydi.
 * Bitta reja darsi ikki guruhda har xil bo'lishi mumkin — shuning uchun matn (guruh, dars) juftligi bo'yicha olinadi.
 */
export async function lessonTexts(groupIds: string[], ids: string[]): Promise<(groupId: string, id: string) => PlanLessonText | undefined> {
  const query = { where: { id: { in: ids } }, select: { id: true, content: true, terms: true } };
  const [plan, extra, edits] = await Promise.all([
    prisma.planLesson.findMany(query),
    prisma.groupExtraLesson.findMany(query),
    prisma.groupLessonEdit.findMany({ where: { groupId: { in: groupIds }, lessonId: { in: ids } }, select: { groupId: true, lessonId: true, content: true, terms: true } }),
  ]);
  const rows = new Map([...plan, ...extra].map((l) => [l.id, l]));
  const editOf = new Map(edits.map((e) => [`${e.groupId}:${e.lessonId}`, e]));
  return (groupId, id) => {
    const l = rows.get(id);
    const e = editOf.get(`${groupId}:${id}`);
    return l && toText({ content: e?.content ?? l.content, terms: e?.terms ?? l.terms });
  };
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
  const today = todayTashkent();
  // muzlatilgan guruhda keyingi darslar sanasi noma'lum: ochiq davr oldinga ham yopiq
  const [frozen, lessons, extras, reports, holidays, edits, edited, pins] = await Promise.all([
    groupOffDays(groupIds, '2020-01-01', addDays(today, PLAN_AHEAD_DAYS)),
    prisma.planLesson.findMany({ where: { courseId: { in: courseIds } }, orderBy: planOrder, omit }),
    prisma.groupExtraLesson.findMany({ where: { groupId: { in: groupIds } }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }], include: videoInclude, omit }),
    prisma.groupLessonReport.findMany({ where: { groupId: { in: groupIds } }, orderBy: { date: 'asc' }, include: reportInclude }),
    prisma.holiday.findMany({ select: { date: true } }),
    prisma.groupLessonEdit.findMany({ where: { groupId: { in: groupIds } }, select: { groupId: true, lessonId: true, title: true, ...videoInclude } }),
    prisma.groupLessonEdit.findMany({ where: { groupId: { in: groupIds }, ...textEdited }, select: { groupId: true, lessonId: true } }),
    prisma.groupPlanPin.findMany({ where: { groupId: { in: groupIds } }, orderBy: { date: 'asc' }, select: { groupId: true, date: true, itemId: true } }),
  ]);
  const lessonsOf = groupBy(lessons, (l) => l.courseId);
  const extrasOf = groupBy(extras, (e) => e.groupId);
  const reportsOf = groupBy(reports, (r) => r.groupId);
  const pinsOf = groupBy(pins, (p) => p.groupId);
  const changed = new Set(edited.map((e) => `${e.groupId}:${e.lessonId}`));
  const editsOf = groupBy(edits.map((e) => ({ ...e, edited: changed.has(`${e.groupId}:${e.lessonId}`) })), (e) => e.groupId);
  const days = new Set(holidays.map((h) => dateOf(h.date)));
  return new Map(
    groups.map((g) => [
      g.id,
      buildPlan(g, lessonsOf.get(g.course?.id ?? '') ?? [], extrasOf.get(g.id) ?? [], editsOf.get(g.id) ?? [], reportsOf.get(g.id) ?? [], pinsOf.get(g.id) ?? [], frozen.has(g.id) ? new Set([...days, ...frozen.get(g.id)!]) : days, opts),
    ]),
  );
}

type LessonDb = Omit<HeadDb, 'month' | 'position'>;

function buildPlan(
  group: { startDate: Date; endDate: Date | null; course: { id: string; name: string } | null; slots: Parameters<typeof sessionDates>[0] },
  lessons: (LessonDb & { month: number; position: number })[],
  extras: (LessonDb & { afterLessonId: string | null; videoFile: FileMeta | null })[],
  edits: { lessonId: string; title: string | null; videoFile: FileMeta | null; edited: boolean }[],
  reports: ReportDb[],
  pinRows: { date: Date; itemId: string }[],
  holidays: Set<string>,
  opts: PlanOpts,
): GroupPlan {
  const base = { hasSchedule: group.slots.length > 0, aiEnabled: aiEnabled() };
  if (!group.course) return { ...base, course: null, total: 0, done: 0, items: [], nextDate: null, pinnedId: null };

  const start = dateOf(group.startDate);
  const monthOf = new Map(lessons.map((l) => [l.id, l.month]));
  const lastMonth = lessons.at(-1)?.month ?? 1;
  const editOf = new Map(edits.map((e) => [e.lessonId, e]));
  const seq = mergeExtras(
    lessons.map((l) => {
      const e = editOf.get(l.id);
      const head = toHead({ ...l, title: e?.title ?? l.title });
      return { ...head, kind: 'plan' as const, afterLessonId: null, edited: !!e?.edited, videoFile: e?.videoFile ?? null };
    }),
    extras.map((e) => ({
      ...toHead({ ...e, month: (e.afterLessonId && monthOf.get(e.afterLessonId)) || lastMonth, position: 0 }),
      kind: 'extra' as const,
      afterLessonId: e.afterLessonId,
      edited: false,
      videoFile: e.videoFile,
    })),
  );
  const rows = reports.map(toReport);
  const pins = pinRows.map((p) => ({ date: dateOf(p.date), itemId: p.itemId }));
  const end = group.endDate ? dateOf(group.endDate) : null;
  // har belgidan keyin reja boshidan ham davom etishi mumkin — dars kunlari yetarli olinadi
  const scheduled = [start, ...pins.map((p) => p.date)].flatMap((from) => sessionDates(group.slots, from, seq.length + rows.length + 1, holidays, end));
  // jadvaldan tashqari kunga yozilgan hisobot ham dars kuni hisoblanadi
  const dates = [...new Set([...scheduled, ...rows.map((r) => r.date).filter((d) => d >= start)])].sort();
  const today = opts.today ?? todayTashkent();
  const laid = layoutPlan(seq.map((x) => x.id), dates, rows, today, pins);
  const byDate = new Map(rows.map((r) => [r.date, r]));

  const items: GroupPlanItem[] = seq.map((x, i) => {
    const { dates: ds, state } = laid[i];
    const mine = ds.map((d) => byDate.get(d)).filter((r): r is PlanReportRow => !!r);
    const prev = ds.filter((d) => d < today).map((d) => byDate.get(d)).at(-1);
    return { ...x, date: ds[0] ?? null, dates: ds, state, reports: mine, carry: prev?.status === 'PARTIAL' ? prev.leftover : null };
  });
  const view = opts.onlyPassed
    ? items.map((x) => (x.state === 'upcoming' ? lockedItem(x) : studentItem(x)))
    : items;
  // bugungi darsga hisobot yozilgan bo'lsa u o'tib bo'lgan — belgi keyingi darsdan ishlaydi
  const now = todayTashkent();
  const from = [byDate.has(now) ? addDays(now, 1) : now, start].sort()[1];
  return {
    ...base,
    course: group.course,
    total: items.length,
    done: items.filter((x) => x.state === 'done').length,
    items: view,
    nextDate: opts.onlyPassed ? null : (sessionDates(group.slots, from, 1, holidays, end)[0] ?? null),
    pinnedId: opts.onlyPassed ? null : (pins.at(-1)?.itemId ?? null),
  };
}

/** O'quvchiga hisobot, qolgan qism va o'zgartirish belgisi ketmaydi. */
const studentItem = <T extends GroupPlanItem>(x: T): T => ({ ...x, reports: [], carry: null, edited: false });

/** O'quvchi uchun kelajakdagi dars: faqat o'rni va sanasi — mavzu nomi, konspekt, terminlar va video ketmaydi. */
const lockedItem = (x: GroupPlanItem): GroupPlanItem => ({ ...studentItem(x), title: uz.plan.lockedLesson, videoFile: null });

/** Ustoz (o'z guruhlari) yoki o'quvchi (a'zo guruhlari) uchun bugungi mavzular. */
export async function todayTopics(userId: string, role: string): Promise<TodayTopic[]> {
  const where =
    role === 'TEACHER'
      ? { ...teacherGroupsWhere(userId), status: 'ACTIVE' as const }
      : role === 'STUDENT'
        ? { status: 'ACTIVE' as const, students: { some: { studentId: userId, ...studying } } }
        : null;
  if (!where) return [];
  const groups = await prisma.group.findMany({ where, select: { id: true, name: true, course: { select: { name: true } } }, orderBy: { name: 'asc' } });
  const today = todayTashkent();
  const plans = await groupPlans(groups.map((g) => g.id), { today });
  const todayOf = (groupId: string) => plans.get(groupId)?.items.find((x) => x.state === 'today') ?? null;
  const textOf = await lessonTexts(groups.map((g) => g.id), groups.flatMap((g) => todayOf(g.id)?.id ?? []));
  return groups.map((g) => {
    const items = plans.get(g.id)?.items ?? [];
    const item = todayOf(g.id);
    const lesson = item && { ...item, terms: textOf(g.id, item.id)?.terms ?? [] };
    const next = items.find((x) => x.date && x.date > today) ?? null;
    // o'quvchi keyingi darsning faqat sanasini ko'radi, hisobotlarni ko'rmaydi
    const student = role === 'STUDENT';
    const nextView = next && student ? lockedItem(next) : next;
    const lessonView = lesson && student ? studentItem(lesson) : lesson;
    return { groupId: g.id, groupName: g.name, courseName: g.course?.name ?? null, date: today, lesson: lessonView, next: nextView };
  });
}
