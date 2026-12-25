/**
 * Qoidabuzarlik (3 marta chiqish) bilan yopilgan testni qayta ochish — oylik imtihon va Foundation uchun bitta qoida:
 * 1-qayta ochish (2-urinish) — ustoz yoki admin, 2-qayta ochish (3-urinish) — faqat admin, undan ko'p yo'q.
 */
export const MAX_REOPENS = 2;

/** `used` — shu testda oldin necha marta qayta ochilgan */
export function reopenError(used: number, role: string): 'limit' | 'adminOnly' | null {
  if (used >= MAX_REOPENS) return 'limit';
  if (role === 'ADMIN') return null;
  return role === 'TEACHER' && used === 0 ? null : 'adminOnly';
}
