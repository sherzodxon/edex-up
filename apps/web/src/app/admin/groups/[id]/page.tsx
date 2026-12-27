'use client';

import { ArrowRight, BadgePercent, HeartHandshake, type LucideIcon, UserPlus, Users, Wallet } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import {
  adminCan,
  formatDateOnly,
  formatDateTashkent,
  formatPhone,
  formatSum,
  groupStudentAddSchema,
  todayTashkent,
  uz,
  type GroupDetail,
  type GroupMember,
  type StudentRow,
} from '@edex/shared';
import { EntityForm } from '@/components/entity-form';
import { LoginSheetButton } from '@/components/login-sheet';
import { GroupContent } from '@/components/lms/group-content';
import { BackLink, Badge, Button, Card, cx, EmptyState, ErrorText, Field, InfoRow, Input, Modal, PageHeader, Skeleton, Toggle } from '@/components/ui';
import { LeaveModal } from '@/components/retention/leave-modal';
import { LessonMoves, MoveLessonButton } from '@/components/lesson-moves';
import { SlotList } from '@/components/week-grid';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fullName, useAll } from '@/lib/options';
import { toast } from '@/components/feedback';

const f = uz.fields;
const tt = uz.terms;

type Mode = 'none' | 'discount' | 'exempt';

/** Imtiyoz: oddiy / chegirma / to'lovdan ozod + shu o'quvchi uchun alohida ustoz ulushi. */
function TermsModal({ member, onClose, onSave }: { member: GroupMember; onClose: () => void; onSave: (d: { discountPercent: number; teacherPercent: number | null }) => Promise<void> }) {
  const [mode, setMode] = useState<Mode>(member.discountPercent >= 100 ? 'exempt' : member.discountPercent > 0 ? 'discount' : 'none');
  const [discount, setDiscount] = useState(String(member.discountPercent > 0 && member.discountPercent < 100 ? member.discountPercent : 10));
  const [own, setOwn] = useState(member.teacherPercent !== null);
  const [share, setShare] = useState(String(member.teacherPercent ?? ''));
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const pct = (v: string) => Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 100 && v.trim() !== '';
  const badDiscount = mode === 'discount' && (!pct(discount) || Number(discount) === 0 || Number(discount) >= 100);
  const badShare = own && !pct(share);
  const options: { v: Mode; label: string; hint: string; icon: LucideIcon }[] = [
    { v: 'none', label: tt.none, hint: tt.noneHint, icon: Wallet },
    { v: 'discount', label: tt.discount, hint: tt.discountHint, icon: BadgePercent },
    { v: 'exempt', label: tt.exempt, hint: tt.exemptHint, icon: HeartHandshake },
  ];
  async function save() {
    if (badDiscount || badShare) return setError(uz.errors.validation);
    setBusy(true);
    setError(undefined);
    try {
      await onSave({ discountPercent: mode === 'none' ? 0 : mode === 'exempt' ? 100 : Number(discount), teacherPercent: own ? Number(share) : null });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={`${tt.title}: ${fullName(member.student)}`} onClose={onClose}>
      <div className="space-y-4">
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label={tt.title}>
          {options.map((o) => (
            <button
              key={o.v}
              type="button"
              role="radio"
              aria-checked={mode === o.v}
              onClick={() => setMode(o.v)}
              className={cx(
                'flex flex-col items-start gap-1.5 rounded-xl p-3 text-left ring-1 transition-colors',
                mode === o.v ? 'bg-brand-50 ring-2 ring-brand-500' : 'bg-white ring-sand-200 hover:bg-sand-50',
              )}
            >
              <o.icon className={cx('size-5', mode === o.v ? 'text-brand-600' : 'text-ink-muted')} aria-hidden />
              <span className="text-sm font-semibold">{o.label}</span>
              <span className="text-xs text-ink-muted">{o.hint}</span>
            </button>
          ))}
        </div>
        {mode === 'discount' && (
          <Field label={tt.percent} invalid={!!error && badDiscount}>
            <Input type="number" min={1} max={99} value={discount} onChange={(e) => setDiscount(e.target.value)} className="w-32" />
          </Field>
        )}
        <Toggle label={tt.ownShare} description={tt.ownShareHint} checked={own} onChange={setOwn} />
        {own && (
          <Field label={tt.share} invalid={!!error && badShare}>
            <Input type="number" min={0} max={100} value={share} onChange={(e) => setShare(e.target.value)} className="w-32" />
          </Field>
        )}
        <p className="rounded-xl bg-sand-100 p-3 text-xs text-ink-muted">{tt.applyNote}</p>
        <ErrorText>{error}</ErrorText>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {uz.common.cancel}
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy ? uz.common.loading : uz.common.save}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export default function GroupDetailPage() {
  const { user } = useAuth();
  const money = adminCan(user, 'FINANCE');
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [leaving, setLeaving] = useState<GroupMember | null>(null);
  const [terms, setTerms] = useState<GroupMember | null>(null);
  const key = `/admin/groups/${id}`;
  const group = useQuery({ queryKey: ['/admin/groups', id], queryFn: () => api.get<GroupDetail>(key) });
  const students = useAll<StudentRow>('/admin/students');

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['/admin/groups'] });
    qc.invalidateQueries({ queryKey: ['/admin/students'] });
  };

  if (group.isLoading) return <Skeleton kind="detail" />;
  if (!group.data) return <ErrorText>{group.error?.message ?? uz.errors.notFound}</ErrorText>;
  const g = group.data;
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
            <Button onClick={() => setAdding(true)}><UserPlus className="size-4" aria-hidden />{uz.admin.addStudent}</Button>
          </>
        }
      />
      <LessonMoves groupId={g.id} canManage />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <h2 className="mb-2 font-semibold">{uz.admin.groupInfo}</h2>
          <InfoRow label={f.course} value={(g.course?.name ?? uz.lms.noCourse)} />
          <InfoRow label={f.teacher} value={fullName(g.teacher)} />
          {!!g.assistants?.length && <InfoRow label={uz.assistant.assistants} value={g.assistants.map((a) => fullName(a.user)).join(', ')} />}
          <InfoRow label={f.room} value={g.room?.name} />
          <InfoRow label={f.monthlyPrice} value={formatSum(g.monthlyPrice)} />
          <InfoRow label={f.startDate} value={formatDateOnly(g.startDate)} />
          <InfoRow label={f.endDate} value={formatDateOnly(g.endDate)} />
          <InfoRow
            label={f.status}
            value={<Badge tone={g.status === 'ACTIVE' ? 'green' : 'slate'}>{uz.groupStatus[g.status]}</Badge>}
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

        <Card className="lg:col-span-3">
          <h2 className="mb-2 font-semibold">
            {uz.nav.students} ({g.students.length})
          </h2>
          {g.students.length === 0 ? (
            <EmptyState bare small icon={Users} text={uz.common.empty} />
          ) : (
            <ul className="divide-y divide-sand-100">
              {g.students.map((m) => (
                <li key={m.studentId} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <div>
                    <div className="font-medium">{fullName(m.student)}</div>
                    <div className="text-xs text-sand-500">
                      {formatPhone(m.student.phone)} · {f.joinedAt}: {formatDateTashkent(m.joinedAt)}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {m.discountPercent >= 100 ? (
                        <Badge tone="green">{tt.badgeExempt}</Badge>
                      ) : (
                        m.discountPercent > 0 && <Badge tone="brand">−{m.discountPercent}%</Badge>
                      )}
                      {m.teacherPercent !== null && <Badge tone="amber">{tt.badgeShare(m.teacherPercent)}</Badge>}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    {money && (
                      <Button size="sm" variant="secondary" onClick={() => setTerms(m)}>
                        <BadgePercent className="size-3.5" aria-hidden />
                        {tt.button}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => setLeaving(m)}
                    >
                      {uz.admin.removeStudent}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-6">
        <GroupContent groupId={g.id} courseType={g.course?.type} staff />
      </div>

      {leaving && (
        <LeaveModal
          student={{ ...leaving.student, id: leaving.studentId }}
          groupId={g.id}
          onClose={() => setLeaving(null)}
          onDone={() => {
            setLeaving(null);
            refresh();
          }}
        />
      )}
      {terms && (
        <TermsModal
          member={terms}
          onClose={() => setTerms(null)}
          onSave={async (d) => {
            await api.patch(`${key}/students/${terms.studentId}`, d);
            toast.success(uz.common.saved);
            setTerms(null);
            refresh();
          }}
        />
      )}
      {adding && (
        <EntityForm
          title={uz.admin.addStudent}
          fields={[
            { name: 'studentId', label: f.student, type: 'select', options: candidates },
            { name: 'discountPercent', label: f.discountPercent, type: 'number', when: () => money },
            { name: 'joinedAt', label: f.joinedAt, type: 'date', hint: uz.admin.joinedAtHint },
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
