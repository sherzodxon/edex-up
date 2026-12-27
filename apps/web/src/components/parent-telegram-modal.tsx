'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Send, Unlink } from 'lucide-react';
import { useState } from 'react';
import { formatDateTimeTashkent, formatPhone, uz, type ParentCodeIssued, type StudentParents } from '@edex/shared';
import { api } from '@/lib/api';
import { Badge, Button, EmptyState, ErrorText, Modal, Skeleton } from './ui';
import { ask, toast } from '@/components/feedback';

const t = uz.parents;
const CODE_HOURS = 72;

/** Admin: o'quvchining ota-onalari (Telegram bot) — bog'lanishlar, bir martalik kod, uzish. */
export function ParentTelegramModal({ studentId, name, onClose }: { studentId: string; name: string; onClose: () => void }) {
  const qc = useQueryClient();
  const key = ['/admin/students/parents', studentId];
  const q = useQuery({ queryKey: key, queryFn: () => api.get<StudentParents>(`/admin/students/${studentId}/parents`) });
  const [issued, setIssued] = useState<ParentCodeIssued | null>(null);
  const [busy, setBusy] = useState(false);

  async function newCode() {
    setBusy(true);
    try {
      setIssued(await api.post<ParentCodeIssued>(`/admin/students/${studentId}/parent-code`));
      void qc.invalidateQueries({ queryKey: key });
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  }

  function unlink(linkId: string) {
    ask(
      t.confirmUnlink,
      async () => {
        await api.delete(`/admin/students/${studentId}/parents/${linkId}`).catch(toast.error);
        void qc.invalidateQueries({ queryKey: key });
      },
      { title: t.unlinkTitle, confirmLabel: t.unlink, tone: 'danger' },
    );
  }

  async function copy(text: string) {
    await navigator.clipboard.writeText(text);
    toast.success(t.copied);
  }

  return (
    <Modal title={`${t.title}: ${name}`} onClose={onClose}>
      {q.isLoading && <Skeleton kind="rows" />}
      <ErrorText>{q.error?.message}</ErrorText>
      {q.data && (
        <div className="space-y-4">
          {!q.data.botEnabled && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{t.botOff}</p>}
          {q.data.links.length === 0 ? (
            <EmptyState icon={Send} text={t.none} hint={t.hint} bare small />
          ) : (
            <>
              <ul className="divide-y divide-sand-100 rounded-2xl ring-1 ring-sand-200">
                {q.data.links.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <div className="min-w-0">
                      <div className="font-medium">
                        {l.chat.firstName ?? '—'}
                        {l.chat.username && <span className="ml-1 text-ink-muted">@{l.chat.username}</span>}
                      </div>
                      <div className="text-xs text-ink-muted">
                        {l.chat.phone && <span className="font-mono">{formatPhone(l.chat.phone)} · </span>}
                        {l.via === 'CODE' ? t.viaCode : t.viaContact} · {t.linkedAt}{' '}
                        <span className="font-mono">{formatDateTimeTashkent(l.createdAt)}</span>
                      </div>
                      {l.chat.blockedAt && (
                        <div className="mt-1">
                          <Badge tone="amber">{t.blocked}</Badge>
                        </div>
                      )}
                    </div>
                    <Button size="sm" variant="danger" onClick={() => unlink(l.id)}>
                      <Unlink className="size-4" aria-hidden />
                      {t.unlink}
                    </Button>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-ink-muted">{t.hint}</p>
            </>
          )}

          {issued ? (
            <div className="space-y-3 rounded-2xl bg-sand-100 p-4">
              <div className="text-sm font-medium">{t.codeTitle}</div>
              <div className="rounded-xl bg-white p-4 text-center font-mono text-2xl tracking-[0.2em] select-all">{issued.code}</div>
              <p className="text-xs text-ink-muted">{t.codeHint(CODE_HOURS)}</p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" keepLabel onClick={() => copy(issued.code)}>
                  {t.copy}
                </Button>
                {issued.link && (
                  <Button size="sm" variant="secondary" keepLabel onClick={() => copy(issued.link!)}>
                    {t.openBot}
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <Button variant="secondary" onClick={newCode} disabled={busy} keepLabel>
              <KeyRound className="size-4" aria-hidden />
              {t.newCode}
            </Button>
          )}
        </div>
      )}
    </Modal>
  );
}
