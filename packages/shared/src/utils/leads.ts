/** `id` ni ro'yxatda `beforeId` oldiga qo'yadi (null yoki topilmasa — oxiriga). Doskada va serverda bir xil. */
export function placeBefore(ids: readonly string[], id: string, beforeId: string | null): string[] {
  if (id === beforeId) return [...ids];
  const rest = ids.filter((x) => x !== id);
  const at = beforeId === null ? -1 : rest.indexOf(beforeId);
  return at < 0 ? [...rest, id] : [...rest.slice(0, at), id, ...rest.slice(at)];
}
