'use client';

import { ChevronRight, Users } from 'lucide-react';
import { useState } from 'react';
import { currentMonth, uz, type GroupScoreRow, type Person } from '@edex/shared';
import { fullName } from '@/lib/options';
import { Card, cx, EmptyState, ErrorText, Input, Modal, PersonAvatar, Skeleton } from '../ui';
import { MyScores, scoreTone } from './my-scores';
import { useLms } from './use-lms';

const t = uz.groupScores;

function Pill({ label, value, share }: { label: string; value: string; share: number | null }) {
  return (
    <span className="w-16 text-center">
      <span className="block text-[11px] text-ink-muted sm:hidden">{label}</span>
      <span className={cx('inline-block rounded-lg px-2 py-0.5 font-mono text-sm font-semibold', share === null ? 'text-ink-muted' : scoreTone(share))}>{value}</span>
    </span>
  );
}

/** Ustoz: guruhning oylik baholari. O'quvchi bosilsa — kunma-kun baho va uy vazifalari. */
export function GroupScores({ groupId }: { groupId: string }) {
  const [month, setMonth] = useState(currentMonth());
  const [open, setOpen] = useState<Person | null>(null);
  const q = useLms<GroupScoreRow[]>(groupId, `/scores?month=${month}`, !!month);
  return (
    <Card>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="font-semibold">{t.title}</h3>
        <Input type="month" aria-label={uz.finance.month} className="w-44" value={month} onChange={(e) => setMonth(e.target.value)} />
      </div>
      <ErrorText>{q.error?.message}</ErrorText>
      {q.isLoading && <Skeleton kind="rows" />}
      {q.data?.length === 0 && <EmptyState bare small icon={Users} text={t.noStudents} />}
      {!!q.data?.length && (
        <div className="flex items-center gap-3 border-b border-sand-100 pb-2 text-xs text-ink-muted max-sm:hidden">
          <span className="flex-1">{uz.exam.student}</span>
          <span className="w-16 text-center">{uz.grades.tab}</span>
          <span className="w-16 text-center">{t.homework}</span>
          <span className="w-4" />
        </div>
      )}
      <ul className="divide-y divide-sand-100">
        {q.data?.map((r) => (
          <li key={r.student.id}>
            <button type="button" onClick={() => setOpen(r.student)} className="flex min-h-14 w-full items-center gap-3 py-2 text-left hover:text-brand-700">
              <span className="max-sm:hidden">
                <PersonAvatar name={fullName(r.student)} size={36} />
              </span>
              <span className="min-w-0 flex-1 truncate font-medium">{fullName(r.student)}</span>
              <Pill label={uz.grades.tab} value={r.grade === null ? '—' : r.grade.toFixed(1)} share={r.grade === null ? null : r.grade / 5} />
              <Pill label={t.homework} value={r.homework === null ? '—' : `${Math.round(r.homework)}%`} share={r.homework === null ? null : r.homework / 100} />
              <ChevronRight className="size-4 shrink-0 text-ink-muted" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      {open && (
        <Modal title={fullName(open)} onClose={() => setOpen(null)} wide>
          <MyScores groupId={groupId} studentId={open.id} initialMonth={month} />
        </Modal>
      )}
    </Card>
  );
}
