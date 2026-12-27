'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, ExternalLink } from 'lucide-react';
import { uz, type LeadSource } from '@edex/shared';
import { api } from '@/lib/api';
import { toast } from '../feedback';
import { Button, ErrorText, Modal, Skeleton, Toggle } from '../ui';
import { LEADS_KEY } from './fields';

const t = uz.leads;
const LINKS: LeadSource[] = ['INSTAGRAM', 'TELEGRAM', 'BANNER', 'SITE'];

/** Ariza sahifasini yoqish va har manba uchun alohida havola. */
export function LinksModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const key = [LEADS_KEY, 'form'];
  const form = useQuery({ queryKey: key, queryFn: () => api.get<{ enabled: boolean }>(`${LEADS_KEY}/form`) });
  const save = useMutation({
    mutationFn: (enabled: boolean) => api.put<{ enabled: boolean }>(`${LEADS_KEY}/form`, { enabled }),
    onSuccess: (d) => qc.setQueryData(key, d),
    onError: toast.error,
  });
  const url = (s: LeadSource) => `${window.location.origin}/ariza?manba=${s.toLowerCase()}`;
  const copy = (s: LeadSource) => navigator.clipboard.writeText(url(s)).then(() => toast.success(uz.common.copied), toast.error);

  return (
    <Modal title={t.links} onClose={onClose}>
      {form.error && <ErrorText>{form.error.message}</ErrorText>}
      {form.isLoading && <Skeleton kind="rows" />}
      {form.data && (
        <div className="space-y-5">
          <div className="rounded-xl bg-sand-50 px-4 py-1 ring-1 ring-sand-200">
            <Toggle label={t.linksToggle} description={t.linksToggleHint} checked={form.data.enabled} disabled={save.isPending} onChange={(v) => save.mutate(v)} />
          </div>
          <div>
            <p className="mb-3 text-sm text-ink-muted">{t.linksHint}</p>
            <ul className="space-y-2">
              {LINKS.map((s) => (
                <li key={s} className="flex items-center gap-2 rounded-xl py-1.5 pr-1.5 pl-4 ring-1 ring-sand-200">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{t.sources[s]}</span>
                    <span className="block truncate text-xs text-sand-500">{url(s).replace(/^https?:\/\//, '')}</span>
                  </span>
                  <Button variant="ghost" className="px-3" aria-label={t.copyLink(t.sources[s])} title={t.copyLink(t.sources[s])} onClick={() => void copy(s)}>
                    <Copy className="size-4" aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
          </div>
          <a href="/ariza" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand-700 hover:underline">
            {t.openForm}
            <ExternalLink className="size-4" aria-hidden />
          </a>
        </div>
      )}
    </Modal>
  );
}
