/** Sahifa raqamlari: 1 … 4 [5] 6 … 20. null — «…» (bitta raqam tushib qolsa o'rniga o'sha raqamning o'zi yoziladi). */
export function pageNumbers(page: number, pages: number): (number | null)[] {
  const keep = [...new Set([1, page - 1, page, page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  return keep.flatMap((n, i) => {
    const gap = i ? n - keep[i - 1] : 1;
    return gap === 1 ? [n] : gap === 2 ? [n - 1, n] : [null, n];
  });
}

/** Sahifalar orasida yangi yozuv qo'shilsa bittasi ikki marta kelishi mumkin — birinchisi qoladi. */
export const uniqById = <T extends { id: string }>(rows: T[]): T[] => [...new Map(rows.map((r) => [r.id, r])).values()];

/** Chat xabarlari bir so'rovda (API ham shuncha beradi) */
export const CHAT_PAGE = 50;

/**
 * Oxirgi xabarlar yangilanganda yuqoriga aylantirib yuklangan eskilari saqlanadi. `latest` oralig'idagi eski nusxalar tashlanadi (o'chirilgan e'lon ham).
 * Orada CHAT_PAGE dan ko'p yangi xabar kelgan bo'lsa (tutashmaydi) — faqat `latest`: oradagilari yuqoriga aylantirganda yuklanadi.
 */
export function mergeMessages<T extends { id: string; createdAt: string }>(old: T[], latest: T[]): T[] {
  if (latest.length < CHAT_PAGE) return latest;
  const ids = new Set(latest.map((m) => m.id));
  return old.some((m) => ids.has(m.id)) ? [...old.filter((m) => m.createdAt < latest[0].createdAt), ...latest] : latest;
}
