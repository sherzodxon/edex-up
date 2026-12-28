/** Oylik hisoblash: butun markaz, bitta guruh yoki tanlangan o'quvchilar uchun bitta qoida. */
import type { Prisma } from '@edex/db';
import { addMonths, dayOf, monthRange, uz } from '@edex/shared';
import { groupBy } from '../lib/group-by';
import { movesSelect } from '../lib/selects';
import { freezeCredit, isFrozen, lessonDates, monthDays, monthlyCharge } from './finance-rules';

export type ChargeScope = { groupId?: string; studentIds?: string[] };

/**
 * Faol guruhlardagi faollashtirilgan o'quvchilarga, darslar bo'yicha (faollashtirilgan kundan; admin belgilagan sababli kunlar olinmaydi).
 * Mavjudlari (bekor qilinganlari ham) qayta yozilmaydi. Muzlatilgan kunlar alohida manfiy yozuv (FROZEN) bilan ayiriladi:
 * takror chaqirilsa faqat farqi yoziladi, shuning uchun muzlatish boshlansa ham, tugasa ham shu funksiya chaqiriladi.
 */
export async function generateCharges(tx: Prisma.TransactionClient, month: string, actorId: string, scope: ChargeScope = {}) {
  // bir vaqtda ikki marta hisoblansa oylik ikkilanib qolmasin
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('charges'))`;
  const { start } = monthRange(month);
  const first = new Date(`${month}-01`);
  const next = new Date(`${addMonths(month, 1)}-01`);
  const group = scope.groupId && { groupId: scope.groupId };
  const only = { ...group, ...(scope.studentIds && { studentId: { in: scope.studentIds } }) };
  const [members, charges, excused, freezes, leaves] = await Promise.all([
    tx.groupStudent.findMany({
      where: {
        ...only,
        activatedAt: { lt: next },
        OR: [{ leftAt: null }, { leftAt: { gte: start } }],
        group: { status: { not: 'FINISHED' } },
        student: { isActive: true, studentProfile: { status: { not: 'LEFT' } } },
      },
      include: { group: { select: { name: true, monthlyPrice: true, slots: { select: { weekday: true, moves: movesSelect } } } } },
    }),
    tx.charge.findMany({
      where: { ...only, month, kind: { in: ['MONTHLY', 'EXCUSED', 'FROZEN'] } },
      select: { studentId: true, groupId: true, kind: true, amount: true, discountPercent: true, voidedAt: true, createdAt: true },
    }),
    tx.excusedAbsence.findMany({ where: { ...only, voidedAt: null, date: { gte: first, lt: next } }, select: { studentId: true, groupId: true, date: true, creditChargeId: true } }),
    tx.freeze.findMany({ where: { ...group, fromDate: { lt: next }, OR: [{ toDate: null }, { toDate: { gt: first } }] }, select: { groupId: true, studentId: true, fromDate: true, toDate: true } }),
    tx.studentLeave.findMany({ where: { ...only, createdAt: { gte: start } }, select: { studentId: true, groupId: true, createdAt: true } }),
  ]);
  const keyOf = (x: { studentId: string | null; groupId: string | null }) => `${x.studentId}:${x.groupId}`;
  const chargesOf = groupBy(charges, keyOf);
  const excusedOf = groupBy(excused, keyOf);
  const leavesOf = groupBy(leaves, keyOf);
  const freezesOf = groupBy(freezes, (f) => f.groupId);

  const data: Prisma.ChargeCreateManyInput[] = [];
  let created = 0;
  for (const m of members) {
    const own = chargesOf.get(keyOf(m)) ?? [];
    const absences = excusedOf.get(keyOf(m)) ?? [];
    const spans = (freezesOf.get(m.groupId) ?? []).filter((f) => !f.studentId || f.studentId === m.studentId);
    const lessons = lessonDates(month, m.group.slots);
    const activated = dayOf(m.activatedAt!);
    const away = new Set(absences.map((a) => dayOf(a.date)));
    // jadvali yo'q guruhda muzlatish kalendar kunlari bo'yicha hisoblanadi
    const days = (lessons.length ? lessons : monthDays(month)).filter((d) => d >= activated && !away.has(d));
    const row = { studentId: m.studentId, groupId: m.groupId, groupName: m.group.name, month, createdById: actorId };

    let monthly = own.find((c) => c.kind === 'MONTHLY' && !c.voidedAt);
    if (!own.some((c) => c.kind === 'MONTHLY') && !(days.length && days.every((d) => isFrozen(spans, d)))) {
      const c = monthlyCharge({
        price: m.group.monthlyPrice,
        discountPercent: m.discountPercent,
        lessons,
        joinedDate: activated,
        // ayirmasi allaqachon yozilganlari (oy hisoblangach belgilangan) ikkinchi marta ayirilmaydi
        excusedDates: absences.filter((a) => !a.creditChargeId).map((a) => dayOf(a.date)),
      });
      if (c.amount > 0) {
        monthly = { ...row, kind: 'MONTHLY', amount: c.amount, discountPercent: m.discountPercent, voidedAt: null, createdAt: new Date() };
        data.push({ ...row, kind: 'MONTHLY', amount: c.amount, discountPercent: m.discountPercent, note: c.total && c.billable < c.total ? uz.finance.lessonsNote(c.billable, c.total) : null });
        created++;
      }
    }
    // hisoblangach guruhdan chiqqan (balki qaytgan): o'sha oyning hisobi chiqqan paytidagidek qoladi
    // shortcut: shu oyda qaytib, yana muzlatilsa ayirma o'zi yozilmaydi — admin «Oylikni tahrirlash»dan to'g'rilaydi
    if (monthly && (leavesOf.get(keyOf(m)) ?? []).some((l) => l.createdAt > monthly!.createdAt)) continue;
    const sum = (kind: string) => own.filter((c) => c.kind === kind && !c.voidedAt).reduce((s, c) => s + c.amount, 0);
    const amount = -(monthly ? freezeCredit(monthly.amount + sum('EXCUSED'), days, spans) : 0) - sum('FROZEN');
    if (amount) data.push({ ...row, kind: 'FROZEN', amount, discountPercent: (monthly ?? m).discountPercent, note: amount < 0 ? uz.freeze.creditNote : uz.freeze.returnNote });
  }
  if (data.length) await tx.charge.createMany({ data });
  return { created, skipped: members.length - created };
}

/** Faollashtirish yoki muzlatish `date` dan o'zgardi: allaqachon hisoblangan oylar shunga moslanadi (hali hisoblanmaganiga tegilmaydi). */
export async function rebill(tx: Prisma.TransactionClient, date: string, actorId: string, scope: ChargeScope) {
  const months = await tx.charge.findMany({ where: { kind: 'MONTHLY', month: { gte: date.slice(0, 7) } }, distinct: ['month'], select: { month: true }, orderBy: { month: 'asc' } });
  for (const { month } of months) await generateCharges(tx, month, actorId, scope);
}
