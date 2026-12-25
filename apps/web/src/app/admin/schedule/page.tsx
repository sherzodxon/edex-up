'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  scheduleSlotCreateSchema,
  toQuery,
  uz,
  type GroupRow,
  type Room,
  type ScheduleItem,
  type TeacherRow,
} from '@edex/shared';
import { EntityForm } from '@/components/entity-form';
import { Button, ErrorText, Modal, PageHeader, Select } from '@/components/ui';
import { LessonMoves, MoveLessonModal } from '@/components/lesson-moves';
import { WeekGrid } from '@/components/week-grid';
import { api } from '@/lib/api';
import { fullName, useAll } from '@/lib/options';
import { ask, toast } from '@/components/feedback';

const f = uz.fields;
const weekdayOptions = [1, 2, 3, 4, 5, 6, 7].map((d) => ({ value: String(d), label: uz.weekdays[d] }));

const label = (s: ScheduleItem) => `${s.group.name} · ${uz.weekdays[s.weekday]} ${s.startTime}–${s.endTime}`;

export default function SchedulePage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState({ roomId: '', teacherId: '' });
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState<ScheduleItem | null>(null);
  const [moving, setMoving] = useState<ScheduleItem | null>(null);

  const rooms = useAll<Room>('/admin/rooms');
  const teachers = useAll<TeacherRow>('/admin/teachers');
  const assistants = (teachers.data ?? []).filter((t) => t.teacherProfile?.isAssistant);
  const groups = useAll<GroupRow>('/admin/groups', '&status=ACTIVE');
  const slots = useQuery({
    queryKey: ['/admin/schedule', filter],
    queryFn: () => api.get<ScheduleItem[]>('/admin/schedule' + toQuery(filter)),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['/admin/schedule'] });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/admin/schedule/${id}`),
    onSuccess: refresh,
    onError: toast.error,
  });

  const items = (slots.data ?? []).map((s) => ({
    id: s.id,
    weekday: s.weekday,
    startTime: s.startTime,
    endTime: s.endTime,
    title: s.group.name,
    // yordamchi o'tadigan dars — uning ismi
    subtitle: `${fullName(s.assistant ?? s.group.teacher)}${s.assistant ? ` (${uz.assistant.badge})` : ''} · ${s.room?.name ?? s.group.room?.name ?? uz.common.none}`,
    colorKey: s.group.id,
  }));

  return (
    <>
      <PageHeader title={uz.nav.schedule} actions={<Button onClick={() => setAdding(true)}><Plus className="size-4" aria-hidden />{uz.admin.newSlot}</Button>} />

      <div className="mb-3 flex flex-wrap gap-2">
        <Select
          className="sm:max-w-56"
          aria-label={uz.admin.byRoom}
          value={filter.roomId}
          onChange={(e) => setFilter({ ...filter, roomId: e.target.value })}
        >
          <option value="">
            {uz.admin.byRoom}: {uz.common.all}
          </option>
          {rooms.data?.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </Select>
        <Select
          className="sm:max-w-56"
          aria-label={uz.admin.byTeacher}
          value={filter.teacherId}
          onChange={(e) => setFilter({ ...filter, teacherId: e.target.value })}
        >
          <option value="">
            {uz.admin.byTeacher}: {uz.common.all}
          </option>
          {teachers.data?.map((t) => (
            <option key={t.id} value={t.id}>
              {fullName(t)}
            </option>
          ))}
        </Select>
      </div>

      <ErrorText>{slots.error?.message}</ErrorText>
      <LessonMoves canManage />
      <WeekGrid items={items} onItemClick={(item) => setPicked(slots.data?.find((s) => s.id === item.id) ?? null)} />

      {picked && (
        <Modal title={label(picked)} onClose={() => setPicked(null)}>
          <p className="mb-4 text-sm text-ink-muted">{uz.lessonMove.slotHint}</p>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button
              keepLabel
              variant="destructive"
              onClick={() => {
                setPicked(null);
                ask(`${label(picked)}\n\n${uz.admin.confirmDeleteSlot}`, () => remove.mutate(picked.id));
              }}
            >
              <Trash2 className="size-4" aria-hidden />
              {uz.lessonMove.remove}
            </Button>
            <Button
              keepLabel
              onClick={() => {
                setPicked(null);
                setMoving(picked);
              }}
            >
              <CalendarClock className="size-4" aria-hidden />
              {uz.lessonMove.button}
            </Button>
          </div>
        </Modal>
      )}
      {moving && <MoveLessonModal groupId={moving.group.id} slotId={moving.id} onClose={() => setMoving(null)} />}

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
          initial={{ weekday: '1', startTime: '14:00', endTime: '16:00' }}
          schema={scheduleSlotCreateSchema}
          onSubmit={async (data) => {
            await api.post('/admin/schedule', data);
            setAdding(false);
            refresh();
          }}
          onClose={() => setAdding(false)}
        />
      )}
    </>
  );
}
