'use client';

import { ClipboardList, Pencil, Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { SeenButton, useReportViews, useViews } from './seen';
import {
  assignmentCreateSchema,
  assignmentUpdateSchema,
  formatBytes,
  formatDateTimeTashkent,
  gradeSchema,
  isoToTashkentLocal,
  uz,
  type Assignment,
  type MySubmission,
  type SubmissionRow,
} from '@edex/shared';
import { api, openDownload } from '@/lib/api';
import { fullName } from '@/lib/options';
import { EntityForm, type FieldDef } from '../entity-form';
import { Badge, Button, Card, EmptyState, ErrorText, Modal, Spinner } from '../ui';
import { FileButton } from './file-button';
import { confirmDelete, useLms } from './use-lms';
import { toast } from '@/components/feedback';

const t = uz.lms;
const MB = 1024 * 1024;
const fields: FieldDef[] = [
  { name: 'title', label: t.assignmentTitle },
  { name: 'description', label: t.description, type: 'textarea' },
  { name: 'dueAt', label: t.dueAt, type: 'datetime-local' },
  { name: 'maxSizeMb', label: t.maxSizeMb, type: 'number' },
  { name: 'aiHelp', label: uz.exam.homeworkAi, type: 'checkbox', hint: uz.exam.homeworkAiHint },
];

const isLate = (a: Assignment, s: MySubmission) => !!a.dueAt && new Date(s.submittedAt) > new Date(a.dueAt);

function SubmissionMeta({ a, s }: { a: Assignment; s: MySubmission }) {
  return (
    <span className="flex flex-wrap items-center gap-1.5 text-xs text-sand-500">
      <Badge tone="brand">{t.submitted}</Badge>
      {isLate(a, s) && <Badge tone="amber">{t.late}</Badge>}
      {s.grade !== null && <Badge tone="green">{`${t.graded}: ${s.grade}`}</Badge>}
      {formatDateTimeTashkent(s.submittedAt)} · {formatBytes(s.file.size)}
    </span>
  );
}

/** Ustoz: barcha o'quvchilar, topshiriq fayli va baholash. */
function SubmissionsModal({ groupId, a, onClose }: { groupId: string; a: Assignment; onClose: () => void }) {
  const base = `/groups/${groupId}/assignments/${a.id}/submissions`;
  const rows = useLms<SubmissionRow[]>(groupId, `/assignments/${a.id}/submissions`);
  const [grading, setGrading] = useState<MySubmission | null>(null);

  return (
    <Modal title={`${t.submissions}: ${a.title}`} onClose={onClose}>
      <ErrorText>{rows.error?.message}</ErrorText>
      {rows.isLoading && <Spinner />}
      <ul className="divide-y divide-sand-100">
        {rows.data?.map(({ student, submission: s }) => (
          <li key={student.id} className="space-y-1 py-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">{fullName(student)}</span>
              {s ? (
                <div className="flex gap-1">
                  <Button size="sm" variant="secondary" onClick={() => openDownload(`${base}/${s.id}/file-url`).catch(toast.error)}>
                    {t.download}
                  </Button>
                  <Button size="sm" onClick={() => setGrading(s)}>
                    {t.gradeAction}
                  </Button>
                </div>
              ) : (
                <Badge>{t.notSubmitted}</Badge>
              )}
            </div>
            {s && <SubmissionMeta a={a} s={s} />}
            {s?.feedback && <p className="text-xs text-ink-muted">{s.feedback}</p>}
            {s?.aiStatus && s.aiStatus !== 'NONE' && (
              <div className="rounded-xl bg-sand-50 p-3 text-xs text-ink-muted">
                <div className="mb-1 flex items-center gap-1.5 font-semibold text-ink">
                  <Sparkles className="size-3.5 text-brand-600" aria-hidden />
                  {`${uz.exam.homeworkAi}: ${uz.exam.aiStatus[s.aiStatus]}`}
                </div>
                {s.aiResult && (
                  <>
                    <p>{s.aiResult.summary}</p>
                    {s.aiResult.weaknesses.length > 0 && <p>{`${uz.exam.weaknesses}: ${s.aiResult.weaknesses.join('; ')}`}</p>}
                    {s.aiResult.suggestions.length > 0 && <p>{s.aiResult.suggestions.join('; ')}</p>}
                  </>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {grading && (
        <EntityForm
          title={t.gradeAction}
          fields={[
            { name: 'grade', label: t.grade, type: 'number' },
            { name: 'feedback', label: t.feedback, type: 'textarea' },
          ]}
          isEdit
          initial={{ grade: grading.grade === null ? '' : String(grading.grade), feedback: grading.feedback ?? '' }}
          schema={gradeSchema}
          onSubmit={async (data) => {
            await api.patch(`${base}/${grading.id}`, data);
            setGrading(null);
            rows.refresh();
          }}
          onClose={() => setGrading(null)}
        />
      )}
    </Modal>
  );
}

export function Assignments({ groupId, staff }: { groupId: string; staff: boolean }) {
  const list = useLms<Assignment[]>(groupId, '/assignments');
  const [editing, setEditing] = useState<Assignment | 'new' | null>(null);
  const [viewing, setViewing] = useState<Assignment | null>(null);
  const base = `/groups/${groupId}/assignments`;
  const views = useViews(groupId, 'ASSIGNMENT', staff);
  useReportViews(groupId, 'ASSIGNMENT', list.data?.map((a) => a.id), !staff);

  return (
    <div className="space-y-3">
      {staff && (
        <div className="flex justify-end">
          <Button onClick={() => setEditing('new')}>{t.newAssignment}</Button>
        </div>
      )}
      <ErrorText>{list.error?.message}</ErrorText>
      {list.isLoading && <Spinner />}
      {list.data?.length === 0 && <EmptyState icon={ClipboardList} text={t.noAssignments} />}

      {list.data?.map((a) => {
        const mine = a.submissions?.[0];
        return (
          <Card key={a.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <h3 className="font-semibold">{a.title}</h3>
                <p className="text-xs text-sand-500">
                  {a.dueAt && `${t.dueAt}: ${formatDateTimeTashkent(a.dueAt)} · `}
                  {t.zipHint(a.maxSizeMb)}
                  {staff && ` · ${t.submissions}: ${a._count.submissions}`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {staff && <SeenButton views={views.data} itemId={a.id} title={a.title} />}
                {staff ? (
                  <>
                    <Button size="sm" onClick={() => setViewing(a)}>
                      {t.submissions}
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => setEditing(a)}>
                      <Pencil className="size-3.5" aria-hidden />
                      {uz.common.edit}
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => confirmDelete(`${base}/${a.id}`, list.refresh)}>
                      <Trash2 className="size-3.5" aria-hidden />
                      {uz.common.delete}
                    </Button>
                  </>
                ) : (
                  mine?.grade == null && (
                    <FileButton
                      label={mine ? t.resubmitZip : t.submitZip}
                      variant={mine ? 'secondary' : 'primary'}
                      accept=".zip,application/zip"
                      endpoint={`${base}/${a.id}/submission`}
                      maxBytes={a.maxSizeMb * MB}
                      onDone={list.refresh}
                    />
                  )
                )}
              </div>
            </div>
            {a.description && <p className="mt-2 text-sm whitespace-pre-line text-ink-soft">{a.description}</p>}
            {mine && (
              <div className="mt-3 space-y-1 rounded-xl bg-sand-50 p-3">
                <SubmissionMeta a={a} s={mine} />
                {mine.grade !== null && (
                  <p className="text-sm">
                    {t.yourGrade}: <b>{mine.grade}</b>
                    {mine.feedback && <span className="block text-ink-muted">{mine.feedback}</span>}
                  </p>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => openDownload(`${base}/${a.id}/submissions/${mine.id}/file-url`).catch(toast.error)}
                >
                  {t.download}: {mine.file.originalName}
                </Button>
              </div>
            )}
          </Card>
        );
      })}

      {editing && (
        <EntityForm
          title={editing === 'new' ? t.newAssignment : uz.common.edit}
          fields={fields}
          isEdit={editing !== 'new'}
          initial={
            editing === 'new'
              ? { maxSizeMb: '10', aiHelp: false }
              : {
                  title: editing.title,
                  description: editing.description ?? '',
                  dueAt: isoToTashkentLocal(editing.dueAt),
                  maxSizeMb: String(editing.maxSizeMb),
                  aiHelp: editing.aiHelp,
                }
          }
          schema={editing === 'new' ? assignmentCreateSchema : assignmentUpdateSchema}
          onSubmit={async (data) => {
            if (editing === 'new') await api.post(base, data);
            else await api.patch(`${base}/${editing.id}`, data);
            setEditing(null);
            list.refresh();
          }}
          onClose={() => setEditing(null)}
        />
      )}
      {viewing && <SubmissionsModal groupId={groupId} a={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}
