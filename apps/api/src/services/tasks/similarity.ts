/**
 * Ko'chirmachilik: topshiriq izi (MinHash, 64 ta xesh) — kod/matndan izohlar va bo'sh joylar olib tashlanib, 5 so'zli bo'laklar.
 * Ikki iz o'xshashligi ≈ Jaccard (umumiy bo'laklar ulushi). Faqat izlar saqlanadi — solishtirish tez, fayllar qayta o'qilmaydi.
 */
const K = 5;
const N = 64;
const MIN_TOKENS = 20;

/** Izoh, satr ichidagi bo'sh joy va katta-kichik harf farqini olib tashlaydi */
export function normalize(text: string) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/(^|[^:"'])\/\/[^\n]*/g, '$1')
    .replace(/^\s*#[^\n]*$/gm, ' ')
    .toLowerCase();
}

const tokens = (text: string) => normalize(text).match(/[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu) ?? [];

/** FNV-1a (32 bit), urug' bilan */
function fnv(s: string, seed: number) {
  let h = (0x811c9dc5 ^ seed) >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/** Izi: N ta minimal xesh (Postgres int4 uchun ishorali). Juda qisqa matnda null — solishtirish ma'nosiz. */
export function fingerprint(texts: string[]): number[] | null {
  const t = texts.flatMap(tokens);
  if (t.length < MIN_TOKENS) return null;
  const mins = new Array<number>(N).fill(0xffffffff);
  for (let i = 0; i + K <= t.length; i++) {
    const sh = t.slice(i, i + K).join(' ');
    for (let j = 0; j < N; j++) {
      const h = fnv(sh, j * 0x9e3779b1);
      if (h < mins[j]) mins[j] = h;
    }
  }
  return mins.map((x) => x | 0);
}

/** 0..1 — mos kelgan xeshlar ulushi */
export const similarity = (a: number[], b: number[]) => (a.length === N && b.length === N ? a.filter((x, i) => x === b[i]).length / N : 0);
