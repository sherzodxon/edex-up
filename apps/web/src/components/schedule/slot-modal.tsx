'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, CalendarClock, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { scheduleSlotsUpdateSchema, uz, type Room } from '@edex/shared';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';
import { ask, toast } from '../feedback';
import { DateInput } from '../pickers';
import { Button, cx, ErrorText, Field, Modal, Select } from '../ui';
import { daysLabel, teacherOf, type Change, type Lesson, type LiveSlot } from './model';
import { clashOf } from './room-grid';

const t = uz.roomGrid;

type Props = {
  /** guruhning shu vaqtdagi HAMMA kunlari (ko'rinayotgan kundan tashqarisi ham) */
  lesson: Lesson;
  /** surilgan bo'lsa — yangi qiymatlar */
  change?: Change;
  rooms: Room[];
  all: LiveSlot[];
  onSaved: (ids: string[], old: Change) => void;
  onOnce: (slotId: string, change: Change) => void;
  onClose: () => void;
};

export function SlotModal({ lesson, change, rooms, all, onSaved, onOnce, onClose }: Props) {
  const qc = useQueryClient();
  const old: Change = { startTime: lesson.startTime, endTime: lesson.endTime, roomId: lesson.roomId };
  const [form, setForm] = useState(change ?? old);
  const [ids, setIds] = useState(lesson.slots.map((s) => s.id));
  const picked = lesson.slots.filter((s) => ids.includes(s.id));
  const { group } = lesson.item;
  const roomName = (id: string | null) => rooms.find((r) => r.id === id)?.name;
  const changed = form.startTime !== old.startTime || form.endTime !== old.endTime || form.roomId !== old.roomId;
  const parsed = scheduleSlotsUpdateSchema.safeParse({ ids, ...form });
  const error = !ids.length ? t.pickDay : !parsed.success ? parsed.error.issues[0]?.message : changed ? clashOf(picked, form, all) : null;

  const save = useMutation({
    mutationFn: () => api.patch('/admin/schedule', { ids, ...form }),
    onSuccess: () => {
      toast.success(t.saved);
      onSaved(ids, old);
      void qc.invalidateQueries();
      onClose();
    },
  });

  function remove() {
    ask(t.removeAsk(group.name, daysLabel(picked), `${old.startTime}–${old.endTime}`), async () => {
      try {
        for (const id of ids) await api.delete(`/admin/schedule/${id}`);
        onClose();
      } catch (e) {
        toast.error(e);
      }
      void qc.invalidateQueries();
    });
  }

  return (
    <Modal title={group.name} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (changed && !error) save.mutate();
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm text-ink-muted">
          <span>{[group.course?.name, teacherOf(lesson.item) && fullName(teacherOf(lesson.item)), t.students(group.students), t.held(group.held)].filter(Boolean).join(' · ')}</span>
          <Link href={`/admin/groups/${group.id}`} className="inline-flex min-h-9 items-center gap-1 font-medium text-brand-700 hover:underline">
            {t.groupPage}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>

        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">{t.whichDays}</legend>
          <div className="flex flex-wrap gap-2">
            {lesson.slots.map((s) => {
              const on = ids.includes(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setIds(on ? ids.filter((x) => x !== s.id) : [...ids, s.id])}
                  className={cx('min-h-10 rounded-full px-4 text-sm font-medium ring-1 transition-colors', on ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-ink-soft ring-sand-200 hover:bg-sand-50')}
                >
                  {uz.weekdays[s.weekday]}
                </button>
              );
            })}
          </div>
        </fieldset>

        <Field label={uz.fields.room}>
          <Select value={form.roomId ?? ''} onChange={(e) => setForm({ ...form, roomId: e.target.value || null })}>
            {!form.roomId && <option value="">{t.noRoom}</option>}
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>{`${r.name} (${t.seats(r.capacity)})`}</option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={uz.fields.startTime}>
            <DateInput type="time" value={form.startTime} onChange={(e) => setForm((f) => ({ ...f, startTime: e.target.value }))} />
          </Field>
          <Field label={uz.fields.endTime}>
            <DateInput type="time" value={form.endTime} onChange={(e) => setForm((f) => ({ ...f, endTime: e.target.value }))} />
          </Field>
        </div>

        {changed && (
          <p className="rounded-xl bg-sand-50 px-4 py-3 text-sm ring-1 ring-sand-200">
            {t.was}: {old.startTime}–{old.endTime}
            {old.roomId && ` · ${roomName(old.roomId)}`}. {t.notice}
          </p>
        )}
        <ErrorText>{error ?? save.error?.message}</ErrorText>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap">
          <Button type="button" keepLabel variant="destructive" disabled={!ids.length} onClick={remove}>
            <Trash2 className="size-4" aria-hidden />
            {uz.common.delete}
          </Button>
          <Button type="button" keepLabel variant="secondary" title={t.onceHint} disabled={!ids.length} onClick={() => onOnce(ids[0], form)}>
            <CalendarClock className="size-4" aria-hidden />
            {t.once}
          </Button>
          <Button type="submit" keepLabel className="sm:ml-auto" disabled={!changed || !!error || save.isPending}>
            {uz.common.save}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
