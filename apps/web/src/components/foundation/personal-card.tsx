'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Compass } from 'lucide-react';
import Link from 'next/link';
import { formatDateTimeTashkent, showPersonalFoundation, uz, type FoundationStudentView } from '@edex/shared';
import { api } from '@/lib/api';
import { VerdictBadge } from './group-tab';

const t = uz.foundation;
const BASE = '/student/foundation';

/** O'quvchi bosh sahifasi: guruhsiz ochilgan Foundation imtihoni (bo'lsa) */
export function PersonalFoundation({ hasGroups }: { hasGroups: boolean }) {
  const v = useQuery({ queryKey: [BASE], queryFn: () => api.get<FoundationStudentView>(BASE) }).data;
  if (!v?.exam || !showPersonalFoundation(v, hasGroups)) return null;
  const r = v.current ? null : v.result;
  const can = v.canStart;
  return (
    <Link href={BASE} className="group mb-6 flex items-center gap-4 rounded-(--radius-card) bg-brand-50 p-4 ring-1 ring-brand-500/30 transition-shadow hover:ring-brand-500">
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-600 text-white">
        <Compass className="size-6" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2 font-semibold">
          {t.title}
          {r && <VerdictBadge r={r} />}
        </span>
        <span className="block text-sm text-ink-muted">
          {v.current ? t.inProgress : r ? `${t.yourResult}: ${r.total ?? 0}%` : can && !can.ok && can.reason === 'notOpen' ? t.opensAt(formatDateTimeTashkent(v.exam.startsAt)) : can && !can.ok ? t.errClosed : t.openUntil(formatDateTimeTashkent(v.exam.endsAt))}
        </span>
      </span>
      <ArrowRight className="size-5 shrink-0 text-brand-700 transition-transform group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}
