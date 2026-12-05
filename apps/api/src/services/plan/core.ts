import { prisma } from '@edex/db';
import { dateOf, sessionDates, todayTashkent, type GroupPlan, type GroupPlanItem, type PlanLessonRow, type TodayTopic } from '@edex/shared';

/** Darslar tartibi: oy, keyin oy ichidagi o'rin. Guruh dars kunlari shu tartibda taqsimlanadi. */
export const planOrder = [{ month: 'asc' as const }, { position: 'asc' as const }];

export const toRow = (l: { id: string; month: number; position: number; title: string; content: string; terms: unknown; updatedAt: Date }): PlanLessonRow => ({
  id: l.id,
  month: l.month,
  position: l.position,
  title: l.title,
  content: l.content,
  terms: Array.isArray(l.terms) ? (l.terms as PlanLessonRow['terms']) : [],
  updatedAt: l.updatedAt.toISOString(),
});

/** Kurs rejasini guruh jadvaliga yoyadi: i-dars → i-dars kuni (dam olish kunlari tashlab ketiladi). */
export async function groupPlan(groupId: string, opts: { onlyPassed?: boolean; today?: string } = {}): Promise<GroupPlan> {
  const group = await prisma.group.findUniqueOrThrow({
    where: { id: groupId },
    select: { startDate: true, endDate: true, course: { select: { id: true, name: true } }, slots: { select: { weekday: true } } },
  });
  if (!group.course) return { course: null, hasSchedule: group.slots.length > 0, total: 0, done: 0, items: [] };

  const start = dateOf(group.startDate);
  const [lessons, holidays] = await Promise.all([
    prisma.planLesson.findMany({ where: { courseId: group.course.id }, orderBy: planOrder }),
    prisma.holiday.findMany({ where: { date: { gte: group.startDate } }, select: { date: true } }),
  ]);
  const dates = sessionDates(
    group.slots.map((s) => s.weekday),
    start,
    lessons.length,
    new Set(holidays.map((h) => dateOf(h.date))),
    group.endDate ? dateOf(group.endDate) : null,
  );
  const today = opts.today ?? todayTashkent();
  const items: GroupPlanItem[] = lessons.map((l, i) => {
    const date = dates[i] ?? null;
    return { ...toRow(l), date, state: !date || date > today ? 'upcoming' : date === today ? 'today' : 'done' };
  });
  return {
    course: group.course,
    hasSchedule: group.slots.length > 0,
    total: items.length,
    done: items.filter((x) => x.state === 'done').length,
    items: opts.onlyPassed ? items.filter((x) => x.state !== 'upcoming') : items,
  };
}

/** Ustoz (o'z guruhlari) yoki o'quvchi (a'zo guruhlari) uchun bugungi mavzular. */
export async function todayTopics(userId: string, role: string): Promise<TodayTopic[]> {
  const where =
    role === 'TEACHER'
      ? { teacherId: userId, status: 'ACTIVE' as const }
      : role === 'STUDENT'
        ? { status: 'ACTIVE' as const, students: { some: { studentId: userId, leftAt: null } } }
        : null;
  if (!where) return [];
  const groups = await prisma.group.findMany({ where, select: { id: true, name: true, course: { select: { name: true } } }, orderBy: { name: 'asc' } });
  const today = todayTashkent();
  return Promise.all(
    groups.map(async (g) => {
      const plan = await groupPlan(g.id, { today });
      const lesson = plan.items.find((x) => x.state === 'today') ?? null;
      const next = plan.items.find((x) => x.state === 'upcoming' && x.date) ?? null;
      // o'quvchi keyingi mavzuni faqat nomini ko'radi
      const nextView = next && role === 'STUDENT' ? { ...next, content: '', terms: [] } : next;
      return { groupId: g.id, groupName: g.name, courseName: g.course?.name ?? null, date: today, lesson, next: nextView };
    }),
  );
}
