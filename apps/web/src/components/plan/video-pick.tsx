'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { ListVideo, Video } from 'lucide-react';
import { useState } from 'react';
import { formatBytes, formatDateTimeTashkent, uz, type LessonVideoSource } from '@edex/shared';
import { api } from '@/lib/api';
import { toast } from '../feedback';
import { Button, EmptyState, ErrorText, Modal, Skeleton } from '../ui';

const t = uz.plan;

/** Shu mavzuga boshqa guruhda yuklangan videoni tanlash. `url` — `/groups/:gid/plan/lessons/:id`. */
export function VideoPick({ url, replacing, onDone }: { url: string; replacing: boolean; onDone: () => unknown }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="secondary" keepLabel onClick={() => setOpen(true)}>
        <ListVideo className="size-3.5" aria-hidden />
        {t.videoPick}
      </Button>
      {open && <PickModal url={url} replacing={replacing} onDone={onDone} onClose={() => setOpen(false)} />}
    </>
  );
}

function PickModal({ url, replacing, onDone, onClose }: { url: string; replacing: boolean; onDone: () => unknown; onClose: () => void }) {
  const list = useQuery({ queryKey: [`${url}/videos`], queryFn: () => api.get<LessonVideoSource[]>(`${url}/videos`), gcTime: 0 });
  const pick = useMutation({
    mutationFn: async (fileId: string) => {
      await api.put(`${url}/video`, { fileId });
      await onDone();
    },
    onSuccess: () => {
      toast.success(t.videoPicked);
      onClose();
    },
    onError: toast.error,
  });
  return (
    <Modal title={t.videoPick} onClose={onClose}>
      <div className="space-y-3">
        {list.isLoading && <Skeleton />}
        <ErrorText>{list.error?.message}</ErrorText>
        {list.data?.length === 0 && <EmptyState icon={Video} text={t.videoPickEmpty} bare small />}
        {!!list.data?.length && (
          <>
            <p className="text-sm text-ink-muted">
              {t.videoPickHint}
              {replacing && ` ${t.videoPickReplace}`}
            </p>
            <ul className="space-y-2">
              {list.data.map((v) => (
                <li key={v.id} className="flex items-center gap-3 rounded-xl px-4 py-3 ring-1 ring-sand-200">
                  <Video className="size-5 shrink-0 text-brand-600" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{v.groups.join(', ')}</p>
                    <p className="text-xs break-words text-ink-muted">{`${v.originalName} · ${formatBytes(v.size)} · ${formatDateTimeTashkent(v.uploadedAt)}`}</p>
                  </div>
                  <Button size="sm" disabled={pick.isPending} onClick={() => pick.mutate(v.id)}>
                    {t.videoPickUse}
                  </Button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Modal>
  );
}
