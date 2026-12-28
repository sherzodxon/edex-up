'use client';

import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ClipboardList, Lock } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { formatDateOnly, uz, type TeacherPending } from '@edex/shared';
import { Badge, Card, cx } from './ui';
import { api } from '@/lib/api';

const t = uz.discipline;

/** Ustoz bosh sahifasi: oxirgi 7 kunda belgilanmagan darslar. Hammasi bajarilgan bo'lsa ko'rinmaydi. */
export function PendingLessons({ hrefBase }: { hrefBase: string }) {
  const q = useQuery({ queryKey: ['/teacher/pending'], queryFn: () => api.get<TeacherPending>('/teacher/pending') });
  const [showLocked, setShowLocked] = useState(false);
  const all = q.data?.items ?? [];
  // berilmagan vazifani keyingi darsgacha berish mumkin — davomat muddati o'tgan bo'lsa ham
  const canFix = (i: (typeof all)[number]) => i.editable || i.missing.includes('HOMEWORK_GIVEN');
  const items = all.filter(canFix);
  const locked = all.filter((i) => !canFix(i));
  if (!all.length) return null;
  return (
    <Card className={cx('mb-6', items.length > 0 && 'ring-amber-300')}>
      <div className="mb-2 flex items-center gap-2">
        <ClipboardList className={cx('size-5', items.length ? 'text-amber-600' : 'text-ink-muted')} aria-hidden />
        <h2 className="font-semibold">{t.cardTitle}</h2>
        {items.length > 0 && <Badge tone="amber">{items.length}</Badge>}
      </div>
      {locked.length > 0 && (
        <button type="button" aria-expanded={showLocked} onClick={() => setShowLocked(!showLocked)} className="flex min-h-9 w-full items-center gap-1.5 text-left text-xs text-ink-muted hover:text-ink">
          <Lock className="size-3.5 shrink-0" aria-hidden />
          {t.lockedCount(locked.length)}
          <ChevronDown className={cx('size-3.5 shrink-0 transition-transform', showLocked && 'rotate-180')} aria-hidden />
        </button>
      )}
      <ul className="divide-y divide-sand-100">
        {[...items, ...(showLocked ? locked : [])].map((i) => (
          <li key={`${i.groupId}|${i.date}`}>
            <Link href={`${hrefBase}/${i.groupId}?tab=journal&date=${i.date}`} className="flex flex-wrap items-center gap-2 py-2 text-sm hover:text-brand-700">
              <span className="font-mono text-ink-soft">
                {formatDateOnly(i.date)} {i.startTime}
              </span>
              <span className="font-medium">{i.groupName}</span>
              {i.missing.map((m) => (
                <Badge key={m} tone={i.editable || m === 'HOMEWORK_GIVEN' ? 'amber' : 'slate'}>
                  {t.kind[m]}
                </Badge>
              ))}
              {!i.editable && (
                <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
                  <Lock className="size-3" aria-hidden />
                  {t.locked}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
