'use client';

import { CheckCheck, ClipboardList, Copy, Lock, LockOpen, Pencil, Plus, Trash2 } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { SeenButton, useReportViews, useViews } from './seen';
import { gradeSchema, submissionsClosed, uz, type Assignment, type MySubmission, type SimilarityPair, type SubmissionRow } from '@edex/shared';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';
import { toast } from '../feedback';
import { EntityForm } from '../entity-form';
import { AssignmentForm, AssignmentMeta, Materials, StudentSubmit, SubmissionView } from './assignment-parts';
import { Badge, Button, Card, EmptyState, ErrorText, Modal, Skeleton } from '../ui';
import { Chips, PERCENTS } from './journal';
import { confirmDelete, useLms } from './use-lms';

const t = uz.lms;
/** AI hali ishlayapti — natija chiqquncha so'rab turamiz */
const aiBusy = (s: MySubmission | null | undefined) => s?.aiStatus === 'PENDING' || s?.aiStatus === 'RUNNING';

/** Ustoz: o'xshash topshiriqlar juftlari (ko'chirmachilik ehtimoli) */
function SimilarityModal({ groupId, a, onClose }: { groupId: string; a: Assignment; onClose: () => void }) {
  const pairs = useLms<SimilarityPair[]>(groupId, `/assignments/${a.id}/similarity`);
  return (
    <Modal title={uz.task.similarityTitle} onClose={onClose}>
      <p className="mb-3 text-xs text-ink-muted">{uz.task.similarityHint}</p>
      <ErrorText>{pairs.error?.message}</ErrorText>
      {pairs.isLoading && <Skeleton kind="rows" />}
      {pairs.data?.length === 0 && <EmptyState icon={Copy} text={uz.task.similarityNone} bare small />}
      <ul className="divide-y divide-sand-100">
        {pairs.data?.map((p) => (
          <li key={`${p.a.id}-${p.b.id}`} className="flex items-center justify-between gap-2 py-2 text-sm">
            <span>{`${fullName(p.a)} · ${fullName(p.b)}`}</span>
            <Badge tone={p.percent >= 80 ? 'red' : 'amber'}>{`${p.percent}%`}</Badge>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

/** Ustoz: barcha o'quvchilar, topshiriq fayli va baholash. */
function SubmissionsModal({ groupId, a, onClose }: { groupId: string; a: Assignment; onClose: () => void }) {
  const base = `/groups/${groupId}/assignments/${a.id}/submissions`;
  const rows = useLms<SubmissionRow[]>(groupId, `/assignments/${a.id}/submissions`, true, (d) => !!d?.some((r) => aiBusy(r.submission)));
  const qc = useQueryClient();
  const [grading, setGrading] = useState<MySubmission | null>(null);
  const [similar, setSimilar] = useState(false);
  // ochilgandagi tartib saqlanadi: baholangan ish shu zahoti pastga sakrab ketmasin
  const [first, setFirst] = useState<Set<string> | null>(null);
  if (!first && rows.data) setFirst(new Set(rows.data.filter((r) => r.submission?.grade != null).map((r) => r.student.id)));
  const list = rows.data ?? [];
  const order = [
    list.filter((r) => r.submission && !first?.has(r.student.id)),
    list.filter((r) => r.submission && first?.has(r.student.id)),
    list.filter((r) => !r.submission),
  ];
  const stats = [list.filter((r) => r.submission && r.submission.grade === null).length, list.filter((r) => r.submission && r.submission.grade !== null).length, order[2].length] as const;

  async function grade(s: MySubmission, value: number | null) {
    try {
      await api.patch(`${base}/${s.id}`, { grade: value });
      rows.refresh();
      void qc.invalidateQueries({ queryKey: ['/teacher/to-grade'] });
    } catch (e) {
      toast.error(e);
    }
  }

  return (
    <Modal title={`${t.submissions}: ${a.title}`} onClose={onClose} wide>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">{rows.data && t.submissionStats(...stats)}</p>
        <Button size="sm" variant="secondary" className="shrink-0" onClick={() => setSimilar(true)}>
          <Copy className="size-3.5" aria-hidden />
          {uz.task.similarity}
        </Button>
      </div>
      <ErrorText>{rows.error?.message}</ErrorText>
      {rows.isLoading && <Skeleton kind="rows" />}
      <ul className="divide-y divide-sand-100">
        {order.flat().map(({ student, submission: s }) => (
          <li key={student.id} className="space-y-2 py-4 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-base font-medium">{fullName(student)}</span>
              {!s && <Badge>{t.notSubmitted}</Badge>}
            </div>
            {s && <SubmissionView s={s} downloadUrl={`${base}/${s.id}/file-url`} criteria={a.criteria} />}
            {s?.feedback && <p className="text-xs text-ink-muted">{s.feedback}</p>}
            {s && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {s.grade === null && s.aiResult?.percent !== undefined && (
                  <Button size="sm" keepLabel onClick={() => void grade(s, s.aiResult!.percent!)}>
                    <CheckCheck className="size-4" aria-hidden />
                    {t.gradeAi(s.aiResult.percent)}
                  </Button>
                )}
                <Chips label={`${t.grade}: ${fullName(student)}`} values={PERCENTS} max={100} value={s.grade} suffix="%" onPick={(v) => void grade(s, v)} />
                <Button size="sm" variant="ghost" keepLabel onClick={() => setGrading(s)}>
                  <Pencil className="size-3.5" aria-hidden />
                  {t.gradeExact}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {similar && <SimilarityModal groupId={groupId} a={a} onClose={() => setSimilar(false)} />}
      {grading && (
        <EntityForm
          title={t.gradeAction}
          fields={[
            { name: 'grade', label: t.grade, type: 'number' },
            { name: 'feedback', label: t.feedback, type: 'textarea' },
          ]}
          isEdit
          // baholanmagan bo'lsa — AI taklifi bilan (ustoz o'zgartiradi)
          initial={{ grade: grading.grade === null ? (grading.aiResult?.percent !== undefined ? String(grading.aiResult.percent) : '') : String(grading.grade), feedback: grading.feedback ?? grading.aiResult?.summary ?? '' }}
          schema={gradeSchema}
          onSubmit={async (data) => {
            await api.patch(`${base}/${grading.id}`, data);
            setGrading(null);
            rows.refresh();
            void qc.invalidateQueries({ queryKey: ['/teacher/to-grade'] });
          }}
          onClose={() => setGrading(null)}
        />
      )}
    </Modal>
  );
}

export function Assignments({ groupId, staff, language }: { groupId: string; staff: boolean; /** til kursi: matn va rasm, kod formatlarisiz */ language: boolean }) {
  const list = useLms<Assignment[]>(groupId, '/assignments', true, (d) => !staff && !!d?.some((a) => aiBusy(a.submissions?.[0])));
  const [editing, setEditing] = useState<Assignment | 'new' | null>(null);
  const [copying, setCopying] = useState<Assignment | null>(null);
  const [picked, setViewing] = useState<Assignment | null>(null);
  // bosh sahifadagi «Baholanmagan ishlar»dan kelinsa topshiriqlar darhol ochiladi
  const [asked, setAsked] = useState(useSearchParams().get('open'));
  const viewing = picked ?? (staff && asked ? list.data?.find((a) => a.id === asked) : null);
  const base = `/groups/${groupId}/assignments`;
  async function setAccept(a: Assignment, acceptLate: boolean) {
    try {
      await api.patch(`${base}/${a.id}`, { acceptLate });
      toast.success(acceptLate ? uz.task.reopenedNow : uz.task.closedNow);
      list.refresh();
    } catch (e) {
      toast.error(e);
    }
  }
  const views = useViews(groupId, 'ASSIGNMENT', staff);
  useReportViews(groupId, 'ASSIGNMENT', list.data?.map((a) => a.id), !staff);

  return (
    <div className="space-y-3">
      {staff && (
        <div className="flex justify-end">
          <Button onClick={() => setEditing('new')}><Plus className="size-4" aria-hidden />{t.newAssignment}</Button>
        </div>
      )}
      <ErrorText>{list.error?.message}</ErrorText>
      {list.isLoading && <Skeleton />}
      {list.data?.length === 0 && <EmptyState icon={ClipboardList} text={t.noAssignments} />}

      {list.data?.map((a) => {
        const mine = a.submissions?.[0];
        return (
          <Card key={a.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <h3 className="font-semibold">{a.title}</h3>
                <AssignmentMeta a={a} />
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {staff && <SeenButton views={views.data} itemId={a.id} title={a.title} />}
                {staff ? (
                  <>
                    {a.checkMode !== 'IN_CLASS' && (
                      <Button size="sm" onClick={() => setViewing(a)}>
                        {`${t.submissions}: ${a._count.submissions}`}
                      </Button>
                    )}
                    {a.checkMode !== 'IN_CLASS' && !!a.toGrade && <Badge tone="amber">{uz.toGrade.count(a.toGrade)}</Badge>}
                    {/* muddat hali kelmagan bo'lsa yopish — forma sozlamasida */}
                    {a.checkMode !== 'IN_CLASS' && (!a.dueAt || new Date(a.dueAt) < new Date()) && (
                      <Button size="sm" variant="secondary" onClick={() => void setAccept(a, submissionsClosed(a))}>
                        {submissionsClosed(a) ? <LockOpen className="size-3.5" aria-hidden /> : <Lock className="size-3.5" aria-hidden />}
                        {submissionsClosed(a) ? uz.task.reopen : uz.task.close}
                      </Button>
                    )}
                    <Button size="sm" variant="secondary" onClick={() => setEditing(a)}>
                      <Pencil className="size-3.5" aria-hidden />
                      {uz.common.edit}
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => setCopying(a)}>
                      <Copy className="size-3.5" aria-hidden />
                      {t.copyAssignment}
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => confirmDelete(`${base}/${a.id}`, list.refresh)}>
                      <Trash2 className="size-3.5" aria-hidden />
                      {uz.common.delete}
                    </Button>
                  </>
                ) : null}
              </div>
            </div>
            {a.description && <p className="mt-2 text-sm whitespace-pre-line text-ink-soft">{a.description}</p>}
            <Materials a={a} base={base} staff={staff && (a.checkMode !== 'IN_CLASS' || a.attachments.length > 0)} onChange={list.refresh} />
            {staff && a.checkMode === 'IN_CLASS' && <p className="mt-2 text-xs text-ink-muted">{uz.task.inClassGrade}</p>}
            {!staff && <StudentSubmit a={a} mine={mine} base={base} onChange={list.refresh} />}
          </Card>
        );
      })}

      {(editing || copying) && (
        <AssignmentForm
          base={base}
          language={language}
          editing={editing === 'new' ? null : editing}
          copyOf={copying}
          onClose={() => {
            setEditing(null);
            setCopying(null);
          }}
          onSaved={() => {
            setEditing(null);
            setCopying(null);
            list.refresh();
          }}
        />
      )}
      {viewing && <SubmissionsModal groupId={groupId} a={viewing} onClose={() => { setViewing(null); setAsked(null); }} />}
    </div>
  );
}
