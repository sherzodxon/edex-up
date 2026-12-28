import { applyDiscount, teacherShare, dayOf, weekdayOf, type SlotLite } from '@edex/shared';

/** Sof moliya qoidalari (testlanadi). */

/** Shu kuni muzlatilganmi. Davr: boshlangan kundan qayta boshlangan kungacha (u kun kirmaydi). */
export const isFrozen = (spans: { fromDate: Date; toDate: Date | null }[], date: string) => spans.some((s) => dayOf(s.fromDate) <= date && (!s.toDate || date < dayOf(s.toDate)));

/** Muzlatilgan darslar uchun ayirma (musbat son): shu oy uchun yozilgan summaning muzlatilgan darslarga to'g'ri keladigan qismi. */
export const freezeCredit = (amount: number, lessons: string[], spans: Parameters<typeof isFrozen>[0]) =>
  lessons.length ? Math.round((Math.max(0, amount) * lessons.filter((d) => isFrozen(spans, d)).length) / lessons.length) : 0;

/** Ustoz oyligi: har bir to'lovdan to'lov paytidagi foiz bo'yicha ulush (har biri pastga yaxlitlanadi). */
export function accrueSalary(payments: { amount: number; teacherPercent: number }[]) {
  return payments.reduce(
    (acc, p) => ({ fromPayments: acc.fromPayments + p.amount, accrued: acc.accrued + teacherShare(p.amount, p.teacherPercent) }),
    { fromPayments: 0, accrued: 0 },
  );
}

/** Chegirma tufayli olinmagan summa: hisoblangan (chegirmali) summadan tiklanadi. 100% da hisob yozilmaydi — u bu yerdan chiqmaydi. */
export const discountLoss = (amount: number, percent: number) => (percent >= 100 ? 0 : Math.round((amount * percent) / (100 - percent)));

/** Balans = to'langan − hisoblangan. Manfiy — qarz. */
export function mergeBalances(
  charged: Map<string, number>,
  paid: Map<string, number>,
): { studentId: string; charged: number; paid: number; balance: number }[] {
  const ids = new Set([...charged.keys(), ...paid.keys()]);
  return [...ids].map((studentId) => {
    const c = charged.get(studentId) ?? 0;
    const p = paid.get(studentId) ?? 0;
    return { studentId, charged: c, paid: p, balance: p - c };
  });
}

export function monthDays(month: string): string[] {
  const [y, m] = month.split('-').map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
}

/**
 * Oylik to'lov uchun dars kunlari (Tashkent sanalari). Bir kunda 2 ta slot bo'lsa, sana 2 marta keladi.
 * Dars shu oy ichida ko'chirilsa — yangi sanasi, boshqa oyga ko'chirilsa — asl sanasi: oydagi darslar soni (dars narxi) hech qachon o'zgarmaydi.
 */
export function lessonDates(month: string, slots: SlotLite[]): string[] {
  return monthDays(month)
    .flatMap((date) => {
      const wd = weekdayOf(date);
      return slots
        .filter((s) => s.weekday === wd)
        .map((s) => {
          const to = s.moves?.find((m) => dayOf(m.fromDate) === date)?.toDate;
          return to && dayOf(to).startsWith(month) ? dayOf(to) : date;
        });
    })
    .sort();
}

/**
 * Oylik summa darslar bo'yicha:
 * - yangi o'quvchi (shu oyda faollashtirilgan) — faqat faollashtirilgan kundan keyingi darslar;
 * - sababli (admin belgilagan) kunlardagi darslar olinmaydi;
 * - sababsiz qoldirilgan darslar — to'liq to'lanadi.
 * Jadval bo'lmasa (dars kunlari 0) — to'liq oy narxi.
 */
export function monthlyCharge(p: {
  price: number;
  discountPercent: number;
  lessons: string[];
  joinedDate: string | null;
  excusedDates: string[];
}) {
  const full = applyDiscount(p.price, p.discountPercent);
  const total = p.lessons.length;
  if (!total) return { amount: full, billable: 0, total: 0 };
  const excused = new Set(p.excusedDates);
  const billable = p.lessons.filter((d) => (!p.joinedDate || d >= p.joinedDate) && !excused.has(d)).length;
  return { amount: Math.round((full * billable) / total), billable, total };
}

/** Sababli kun uchun ayirma (musbat son; Charge'ga manfiy yoziladi). */
export function excusedCredit(price: number, discountPercent: number, lessons: string[], date: string) {
  const onDate = lessons.filter((d) => d === date).length;
  return lessons.length ? Math.round((applyDiscount(price, discountPercent) * onDate) / lessons.length) : 0;
}
