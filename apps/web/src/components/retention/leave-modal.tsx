'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { LEAVE_REASONS, studentLeaveSchema, uz, type LeaveReason, type Person } from '@edex/shared';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';
import { toast } from '../feedback';
import { LEADS_KEY } from '../leads/fields';
import { Button, Choice, Field, Modal, Textarea, Toggle } from '../ui';

const t = uz.retention;

/** Ketish sababi. `groupId` — guruhdan chiqarish (xohlasa butunlay), bo'lmasa markazdan butunlay ketdi. */
export function LeaveModal({ student, groupId, onClose, onDone }: { student: Person; groupId?: string; onClose: () => void; onDone: () => void }) {
  const qc = useQueryClient();
  const [fromCenter, setFromCenter] = useState(!groupId);
  const [toLead, setToLead] = useState(false);
  const [reason, setReason] = useState<LeaveReason>();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();
  const save = useMutation({
    mutationFn: (d: unknown) => api.post(`/admin/students/${student.id}/leave`, d),
    onSuccess: () => {
      toast.success(t.leaveSaved);
      for (const key of ['/admin/retention', LEADS_KEY]) void qc.invalidateQueries({ queryKey: [key] });
      onDone();
    },
    onError: toast.error,
  });
  function submit() {
    const parsed = studentLeaveSchema.safeParse({ groupId, fromCenter, toLead: toLead && reason !== 'TRANSFER', reason, note: note.trim() || null });
    setError(parsed.success ? undefined : parsed.error.issues[0].message);
    if (parsed.success) save.mutate(parsed.data);
  }
  const reasons = LEAVE_REASONS.filter((r) => !(fromCenter && r === 'TRANSFER'));
  const title = groupId ? t.leaveGroupTitle : t.leaveCenterTitle;
  return (
    <Modal title={title(fullName(student))} onClose={onClose}>
      <p className="mb-4 text-sm text-ink-muted">{groupId ? t.leaveGroupHint : t.leaveCenterHint}</p>
      <div role="radiogroup" aria-label={title(fullName(student))} className="mb-4 grid grid-cols-2 gap-2">
        {reasons.map((r) => (
          <Choice key={r} selected={r === reason} onPick={() => setReason(r)}>{t.reasons[r]}</Choice>
        ))}
      </div>
      <div className="mb-4 divide-y divide-sand-200 rounded-xl bg-sand-50 px-3 ring-1 ring-sand-200">
        {reason !== 'TRANSFER' && <Toggle label={t.toLead} description={t.toLeadHint} checked={toLead} onChange={setToLead} />}
        {groupId && (
          <Toggle
            label={t.fromCenter}
            description={t.fromCenterHint}
            checked={fromCenter}
            onChange={(v) => {
              setFromCenter(v);
              if (v && reason === 'TRANSFER') setReason(undefined);
            }}
          />
        )}
      </div>
      <Field label={t.note} error={error}>
        <Textarea value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>{uz.common.cancel}</Button>
        <Button variant="destructive" disabled={!reason || save.isPending} onClick={submit}>{groupId ? uz.admin.removeStudent : t.leave}</Button>
      </div>
    </Modal>
  );
}
