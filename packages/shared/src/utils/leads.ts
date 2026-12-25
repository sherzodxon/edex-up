/** `id` ni ro'yxatda `beforeId` oldiga qo'yadi (null yoki topilmasa — oxiriga). Doskada va serverda bir xil. */
export function placeBefore(ids: readonly string[], id: string, beforeId: string | null): string[] {
  if (id === beforeId) return [...ids];
  const rest = ids.filter((x) => x !== id);
  const at = beforeId === null ? -1 : rest.indexOf(beforeId);
  return at < 0 ? [...rest, id] : [...rest.slice(0, at), id, ...rest.slice(at)];
}

export type FunnelLead = { status: 'OPEN' | 'WON' | 'LOST'; stageId: string | null; /** tarixda bo'lgan ustunlari */ visited: readonly (string | null)[] };

/**
 * Voronka: har bosqichgacha yetgan lidlar soni. Lid eng uzoq borgan bosqichi va undan oldingilarning hammasida sanaladi
 * (bosqich o'tkazib yuborilsa ham), o'quvchi bo'lgani — hammasida. Shu sababli sonlar faqat kamayadi, foiz 100% dan oshmaydi.
 * `lost` — eng uzoq borgan bosqichi shu bo'lib yo'qotilganlar.
 */
export function leadFunnel(stageIds: readonly string[], leads: readonly FunnelLead[]) {
  const out = stageIds.map((id) => ({ id, reached: 0, lost: 0 }));
  for (const l of leads) {
    // o'chirilgan ustun ro'yxatda yo'q (-1) — birinchi bosqich hisoblanadi
    const far = Math.max(0, ...[l.stageId, ...l.visited].map((id) => stageIds.indexOf(id ?? '')));
    const last = l.status === 'WON' ? stageIds.length - 1 : far;
    for (let i = 0; i <= last; i++) out[i].reached++;
    if (l.status === 'LOST' && out[far]) out[far].lost++;
  }
  return out;
}
