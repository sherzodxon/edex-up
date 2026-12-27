/**
 * Ochilishini kutayotgan sahifa (imtihon, yo'nalish testi) qachon qayta so'rasin: vaqti kelganda darrov, ungacha ko'pi bilan daqiqada bir.
 * Server vaqti bilan hisoblanadi — qurilma soati noto'g'ri bo'lishi mumkin. Kutadigan vaqt yo'q bo'lsa — false.
 */
export function pollUntil(opensAt: string | null | undefined, serverNow: string): number | false {
  if (!opensAt) return false;
  const left = new Date(opensAt).getTime() - new Date(serverNow).getTime();
  return Math.min(Math.max(left + 500, 3_000), 60_000);
}
