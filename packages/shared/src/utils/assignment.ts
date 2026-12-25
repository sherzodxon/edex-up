/** Topshirish yopiqmi: ustoz kechikkanni qabul qilmasa — muddatdan keyin; muddatsiz vazifada — darhol. */
export const submissionsClosed = (a: { acceptLate: boolean; dueAt: Date | string | null }, now = new Date()) =>
  !a.acceptLate && (!a.dueAt || now > new Date(a.dueAt));
