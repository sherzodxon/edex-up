'use client';

import { useQuery } from '@tanstack/react-query';
import { BellRing, Eye, Phone } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatDateTimeTashkent, formatPhone, uz, type ContentViewKind, type ContentViews } from '@edex/shared';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';
import { toast } from '../feedback';
import { Badge, Button, cx, Modal, PersonAvatar } from '../ui';

const t = uz.views;

/** Ustoz: guruhdagi barcha darslar/vazifalar bo'yicha kim ko'rgani (bitta so'rov). */
export const useViews = (groupId: string, kind: ContentViewKind, enabled: boolean) =>
  useQuery({
    queryKey: ['lms', groupId, 'views', kind],
    queryFn: () => api.get<ContentViews>(`/groups/${groupId}/views?kind=${kind}`),
    enabled,
    refetchInterval: 60_000,
  });

/** O'quvchi: ro'yxat ko'rsatilganda bir marta yuboradi (matnli dars, vazifa). */
export function useReportViews(groupId: string, kind: ContentViewKind, ids: string[] | undefined, enabled: boolean) {
  const sent = useRef('');
  useEffect(() => {
    if (!enabled || !ids?.length) return;
    const key = ids.join(',');
    if (sent.current === key) return;
    sent.current = key;
    void api.post(`/groups/${groupId}/views`, { kind, itemIds: ids.slice(0, 200) }).catch(() => undefined);
  }, [groupId, kind, ids, enabled]);
}

/** "Ko'rdi 5/12" tugmasi → kim ko'rdi / ko'rmadi (telefon bilan). */
export function SeenButton({ views, itemId, title, remindUrl }: { views: ContentViews | undefined; itemId: string; title: string; /** ko'rmaganlarga eslatma yuborish endpoint'i */ remindUrl?: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  async function remind() {
    setBusy(true);
    try {
      const { sent } = await api.post<{ sent: number }>(remindUrl!, { itemId });
      (sent ? toast.success : toast.info)(t.reminded(sent));
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  }
  if (!views) return null;
  const seen = new Map((views.items[itemId] ?? []).map((v) => [v.studentId, v.at]));
  const total = views.students.length;
  const n = views.students.filter((s) => seen.has(s.id)).length;
  const tone = n === total && total ? 'bg-brand-50 text-brand-700 ring-brand-200' : n ? 'bg-amber-50 text-amber-700 ring-amber-200' : 'bg-sand-100 text-ink-muted ring-sand-200';
  const notSeen = views.students.filter((s) => !seen.has(s.id));
  const seenList = views.students.filter((s) => seen.has(s.id));
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cx('inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold ring-1', tone)}>
        <Eye className="size-3.5" aria-hidden />
        {t.seen(n, total)}
      </button>
      {open && (
        <Modal title={`${t.title}: ${title}`} onClose={() => setOpen(false)}>
          <p className="mb-4 text-xs text-ink-muted">{t.hint}</p>
          <div className="grid gap-5 sm:grid-cols-2">
            <section>
              <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                {t.notSeen} <Badge tone={notSeen.length ? 'red' : 'green'}>{notSeen.length}</Badge>
              </h3>
              {!notSeen.length && <p className="text-sm text-brand-700">{t.allSeen}</p>}
              <ul className="space-y-2">
                {notSeen.map((s) => (
                  <li key={s.id} className="flex items-center gap-2.5">
                    <PersonAvatar name={fullName(s)} size={32} />
                    <span className="min-w-0 flex-1 truncate text-sm">{fullName(s)}</span>
                    <a href={`tel:${s.phone}`} title={`${t.call}: ${formatPhone(s.phone)}`} aria-label={`${t.call}: ${fullName(s)}`} className="grid size-9 shrink-0 place-items-center rounded-lg bg-white text-brand-700 ring-1 ring-sand-200 hover:bg-sand-50">
                      <Phone className="size-4" aria-hidden />
                    </a>
                  </li>
                ))}
              </ul>
              {remindUrl && notSeen.length > 0 && (
                <Button size="sm" className="mt-3 w-full" disabled={busy} onClick={remind}>
                  <BellRing className="size-3.5" aria-hidden />
                  {t.remind(notSeen.length)}
                </Button>
              )}
            </section>
            <section>
              <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                {t.seenList} <Badge tone="green">{seenList.length}</Badge>
              </h3>
              {!seenList.length && <p className="text-sm text-ink-muted">{t.noneSeen}</p>}
              <ul className="space-y-2">
                {seenList.map((s) => (
                  <li key={s.id} className="flex items-center gap-2.5">
                    <PersonAvatar name={fullName(s)} size={32} />
                    <span className="min-w-0 flex-1 truncate text-sm">{fullName(s)}</span>
                    <span className="shrink-0 font-mono text-xs text-ink-muted">{formatDateTimeTashkent(seen.get(s.id)!)}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </Modal>
      )}
    </>
  );
}
