'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Phone, PhoneCall } from 'lucide-react';
import { useState } from 'react';
import { CONTACT_RESULTS, formatDateOnly, formatDateTimeTashkent, formatPhone, studentContactSchema, todayTashkent, uz, type ContactResult, type LastContact, type StudentContacts } from '@edex/shared';
import { api } from '@/lib/api';
import { toast } from '../feedback';
import { Badge, Button, Choice, EmptyState, ErrorText, Field, Input, Modal, Skeleton, Textarea } from '../ui';

const t = uz.retention;
const TONE = { TALKED: 'green', PROMISED: 'brand', NO_ANSWER: 'amber', WRONG_NUMBER: 'red' } as const;

/** Ro'yxat qatoridagi oxirgi suhbat */
export function LastContactLine({ contact }: { contact: LastContact | null }) {
  if (!contact) return <span className="text-xs text-ink-muted">{t.noContact}</span>;
  return (
    <span className="block min-w-0 text-xs text-ink-muted">
      <span className="font-medium text-ink-soft">{t.results[contact.result]}</span> · {formatDateTimeTashkent(contact.at)}
      {contact.note && <span className="line-clamp-2 break-words">{contact.note}</span>}
    </span>
  );
}

/** Suhbatlar ro'yxati, yangisidan */
export function ContactHistory({ contacts }: { contacts: StudentContacts['contacts'] }) {
  return contacts.length ? (
      <ul className="divide-y divide-sand-100">
        {contacts.map((c) => (
          <li key={c.id} className="space-y-1 py-2.5 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={TONE[c.result]}>{t.results[c.result]}</Badge>
              {c.promiseDate && <span className="text-xs font-medium">{formatDateOnly(c.promiseDate)}</span>}
              <span className="text-xs text-ink-muted">{[formatDateTimeTashkent(c.at), c.by].filter(Boolean).join(' · ')}</span>
            </div>
            {c.note && <p className="break-words whitespace-pre-line">{c.note}</p>}
          </li>
        ))}
      </ul>
    ) : (
      <EmptyState bare small icon={PhoneCall} text={t.noHistory} />
    );
}

export function CallLink({ label, phone }: { label: string; phone: string }) {
  return (
    <a href={`tel:${phone}`} className="flex min-h-11 items-center gap-3 rounded-xl bg-brand-50 px-3 py-2 text-brand-800 transition hover:bg-brand-100">
      <Phone className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0">
        <span className="block truncate text-xs text-ink-muted">{label}</span>
        <span className="block text-sm font-semibold whitespace-nowrap">{formatPhone(phone)}</span>
      </span>
    </a>
  );
}

/** Suhbatni yozish va oldingilarini ko'rish: qarzdorlar, ketish xavfi va o'quvchilar ro'yxatidan ochiladi. */
export function ContactModal({ studentId, name, onClose }: { studentId: string; name: string; onClose: () => void }) {
  const qc = useQueryClient();
  const url = `/admin/students/${studentId}/contacts`;
  const q = useQuery({ queryKey: [url], queryFn: () => api.get<StudentContacts>(url) });
  const [result, setResult] = useState<ContactResult>('TALKED');
  const [note, setNote] = useState('');
  const [promiseDate, setPromiseDate] = useState('');
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const save = useMutation({
    mutationFn: (d: unknown) => api.post(url, d),
    onSuccess: () => {
      toast.success(t.saved);
      for (const key of [url, '/admin/finance/debtors', '/admin/retention', '/admin/stats']) void qc.invalidateQueries({ queryKey: [key] });
      onClose();
    },
    onError: toast.error,
  });
  function submit() {
    const parsed = studentContactSchema.safeParse({ result, note: note.trim() || null, promiseDate: result === 'PROMISED' ? promiseDate || null : null });
    setErrors(parsed.success ? {} : parsed.error.flatten().fieldErrors);
    if (parsed.success) save.mutate(parsed.data);
  }
  const s = q.data?.student;
  return (
    <Modal title={t.contactTitle(name)} onClose={onClose}>
      <ErrorText>{q.error?.message}</ErrorText>
      {q.isLoading && <Skeleton kind="rows" />}
      {s && q.data && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {s.phone && <CallLink label={t.student} phone={s.phone} />}
            {s.parentPhone && <CallLink label={[t.parent, s.parentName].filter(Boolean).join(': ')} phone={s.parentPhone} />}
          </div>
          <div role="radiogroup" aria-label={t.result} className="grid grid-cols-2 gap-2">
            {CONTACT_RESULTS.map((r) => (
              <Choice key={r} selected={r === result} onPick={() => setResult(r)}>{t.results[r]}</Choice>
            ))}
          </div>
          {result === 'PROMISED' && (
            <Field label={t.promiseDate} error={errors.promiseDate?.[0]}>
              <Input type="date" min={todayTashkent()} value={promiseDate} onChange={(e) => setPromiseDate(e.target.value)} />
            </Field>
          )}
          <Field label={t.note} error={errors.note?.[0]}>
            <Textarea value={note} maxLength={2000} placeholder={t.notePlaceholder} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>{uz.common.cancel}</Button>
            <Button disabled={save.isPending} onClick={submit}>{uz.common.save}</Button>
          </div>
          <section>
            <h3 className="mb-2 text-sm font-semibold">{t.history}</h3>
            <ContactHistory contacts={q.data.contacts} />
          </section>
        </div>
      )}
    </Modal>
  );
}
