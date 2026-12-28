'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, CalendarCheck, CircleCheck, CirclePlus, Compass, Globe, MessageSquareText, Pencil, Phone, RotateCcw, Send, Trash2, Undo2, UserPlus, UserRound, UserX, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import {
  formatDateOnly,
  formatDateTimeTashkent,
  formatPhone,
  leadUpdateSchema,
  uz,
  type LeadDetail,
  type LeadEventKind,
  type LeadStageRow,
} from '@edex/shared';
import { EntityForm, type Option } from '../entity-form';
import { ask, toast } from '../feedback';
import { api } from '@/lib/api';
import { textAttrs } from '@/lib/bidi';
import { fullName } from '@/lib/options';
import { Badge, Button, cx, ErrorText, Field, InfoRow, Modal, Select, Skeleton, Textarea } from '../ui';
import { TrialModal } from './dialogs';
import { FoundationPanel } from './foundation-panel';
import { leadFields, leadForm, leadName, LEADS_KEY } from './fields';

const t = uz.leads;
const EVENT_ICON: Record<LeadEventKind, LucideIcon> = {
  CREATED: CirclePlus,
  APPLIED: Globe,
  NOTE: MessageSquareText,
  MOVED: ArrowRight,
  ASSIGNED: UserRound,
  TRIAL: CalendarCheck,
  WON: CircleCheck,
  LOST: UserX,
  REOPENED: RotateCcw,
  RETURNED: Undo2,
  FOUNDATION: Compass,
};

export function EventIcon({ kind }: { kind: LeadEventKind }) {
  const Icon = EVENT_ICON[kind];
  return (
    <span className={cx('grid size-8 shrink-0 place-items-center rounded-full', kind === 'NOTE' ? 'bg-brand-600 text-white' : kind === 'LOST' ? 'bg-alert-50 text-alert-600' : 'bg-sand-100 text-ink-muted')}>
      <Icon className="size-4" aria-hidden />
    </span>
  );
}

type Props = {
  id: string;
  stages: LeadStageRow[];
  courses: Option[];
  staff: Option[];
  onOpen: (id: string) => void;
  onClose: () => void;
  onMove: (id: string, stageId: string) => void;
  /** foundation — faqat Foundation guruhlari ko'rsatilsin */
  onConvert: (l: LeadDetail, foundation?: boolean) => void;
  onLose: (l: LeadDetail) => void;
};

export function LeadModal({ id, stages, courses, staff, onOpen, onClose, onMove, onConvert, onLose }: Props) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [trial, setTrial] = useState(false);
  const [note, setNote] = useState('');
  const query = useQuery({ queryKey: [LEADS_KEY, id], queryFn: () => api.get<LeadDetail>(`${LEADS_KEY}/${id}`) });
  const l = query.data;
  const refresh = () => qc.invalidateQueries({ queryKey: [LEADS_KEY] });
  const saved = (next: LeadDetail) => {
    qc.setQueryData([LEADS_KEY, id], next);
    void refresh();
  };

  const patch = useMutation({ mutationFn: (d: unknown) => api.patch<LeadDetail>(`${LEADS_KEY}/${id}`, d), onSuccess: saved, onError: toast.error });
  const addNote = useMutation({
    mutationFn: () => api.post<LeadDetail>(`${LEADS_KEY}/${id}/notes`, { text: note }),
    onSuccess: (next) => {
      setNote('');
      saved(next);
    },
    onError: toast.error,
  });
  const clearTrial = useMutation({ mutationFn: () => api.put<LeadDetail>(`${LEADS_KEY}/${id}/trial`, { trial: null }), onSuccess: saved, onError: toast.error });
  const reopen = useMutation({
    mutationFn: () => api.post(`${LEADS_KEY}/${id}/reopen`),
    onSuccess: () => {
      toast.success(uz.common.done);
      void refresh();
    },
    onError: toast.error,
  });
  const remove = useMutation({
    mutationFn: () => api.delete(`${LEADS_KEY}/${id}`),
    onSuccess: () => {
      toast.success(uz.common.deleted);
      onClose();
      void refresh();
    },
    onError: toast.error,
  });

  if (!l)
    return (
      <Modal title={t.title} onClose={onClose} wide>
        {query.error ? <ErrorText>{query.error.message}</ErrorText> : <Skeleton kind="text" />}
      </Modal>
    );
  const open = l.status === 'OPEN';

  return (
    <Modal title={leadName(l)} onClose={onClose} wide>
      <div className="keep-labels mb-5 flex flex-wrap gap-2">
        <a href={`tel:${l.phone}`} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-50 px-4 text-sm font-semibold text-brand-800 ring-1 ring-brand-500/30 hover:ring-brand-500">
          <Phone className="size-4" aria-hidden />
          <span className="tabular-nums">{formatPhone(l.phone)}</span>
        </a>
        {open && (
          <>
            <Button onClick={() => onConvert(l)}><UserPlus className="size-4" aria-hidden />{t.convert}</Button>
            <Button variant="danger" onClick={() => onLose(l)}><UserX className="size-4" aria-hidden />{t.lose}</Button>
          </>
        )}
        {l.status === 'LOST' && <Button disabled={reopen.isPending} onClick={() => reopen.mutate()}><RotateCcw className="size-4" aria-hidden />{t.reopen}</Button>}
        {l.status !== 'LOST' && l.student && (
          <Link href={`/admin/students/${l.student.id}`} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700">
            {t.openStudent}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        )}
      </div>

      {l.status === 'LOST' && l.lostReason && (
        <p className="mb-4 rounded-xl bg-alert-50 p-3 text-sm text-alert-600">
          <b>{t.reasons[l.lostReason]}</b>
          {l.lostNote && ` — ${l.lostNote}`}
        </p>
      )}
      {open && l.existingStudent && !l.student && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{t.existing(fullName(l.existingStudent))}</p>}
      {l.samePhone.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-ink-muted">
          {t.samePhone}:
          {l.samePhone.map((x) => (
            <button key={x.id} type="button" onClick={() => onOpen(x.id)} className="font-medium text-brand-700 hover:underline">{leadName(x)}</button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="min-w-0 space-y-4">
          {open && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label={t.stage}>
                <Select value={l.stageId ?? ''} onChange={(e) => onMove(l.id, e.target.value)}>
                  {stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
              </Field>
              <Field label={t.assignee}>
                <Select value={l.assignee?.id ?? ''} onChange={(e) => patch.mutate({ assigneeId: e.target.value || null })}>
                  <option value="">{t.noAssignee}</option>
                  {staff.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </Select>
              </Field>
            </div>
          )}

          <div className="rounded-2xl bg-sand-50 p-4 ring-1 ring-sand-200">
            <div className="flex items-start gap-3">
              <CalendarCheck className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden />
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-semibold">{t.trial}</p>
                <p className="text-ink-muted">{l.trialDate ? `${formatDateOnly(l.trialDate)}${l.trialGroup ? ` · ${l.trialGroup.name}` : ''}` : t.trialMissing}</p>
              </div>
            </div>
            {open && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => setTrial(true)}>{l.trialDate ? t.trialChange : t.trialPick}</Button>
                {l.trialDate && <Button size="sm" variant="ghost" disabled={clearTrial.isPending} onClick={() => clearTrial.mutate()}>{t.trialClear}</Button>}
              </div>
            )}
          </div>

          <FoundationPanel lead={l} onSaved={saved} onRefresh={() => void refresh()} onToGroup={() => onConvert(l, true)} />

          <div>
            <InfoRow label={t.course} value={l.course?.name} />
            <InfoRow label={t.source} value={l.source && t.sources[l.source]} />
            <InfoRow label={t.availability} value={l.availability} />
            <InfoRow label={uz.fields.parentName} value={l.parentName} />
            <InfoRow label={uz.fields.parentPhone} value={l.parentPhone && <a className="text-brand-700 hover:underline" href={`tel:${l.parentPhone}`}>{formatPhone(l.parentPhone)}</a>} />
            <InfoRow label={uz.fields.birthDate} value={formatDateOnly(l.birthDate)} />
            <InfoRow label={t.school} value={l.school} />
            <InfoRow label={t.district} value={l.district} />
          </div>
          <div className="flex flex-wrap gap-2">
            {open && <Button size="sm" variant="secondary" keepLabel onClick={() => setEditing(true)}><Pencil className="size-3.5" aria-hidden />{uz.common.edit}</Button>}
            <Button size="sm" variant="ghost" keepLabel className="text-alert-600" onClick={() => ask(t.confirmDelete, () => remove.mutate())}><Trash2 className="size-3.5" aria-hidden />{uz.common.delete}</Button>
          </div>
        </div>

        <div className="min-w-0">
          <h3 className="mb-2 text-lg">{t.history}</h3>
          <form
            className="mb-4 space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (note.trim()) addNote.mutate();
            }}
          >
            <Textarea aria-label={t.note} placeholder={t.notePlaceholder} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
            <div className="flex justify-end">
              <Button type="submit" size="sm" keepLabel disabled={!note.trim() || addNote.isPending}><Send className="size-3.5" aria-hidden />{t.addNote}</Button>
            </div>
          </form>
          <ol className="space-y-3">
            {l.events.map((ev) => {
              const isNote = ev.kind === 'NOTE';
              return (
                <li key={ev.id} className="flex gap-3 text-sm">
                  <EventIcon kind={ev.kind} />
                  <div className={cx('min-w-0 flex-1', isNote && 'rounded-2xl rounded-tl-md bg-brand-50 px-3 py-2')}>
                    {isNote ? (
                      <p {...textAttrs(ev.text ?? '')} className="break-words whitespace-pre-wrap">{ev.text}</p>
                    ) : (
                      <p className="break-words">
                        <span className="text-ink-muted">{t.events[ev.kind]}</span>
                        {ev.text && <b className="font-semibold">: {ev.text}</b>}
                      </p>
                    )}
                    <p className="mt-0.5 text-xs text-sand-500">
                      {formatDateTimeTashkent(ev.createdAt)}
                      {ev.actor && ` · ${fullName(ev.actor)}`}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </div>

      {editing && (
        <EntityForm
          title={uz.common.edit}
          isEdit
          fields={leadFields(courses)}
          initial={leadForm(l)}
          schema={leadUpdateSchema}
          onClose={() => setEditing(false)}
          onSubmit={async (d) => {
            saved(await api.patch<LeadDetail>(`${LEADS_KEY}/${id}`, d));
            setEditing(false);
          }}
        />
      )}
      {trial && (
        <TrialModal
          lead={l}
          onClose={() => setTrial(false)}
          onSaved={(next) => {
            saved(next);
            setTrial(false);
          }}
        />
      )}
    </Modal>
  );
}

/** Yopilgan lid holati (ro'yxatda) */
export const lostBadge = (l: { lostReason: LeadDetail['lostReason'] }) => l.lostReason && <Badge tone="red">{t.reasons[l.lostReason]}</Badge>;
