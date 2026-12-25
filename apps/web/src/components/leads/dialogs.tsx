'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, CalendarDays, Plus, Trash2, Users } from 'lucide-react';
import { useState } from 'react';
import {
  addDays,
  formatDateOnly,
  LEAD_LOST_REASONS,
  leadConvertSchema,
  leadLoseSchema,
  todayTashkent,
  uz,
  weekdayOf,
  type LeadDetail,
  type LeadGroupOption,
  type LeadLostReason,
  type LeadRow,
  type LeadStageRow,
} from '@edex/shared';
import { toast } from '../feedback';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';
import { Button, cx, EmptyState, ErrorText, Field, Input, Modal, Spinner, Textarea, Toggle } from '../ui';
import { leadName, LEADS_KEY } from './fields';

const t = uz.leads;

/** Bitta variant tanlash kartasi */
function Choice({ selected, onPick, children, className }: { selected: boolean; onPick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onPick}
      className={cx('min-h-11 rounded-xl px-3 py-2 text-left text-sm ring-1 transition-colors', selected ? 'bg-brand-50 ring-2 ring-brand-500' : 'bg-white ring-sand-200 hover:bg-sand-50', className)}
    >
      {children}
    </button>
  );
}

const useGroups = () => useQuery({ queryKey: [LEADS_KEY, 'groups'], queryFn: () => api.get<LeadGroupOption[]>(`${LEADS_KEY}/groups`) });

/** Guruh tanlash: lidning kursi bo'yicha guruhlar tepada, ustoz, kunlar va joy soni bilan. */
function GroupPicker({ courseId, value, onPick }: { courseId: string | null; value?: string; onPick: (g: LeadGroupOption) => void }) {
  const groups = useGroups();
  const [q, setQ] = useState('');
  if (groups.isLoading) return <Spinner />;
  if (groups.error) return <ErrorText>{groups.error.message}</ErrorText>;
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = (groups.data ?? [])
    .filter((g) => words.every((w) => `${g.name} ${g.teacher ?? ''} ${g.course ?? ''}`.toLowerCase().includes(w)))
    .sort((a, b) => Number(b.courseId === courseId) - Number(a.courseId === courseId));
  return (
    <div className="space-y-2">
      <Input placeholder={t.groupSearch} aria-label={t.groupSearch} value={q} onChange={(e) => setQ(e.target.value)} />
      <div role="radiogroup" aria-label={t.convertGroup} className="scrollbar-thin grid max-h-64 gap-2 overflow-y-auto p-0.5">
        {list.map((g) => {
          const full = g.capacity !== null && g.students >= g.capacity;
          return (
            <Choice key={g.id} selected={g.id === value} onPick={() => onPick(g)}>
              <span className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{g.name}</span>
                  <span className="block truncate text-xs text-ink-muted">{[g.course, g.teacher].filter(Boolean).join(' · ')}</span>
                </span>
                <span title={full ? t.full : undefined} className={cx('inline-flex shrink-0 items-center gap-1 text-xs tabular-nums', full ? 'font-semibold text-alert-600' : 'text-ink-muted')}>
                  <Users className="size-3.5" aria-hidden />
                  {t.seats(g.students, g.capacity)}
                </span>
              </span>
              <span className="mt-1 block text-xs text-sand-500">{g.slots.map((s) => `${uz.weekdaysShort[s.weekday]} ${s.startTime}`).join(', ') || t.noDates}</span>
            </Choice>
          );
        })}
        {!list.length && <EmptyState bare small icon={Users} text={t.noGroups} />}
      </div>
    </div>
  );
}

export function TrialModal({ lead, onClose, onSaved }: { lead: LeadDetail; onClose: () => void; onSaved: (l: LeadDetail) => void }) {
  const groups = useGroups();
  const [groupId, setGroupId] = useState(lead.trialGroup?.id);
  const [date, setDate] = useState(lead.trialDate?.slice(0, 10));
  const group = groups.data?.find((g) => g.id === groupId);
  const save = useMutation({
    mutationFn: () => api.put<LeadDetail>(`${LEADS_KEY}/${lead.id}/trial`, { trial: { groupId, date } }),
    onSuccess: onSaved,
    onError: toast.error,
  });
  return (
    <Modal title={t.trialPick} onClose={onClose}>
      <div className="space-y-4">
        <GroupPicker
          courseId={lead.courseId}
          value={groupId}
          onPick={(g) => {
            setGroupId(g.id);
            setDate(g.dates[0]);
          }}
        />
        {group && (
          <div>
            <p className="mb-2 text-sm font-medium text-ink-soft">{t.trialDate}</p>
            {group.dates.length ? (
              <div role="radiogroup" aria-label={t.trialDate} className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {group.dates.map((d) => (
                  <Choice key={d} selected={d === date} onPick={() => setDate(d)} className="text-center">
                    <span className="block text-xs text-ink-muted">{uz.weekdays[weekdayOf(d)]}</span>
                    <span className="font-medium tabular-nums">{formatDateOnly(d)}</span>
                  </Choice>
                ))}
              </div>
            ) : (
              <EmptyState bare small icon={CalendarDays} text={t.noDates} />
            )}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{uz.common.cancel}</Button>
          <Button disabled={!group || !date || !group.dates.includes(date) || save.isPending} onClick={() => save.mutate()}>{uz.common.save}</Button>
        </div>
      </div>
    </Modal>
  );
}

export type Converted = { studentId: string; login: string; password?: string };

/** Lid → o'quvchi. Bir oynada: ma'lumot tekshiriladi, guruh va sana tanlanadi. */
export function ConvertModal({ leadId, onClose, onDone }: { leadId: string; onClose: () => void; onDone: (r: Converted) => void }) {
  const lead = useQuery({ queryKey: [LEADS_KEY, leadId], queryFn: () => api.get<LeadDetail>(`${LEADS_KEY}/${leadId}`) });
  return (
    <Modal title={t.convert} onClose={onClose}>
      {lead.data ? <ConvertForm lead={lead.data} onClose={onClose} onDone={onDone} /> : lead.error ? <ErrorText>{lead.error.message}</ErrorText> : <Spinner />}
    </Modal>
  );
}

function ConvertForm({ lead, onClose, onDone }: { lead: LeadDetail; onClose: () => void; onDone: (r: Converted) => void }) {
  const today = todayTashkent();
  const trial = lead.trialDate?.slice(0, 10);
  const [v, setV] = useState({ firstName: lead.firstName, lastName: lead.lastName, phone: lead.phone, joinedAt: trial && trial >= addDays(today, -31) ? trial : today });
  const [groupId, setGroupId] = useState(lead.trialGroup?.id);
  const [useExisting, setUseExisting] = useState(!!lead.existingStudent);
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const existing = useExisting ? lead.existingStudent : null;
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((s) => ({ ...s, [k]: e.target.value }));

  const save = useMutation({ mutationFn: (d: unknown) => api.post<Converted>(`${LEADS_KEY}/${lead.id}/convert`, d), onSuccess: onDone });
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const person = existing ? { firstName: existing.firstName, lastName: existing.lastName, phone: lead.phone, studentId: existing.id } : { firstName: v.firstName, lastName: v.lastName, phone: v.phone };
    const parsed = leadConvertSchema.safeParse({ ...person, groupId, joinedAt: v.joinedAt || undefined });
    setErrors(parsed.success ? {} : parsed.error.flatten().fieldErrors);
    if (parsed.success) save.mutate(parsed.data);
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {lead.existingStudent && (
        <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
          <p className="font-medium">{t.existing(fullName(lead.existingStudent))}</p>
          <Toggle label={t.useExisting} description={t.useExistingHint} checked={useExisting} onChange={setUseExisting} />
        </div>
      )}
      {!existing && (
        <>
          <p className="text-sm text-ink-muted">{t.convertHint}</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={uz.fields.firstName} error={errors.firstName?.[0]}><Input value={v.firstName} onChange={set('firstName')} /></Field>
            <Field label={uz.fields.lastName} error={errors.lastName?.[0]}><Input value={v.lastName} onChange={set('lastName')} /></Field>
            <Field label={uz.fields.phone} error={errors.phone?.[0]}><Input type="tel" value={v.phone} onChange={set('phone')} /></Field>
          </div>
        </>
      )}
      <div>
        <p className="mb-1 text-sm font-medium text-ink-soft">{t.convertGroup}</p>
        <GroupPicker courseId={lead.courseId} value={groupId} onPick={(g) => setGroupId(g.id)} />
        {errors.groupId && <p className="mt-1 text-xs text-alert-600">{errors.groupId[0]}</p>}
      </div>
      <Field label={t.joinedAt} hint={t.joinedAtHint} error={errors.joinedAt?.[0]}><Input type="date" value={v.joinedAt} onChange={set('joinedAt')} /></Field>
      <ErrorText>{save.error?.message}</ErrorText>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>{uz.common.cancel}</Button>
        <Button type="submit" disabled={save.isPending}>{t.convert}</Button>
      </div>
    </form>
  );
}

export function LoseModal({ lead, onClose, onDone }: { lead: Pick<LeadRow, 'id' | 'firstName' | 'lastName'>; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState<LeadLostReason>();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();
  const save = useMutation({ mutationFn: (d: unknown) => api.post(`${LEADS_KEY}/${lead.id}/lose`, d), onSuccess: onDone, onError: toast.error });
  function submit() {
    const parsed = leadLoseSchema.safeParse({ reason, note: note.trim() || null });
    setError(parsed.success ? undefined : parsed.error.issues[0].message);
    if (parsed.success) save.mutate(parsed.data);
  }
  return (
    <Modal title={t.loseTitle} onClose={onClose}>
      <p className="mb-4 text-sm text-ink-muted">
        <b className="text-ink">{leadName(lead)}</b>. {t.loseHint}
      </p>
      <div role="radiogroup" aria-label={t.loseTitle} className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {LEAD_LOST_REASONS.map((r) => (
          <Choice key={r} selected={r === reason} onPick={() => setReason(r)}>{t.reasons[r]}</Choice>
        ))}
      </div>
      <Field label={t.loseNote} error={reason === 'OTHER' ? error : undefined}>
        <Textarea value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>{uz.common.cancel}</Button>
        <Button variant="destructive" disabled={!reason || save.isPending} onClick={submit}>{t.lose}</Button>
      </div>
    </Modal>
  );
}

export function StagesModal({ stages, onClose, onSaved }: { stages: LeadStageRow[]; onClose: () => void; onSaved: () => void }) {
  // key — yangi (id'siz) qatorlar uchun ham barqaror
  const [rows, setRows] = useState<{ key: string; id?: string; name: string }[]>(stages.map((s) => ({ key: s.id, id: s.id, name: s.name })));
  const save = useMutation({
    mutationFn: () => api.put(`${LEADS_KEY}/stages`, { stages: rows.map(({ id, name }) => ({ id, name: name.trim() })) }),
    onSuccess: onSaved,
    onError: toast.error,
  });
  const swap = (i: number, j: number) =>
    setRows((r) => {
      const next = [...r];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  return (
    <Modal title={t.stages} onClose={onClose}>
      <p className="mb-4 text-sm text-ink-muted">{t.stagesHint}</p>
      <ul className="space-y-2">
        {rows.map((r, i) => (
          <li key={r.key} className="flex items-center gap-1">
            <Input aria-label={t.stageName} maxLength={40} placeholder={t.stageName} value={r.name} onChange={(e) => setRows((x) => x.map((y) => (y.key === r.key ? { ...y, name: e.target.value } : y)))} />
            <Button variant="ghost" className="px-2.5" aria-label={t.moveUp} title={t.moveUp} disabled={i === 0} onClick={() => swap(i, i - 1)}><ArrowUp className="size-4" aria-hidden /></Button>
            <Button variant="ghost" className="px-2.5" aria-label={t.moveDown} title={t.moveDown} disabled={i === rows.length - 1} onClick={() => swap(i, i + 1)}><ArrowDown className="size-4" aria-hidden /></Button>
            <Button variant="ghost" className="px-2.5 text-alert-600" aria-label={t.removeStage(r.name)} title={t.removeStage(r.name)} disabled={rows.length === 1} onClick={() => setRows((x) => x.filter((y) => y.key !== r.key))}><Trash2 className="size-4" aria-hidden /></Button>
          </li>
        ))}
      </ul>
      <Button variant="secondary" keepLabel className="mt-3" disabled={rows.length >= 12} onClick={() => setRows((r) => [...r, { key: crypto.randomUUID(), name: '' }])}>
        <Plus className="size-4" aria-hidden />
        {t.addStage}
      </Button>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>{uz.common.cancel}</Button>
        <Button disabled={rows.some((r) => !r.name.trim()) || save.isPending} onClick={() => save.mutate()}>{uz.common.save}</Button>
      </div>
    </Modal>
  );
}
