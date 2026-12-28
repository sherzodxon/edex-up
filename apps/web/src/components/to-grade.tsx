'use client';

import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Inbox } from 'lucide-react';
import Link from 'next/link';
import { uz, type ToGradeRow } from '@edex/shared';
import { api } from '@/lib/api';
import { textAttrs } from '@/lib/bidi';
import { Badge, Card } from './ui';

/** Ustoz bosh sahifasi: baholanmagan topshiriqlar. Bosilsa — o'sha vazifaning topshiriqlari ochiladi. */
export function ToGrade() {
  const rows = useQuery({ queryKey: ['/teacher/to-grade'], queryFn: () => api.get<ToGradeRow[]>('/teacher/to-grade') }).data ?? [];
  if (!rows.length) return null;
  return (
    <Card className="mb-6">
      <div className="mb-2 flex items-center gap-2">
        <Inbox className="size-5 text-brand-600" aria-hidden />
        <h2 className="font-semibold">{uz.toGrade.title}</h2>
        <Badge tone="brand">{rows.reduce((n, r) => n + r.count, 0)}</Badge>
      </div>
      <ul className="divide-y divide-sand-100">
        {rows.map((r) => (
          <li key={r.id}>
            <Link href={`/teacher/groups/${r.groupId}?tab=assignments&open=${r.id}`} className="flex min-h-11 items-center gap-3 py-2 text-sm hover:text-brand-700">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium" {...textAttrs(r.title)}>
                  {r.title}
                </span>
                <span className="text-xs text-ink-muted">{r.groupName}</span>
              </span>
              <Badge tone="amber">{uz.toGrade.count(r.count)}</Badge>
              <ChevronRight className="size-4 shrink-0 text-ink-muted" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
