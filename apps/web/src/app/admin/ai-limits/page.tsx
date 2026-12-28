'use client';

import { useQuery } from '@tanstack/react-query';
import { GraduationCap, Pencil, UserSearch, Users, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { aiLimitOf, aiLimitsSchema, uz, type AiLimits } from '@edex/shared';
import { promptDialog, toast } from '@/components/feedback';
import { Badge, Button, Card, cx, EmptyState, ErrorText, Input, PageHeader, Select, Skeleton, Toggle } from '@/components/ui';
import { Pagination, usePaged } from '@/components/pagination';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';

const t = uz.aiLimit;
type Key = 'teacher' | 'student';
const DEFAULTS = { teacher: '40', student: '10' };

function RoleCard({ icon: Icon, title, hint, value, onChange }: { icon: LucideIcon; title: string; hint: string; value: string | null; onChange: (v: string | null, k?: 'toggle') => void }) {
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700">
          <Icon className="size-5" aria-hidden />
        </span>
        <div>
          <h2 className="font-semibold">{title}</h2>
          <p className="text-sm text-ink-muted">{hint}</p>
        </div>
      </div>
      <div className="mt-auto space-y-3">
        <Toggle label={t.limited} checked={value !== null} onChange={(on) => onChange(on ? '' : null, 'toggle')} />
        <div className="flex h-11 items-center gap-3">
          {value === null ? (
            <span className="text-sm text-ink-muted">{t.unlimited}</span>
          ) : (
            <>
              <Input type="number" min={0} max={1000} aria-label={`${title}: ${t.limited}`} className="w-24! text-center font-mono text-lg" value={value} onChange={(e) => onChange(e.target.value)} />
              <span className="text-sm text-ink-muted">{t.perWeek}</span>
            </>
          )}
        </div>
      </div>
    </Card>
  );
}

export default function AiLimitsPage() {
  const q = useQuery({ queryKey: ['/admin/ai-limits'], queryFn: () => api.get<AiLimits>('/admin/ai-limits') });
  const [draft, setDraft] = useState<Record<Key, string | null>>({ teacher: null, student: null });
  const [role, setRole] = useState('');
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const saved = q.data && { teacher: q.data.teacher?.toString() ?? null, student: q.data.student?.toString() ?? null };
  const [savedTeacher, savedStudent] = [saved?.teacher, saved?.student];

  useEffect(() => {
    if (savedTeacher !== undefined && savedStudent !== undefined) setDraft({ teacher: savedTeacher, student: savedStudent });
  }, [savedTeacher, savedStudent]);

  const edit = (k: Key) => (v: string | null, how?: 'toggle') => setDraft({ ...draft, [k]: how && v !== null ? (saved?.[k] ?? DEFAULTS[k]) : v });
  const dirty = !!saved && (draft.teacher !== saved.teacher || draft.student !== saved.student);
  const num = (v: string | null) => (v === null ? null : v.trim() === '' ? NaN : Number(v));

  async function save() {
    const p = aiLimitsSchema.safeParse({ teacher: num(draft.teacher), student: num(draft.student) });
    if (!p.success) return setError(t.invalid);
    setError(undefined);
    setBusy(true);
    try {
      await api.put('/admin/ai-limits', p.data);
      toast.success(uz.common.saved);
      await q.refetch();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  }

  async function setOwn(u: AiLimits['users'][number]) {
    const v = await promptDialog({ title: fullName(u), message: t.changeText, label: t.limited, defaultValue: u.own?.toString() ?? '', confirmLabel: uz.common.save });
    if (v === null) return;
    const limit = v.trim() === '' ? null : Number(v);
    if (limit !== null && (!Number.isInteger(limit) || limit < 0 || limit > 1000)) return toast.error(t.invalid);
    try {
      await api.put(`/admin/ai-limits/${u.id}`, { limit });
      toast.success(uz.common.saved);
      void q.refetch();
    } catch (e) {
      toast.error(e);
    }
  }

  const needle = search.trim().toLowerCase();
  const users = (q.data?.users ?? []).filter((u) => (!role || u.role === role) && fullName(u).toLowerCase().includes(needle)).sort((a, b) => b.used - a.used);
  const { rows, pager } = usePaged(users, `${role}|${needle}`);

  return (
    <>
      <PageHeader title={t.title} />
      <p className="mb-4 max-w-2xl text-sm text-ink-muted">{t.hint}</p>
      <ErrorText>{q.error?.message}</ErrorText>
      {q.isLoading && <Skeleton />}
      {q.data && (
        <>
          <div className="grid gap-3 md:grid-cols-2">
            <RoleCard icon={GraduationCap} title={t.teacher} hint={t.teacherHint} value={draft.teacher} onChange={edit('teacher')} />
            <RoleCard icon={Users} title={t.student} hint={t.studentHint} value={draft.student} onChange={edit('student')} />
          </div>
          <ErrorText>{error}</ErrorText>
          <div className="mt-3 flex justify-end">
            <Button onClick={save} disabled={!dirty || busy}>
              {busy ? uz.common.loading : uz.common.save}
            </Button>
          </div>

          <h2 className="mt-6 mb-3 text-xl font-semibold">{t.usage}</h2>
          <div className="mb-3 grid gap-2 sm:grid-cols-2">
            <Input type="search" aria-label={t.search} placeholder={t.search} value={search} onChange={(e) => setSearch(e.target.value)} />
            <Select aria-label={t.usage} value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="">{t.all}</option>
              <option value="TEACHER">{t.teachers}</option>
              <option value="STUDENT">{t.students}</option>
            </Select>
          </div>
          {!users.length && <EmptyState icon={UserSearch} text={t.empty} />}
          {!!users.length && (
            <ul className="divide-y divide-sand-100 rounded-(--radius-card) bg-white ring-1 ring-sand-200">
              {rows.map((u) => {
                const limit = aiLimitOf(u.role, u.own, q.data);
                const full = limit !== null && u.used >= limit;
                return (
                  <li key={u.id} className="flex items-center gap-3 px-4 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-sm font-medium">
                        <span className="truncate">{fullName(u)}</span>
                        {u.own !== null && <Badge tone="brand">{t.custom}</Badge>}
                      </div>
                      <div className="text-xs text-ink-muted">{u.role === 'TEACHER' ? t.teachers : t.students}</div>
                    </div>
                    <div className="w-24 shrink-0 sm:w-48">
                      <div className={cx('text-right font-mono text-sm tabular-nums', full && 'text-amber-700')}>{`${u.used} / ${limit ?? '∞'}`}</div>
                      {limit !== null && (
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-sand-100" aria-hidden>
                          <div className={cx('h-full rounded-full', full ? 'bg-amber-500' : 'bg-brand-500')} style={{ width: `${limit ? Math.min(100, (u.used / limit) * 100) : 100}%` }} />
                        </div>
                      )}
                    </div>
                    <button type="button" title={t.change} aria-label={`${t.change}: ${fullName(u)}`} onClick={() => void setOwn(u)} className="grid size-9 shrink-0 place-items-center rounded-lg text-ink-muted transition hover:bg-sand-100 hover:text-ink">
                      <Pencil className="size-4" aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <Pagination {...pager} />
        </>
      )}
    </>
  );
}
