'use client';

import { useQuery } from '@tanstack/react-query';
import { ClipboardList, Lock } from 'lucide-react';
import Link from 'next/link';
import { formatDateOnly, uz, type TeacherPending } from '@edex/shared';
import { Badge, Card } from './ui';
import { api } from '@/lib/api';

const t = uz.discipline;

/** Ustoz bosh sahifasi: oxirgi 7 kunda belgilanmagan darslar. Hammasi bajarilgan bo'lsa ko'rinmaydi. */
export function PendingLessons({ hrefBase }: { hrefBase: string }) {
  const q = useQuery({ queryKey: ['/teacher/pending'], queryFn: () => api.get<TeacherPending>('/teacher/pending') });
  const items = q.data?.items ?? [];
  if (!items.length) return null;
  return (
    <Card className="mb-6 ring-amber-300">
      <div className="mb-1 flex items-center gap-2">
        <ClipboardList className="size-5 text-amber-600" aria-hidden />
        <h2 className="font-semibold">{t.cardTitle}</h2>
        <Badge tone="amber">{items.length}</Badge>
      </div>
      <p className="mb-3 text-xs text-ink-muted">{t.cardHint(q.data!.editWindowDays)}</p>
      <ul className="divide-y divide-sand-100">
        {items.map((i) => (
          <li key={`${i.groupId}|${i.date}`}>
            <Link href={`${hrefBase}/${i.groupId}`} className="flex flex-wrap items-center gap-2 py-2 text-sm hover:text-brand-700">
              <span className="font-mono text-ink-soft">
                {formatDateOnly(i.date)} {i.startTime}
              </span>
              <span className="font-medium">{i.groupName}</span>
              {i.missing.map((m) => (
                <Badge key={m} tone={i.editable ? 'amber' : 'slate'}>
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
