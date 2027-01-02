'use client';

import { ArrowRight, Play, Snowflake, UserPlus } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  adminCan,
  formatDateOnly,
  formatPhone,
  formatSum,
  groupStudentAddSchema,
  isDirector,
  todayTashkent,
  uz,
  type GroupDetail,
  type StudentRow,
} from '@edex/shared';
import { EntityForm } from '@/components/entity-form';
import { LoginSheetButton } from '@/components/login-sheet';
import { GroupContent } from '@/components/lms/group-content';
import { BackLink, Badge, Button, Card, cx, ErrorText, InfoRow, PageHeader, Skeleton } from '@/components/ui';
import { ActivateModal, FreezeModal, groupStatusTone, GroupStudents } from '@/components/group/members';
import { GroupFinanceTab } from '@/components/group/finance';
import { LessonMoves, MoveLessonButton } from '@/components/lesson-moves';
import { SlotList } from '@/components/week-grid';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fullName, useAll } from '@/lib/options';

const f = uz.fields;
const t = uz.freeze;

type View = 'study' | 'finance';
const toView = (v: string | null): View => (v === 'finance' ? 'finance' : 'study');

export default function GroupDetailPage() {
  const { user } = useAuth();
  const money = adminCan(user, 'FINANCE');
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [dialog, setDialog] = useState<'freeze' | 'activate' | null>(null);
  const [view, setView] = useState<View>('study');
  useEffect(() => setView(toView(new URLSearchParams(window.location.search).get('view'))), []);
  const cashier = adminCan(user, 'PAYMENTS', 'FINANCE');
  const key = `/admin/groups/${id}`;
  const group = useQuery({ queryKey: ['/admin/groups', id], queryFn: () => api.get<GroupDetail>(key) });
  const students = useAll<StudentRow>('/admin/students');

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['/admin/groups'] });
    qc.invalidateQueries({ queryKey: ['/admin/students'] });
    qc.invalidateQueries({ queryKey: ['/admin/finance/groups', id] });
    qc.invalidateQueries({ queryKey: ['lms', id] });
  };

  if (group.isLoading) return <Skeleton kind="detail" />;
  if (!group.data) return <ErrorText>{group.error?.message ?? uz.errors.notFound}</ErrorText>;
  const g = group.data;
  const pause = g.freezes.find((x) => !x.student && !x.to);
  const memberIds = new Set(g.students.map((s) => s.studentId));
  const candidates = (students.data ?? [])
    .filter((s) => !memberIds.has(s.id))
    .map((s) => ({ value: s.id, label: `${fullName(s)} · ${formatPhone(s.phone)}` }));

  return (
    <>
      <BackLink href="/admin/groups" label={uz.common.back} />
      <PageHeader
        title={g.name}
        actions={
          <>
            {g.students.length > 0 && adminCan(user, 'STUDENTS') && <LoginSheetButton title={g.name} people={async () => g.students.map((m) => ({ id: m.studentId, name: fullName(m.student), login: formatPhone(m.student.phone) }))} />}
            {g.status === 'ACTIVE' && g.slots.length > 0 && <MoveLessonButton groupId={g.id} />}
            {g.status === 'ACTIVE' && (
              <Button variant="secondary" onClick={() => setDialog('freeze')}>
                <Snowflake className="size-4" aria-hidden />
                {t.freezeGroup}
              </Button>
            )}
            <Button onClick={() => setAdding(true)}><UserPlus className="size-4" aria-hidden />{uz.admin.addStudent}</Button>
          </>
        }
      />
      {g.status === 'FROZEN' && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-(--radius-card) bg-amber-50 p-4 ring-1 ring-amber-200">
          <Snowflake className="size-5 shrink-0 text-amber-600" aria-hidden />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-semibold">
              {uz.groupStatus.FROZEN}
              {pause && ` · ${t.since(formatDateOnly(pause.from))}`}
            </p>
            {pause && <p className="break-words text-ink-soft">{pause.reason}</p>}
          </div>
          <Button keepLabel className="max-sm:w-full" onClick={() => setDialog('activate')}>
            <Play className="size-4" aria-hidden />
            {t.activateGroup}
          </Button>
        </div>
      )}
      <LessonMoves groupId={g.id} canManage />

      {cashier && (
        <div role="tablist" aria-label={g.name} className="mb-4 flex w-full gap-1 rounded-xl bg-sand-100 p-1 sm:w-fit">
          {(['study', 'finance'] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={view === k}
              onClick={() => {
                setView(k);
                window.history.replaceState(null, '', k === 'finance' ? '?view=finance' : window.location.pathname);
              }}
              className={cx('rounded-lg px-5 py-2 text-sm font-medium transition-colors max-sm:grow max-sm:px-2', view === k ? 'bg-white text-ink shadow-sm' : 'text-ink-muted hover:text-ink')}
            >
              {k === 'finance' ? uz.groupFinance.tab : uz.groupFinance.tabStudy}
            </button>
          ))}
        </div>
      )}

      {view === 'finance' && cashier ? <GroupFinanceTab group={g} onChanged={refresh} /> : <>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-2 font-semibold">{uz.admin.groupInfo}</h2>
          <InfoRow label={f.course} value={(g.course?.name ?? uz.lms.noCourse)} />
          <InfoRow label={f.teacher} value={fullName(g.teacher)} />
          {!!g.assistants?.length && <InfoRow label={uz.assistant.assistants} value={g.assistants.map((a) => fullName(a.user)).join(', ')} />}
          <InfoRow label={f.room} value={g.room?.name} />
          <InfoRow label={f.monthlyPrice} value={formatSum(g.monthlyPrice)} />
          <InfoRow label={f.startDate} value={formatDateOnly(g.startDate)} />
          {g.importedFrom && <InfoRow label={uz.groupImport.from} value={formatDateOnly(g.importedFrom)} />}
          <InfoRow label={f.endDate} value={formatDateOnly(g.endDate)} />
          <InfoRow
            label={f.status}
            value={<Badge tone={groupStatusTone[g.status]}>{uz.groupStatus[g.status]}</Badge>}
          />
        </Card>

        <Card>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-semibold">{f.schedule}</h2>
            <Link href="/admin/schedule" className="text-sm text-brand-700 hover:underline">
              {uz.nav.schedule} <ArrowRight className="inline size-4" aria-hidden />
            </Link>
          </div>
          <SlotList slots={g.slots} fallbackRoom={g.room?.name} />
        </Card>

        <GroupStudents group={g} canSetTerms={money} canImport={isDirector(user)} onChanged={refresh} />
      </div>

      <div className="mt-6">
        <GroupContent groupId={g.id} courseType={g.course?.type} staff />
      </div>
      </>}

      {dialog === 'freeze' && <FreezeModal title={t.freezeTitle(g.name)} hint={t.freezeGroupHint} url={`${key}/freeze`} onClose={() => setDialog(null)} onDone={refresh} />}
      {dialog === 'activate' && <ActivateModal title={t.activateTitle(g.name)} resume url={`${key}/unfreeze`} onClose={() => setDialog(null)} onDone={refresh} />}
      {adding && (
        <EntityForm
          title={uz.admin.addStudent}
          fields={[
            { name: 'studentId', label: f.student, type: 'select', options: candidates },
            { name: 'discountPercent', label: f.discountPercent, type: 'number', when: () => money },
            { name: 'joinedAt', label: f.joinedAt, type: 'date', hint: t.addHint },
          ]}
          initial={{ discountPercent: '0', joinedAt: todayTashkent() }}
          schema={groupStudentAddSchema}
          onSubmit={async (data) => {
            await api.post(`${key}/students`, data);
            setAdding(false);
            refresh();
          }}
          onClose={() => setAdding(false)}
        />
      )}
    </>
  );
}
