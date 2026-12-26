/** Kalit bo'yicha guruhlash (Map.groupBy'ning o'zi — u faqat Node 21+ da bor) */
export function groupBy<T, K>(rows: T[], key: (row: T) => K) {
  const out = new Map<K, T[]>();
  for (const r of rows) {
    const k = key(r);
    const list = out.get(k);
    if (list) list.push(r);
    else out.set(k, [r]);
  }
  return out;
}
