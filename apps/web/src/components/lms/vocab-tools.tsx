'use client';

import { useMemo, useState } from 'react';
import { parseVocab, uz, VOCAB_IMPORT_MAX, type UnitSource } from '@edex/shared';
import { api } from '@/lib/api';
import { toast } from '../feedback';
import { Button, EmptyState, ErrorText, Field, Modal, Select, SelectRow, Skeleton, Textarea } from '../ui';
import { useLms } from './use-lms';

const t = uz.lms;

/** Lug'atni ro'yxat qilib qo'yish (matn yoki Excel'dan nusxa); yuborishdan oldin nechta so'z tushunilgani ko'rinadi. */
export function ImportWords({ groupId, topicId, arabic, onDone, onClose }: { groupId: string; topicId: string; arabic: boolean; onDone: () => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const { items, bad } = useMemo(() => parseVocab(text), [text]);
  const tooMany = items.length > VOCAB_IMPORT_MAX;

  async function submit() {
    setBusy(true);
    try {
      const r = await api.post<{ added: number; skipped: number }>(`/groups/${groupId}/topics/${topicId}/vocab/bulk`, { items });
      toast.success(t.imported(r.added, r.skipped));
      onDone();
      onClose();
    } catch (e) {
      toast.error(e);
      setBusy(false);
    }
  }

  return (
    <Modal title={t.importWords} onClose={onClose}>
      <Field label={t.vocab} hint={t.importHint}>
        <Textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder={arabic ? t.importPlaceholderAr : t.importPlaceholder} className="bidi-ltr font-mono" />
      </Field>
      <div className="mt-3 space-y-1 text-sm" aria-live="polite">
        {items.length > 0 && <p className="font-medium text-brand-700">{t.importReady(items.length)}</p>}
        {bad.length > 0 && <p className="text-amber-700">{t.importBad(bad.length > 10 ? `${bad.slice(0, 10).join(', ')}…` : bad.join(', '))}</p>}
        <ErrorText>{tooMany && t.importTooMany(VOCAB_IMPORT_MAX)}</ErrorText>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          {uz.common.cancel}
        </Button>
        <Button onClick={submit} disabled={busy || !items.length || tooMany}>
          {busy ? uz.common.loading : t.importSubmit(items.length)}
        </Button>
      </div>
    </Modal>
  );
}

/** Unitlarni o'zining boshqa guruhidan nusxalash. */
export function CopyUnits({ groupId, onDone, onClose }: { groupId: string; onDone: () => void; onClose: () => void }) {
  const sources = useLms<UnitSource[]>(groupId, '/units/sources');
  const [from, setFrom] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const group = sources.data?.find((g) => g.id === from);

  const choose = (id: string) => {
    setFrom(id);
    setPicked(new Set(sources.data?.find((g) => g.id === id)?.units.map((u) => u.id)));
  };
  const toggle = (id: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (!n.delete(id)) n.add(id);
      return n;
    });

  async function submit() {
    setBusy(true);
    try {
      const r = await api.post<{ copied: number }>(`/groups/${groupId}/units/copy`, { fromGroupId: from, unitIds: [...picked] });
      toast.success(t.copied(r.copied));
      onDone();
      onClose();
    } catch (e) {
      toast.error(e);
      setBusy(false);
    }
  }

  return (
    <Modal title={t.copyUnits} onClose={onClose}>
      <ErrorText>{sources.error?.message}</ErrorText>
      {sources.isLoading && <Skeleton kind="rows" />}
      {sources.data?.length === 0 && <EmptyState bare text={t.copyNone} />}
      {!!sources.data?.length && (
        <div className="space-y-3">
          <Field label={t.copyFrom} hint={t.copyHint}>
            <Select value={from} onChange={(e) => choose(e.target.value)}>
              <option value="">{uz.common.none}</option>
              {sources.data.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.course ? `${g.name} · ${g.course}` : g.name}
                </option>
              ))}
            </Select>
          </Field>
          {group?.units.map((u) => (
            <SelectRow
              key={u.id}
              selected={picked.has(u.id)}
              onToggle={() => toggle(u.id)}
              right={<span className="shrink-0 text-xs text-sand-500">{t.copyTopics(u.topics)}</span>}
            >
              {u.title}
            </SelectRow>
          ))}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" onClick={onClose}>
              {uz.common.cancel}
            </Button>
            <Button onClick={submit} disabled={busy || !picked.size}>
              {busy ? uz.common.loading : t.copySubmit(picked.size)}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
