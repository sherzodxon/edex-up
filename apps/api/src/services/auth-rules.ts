/** Auth qoidalari — sof funksiyalar (testlanadi). */
export const STUDENT_SESSION_LIMIT = 2;

/**
 * Login urinishlari cheklovi: login va IP bo'yicha ALOHIDA (biri ikkinchisini chetlab o'tmaydi).
 * Akkaunt bloklanmaydi — begona odam ustoz/admin akkauntini xato parol bilan qulflab qo'ya olmaydi.
 */
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const MAX_FAILS_PER_LOGIN = 10;
export const MAX_FAILS_PER_IP = 50;

/** Oynadagi xatolar soni. shortcut: xotirada (bitta API nusxasi); bir nechta nusxa bo'lsa Redis/DB'ga ko'chirish. */
export class FailCounter {
  private hits = new Map<string, number[]>();
  constructor(
    private limit: number,
    private windowMs = LOGIN_WINDOW_MS,
  ) {}

  private recent(key: string, now: number) {
    const xs = (this.hits.get(key) ?? []).filter((t) => t > now - this.windowMs);
    if (xs.length) this.hits.set(key, xs);
    else this.hits.delete(key);
    return xs;
  }

  /** Bloklangan bo'lsa — qolgan daqiqalar (≥1), aks holda 0 */
  blockedMinutes(key: string, now = Date.now()) {
    const xs = this.recent(key, now);
    if (xs.length < this.limit) return 0;
    return Math.max(1, Math.ceil((xs[xs.length - this.limit]! + this.windowMs - now) / 60_000));
  }

  fail(key: string, now = Date.now()) {
    this.hits.set(key, [...this.recent(key, now), now]);
    if (this.hits.size > 10_000) for (const k of [...this.hits.keys()]) this.recent(k, now); // eskilarni tozalash
  }

  clear(key: string) {
    this.hits.delete(key);
  }
}

/** Yangi sessiya qo'shilgach limitdan oshmasligi uchun bekor qilinadigan eng eski sessiyalar. */
export function sessionsToRevoke(active: { id: string; createdAt: Date }[], limit: number): string[] {
  const excess = active.length - (limit - 1);
  if (excess <= 0) return [];
  return [...active]
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .slice(0, excess)
    .map((s) => s.id);
}

/** Login maydoni telefon raqamga o'xshaydimi (aks holda username). */
export function looksLikePhone(login: string) {
  return /^[\d\s()+-]+$/.test(login.trim()) && login.replace(/\D/g, '').length >= 9;
}
