'use client';

import { Code2, Library, Monitor, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FOUNDATION_SECTIONS, uz, type FoundationBank, type FoundationBankQuestion, type FoundationSection } from '@edex/shared';
import { api } from '@/lib/api';
import { ask, toast } from '../feedback';
import { QuestionEditor } from '../exam/question-form';
import { RichView } from '../exam/rich';
import { StatCard } from '../stat-card';
import { Badge, Button, Card, cx, EmptyState, ErrorText, Field, PageHeader, Select, Skeleton } from '../ui';

const t = uz.foundation;
const SECTION_ICON = { LITERACY: Monitor, PROGRAMMING: Code2, CYBER: ShieldCheck } as const;

/** Foundation savollar banki: admin va kurs guruhlari ustozlari uchun bitta umumiy bank. */
export function FoundationBankPage() {
  const courses = useQuery({ queryKey: ['/foundation/courses'], queryFn: () => api.get<{ id: string; name: string }[]>('/foundation/courses') });
  const [courseId, setCourseId] = useState<string>();
  useEffect(() => {
    if (!courseId && courses.data?.[0]) setCourseId(courses.data[0].id);
  }, [courses.data, courseId]);

  if (courses.isLoading) return <Skeleton />;
  if (!courses.data) return <ErrorText>{courses.error?.message}</ErrorText>;
  return (
    <>
      <PageHeader title={t.bank} />
      {courses.data.length === 0 ? (
        <EmptyState icon={Library} text={t.noCourses} />
      ) : (
        <>
          {courses.data.length > 1 && (
            <div className="mb-4 max-w-xs">
              <Select value={courseId} onChange={(e) => setCourseId(e.target.value)} aria-label={t.course}>
                {courses.data.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          )}
          {courseId && <Bank courseId={courseId} />}
        </>
      )}
    </>
  );
}

function Bank({ courseId }: { courseId: string }) {
  const key = `/foundation/courses/${courseId}/questions`;
  const q = useQuery({ queryKey: [key], queryFn: () => api.get<FoundationBank>(key) });
  const [section, setSection] = useState<FoundationSection | 'ALL'>('ALL');
  const [editing, setEditing] = useState<FoundationBankQuestion | 'new' | null>(null);

  if (q.isLoading) return <Skeleton />;
  if (!q.data) return <ErrorText>{q.error?.message}</ErrorText>;
  const b = q.data;
  const items = section === 'ALL' ? b.items : b.items.filter((x) => x.section === section);
  const remove = (id: string) =>
    ask(uz.common.confirmDelete, async () => {
      try {
        await api.delete(`/foundation/questions/${id}`);
        toast.success(uz.common.deleted);
        q.refetch();
      } catch (e) {
        toast.error(e);
      }
    });

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {FOUNDATION_SECTIONS.map((s) => {
          const ok = b.counts[s] >= b.recommended[s];
          const enough = b.counts[s] >= b.need[s];
          return (
            <StatCard
              key={s}
              icon={SECTION_ICON[s]}
              label={t.section[s]}
              value={t.countOf(b.counts[s], b.recommended[s])}
              tone={ok ? 'brand' : enough ? 'amber' : 'alert'}
              share={b.counts[s] / b.recommended[s]}
              hint={ok ? uz.stat.enough : uz.stat.needMore(b.recommended[s] - b.counts[s])}
            />
          );
        })}
      </div>
      <p className="text-sm text-ink-muted">{t.bankHint(b.recommended.LITERACY, b.recommended.PROGRAMMING, b.recommended.CYBER)}</p>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" className="flex gap-1 overflow-x-auto rounded-xl bg-sand-100 p-1">
          {(['ALL', ...FOUNDATION_SECTIONS] as const).map((s) => (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={section === s}
              onClick={() => setSection(s)}
              className={cx('shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors', section === s ? 'bg-white text-ink shadow-sm' : 'text-ink-muted hover:text-ink')}
            >
              {s === 'ALL' ? t.allSections : t.section[s]}
            </button>
          ))}
        </div>
        <Button onClick={() => setEditing('new')}>
          <Plus className="size-4" aria-hidden />
          {t.addQuestion}
        </Button>
      </div>

      {items.length === 0 && <EmptyState icon={Library} text={uz.common.empty} />}
      <ol className="space-y-3">
        {items.map((x, i) => (
          <li key={x.id}>
            <Card className="font-test space-y-3">
              <div className="flex items-start gap-3">
                <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-sand-100 text-xs font-semibold">{i + 1}</span>
                <RichView content={x.content} className="min-w-0 flex-1" />
                <Badge tone="slate">{t.section[x.section]}</Badge>
              </div>
              {x.imagePath && <img src={`/api${x.imagePath}`} alt="" className="max-h-48 rounded-xl ring-1 ring-sand-200" />}
              <ul className="grid gap-1.5 sm:grid-cols-2">
                {x.options.map((o, j) => (
                  <li key={o.id} className={cx('flex gap-2 rounded-lg px-3 py-1.5 text-sm ring-1', o.isCorrect ? 'bg-brand-50 ring-brand-500' : 'ring-sand-200')}>
                    <span className="font-semibold text-sand-500">{'ABCD'[j]}</span>
                    <RichView content={o.content} />
                  </li>
                ))}
              </ul>
              <div className="flex justify-end gap-1">
                <Button size="sm" variant="secondary" onClick={() => setEditing(x)}>
                  <Pencil className="size-3.5" aria-hidden />
                  {uz.common.edit}
                </Button>
                <Button size="sm" variant="danger" onClick={() => remove(x.id)}>
                  <Trash2 className="size-3.5" aria-hidden />
                  {uz.common.delete}
                </Button>
              </div>
            </Card>
          </li>
        ))}
      </ol>

      {editing && (
        <EditQuestion
          courseId={courseId}
          question={editing === 'new' ? null : editing}
          defaultSection={section === 'ALL' ? 'LITERACY' : section}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            q.refetch();
          }}
        />
      )}
    </div>
  );
}

function EditQuestion({
  courseId,
  question,
  defaultSection,
  onClose,
  onSaved,
}: {
  courseId: string;
  question: FoundationBankQuestion | null;
  defaultSection: FoundationSection;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [section, setSection] = useState<FoundationSection>(question?.section ?? defaultSection);
  return (
    <QuestionEditor
      question={question}
      imageEndpoint={`/foundation/courses/${courseId}/question-image`}
      top={
        <Field label={t.sectionLabel}>
          <Select value={section} onChange={(e) => setSection(e.target.value as FoundationSection)}>
            {FOUNDATION_SECTIONS.map((s) => (
              <option key={s} value={s}>
                {t.section[s]}
              </option>
            ))}
          </Select>
        </Field>
      }
      onClose={onClose}
      onSubmit={async ({ content, options, imageFileId }) => {
        const body = { section, content, options, imageFileId };
        if (question) await api.put(`/foundation/questions/${question.id}`, body);
        else await api.post(`/foundation/courses/${courseId}/questions`, body);
        toast.success(uz.common.saved);
        onSaved();
      }}
    />
  );
}
