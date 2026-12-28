'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from './api';

/** Dam olish kunlari ("YYYY-MM-DD"), o'tgan haftadan boshlab: jadvalda shu kunlar dars ko'rsatilmaydi. */
export const useHolidays = () => useQuery({ queryKey: ['/me/holidays'], queryFn: () => api.get<string[]>('/me/holidays'), staleTime: 10 * 60_000 });
