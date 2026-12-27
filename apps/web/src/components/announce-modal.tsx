'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Send, Trash2, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { uz, type ChatContacts } from '@edex/shared';
import { api } from '@/lib/api';
import { toast } from './feedback';
import { FileButton } from './lms/file-button';
import { Button, EmptyState, ErrorText, Field, Modal, SelectRow, Skeleton, Textarea } from './ui';

const t = uz.chat;

/** Admin: guruh chatlariga e'lon (matn va/yoki rasm). `initial` — oldindan tanlangan guruhlar. */
export function AnnounceModal({ initial, onClose }: { initial: string[]; onClose: () => void }) {
  const qc = useQueryClient();
  const c = useQuery({ queryKey: ['/chats/contacts'], queryFn: () => api.get<ChatContacts>('/chats/contacts') });
  const groups = c.data?.groups ?? [];
  const [picked, setPicked] = useState(initial);
  const [text, setText] = useState('');
  const [image, setImage] = useState<{ id: string; path: string } | null>(null);
  const all = groups.length > 0 && picked.length === groups.length;
  const send = useMutation({
    mutationFn: () => api.post<{ groups: number }>('/chats/announcements', { text: text.trim(), imageId: image?.id ?? null, groupIds: picked }),
    onSuccess: (r) => {
      toast.success(t.announced(r.groups));
      qc.invalidateQueries({ queryKey: ['/chats'] });
      onClose();
    },
  });

  return (
    <Modal title={t.announce} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-ink-muted">{t.announceHint}</p>
        {image ? (
          <div className="relative">
            <img src={`/api${image.path}`} alt={t.photo} className="max-h-64 w-full rounded-2xl bg-sand-100 object-contain" />
            <Button size="sm" variant="danger" className="absolute top-2 right-2" onClick={() => setImage(null)}>
              <Trash2 className="size-3.5" aria-hidden />
              {t.removePhoto}
            </Button>
          </div>
        ) : (
          <FileButton label={t.addPhoto} accept="image/jpeg,image/png" endpoint="/chats/announcements/image" maxBytes={10 * 1024 * 1024} onDone={(r) => setImage(r as { id: string; path: string })} />
        )}
        <Field label={t.announceText} hint={t.announceTextHint}>
          <Textarea rows={5} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-ink-soft">{t.toGroups}</span>
            {groups.length > 0 && (
              <Button size="sm" variant="ghost" onClick={() => setPicked(all ? [] : groups.map((g) => g.id))}>
                {all ? t.clearAll : t.selectAll}
              </Button>
            )}
          </div>
          {c.isLoading && <Skeleton kind="rows" />}
          {c.data && !groups.length && <EmptyState bare small icon={UsersRound} text={t.noGroups} />}
          <div className="grid max-h-60 grid-cols-1 gap-1.5 overflow-y-auto p-0.5 sm:grid-cols-2">
            {groups.map((g) => (
              <SelectRow key={g.id} selected={picked.includes(g.id)} onToggle={() => setPicked(picked.includes(g.id) ? picked.filter((x) => x !== g.id) : [...picked, g.id])}>
                {g.name}
              </SelectRow>
            ))}
          </div>
        </div>
        <ErrorText>{c.error?.message ?? send.error?.message}</ErrorText>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {uz.common.cancel}
          </Button>
          <Button keepLabel disabled={send.isPending || !picked.length || (!text.trim() && !image)} onClick={() => send.mutate()}>
            <Send className="size-4" aria-hidden />
            {t.sendTo(picked.length)}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
