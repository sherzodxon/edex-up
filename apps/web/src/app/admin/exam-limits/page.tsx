'use client';

import { useQuery } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { uz, type Course, type Person } from '@edex/shared';
import { api } from '@/lib/api';
import { fullName, useAll } from '@/lib/options';
import { Button, Card, ErrorText, Field, Input, PageHeader, Select } from '@/components/ui';
import { ask } from '@/components/feedback';

const t = uz.exam;
type Limits = {
  defaultMinQuestions: number;
  defaultMaxQuestions: number | null;
  rules: { id: string; minQuestions: number; maxQuestions: number | null; teacher: Person | null; course: { id: string; name: string } | null }[];
};

/** Savol soni chegarasi: standart + ustoz/kurs bo'yicha qoidalar (eng aniq qoida yutadi). */
export default function ExamLimitsPage() {
  const q = useQuery({ queryKey: ['/admin/exams/limits'], queryFn: () => api.get<Limits>('/admin/exams/limits') });
  const teachers = useAll<Person>('/admin/teachers');
  const courses = useAll<Course>('/admin/courses');
  const [def, setDef] = useState({ min: '', max: '' });
  const [rule, setRule] = useState({ teacherId: '', courseId: '', min: '', max: '' });
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (q.data) setDef({ min: String(q.data.defaultMinQuestions), max: q.data.defaultMaxQuestions ? String(q.data.defaultMaxQuestions) : '' });
  }, [q.data]);

  const run = (p: Promise<unknown>) =>
    p
      .then(() => {
        setError(undefined);
        q.refetch();
        return true;
      })
      .catch((e: Error) => {
        setError(e.message);
        return false;
      });

  return (
    <>
      <PageHeader title={t.limits} />
      <ErrorText>{error ?? q.error?.message}</ErrorText>
      <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
        <Card className="space-y-3">
          <Field label={t.defaultMin}>
            <Input type="number" min={1} value={def.min} onChange={(e) => setDef({ ...def, min: e.target.value })} />
          </Field>
          <Field label={t.defaultMax} hint={t.noLimit}>
            <Input type="number" min={1} value={def.max} onChange={(e) => setDef({ ...def, max: e.target.value })} />
          </Field>
          <Button
            onClick={async () => {
              const ok = await run(
                api.put('/admin/exams/limits', { defaultMinQuestions: Number(def.min) || 1, defaultMaxQuestions: def.max ? Number(def.max) : null }),
              );
              setSaved(ok);
            }}
          >
            {saved ? uz.common.saved : uz.common.save}
          </Button>
        </Card>

        <Card className="space-y-3">
          <h2 className="font-semibold">{t.rules}</h2>
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_7rem_7rem_auto] sm:items-end">
            <Field label={t.ruleTeacher}>
              <Select value={rule.teacherId} onChange={(e) => setRule({ ...rule, teacherId: e.target.value })}>
                <option value="">{t.anyone}</option>
                {teachers.data?.map((x) => (
                  <option key={x.id} value={x.id}>
                    {fullName(x)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t.ruleCourse}>
              <Select value={rule.courseId} onChange={(e) => setRule({ ...rule, courseId: e.target.value })}>
                <option value="">{t.anyone}</option>
                {courses.data?.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t.minShort}>
              <Input type="number" min={1} value={rule.min} onChange={(e) => setRule({ ...rule, min: e.target.value })} />
            </Field>
            <Field label={t.maxShort}>
              <Input type="number" min={1} value={rule.max} onChange={(e) => setRule({ ...rule, max: e.target.value })} />
            </Field>
            <Button
              onClick={async () => {
                const ok = await run(
                  api.post('/admin/exams/limits/rules', {
                    teacherId: rule.teacherId || null,
                    courseId: rule.courseId || null,
                    minQuestions: Number(rule.min) || 0,
                    maxQuestions: rule.max ? Number(rule.max) : null,
                  }),
                );
                if (ok) setRule({ teacherId: '', courseId: '', min: '', max: '' });
              }}
            >
              {t.addRule}
            </Button>
          </div>
          <ul className="divide-y divide-sand-100">
            {q.data?.rules.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                <span>
                  <span className="font-medium">{[r.teacher && fullName(r.teacher), r.course?.name].filter(Boolean).join(' · ')}</span>
                  <span className="ml-2 text-ink-muted">{`${r.minQuestions}${r.maxQuestions ? `–${r.maxQuestions}` : '+'}`}</span>
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="size-8 px-0 text-alert-600"
                  aria-label={uz.common.delete}
                  onClick={() => ask(uz.common.confirmDelete, () => run(api.delete(`/admin/exams/limits/rules/${r.id}`)))}
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
