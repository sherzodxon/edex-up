'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { uz } from '@edex/shared';
import { api } from '@/lib/api';
import { confirmDialog, toast } from '@/components/feedback';

/** /groups/:gid/* so'rovlari uchun umumiy kalit va yangilash. */
export function useLms<T>(groupId: string, path: string, enabled = true) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['lms', groupId, path],
    queryFn: () => api.get<T>(`/groups/${groupId}${path}`),
    enabled,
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
