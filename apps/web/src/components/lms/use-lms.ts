'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { uz } from '@edex/shared';
import { api } from '@/lib/api';
import { confirmDialog, toast } from '@/components/feedback';

/** /groups/:gid/* so'rovlari uchun umumiy kalit va yangilash. */
/** `poll` — true qaytarsa har 4 soniyada, son qaytarsa shuncha ms dan keyin qayta so'raladi (masalan AI tekshiruvi tugashini kutish) */
export function useLms<T>(groupId: string, path: string, enabled = true, poll?: (data: T | undefined) => boolean | number) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['lms', groupId, path],
    queryFn: () => api.get<T>(`/groups/${groupId}${path}`),
    enabled,
    refetchInterval: poll
      ? (q) => {
          const p = poll(q.state.data);
          return p === true ? 4000 : p;
        }
      : undefined,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['lms', groupId] });
  return { ...query, refresh };
}

/** Tasdiq so'rab o'chiradi, xatoni ko'rsatadi, keyin yangilaydi. */
export async function confirmDelete(endpoint: string, refresh: () => void, question: string = uz.common.confirmDelete) {
  if (!(await confirmDialog({ title: uz.common.deleteTitle, message: question, tone: 'danger', confirmLabel: uz.common.delete }))) return;
  try {
    await api.delete(endpoint);
    toast.success(uz.common.deleted);
    refresh();
  } catch (e) {
    toast.error(e);
  }
}
