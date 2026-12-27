'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarX2, Download, Plus, Undo2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  busyShare,
  EVEN_DAYS,
  ODD_DAYS,
  scheduleSlotCreateSchema,
  todayTashkent,
  uz,
  weekdayOf,
  type GroupRow,
  type Person,
  type Room,
  type ScheduleItem,
  type TeacherRow,
} from '@edex/shared';
import { EntityForm } from '@/components/entity-form';
import { toast } from '@/components/feedback';
import { LessonMoves, MoveLessonModal } from '@/components/lesson-moves';
import { courseTones, teacherOf, toLessons, toLive, type Change, type Lesson } from '@/components/schedule/model';
import { CardBody, RoomGrid } from '@/components/schedule/room-grid';
import { SlotModal } from '@/components/schedule/slot-modal';
import { CLOSE, OPEN } from '@/components/schedule/time-grid';
import { WeekCalendar } from '@/components/schedule/week-calendar';
import { Button, cx, EmptyState, ErrorText, Input, PageHeader, Select, Skeleton } from '@/components/ui';
import { api, downloadFile } from '@/lib/api';
import { fullName, useAll } from '@/lib/options';

const f = uz.fields;
const t = uz.roomGrid;
const WEEK = [1, 2, 3, 4, 5, 6, 7] as const;
const weekdayOptions = WEEK.map((d) => ({ value: String(d), label: uz.weekdays[d] }));
type View = 'ODD' | 'EVEN' | 'WEEK' | (typeof WEEK)[number];
const VIEWS: { key: View; label: string }[] = [
  { key: 'ODD', label: t.odd },
  { key: 'EVEN', label: t.even },
  ...WEEK.map((d) => ({ key: d, label: uz.weekdaysShort[d] })),
  { key: 'WEEK', label: t.week },
];
const daysOf = (v: View): readonly number[] => (v === 'ODD' ? ODD_DAYS : v === 'EVEN' ? EVEN_DAYS : v === 'WEEK' ? WEEK : [v]);

const showTab = (el: HTMLElement | null) => {
  const box = el?.parentElement;
  if (el && box) box.scrollLeft = el.offsetLeft - box.offsetLeft - (box.clientWidth - el.offsetWidth) / 2;
};

export default function SchedulePage() {
  const qc = useQueryClient();
  const today = weekdayOf(todayTashkent());
  const [view, setView] = useState<View>(today as View);
  const [filter, setFilter] = useState({ q: '', roomId: '', teacherId: '', courseId: '' });
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState<{ lesson: Lesson; change?: Change } | null>(null);
  const [once, setOnce] = useState<{ groupId: string; slotId: string; preset: Change } | null>(null);
  const [history, setHistory] = useState<{ ids: string[]; old: Change }[]>([]);

  const rooms = useAll<Room>('/admin/rooms');
  const teachers = useAll<TeacherRow>('/admin/teachers');
  const assistants = (teachers.data ?? []).filter((x) => x.teacherProfile?.isAssistant);
  const groups = useAll<GroupRow>('/admin/groups', '&status=ACTIVE');
  // to'qnashuv va bandlik uchun hammasi olinadi, filtr shu yerda
  const slots = useQuery({ queryKey: ['/admin/schedule'], queryFn: () => api.get<ScheduleItem[]>('/admin/schedule') });
  const all = useMemo(() => (slots.data ?? []).map(toLive), [slots.data]);
  const tone = useMemo(() => courseTones((slots.data ?? []).map((s) => s.group.course?.id)), [slots.data]);

  const undo = useMutation({
    mutationFn: ({ ids, old }: { ids: string[]; old: Change }) => api.patch('/admin/schedule', { ids, ...old }),
    onSuccess: () => {
      toast.success(t.undone);
      setHistory((h) => h.slice(0, -1));
      void qc.invalidateQueries();
    },
    onError: toast.error,
  });

  const days = daysOf(view);
  const q = filter.q.trim().toLowerCase();
  const onDays = all.filter((s) => days.includes(s.weekday));
  const fits = (l: { roomId: string | null; teacherId: string | null; groupTeacherId: string | null; groupName: string; course: { name: string } | null; teacher: Person | null }) =>
    (!filter.roomId || l.roomId === filter.roomId) &&
    // yordamchi o'tadigan dars guruh ustozi bo'yicha ham topiladi
    (!filter.teacherId || l.teacherId === filter.teacherId || l.groupTeacherId === filter.teacherId) &&
    (!q || [l.groupName, l.course?.name, l.teacher && fullName(l.teacher)].some((x) => x?.toLowerCase().includes(q)));
  const matched = onDays.filter((s) => fits({ ...s, course: s.item.group.course, teacher: teacherOf(s.item), groupTeacherId: s.item.group.teacher?.id ?? null }));
  const courses = [...new Map(matched.flatMap((s) => (s.item.group.course ? [[s.item.group.course.id, s.item.group.course.name] as const] : []))).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const groupCount = (courseId?: string) => new Set(matched.filter((s) => !courseId || s.item.group.course?.id === courseId).map((s) => s.groupId)).size;
  const shown = matched.filter((s) => !filter.courseId || s.item.group.course?.id === filter.courseId);
  const lessons = toLessons(shown);
  const list = (rooms.data ?? []).filter((r) => !filter.roomId || r.id === filter.roomId);
  const students = [...new Map(onDays.map((s) => [s.groupId, s.item.group.students])).values()].reduce((a, b) => a + b, 0);
  const busy = rooms.data?.length ? rooms.data.reduce((a, r) => a + busyShare(all.filter((s) => s.roomId === r.id), days, OPEN, CLOSE), 0) / rooms.data.length : 0;

  /** Oynada guruhning shu vaqtdagi hamma kunlari tanlanadigan bo'lib chiqadi */
  const open = (l: { slots: { id: string }[] }, change?: Change) => {
    const lesson = toLessons(all).find((x) => x.slots.some((s) => s.id === l.slots[0].id));
    if (lesson) setPicked({ lesson, change });
  };

  return (
    <>
      <PageHeader
        title={uz.nav.schedule}
        actions={
          <>
            {history.length > 0 && (
              <Button variant="secondary" title={t.undo} disabled={undo.isPending} onClick={() => undo.mutate(history[history.length - 1])}>
                <Undo2 className="size-4" aria-hidden />
                {t.undo}
              </Button>
            )}
            <Button variant="secondary" title={t.excelHint} onClick={() => downloadFile('/admin/schedule/export', `dars-jadvali-${todayTashkent()}.xlsx`).catch(toast.error)}>
              <Download className="size-4" aria-hidden />
              {uz.reports.excel}
            </Button>
            <Button onClick={() => setAdding(true)}>
              <Plus className="size-4" aria-hidden />
              {uz.admin.newSlot}
            </Button>
          </>
        }
      />

      <div role="tablist" aria-label={t.days} className="scrollbar-thin mb-3 flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl bg-sand-100 p-1">
        {VIEWS.map((v) => (
          <button
            key={v.key}
            type="button"
            role="tab"
            aria-selected={v.key === view}
            // telefonda tanlangan kun ekrandan chiqib qolmasin
            ref={v.key === view ? showTab : undefined}
            onClick={() => setView(v.key)}
            className={cx('relative min-h-10 shrink-0 rounded-lg px-3 text-sm font-medium transition-colors', v.key === view ? 'bg-white text-ink shadow-sm' : 'text-ink-muted hover:text-ink')}
          >
            {v.label}
            {v.key === today && <span title={t.today} className="absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full bg-brand-600" />}
          </button>
        ))}
      </div>

      <div className="mb-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Input className="max-sm:col-span-2 sm:max-w-64" placeholder={t.search} aria-label={t.search} value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} />
        <Select className="sm:max-w-52" aria-label={uz.admin.byTeacher} value={filter.teacherId} onChange={(e) => setFilter({ ...filter, teacherId: e.target.value })}>
          <option value="">
            {uz.admin.byTeacher}: {uz.common.all}
          </option>
          {teachers.data?.map((x) => (
            <option key={x.id} value={x.id}>
              {fullName(x)}
            </option>
          ))}
        </Select>
        <Select className="sm:max-w-52" aria-label={uz.admin.byRoom} value={filter.roomId} onChange={(e) => setFilter({ ...filter, roomId: e.target.value })}>
          <option value="">
            {uz.admin.byRoom}: {uz.common.all}
          </option>
          {rooms.data?.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </Select>
      </div>

      {courses.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {courses.map(([id, name]) => {
            const on = filter.courseId === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={on}
                onClick={() => setFilter({ ...filter, courseId: on ? '' : id })}
                className={cx('inline-flex min-h-9 items-center gap-2 rounded-full px-3 text-sm ring-1 transition-colors', on ? 'bg-ink text-white ring-ink' : 'bg-white text-ink-soft ring-sand-200 hover:bg-sand-50')}
              >
                <span className={cx('size-2 rounded-full', tone(id).dot)} aria-hidden />
                {name}
                <span className="tabular-nums opacity-70">{groupCount(id)}</span>
              </button>
            );
          })}
        </div>
      )}

      <ErrorText>{slots.error?.message ?? rooms.error?.message}</ErrorText>
      {view !== 'WEEK' && <LessonMoves canManage />}

      {slots.isLoading || rooms.isLoading ? (
        <Skeleton kind="board" />
      ) : view === 'WEEK' ? (
        <>
          <WeekCalendar
            path="/admin/schedule/week"
            tone={tone}
            fits={(l) => fits(l) && (!filter.courseId || l.course?.id === filter.courseId)}
          />
          <div className="mt-4">
            <LessonMoves canManage />
          </div>
        </>
      ) : (
        <>
          {!lessons.length && <EmptyState small icon={CalendarX2} text={t.empty} />}
          {list.length > 0 && (lessons.length > 0 || !filter.q) && <RoomGrid rooms={list} days={days} lessons={lessons} all={all} tone={tone} onOpen={open} />}
          {/* telefonda keng jadval o'rniga xonalar ro'yxati */}
          <div className="space-y-4 sm:hidden">
            {[...list.map((r) => ({ ...r, id: r.id as string | null })), { id: null, name: t.noRoom, capacity: null }].map((r) => {
              const mine = lessons.filter((l) => l.roomId === r.id).sort((a, b) => a.startTime.localeCompare(b.startTime));
              return (
                mine.length > 0 && (
                  <section key={r.id ?? 'none'}>
                    <h2 className="mb-2 flex items-baseline justify-between gap-3 font-semibold">
                      {r.name}
                      {r.id && <span className="text-xs font-normal text-ink-muted">{t.busy(Math.round(busyShare(all.filter((s) => s.roomId === r.id), days, OPEN, CLOSE) * 100))}</span>}
                    </h2>
                    <ul className="space-y-2">
                      {mine.map((l) => (
                        <li key={l.key}>
                          <button type="button" onClick={() => open(l)} className="block h-24 w-full text-left">
                            <CardBody lesson={l} tone={tone(l.item.group.course?.id)} seats={r.capacity} days={days} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                )
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap justify-between gap-x-6 gap-y-1 text-xs text-ink-muted">
            <span>{t.summary(new Set(onDays.map((s) => s.groupId)).size, students, Math.round(busy * 100))}</span>
            <span className="max-sm:hidden">{t.help}</span>
          </div>
        </>
      )}

      {picked && (
        <SlotModal
          lesson={picked.lesson}
          change={picked.change}
          rooms={rooms.data ?? []}
          all={all}
          onSaved={(ids, old) => setHistory((h) => [...h, { ids, old }])}
          onOnce={(slotId, preset) => {
            setOnce({ groupId: picked.lesson.item.groupId, slotId, preset });
            setPicked(null);
          }}
          onClose={() => setPicked(null)}
        />
      )}
      {once && <MoveLessonModal {...once} onClose={() => setOnce(null)} />}

      {adding && (
        <EntityForm
          title={uz.admin.newSlot}
          fields={[
            { name: 'groupId', label: f.group, type: 'select', options: (groups.data ?? []).map((g) => ({ value: g.id, label: `${g.name} · ${(g.course?.name ?? uz.lms.noCourse)}` })) },
            { name: 'weekday', label: f.weekday, type: 'select', numeric: true, options: weekdayOptions },
            { name: 'startTime', label: f.startTime, type: 'time' },
            { name: 'endTime', label: f.endTime, type: 'time' },
            { name: 'roomId', label: f.room, type: 'select', hint: uz.admin.slotRoomHint, options: (rooms.data ?? []).map((r) => ({ value: r.id, label: r.name })) },
            ...(assistants.length
              ? [{ name: 'assistantId', label: uz.assistant.slotAssistant, type: 'select' as const, hint: uz.assistant.slotAssistantHint, options: assistants.map((a) => ({ value: a.id, label: fullName(a) })) }]
              : []),
          ]}
          initial={{ weekday: String(days.length < 7 ? days[0] : 1), startTime: '14:00', endTime: '16:00' }}
          schema={scheduleSlotCreateSchema}
          onSubmit={async (data) => {
            await api.post('/admin/schedule', data);
            setAdding(false);
            void qc.invalidateQueries({ queryKey: ['/admin/schedule'] });
          }}
          onClose={() => setAdding(false)}
        />
      )}
    </>
  );
}
