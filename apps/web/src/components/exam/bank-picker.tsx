'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { toQuery, uz, type ExamDetail, type Paginated } from '@edex/shared';
import { api } from '@/lib/api';
import { Button, EmptyState, ErrorText, Input, Modal, SelectRow, Skeleton } from '../ui';
import { RichView } from './rich';

export type BankRow = { id: string; content: unknown; text: string; imagePath: string | null; options: { content: unknown; text: string; isCorrect: boolean }[]; createdAt: string };

const t = uz.exam;

/** Bankdan savollarni tanlab imtihonga qo'shish. */
export function BankPicker({ examId, onDone, onClose }: { examId: string; onDone: (d: ExamDetail) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string>();
  const list = useQuery({
    queryKey: ['/teacher/bank', { q, pick: true }],
    queryFn: () => api.get<Paginated<BankRow>>(`/teacher/bank${toQuery({ q, page: 1, pageSize: 100 })}`),
  });

  async function add() {
    try {
      onDone(await api.post<ExamDetail>(`/teacher/exams/${examId}/questions/from-bank`, { ids: [...picked] }));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Modal wide title={t.fromBank} onClose={onClose}>
      <div className="space-y-3">
        <Input placeholder={uz.common.search} value={q} onChange={(e) => setQ(e.target.value)} />
        {list.isLoading && <Skeleton kind="rows" />}
        {list.data?.items.length === 0 && <EmptyState text={t.bankEmpty} />}
        <ul className="-mx-1 max-h-[55dvh] space-y-2 overflow-y-auto p-1">
          {list.data?.items.map((b) => (
            <li key={b.id}>
              <SelectRow
                selected={picked.has(b.id)}
                onToggle={() =>
                  setPicked((p) => {
                    const n = new Set(p);
                    if (n.has(b.id)) n.delete(b.id);
                    else n.add(b.id);
                    return n;
                  })
                }
              >
                <RichView content={b.content} className="truncate" />
              </SelectRow>
            </li>
          ))}
        </ul>
        <ErrorText>{error ?? list.error?.message}</ErrorText>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {uz.common.cancel}
          </Button>
          <Button disabled={!picked.size} onClick={add}>
            {t.addSelected(picked.size)}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
