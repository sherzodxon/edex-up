import { prisma } from '@edex/db';
import { addMonths } from '@edex/shared';

/**
 * Ustoz reytingi (0–10) joriy oy bo'yicha avtomatik:
 * davomat ulushi 50%, darsdagi o'rtacha baho 30%, uy vazifasi o'rtacha foizi 20%.
 * Ma'lumoti yo'q ko'rsatkich hisobga olinmaydi (og'irliklar qayta taqsimlanadi).
 */
export function teacherScore(m: { attendanceRate: number | null; avgGrade: number | null; homeworkAvg: number | null }) {
  const parts: [number, number][] = [];
  if (m.attendanceRate !== null) parts.push([m.attendanceRate, 0.5]);
  if (m.avgGrade !== null) parts.push([m.avgGrade / 5, 0.3]);
  if (m.homeworkAvg !== null) parts.push([m.homeworkAvg / 100, 0.2]);
  if (!parts.length) return null;
  const w = parts.reduce((s, [, x]) => s + x, 0);
  return Math.round((10 * parts.reduce((s, [v, x]) => s + v * x, 0)) / w * 10) / 10;
}

/** O'rin: yuqori ball — 1; teng ball — bir xil o'rin. Bali yo'qlar o'rinsiz. */
export function rankScores(rows: { id: string; score: number | null }[]) {
  const scored = rows.filter((r) => r.score !== null).sort((a, b) => b.score! - a.score!);
  const ranks = new Map<string, number>();
  scored.forEach((r, i) => ranks.set(r.id, i > 0 && scored[i - 1].score === r.score ? ranks.get(scored[i - 1].id)! : i + 1));
  return { ranks, total: scored.length };
}

/** Barcha faol ustozlar ko'rsatkichlari, bali va o'rni (shu oy). */
export async function teacherRatings(month: string) {
  // @db.Date ustunlari: oyning 1-kunidan keyingi oyning 1-kunigacha
  const dateRange = { gte: new Date(`${month}-01`), lt: new Date(`${addMonths(month, 1)}-01`) };
  const [teachers, groups, attendance, grades, homework] = await Promise.all([
    prisma.user.findMany({ where: { role: 'TEACHER', isActive: true }, select: { id: true } }),
    prisma.group.findMany({ where: { teacherId: { not: null } }, select: { id: true, teacherId: true } }),
    prisma.attendance.groupBy({ by: ['groupId', 'status'], where: { date: dateRange }, _count: { _all: true } }),
    prisma.lessonGrade.groupBy({ by: ['groupId'], where: { date: dateRange }, _avg: { score: true }, _count: { _all: true } }),
    // Prisma bog'langan jadval ustuni bo'yicha guruhlay olmaydi, hamma natijani yuklash esa sekin
    prisma.$queryRaw<{ groupId: string; sum: number; n: number }[]>`
      SELECT h."groupId", sum(r.percent)::int AS sum, count(*)::int AS n
      FROM "HomeworkResult" r JOIN "Homework" h ON h.id = r."homeworkId"
      WHERE h.date >= ${`${month}-01`}::date AND h.date < ${`${addMonths(month, 1)}-01`}::date
      GROUP BY h."groupId"`,
  ]);
  const teacherOf = new Map(groups.map((g) => [g.id, g.teacherId!]));
  const acc = new Map<string, { present: number; marked: number; gradeSum: number; gradeN: number; hwSum: number; hwN: number }>();
  const get = (t: string) => {
    if (!acc.has(t)) acc.set(t, { present: 0, marked: 0, gradeSum: 0, gradeN: 0, hwSum: 0, hwN: 0 });
    return acc.get(t)!;
  };
  for (const a of attendance) {
    const t = teacherOf.get(a.groupId);
    if (!t) continue;
    const m = get(t);
    m.marked += a._count._all;
    if (a.status !== 'ABSENT') m.present += a._count._all;
  }
  for (const g of grades) {
    const t = teacherOf.get(g.groupId);
    if (!t || g._avg.score === null) continue;
    const m = get(t);
    m.gradeSum += g._avg.score * g._count._all;
    m.gradeN += g._count._all;
  }
  for (const h of homework) {
    const t = teacherOf.get(h.groupId);
    if (!t) continue;
    const m = get(t);
    m.hwSum += h.sum;
    m.hwN += h.n;
  }
  const rows = teachers.map(({ id }) => {
    const m = acc.get(id);
    const metrics = {
      attendanceRate: m?.marked ? m.present / m.marked : null,
      avgGrade: m?.gradeN ? m.gradeSum / m.gradeN : null,
      homeworkAvg: m?.hwN ? m.hwSum / m.hwN : null,
    };
    return { id, ...metrics, score: teacherScore(metrics) };
  });
  const { ranks, total } = rankScores(rows);
  return new Map(rows.map(({ id, ...r }) => [id, { ...r, rank: ranks.get(id) ?? null, total }]));
}
