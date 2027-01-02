'use client';

import { useMutation } from '@tanstack/react-query';
import { BadgePercent, FileSpreadsheet, History, LogOut, Play, Snowflake, Users } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { formatDateOnly, formatDateTashkent, formatPhone, freezeSchema, todayTashkent, uz, type FreezeRow, type GroupDetail, type GroupMember } from '@edex/shared';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';
import { toast } from '../feedback';
import { LeaveModal } from '../retention/leave-modal';
import { Badge, Button, Card, EmptyState, Field, Input, Modal, Textarea } from '../ui';
import { GroupImportModal } from './import-modal';
import { TermsModal } from './terms-modal';

const t = uz.freeze;
export const groupStatusTone = { ACTIVE: 'green', FROZEN: 'amber', FINISHED: 'slate' } as const;
export const memberStatusTone = { PENDING: 'slate', ACTIVE: 'green', FROZEN: 'amber' } as const;

/** Muzlatish: sana va majburiy sabab (guruh yoki o'quvchi) */
export function FreezeModal({ title, hint, url, extra, onClose, onDone }: { title: string; hint: string; url: string; extra?: object; onClose: () => void; onDone: () => void }) {
  const [date, setDate] = useState(todayTashkent());
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<{ date?: string[]; reason?: string[] }>({});
  const save = useMutation({
    mutationFn: (d: object) => api.post(url, d),
    onSuccess: () => {
      toast.success(t.frozen);
      onClose();
      onDone();
    },
    onError: toast.error,
  });
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const p = freezeSchema.safeParse({ date, reason });
    setErrors(p.success ? {} : p.error.flatten().fieldErrors);
    if (p.success) save.mutate({ ...p.data, ...extra });
  }
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-ink-muted">{hint}</p>
        <Field label={t.freezeDate} error={errors.date?.[0]}>
          <Input type="date" value={date} max={todayTashkent()} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label={t.reason} error={errors.reason?.[0]}>
          <Textarea value={reason} maxLength={500} placeholder={t.reasonPlaceholder} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>{uz.common.cancel}</Button>
          <Button type="submit" disabled={save.isPending}>{t.freeze}</Button>
        </div>
      </form>
    </Modal>
  );
}

/** Faollashtirish sanasi. `resume` — muzlatilgandan keyin davom etish */
export function ActivateModal({ title, resume, url, extra, onClose, onDone }: { title: string; resume?: boolean; url: string; extra?: object; onClose: () => void; onDone: () => void }) {
  const [date, setDate] = useState(todayTashkent());
  const save = useMutation({
    mutationFn: () => api.post(url, { date, ...extra }),
    onSuccess: () => {
      toast.success(t.activated);
      onClose();
      onDone();
    },
    onError: toast.error,
  });
  return (
    <Modal title={title} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <p className="text-sm text-ink-muted">{resume ? t.resumeHint : t.activateHint}</p>
        <Field label={resume ? t.resumeDate : t.activateDate}>
          <Input type="date" value={date} max={resume ? todayTashkent() : undefined} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>{uz.common.cancel}</Button>
          <Button type="submit" disabled={!date || save.isPending}>{t.activate}</Button>
        </div>
      </form>
    </Modal>
  );
}

const spanOf = (f: FreezeRow) => (f.to ? `${formatDateOnly(f.from)} – ${formatDateOnly(f.to)}` : t.since(formatDateOnly(f.from)));

/** Muzlatish tarixi. `by` — qaysi guruh yoki kim ekanini yozish */
export function FreezeHistory({ items, label }: { items: FreezeRow[]; label: (f: FreezeRow) => string }) {
  return (
    <ul className="divide-y divide-sand-100 text-sm">
      {items.map((f) => (
        <li key={f.id} className="space-y-0.5 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{label(f)}</span>
            {!f.to && <Badge tone="amber">{uz.memberStatus.FROZEN}</Badge>}
            <span className="text-xs text-ink-muted">{[spanOf(f), f.by].filter(Boolean).join(' · ')}</span>
          </div>
          <p className="break-words whitespace-pre-line">{f.reason}</p>
        </li>
      ))}
    </ul>
  );
}

type Dialog = { kind: 'activate' | 'freeze' | 'terms' | 'leave'; member: GroupMember } | { kind: 'activateAll' | 'history' | 'import' };

/** Guruh o'quvchilari: holati, faollashtirish, muzlatish, imtiyoz va chiqarish */
export function GroupStudents({ group: g, canSetTerms, canImport, onChanged }: { group: GroupDetail; canSetTerms: boolean; /** ishlab turgan guruhni kiritish (direktor) */ canImport: boolean; onChanged: () => void }) {
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const close = () => setDialog(null);
  const url = `/admin/groups/${g.id}/students`;
  const pending = g.students.filter((m) => m.status === 'PENDING');
  return (
    <Card className="lg:col-span-2">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">
          {uz.nav.students} ({g.students.length})
        </h2>
        <div className="flex gap-2">
          {canImport && g.status === 'ACTIVE' && (
            <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: 'import' })}>
              <FileSpreadsheet className="size-3.5" aria-hidden />
              {uz.groupImport.button}
            </Button>
          )}
          {g.freezes.length > 0 && (
            <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: 'history' })}>
              <History className="size-3.5" aria-hidden />
              {t.history}
            </Button>
          )}
        </div>
      </div>
      {pending.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-brand-50 p-3 text-sm">
          <span>{t.pendingNote(pending.length)}</span>
          {pending.length > 1 && (
            <Button size="sm" keepLabel onClick={() => setDialog({ kind: 'activateAll' })}>
              <Play className="size-3.5" aria-hidden />
              {t.activateAll(pending.length)}
            </Button>
          )}
        </div>
      )}
      {g.students.length === 0 && <EmptyState bare small icon={Users} text={uz.common.empty} />}
      <ul className="divide-y divide-sand-100">
        {g.students.map((m) => {
          const frozen = m.status === 'FROZEN' ? g.freezes.find((f) => f.student?.id === m.studentId && !f.to) : undefined;
          return (
            <li key={m.studentId} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Link href={`/admin/students/${m.studentId}`} className="font-medium hover:text-brand-700 hover:underline">
                    {fullName(m.student)}
                  </Link>
                  <Badge tone={memberStatusTone[m.status]}>{uz.memberStatus[m.status]}</Badge>
                  {m.discountPercent >= 100 ? <Badge tone="green">{uz.terms.badgeExempt}</Badge> : m.discountPercent > 0 && <Badge tone="brand">−{m.discountPercent}%</Badge>}
                  {m.teacherPercent !== null && <Badge tone="amber">{uz.terms.badgeShare(m.teacherPercent)}</Badge>}
                </div>
                <div className="text-xs text-ink-muted">
                  {formatPhone(m.student.phone)} · {uz.fields.joinedAt}: {formatDateTashkent(m.joinedAt)}
                </div>
                {frozen && (
                  <div className="text-xs break-words text-amber-700">
                    {spanOf(frozen)}: {frozen.reason}
                  </div>
                )}
              </div>
              <div className="flex gap-2 max-sm:w-full max-sm:justify-end">
                {m.status === 'ACTIVE' ? (
                  <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: 'freeze', member: m })}>
                    <Snowflake className="size-3.5" aria-hidden />
                    {t.freeze}
                  </Button>
                ) : (
                  <Button size="sm" keepLabel onClick={() => setDialog({ kind: 'activate', member: m })}>
                    <Play className="size-3.5" aria-hidden />
                    {t.activate}
                  </Button>
                )}
                {canSetTerms && (
                  <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: 'terms', member: m })}>
                    <BadgePercent className="size-3.5" aria-hidden />
                    {uz.terms.button}
                  </Button>
                )}
                <Button size="sm" variant="danger" onClick={() => setDialog({ kind: 'leave', member: m })}>
                  <LogOut className="size-3.5" aria-hidden />
                  {uz.admin.removeStudent}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>

      {dialog?.kind === 'activate' && (
        <ActivateModal
          title={t.activateTitle(fullName(dialog.member.student))}
          resume={dialog.member.status === 'FROZEN'}
          url={`${url}/activate`}
          extra={{ studentIds: [dialog.member.studentId] }}
          onClose={close}
          onDone={onChanged}
        />
      )}
      {dialog?.kind === 'activateAll' && (
        <ActivateModal title={t.activateAll(pending.length)} url={`${url}/activate`} extra={{ studentIds: pending.map((m) => m.studentId) }} onClose={close} onDone={onChanged} />
      )}
      {dialog?.kind === 'freeze' && (
        <FreezeModal title={t.freezeTitle(fullName(dialog.member.student))} hint={t.freezeMemberHint} url={`${url}/freeze`} extra={{ studentId: dialog.member.studentId }} onClose={close} onDone={onChanged} />
      )}
      {dialog?.kind === 'terms' && (
        <TermsModal
          groupId={g.id}
          member={dialog.member}
          onClose={close}
          onDone={() => {
            close();
            onChanged();
          }}
        />
      )}
      {dialog?.kind === 'leave' && (
        <LeaveModal
          student={{ ...dialog.member.student, id: dialog.member.studentId }}
          groupId={g.id}
          onClose={close}
          onDone={() => {
            close();
            onChanged();
          }}
        />
      )}
      {dialog?.kind === 'import' && <GroupImportModal group={g} onClose={close} onDone={onChanged} />}
      {dialog?.kind === 'history' && (
        <Modal title={t.history} onClose={close}>
          <FreezeHistory items={g.freezes} label={(f) => (f.student ? fullName(f.student) : t.wholeGroup)} />
        </Modal>
      )}
    </Card>
  );
}
