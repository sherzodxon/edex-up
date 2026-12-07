'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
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
import { Button, ErrorText, PageHeader, Select } from '@/components/ui';
import { WeekGrid } from '@/components/week-grid';
import { api } from '@/lib/api';
import { fullName, useAll } from '@/lib/options';
import { ask, toast } from '@/components/feedback';

const f = uz.fields;
const weekdayOptions = [1, 2, 3, 4, 5, 6, 7].map((d) => ({ value: String(d), label: uz.weekdays[d] }));

export default function SchedulePage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState({ roomId: '', teacherId: '' });
  const [adding, setAdding] = useState(false);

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
      <WeekGrid
        items={items}
        onItemClick={(item) =>
          ask(`${item.title} · ${uz.weekdays[item.weekday]} ${item.startTime}–${item.endTime}\n\n${uz.admin.confirmDeleteSlot}`, () => remove.mutate(item.id))
        }
      />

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
