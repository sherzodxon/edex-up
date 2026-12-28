import { Router } from 'express';
import { prisma } from '@edex/db';
import { studying } from '../../lib/selects';
import { contentViewSchema, todayTashkent, uz, videoRemindSchema, type ContentViewKind } from '@edex/shared';
import { audit } from '../../lib/audit';
import { notFound, param } from '../../lib/http';
import { notify } from '../../services/notify';
import { groupPlan } from '../../services/plan/core';
import { memberOnly, staffOnly } from './access';

/**
 * /groups/:gid/views — o'quvchi darsni/vazifani ko'rganini qayd etadi, ustoz kim ko'rmaganini ko'radi (qo'ng'iroq qilish uchun telefon bilan).
 * Kurs rejasi darsi — ochilganda serverda (`plan/:itemId`), videolisi — ijro etilganda (`plan/:itemId/watched`). Vazifa — ilova ro'yxatni ko'rsatganda.
 */
export const viewsRouter = Router({ mergeParams: true });

/** Id'lar shu guruhniki ekanini chaqiruvchi tekshirgan (masalan kurs rejasi darsi). */
export async function markViewed(groupId: string, studentId: string, kind: ContentViewKind, ok: string[]) {
  if (!ok.length) return;
  const now = new Date();
  await prisma.$transaction([
    prisma.contentView.createMany({ data: ok.map((itemId) => ({ kind, itemId, groupId, studentId })), skipDuplicates: true }),
    prisma.contentView.updateMany({ where: { kind, groupId, studentId, itemId: { in: ok } }, data: { lastAt: now } }),
  ]);
}

viewsRouter.post('/', memberOnly, async (req, res) => {
  const d = contentViewSchema.parse(req.body);
  const groupId = param(req, 'gid');
  // guruhga tegishli mavjud vazifalargina yoziladi
  const ok = await prisma.assignment.findMany({ where: { id: { in: d.itemIds }, groupId }, select: { id: true } });
  await markViewed(groupId, req.auth!.userId, d.kind, ok.map((x) => x.id));
  res.status(204).end();
});

/** Dars videosini ko'rmagan faol o'quvchilarga eslatma: bir dars uchun bir o'quvchiga kuniga bir marta. */
viewsRouter.post('/remind', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const { itemId } = videoRemindSchema.parse(req.body);
  const item = (await groupPlan(groupId)).items.find((x) => x.id === itemId && x.videoFile && x.state !== 'upcoming');
  if (!item) throw notFound();
  const [group, members, views] = await Promise.all([
    prisma.group.findUniqueOrThrow({ where: { id: groupId }, select: { name: true } }),
    prisma.groupStudent.findMany({ where: { groupId, ...studying }, select: { studentId: true } }),
    prisma.contentView.findMany({ where: { kind: 'LESSON', groupId, itemId }, select: { studentId: true } }),
  ]);
  const seen = new Set(views.map((v) => v.studentId));
  const sent = await notify(members.map((m) => m.studentId).filter((id) => !seen.has(id)), {
    kind: 'LESSON',
    title: uz.notify.videoRemindTitle(group.name),
    body: uz.notify.videoRemindBody(item.title),
    data: { screen: 'group', id: groupId, tab: 'plan' },
    dedupeKey: `video:${groupId}:${itemId}:${todayTashkent()}`,
  });
  await audit(prisma, req.auth!.userId, 'plan.videoRemind', 'Group', groupId, { itemId, sent });
  res.json({ sent });
});

viewsRouter.get('/', staffOnly, async (req, res) => {
  const groupId = param(req, 'gid');
  const kind = (req.query.kind === 'ASSIGNMENT' ? 'ASSIGNMENT' : 'LESSON') as ContentViewKind;
  const [members, views] = await Promise.all([
    prisma.groupStudent.findMany({
      where: { groupId, ...studying },
      select: { student: { select: { id: true, firstName: true, lastName: true, phone: true } } },
      orderBy: [{ student: { firstName: 'asc' } }, { student: { lastName: 'asc' } }],
    }),
    prisma.contentView.findMany({ where: { groupId, kind }, select: { itemId: true, studentId: true, lastAt: true } }),
  ]);
  const items: Record<string, { studentId: string; at: Date }[]> = {};
  for (const v of views) (items[v.itemId] ??= []).push({ studentId: v.studentId, at: v.lastAt });
  res.json({ students: members.map((m) => m.student), items });
});
