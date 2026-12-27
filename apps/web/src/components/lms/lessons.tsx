'use client';

import { BookOpen, FileText, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { formatBytes, lessonCreateSchema, lessonUpdateSchema, uz, type Lesson } from '@edex/shared';
import { api } from '@/lib/api';
import { EntityForm, type FieldDef } from '../entity-form';
import { Button, Card, EmptyState, ErrorText, Skeleton } from '../ui';
import { LessonVideo, VideoButtons } from './lesson-video';
import { SeenButton, useReportViews, useViews } from './seen';
import { confirmDelete, useLms } from './use-lms';

const t = uz.lms;
const fields: FieldDef[] = [
  { name: 'title', label: t.lessonTitle },
  { name: 'body', label: t.lessonBody, type: 'textarea', hint: t.videoOptional },
  { name: 'position', label: t.position, type: 'number' },
];

export function Lessons({ groupId, staff }: { groupId: string; staff: boolean }) {
  const lessons = useLms<Lesson[]>(groupId, '/lessons');
  const [editing, setEditing] = useState<Lesson | 'new' | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const base = `/groups/${groupId}/lessons`;
  const views = useViews(groupId, 'LESSON', staff);
  // matnli darslar ro'yxatda o'qiladi; video darslar video ochilganda serverda belgilanadi
  useReportViews(groupId, 'LESSON', lessons.data?.filter((l) => !l.videoFile).map((l) => l.id), !staff);

  return (
    <div className="space-y-3">
      {staff && (
        <div className="flex justify-end">
          <Button onClick={() => setEditing('new')}><Plus className="size-4" aria-hidden />{t.newLesson}</Button>
        </div>
      )}
      <ErrorText>{lessons.error?.message}</ErrorText>
      {lessons.isLoading && <Skeleton />}
      {lessons.data?.length === 0 && <EmptyState icon={BookOpen} text={t.noLessons} hint={staff ? t.videoOptional : undefined} />}

      {lessons.data?.map((l, i) => (
        <Card key={l.id}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-semibold">
                <span className="mr-2 text-sand-400">{i + 1}.</span>
                {l.title}
              </h3>
              {l.videoFile ? (
                staff && <p className="text-xs text-sand-500">{`${l.videoFile.originalName} · ${formatBytes(l.videoFile.size)}`}</p>
              ) : (
                <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-sand-100 px-2 py-0.5 text-xs text-ink-muted">
                  <FileText className="size-3" aria-hidden />
                  {t.textLesson}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {staff && <SeenButton views={views.data} itemId={l.id} title={l.title} />}
              {l.videoFile && (
                <Button size="sm" onClick={() => setOpen(open === l.id ? null : l.id)}>
                  {open === l.id ? t.hide : t.watch}
                </Button>
              )}
              {staff && (
                <>
                  <VideoButtons video={l.videoFile} endpoint={`${base}/${l.id}/video`} onDone={lessons.refresh} />
                  <Button size="sm" variant="secondary" onClick={() => setEditing(l)}>
                    <Pencil className="size-3.5" aria-hidden />
                    {uz.common.edit}
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => confirmDelete(`${base}/${l.id}`, lessons.refresh)}>
                    <Trash2 className="size-3.5" aria-hidden />
                    {uz.common.delete}
                  </Button>
                </>
              )}
            </div>
          </div>
          {l.body && <p className="mt-2 text-sm whitespace-pre-line text-ink-soft">{l.body}</p>}
          {open === l.id && (
            <div className="mt-3">
              <LessonVideo endpoint={`${base}/${l.id}/video-url`} />
            </div>
          )}
        </Card>
      ))}

      {editing && (
        <EntityForm
          title={editing === 'new' ? t.newLesson : uz.common.edit}
          fields={fields}
          isEdit={editing !== 'new'}
          initial={editing === 'new' ? {} : { title: editing.title, body: editing.body ?? '', position: String(editing.position) }}
          schema={editing === 'new' ? lessonCreateSchema : lessonUpdateSchema}
          onSubmit={async (data) => {
            if (editing === 'new') await api.post(base, data);
            else await api.patch(`${base}/${editing.id}`, data);
            setEditing(null);
            lessons.refresh();
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
