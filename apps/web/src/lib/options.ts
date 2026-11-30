'use client';

import { useQuery } from '@tanstack/react-query';
import { uz, type Paginated } from '@edex/shared';
import { api } from './api';

/** Select'lar uchun to'liq ro'yxat. shortcut: 500 tagacha; ko'paysa qidiruvli tanlagichga o'tish. */
export function useAll<T>(endpoint: string, params = '') {
  return useQuery({
    queryKey: [endpoint, 'all', params],
    queryFn: () => api.get<Paginated<T>>(`${endpoint}?pageSize=500${params}`),
    select: (d) => d.items,
  });
}

export const enumOptions = <K extends string>(values: readonly K[], labels: Record<K, string>) =>
  values.map((v) => ({ value: v, label: labels[v] }));

export const fullName = (p: { firstName: string; lastName: string } | null) =>
  p ? `${p.firstName} ${p.lastName}` : uz.common.none;
