/** Jadval to'qnashuvi — sof funksiyalar (testlanadi). */
export type SlotLike = {
  id?: string;
  groupId: string;
  groupName: string;
  weekday: number;
  startTime: string; // "HH:mm"
  endTime: string;
  /** Amaldagi xona: slot xonasi yoki guruh xonasi */
  roomId: string | null;
  teacherId: string | null;
};

export type Conflict = { kind: 'room' | 'teacher'; slot: SlotLike };

/** "HH:mm" nol bilan to'ldirilgan, shuning uchun satr taqqoslash to'g'ri ishlaydi. Chegaraga tegish to'qnashuv emas. */
export function overlaps(a: SlotLike, b: SlotLike) {
  return a.weekday === b.weekday && a.startTime < b.endTime && b.startTime < a.endTime;
}

export function findConflicts(candidate: SlotLike, existing: SlotLike[]): Conflict[] {
  return existing.flatMap((e): Conflict[] => {
    if (e.id && e.id === candidate.id) return [];
    if (!overlaps(candidate, e)) return [];
    if (candidate.roomId && e.roomId === candidate.roomId) return [{ kind: 'room', slot: e }];
    if (candidate.teacherId && e.teacherId === candidate.teacherId) return [{ kind: 'teacher', slot: e }];
    return [];
  });
}
