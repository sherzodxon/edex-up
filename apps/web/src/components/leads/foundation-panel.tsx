'use client';

import { useMutation } from '@tanstack/react-query';
import { ClipboardList, Compass, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { addDays, formatDateTimeTashkent, isoToTashkentLocal, leadFoundationSchema, tashkentLocalToIso, todayTashkent, uz, type LeadDetail, type LeadRow } from '@edex/shared';
import { api } from '@/lib/api';
import { toast } from '../feedback';
import { ReopenButton } from '../exam/reopen-button';
import { VerdictBadge } from '../foundation/group-tab';
import { PasswordModal } from '../password-modal';
import { DateInput } from '../pickers';
import { Badge, Button, ErrorText, Field, Modal } from '../ui';
import { PersonFields, usePerson, type Converted } from './dialogs';
import { LEADS_KEY } from './fields';

const t = uz.leads.foundation;
const f = uz.foundation;
const TONE = { PASSED: 'green', CONDITIONAL: 'amber', FAILED: 'red' } as const;

/** Doskadagi belgi: guruhsiz imtihon natijasi yoki kutilayotgani */
export function FoundationBadge({ exam }: { exam: NonNullable<NonNullable<LeadRow['student']>['foundationExam']> }) {
  const last = exam.attempts.find((a) => a.finished);
  return <Badge tone={last?.verdict ? TONE[last.verdict] : 'slate'}>{t.waiting(last ? (last.total ?? 0) : null)}</Badge>;
}

/** Lid oynasida: kurs sharti, guruhsiz imtihon va natijasi */
export function FoundationPanel({ lead, onSaved, onRefresh, onToGroup }: { lead: LeadDetail; onSaved: (l: LeadDetail) => void; onRefresh: () => void; onToGroup: () => void }) {
  const [opening, setOpening] = useState(false);
  const [issued, setIssued] = useState<Converted | null>(null);
  const reopen = useMutation({
    mutationFn: () => api.post<LeadDetail>(`${LEADS_KEY}/${lead.id}/foundation/reopen`),
    onSuccess: (next) => {
      toast.success(uz.exam.reopened);
      onSaved(next);
    },
    onError: toast.error,
  });
  const { exam, result: r, allowed, attempts, inProgress, reopen: violation } = lead.foundation;
  const need = lead.course && !lead.course.isFoundation ? lead.course.foundationTrack : null;
  if (!need && !exam && !r) return null;

  const open = lead.status === 'OPEN';
  const blocked = !!need && !allowed.includes(need);
  const over = !!exam && new Date(exam.endsAt) < new Date();
  return (
    <div className="rounded-2xl bg-sand-50 p-4 text-sm ring-1 ring-sand-200">
      <div className="flex items-start gap-3">
        <Compass className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            {t.title}
            {inProgress ? <Badge tone="brand">{f.inProgress}</Badge> : r && <><span className="tabular-nums">{r.total ?? 0}%</span><VerdictBadge r={r} /></>}
          </p>
          {blocked && <p className="text-ink-muted">{t.need(f.section[need])}</p>}
          {allowed.length > 0 && <p className="text-ink-muted">{t.allowed(allowed.map((x) => f.section[x]).join(', '))}</p>}
          {exam && !attempts && <p className={over ? 'font-medium text-alert-600' : 'text-ink-muted'}>{over ? t.closed : `${t.notTaken}. ${t.openedText(formatDateTimeTashkent(exam.startsAt), formatDateTimeTashkent(exam.endsAt))}`}</p>}
          {r?.verdict === 'FAILED' && !inProgress && !violation && <p className="text-ink-muted">{attempts === 1 ? t.retakeOpen : t.denied}</p>}
        </div>
      </div>
      {violation && open && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Badge tone="red">{uz.exam.finishReason.VIOLATION}</Badge>
          <ReopenButton used={violation.used} onClick={() => !reopen.isPending && reopen.mutate()} />
        </div>
      )}
      {open && (blocked || (exam && !attempts)) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {!attempts && (
            <Button size="sm" keepLabel variant={exam ? 'secondary' : 'primary'} onClick={() => setOpening(true)}>
              <ClipboardList className="size-3.5" aria-hidden />
              {exam ? t.changeWindow : t.onlyExam}
            </Button>
          )}
          {blocked && (
            <Button size="sm" keepLabel variant="secondary" onClick={onToGroup}>
              <UsersRound className="size-3.5" aria-hidden />
              {t.toGroup}
            </Button>
          )}
        </div>
      )}
      {opening && (
        <ExamModal
          lead={lead}
          onClose={() => setOpening(false)}
          onDone={(x) => {
            setOpening(false);
            if (x.password) setIssued(x);
            else toast.success(t.opened);
            onRefresh();
          }}
        />
      )}
      {issued?.password && <PasswordModal title={t.opened} value={{ login: issued.login, password: issued.password }} onClose={() => setIssued(null)} />}
    </div>
  );
}

function ExamModal({ lead, onClose, onDone }: { lead: LeadDetail; onClose: () => void; onDone: (r: Converted) => void }) {
  const old = lead.foundation.exam;
  const p = usePerson(lead);
  const [startsAt, setStartsAt] = useState(() => isoToTashkentLocal(old?.startsAt ?? new Date().toISOString()));
  const [endsAt, setEndsAt] = useState(() => (old && new Date(old.endsAt) > new Date() ? isoToTashkentLocal(old.endsAt) : `${addDays(todayTashkent(), 3)}T20:00`));
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const save = useMutation({ mutationFn: (d: unknown) => api.put<Converted>(`${LEADS_KEY}/${lead.id}/foundation`, d), onSuccess: onDone });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = leadFoundationSchema.safeParse({ ...p.person, startsAt: startsAt && tashkentLocalToIso(startsAt), endsAt: endsAt && tashkentLocalToIso(endsAt) });
    setErrors(parsed.success ? {} : parsed.error.flatten().fieldErrors);
    if (parsed.success) save.mutate(parsed.data);
  }
  return (
    <Modal title={old ? t.changeWindow : t.onlyExamTitle} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {/* lidga bog'langan akkaunt bo'lsa boshqasi ochilmaydi */}
        {!lead.student && <PersonFields p={p} lead={lead} errors={errors} useLabel={t.useExisting} hint={t.onlyExamHint} />}
        {p.existing && <p className="text-sm text-ink-muted">{t.existingHint}</p>}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={f.startsAt} error={errors.startsAt?.[0]}>
            <DateInput type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} aria-label={f.startsAt} />
          </Field>
          <Field label={f.endsAt} error={errors.endsAt?.[0]}>
            <DateInput type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} aria-label={f.endsAt} />
          </Field>
        </div>
        <p className="text-xs text-sand-500">{f.intro}</p>
        <ErrorText>{save.error?.message}</ErrorText>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{uz.common.cancel}</Button>
          <Button type="submit" disabled={save.isPending}>{old ? uz.common.save : t.openExam}</Button>
        </div>
      </form>
    </Modal>
  );
}
