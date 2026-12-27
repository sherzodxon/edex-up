'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, CalendarClock, CalendarX2, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { formatDateOnly, lessonMoveSchema, todayTashkent, uz, weekdayOf, type LessonMoveOptions, type LessonMoveRow, type MoveTo, type Room, type WeekLesson } from '@edex/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { ask, toast } from './feedback';
import { DateInput } from './pickers';
import { WeekCalendar } from './schedule/week-calendar';
import { Button, Card, cx, EmptyState, ErrorText, Field, Input, Modal, Select, Spinner } from './ui';

const t = uz.lessonMove;
const day = (d: string) => `${uz.weekdaysShort[weekdayOf(d)]}, ${formatDateOnly(d)}`;

/** `ask` uchun: bu o'chirish emas */
export const restoreDialog = { title: uz.weekMoves.restore, confirmLabel: uz.weekMoves.restoreYes, tone: undefined };

/** Jadvalga bog'liq hamma ko'rinish yangilanadi: guruhlar, jadval, kurs rejasi, davomat */
function useRefresh() {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries();
}

/** Vaqtincha ko'chirilgan darslar ro'yxati. `groupId` bo'lmasa — admin uchun barcha guruhlar. Bo'sh bo'lsa ko'rinmaydi. */
export function LessonMoves({ groupId, canManage }: { groupId?: string; canManage?: boolean }) {
  const refresh = useRefresh();
  const path = groupId ? `/groups/${groupId}/moves` : '/admin/schedule/moves';
  const q = useQuery({ queryKey: groupId ? [path] : ['/admin/schedule', 'moves'], queryFn: () => api.get<LessonMoveRow[]>(path) });
  const cancel = useMutation({
    mutationFn: (m: LessonMoveRow) => api.delete(`/groups/${m.group.id}/moves/${m.id}`),
    onSuccess: () => {
      toast.success(t.cancelled);
      refresh();
    },
    onError: toast.error,
  });
  if (!q.data?.length) return <ErrorText>{q.error?.message}</ErrorText>;

  return (
    <Card className="mb-4 ring-amber-300">
      <h2 className="mb-1 flex items-center gap-2 font-semibold">
        <CalendarClock className="size-5 text-amber-600" aria-hidden />
        {t.list}
      </h2>
      <ul className="divide-y divide-sand-100">
        {q.data.map((m) => (
          <li key={m.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                {!groupId && <span className="font-semibold">{m.group.name}</span>}
                <span className="text-ink-muted line-through">
                  {day(m.fromDate)} {m.oldStart}
                </span>
                <ArrowRight className="size-3.5 text-ink-muted" aria-hidden />
                <span className="font-medium">
                  {day(m.toDate)} {m.startTime}–{m.endTime}
                  {m.room && ` · ${m.room.name}`}
                </span>
              </div>
              {(m.reason || (canManage && m.authorName)) && (
                <p className="mt-0.5 text-xs text-ink-muted">{[m.reason, canManage && m.authorName].filter(Boolean).join(' · ')}</p>
              )}
            </div>
            {canManage && m.canCancel && (
              <Button
                variant="ghost"
                size="sm"
                disabled={cancel.isPending}
                onClick={() => ask(t.cancelAsk(`${day(m.fromDate)} ${m.oldStart}`), () => cancel.mutate(m), restoreDialog)}
              >
                <Undo2 className="size-4" aria-hidden />
                {t.cancel}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Guruh sahifasidan: shu guruhning hafta jadvali ochiladi, dars surib ko'chiriladi */
export function MoveLessonButton({ groupId }: { groupId: string }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <CalendarClock className="size-4" aria-hidden />
        {t.button}
      </Button>
      {open && (
        <Modal full title={t.title} onClose={() => setOpen(false)}>
          <div style={{ '--grid-top': '15.5rem' } as React.CSSProperties}>
            <WeekCalendar path={user?.role === 'ADMIN' ? '/admin/schedule/week' : '/teacher/schedule/week'} fits={(l) => l.groupId === groupId} />
          </div>
        </Modal>
      )}
    </>
  );
}

type Preset = { toDate?: string; startTime: string; endTime: string; roomId: string | null };

/** `slotId` — jadvaldan bosilgan dars: shu slotning eng yaqin darsi tanlab qo'yiladi; `preset` — surib tanlangan vaqt va xona. */
export function MoveLessonModal({ groupId, slotId, preset, onClose }: { groupId: string; slotId?: string; preset?: Preset; onClose: () => void }) {
  const q = useQuery({
    queryKey: ['move-options', groupId],
    queryFn: () => api.get<LessonMoveOptions>(`/groups/${groupId}/moves/options`),
    staleTime: 0,
  });
  return (
    <Modal title={t.title} onClose={onClose}>
      <ErrorText>{q.error?.message}</ErrorText>
      {q.isFetching && <Spinner />}
      {q.data && !q.isFetching && (q.data.lessons.length ? <MoveForm groupId={groupId} slotId={slotId} preset={preset} options={q.data} onClose={onClose} /> : <EmptyState bare small icon={CalendarX2} text={t.noLessons} />)}
    </Modal>
  );
}

/** Hafta jadvalidan: dars aniq, `to` — surib tanlangan kun va vaqt. */
export function MoveWeekLesson({ lesson: l, to, rooms, onRestore, onClose }: { lesson: WeekLesson; to?: MoveTo; rooms: Room[]; onRestore?: () => void; onClose: () => void }) {
  const { date: toDate, startTime, endTime } = to ?? l;
  const today = todayTashkent();
  return (
    <Modal title={l.groupName} onClose={onClose}>
      <MoveForm
        groupId={l.groupId}
        options={{ lessons: [{ slotId: l.slotId, date: l.fromDate, startTime: l.oldStart, endTime: l.oldEnd }], rooms }}
        // odatdagi xona yozilmaydi: guruh xonasi almashsa dars ham u bilan ketadi
        preset={{ toDate: toDate < today ? today : toDate, startTime, endTime, roomId: l.roomId === l.usualRoomId ? null : l.roomId }}
        dragged={!!to}
        now={`${day(l.date)} · ${l.startTime}–${l.endTime}${l.room ? ` · ${l.room.name}` : ''}`}
        onRestore={onRestore}
        onClose={onClose}
      />
    </Modal>
  );
}

/** Forma boshlang'ich qiymati: ko'chirilgan darsda — hozirgi yangi vaqti, aks holda asl vaqti (o'tgan bo'lsa bugun) */
const initial = (l: LessonMoveOptions['lessons'][number], today: string) =>
  l.moved ?? { toDate: l.date < today ? today : l.date, startTime: l.startTime, endTime: l.endTime };
const keyOf = (l: { slotId: string; date: string }) => `${l.slotId}|${l.date}`;

/** `now` — dars tanlangan (hafta jadvalidan), hozirgi vaqti matn bilan; `dragged` — yangi vaqt surib tanlangan, qayta yozilmaydi */
function MoveForm({ groupId, slotId, preset, options, now, dragged, onRestore, onClose }: { groupId: string; slotId?: string; preset?: Preset; options: LessonMoveOptions; now?: string; dragged?: boolean; onRestore?: () => void; onClose: () => void }) {
  const refresh = useRefresh();
  const today = todayTashkent();
  const { lessons, rooms } = options;
  const mine = lessons.filter((l) => !slotId || l.slotId === slotId);
  const first = mine.find((l) => l.date >= today && !l.moved) ?? mine[0] ?? lessons[0]!;
  const [key, setKey] = useState(keyOf(first));
  const [form, setForm] = useState({ ...initial(first, today), ...preset, roomId: preset?.roomId ?? '', reason: '' });
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  function pick(k: string) {
    const l = lessons.find((x) => keyOf(x) === k)!;
    setKey(k);
    setForm((f) => ({ ...f, ...initial(l, today) }));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const l = lessons.find((x) => keyOf(x) === key)!;
    const d = lessonMoveSchema.safeParse({ ...form, slotId: l.slotId, fromDate: l.date, roomId: form.roomId || null });
    if (!d.success) return setError(d.error.issues[0]?.message);
    setBusy(true);
    setError(undefined);
    try {
      await api.post(`/groups/${groupId}/moves`, d.data);
      toast.success(t.saved);
      refresh();
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <p className="text-sm text-ink-muted">{t.hint}</p>
      {now ? (
        <p className="rounded-xl bg-sand-50 px-4 py-3 text-sm ring-1 ring-sand-200">
          {uz.weekMoves.was}: <span className={cx('font-medium', dragged && 'text-ink-muted line-through')}>{now}</span>
          {dragged && (
            <span className="mt-1 block">
              {uz.weekMoves.becomes}: <span className="font-semibold text-brand-700">{`${day(form.toDate)} · ${form.startTime}–${form.endTime}`}</span>
            </span>
          )}
        </p>
      ) : (
        <Field label={t.lesson}>
          <Select value={key} onChange={(e) => pick(e.target.value)}>
            {lessons.map((l) => (
              <option key={keyOf(l)} value={keyOf(l)}>
                {`${uz.weekdays[weekdayOf(l.date)]}, ${formatDateOnly(l.date)} · ${l.startTime}–${l.endTime}${l.moved ? ` (${t.moved}: ${day(l.moved.toDate)})` : ''}`}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {!dragged && (
        <>
          <Field label={t.toDate}>
            <DateInput type="date" min={today} value={form.toDate} onChange={set('toDate')} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={uz.fields.startTime}>
              <DateInput type="time" value={form.startTime} onChange={set('startTime')} />
            </Field>
            <Field label={uz.fields.endTime}>
              <DateInput type="time" value={form.endTime} onChange={set('endTime')} />
            </Field>
          </div>
        </>
      )}
      <Field label={t.room}>
        <Select value={form.roomId} onChange={set('roomId')}>
          <option value="">{t.sameRoom}</option>
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t.reason} hint={t.reasonHint}>
        <Input value={form.reason} maxLength={200} onChange={set('reason')} />
      </Field>
      <ErrorText>{error}</ErrorText>
      <div className="flex flex-wrap justify-end gap-2">
        {onRestore && (
          <Button type="button" keepLabel variant="ghost" className="mr-auto" onClick={onRestore}>
            <Undo2 className="size-4" aria-hidden />
            {uz.weekMoves.restore}
          </Button>
        )}
        <Button type="button" variant="secondary" onClick={onClose}>
          {uz.common.cancel}
        </Button>
        <Button type="submit" disabled={busy}>
          {t.save}
        </Button>
      </div>
    </form>
  );
}
