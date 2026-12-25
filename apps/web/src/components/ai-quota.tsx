'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { formatDateTimeTashkent, uz, type AiQuota } from '@edex/shared';
import { api } from '@/lib/api';
import { cx } from './ui';

const t = uz.aiLimit;

/** Haftalik AI qoldig'i. `watch` o'zgarsa qayta so'raladi (AI ishlatilgach). Cheklanmagan bo'lsa ko'rinmaydi. */
export function AiQuotaNote({ watch, note, className }: { watch?: unknown; note?: string; className?: string }) {
  const { data } = useQuery({ queryKey: ['/me/ai-quota', watch], queryFn: () => api.get<AiQuota>('/me/ai-quota'), placeholderData: keepPreviousData, refetchOnMount: 'always' });
  if (!data || data.limit === null) return null;
  const left = Math.max(0, data.limit - data.used);
  return (
    <span className={cx('inline-flex items-center gap-1.5 text-xs', left ? 'text-ink-muted' : 'text-amber-700', className)}>
      <Sparkles className="size-3.5 shrink-0" aria-hidden />
      {left ? t.left(left, data.limit) : `${t.none(formatDateTimeTashkent(data.resetsAt))}${note ? `. ${note}` : ''}`}
    </span>
  );
}
