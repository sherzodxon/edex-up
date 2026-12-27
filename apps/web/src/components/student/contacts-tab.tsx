'use client';

import { useQuery } from '@tanstack/react-query';
import { formatDateTashkent, uz, type StudentContacts, type StudentOverview } from '@edex/shared';
import { api } from '@/lib/api';
import { Section } from '../report-parts';
import { ContactHistory } from '../retention/contact-modal';
import { Badge, cx, ErrorText, Skeleton } from '../ui';

const t = uz.studentPage;

/** Suhbatlar jurnali va ketgan paytlari (sababi bilan) */
export function ContactsTab({ data }: { data: StudentOverview }) {
  const url = `/admin/students/${data.student.id}/contacts`;
  const q = useQuery({ queryKey: [url], queryFn: () => api.get<StudentContacts>(url) });
  return (
    <div className={cx('grid grid-cols-1 items-start gap-4', data.leaves.length > 0 && 'lg:grid-cols-2')}>
      <Section title={uz.retention.history}>
        <ErrorText>{q.error?.message}</ErrorText>
        {q.isLoading && <Skeleton kind="rows" />}
        {q.data && <ContactHistory contacts={q.data.contacts} />}
      </Section>
      {data.leaves.length > 0 && (
        <Section title={t.leaves}>
          <ul className="divide-y divide-sand-100 text-sm">
            {data.leaves.map((l) => (
              <li key={l.id} className="space-y-1 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={l.reason === 'FINISHED' ? 'green' : l.reason === 'TRANSFER' ? 'slate' : 'red'}>{uz.retention.reasons[l.reason]}</Badge>
                  {l.fromCenter && <Badge>{uz.retention.center}</Badge>}
                  <span className="text-xs text-ink-muted">{[formatDateTashkent(l.at), l.group, l.by].filter(Boolean).join(' · ')}</span>
                </div>
                {l.note && <p className="break-words whitespace-pre-line">{l.note}</p>}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
