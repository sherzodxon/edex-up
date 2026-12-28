'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Banknote, Gem, LogOut, Pencil, PhoneCall, Send, Undo2, Wallet } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { adminCan, formatDateOnly, formatSum, paymentCreateSchema, RISK_HIGH, studentUpdateSchema, uz, type PaymentRow, type StudentOverview } from '@edex/shared';
import { EntityForm } from '@/components/entity-form';
import { FacePhotoModal } from '@/components/face-photo-modal';
import { toast } from '@/components/feedback';
import { LEADS_KEY } from '@/components/leads/fields';
import { ParentTelegramModal } from '@/components/parent-telegram-modal';
import { ReceiptModal } from '@/components/receipt-modal';
import { CallLink, ContactModal } from '@/components/retention/contact-modal';
import { LeaveModal } from '@/components/retention/leave-modal';
import { RiskChips } from '@/components/retention/risk-list';
import { StatCard } from '@/components/stat-card';
import { ContactsTab } from '@/components/student/contacts-tab';
import { StudentFinanceTab } from '@/components/student/finance-tab';
import { studentFields, studentStatusTone, studentToForm } from '@/components/student/form';
import { StudyTab } from '@/components/student/study-tab';
import { BackLink, Badge, Button, Card, cx, ErrorText, PersonAvatar, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { methodOptions } from '@/lib/finance';
import { useAuth } from '@/lib/auth';
import { fullName } from '@/lib/options';

const t = uz.studentPage;
const TABS = ['study', 'finance', 'contacts'] as const;
type Tab = (typeof TABS)[number];
type Dialog = 'edit' | 'pay' | 'contact' | 'leave' | 'parents' | 'face';

export default function StudentPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const edit = adminCan(user, 'STUDENTS');
  // to'lov xodimi bu yerga qarzdorlar yoki to'lovlardan keladi
  const back = edit ? { href: '/admin/students', label: uz.nav.students } : { href: '/admin/debtors', label: uz.nav.debtors };
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('study');
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);
  // ?tab=finance — qarzdorlar va to'lovlar ro'yxatidan
  useEffect(() => {
    const asked = TABS.find((x) => x === new URLSearchParams(window.location.search).get('tab'));
    if (asked) setTab(asked);
  }, []);
  const q = useQuery({ queryKey: ['/admin/students', id, 'overview'], queryFn: () => api.get<StudentOverview>(`/admin/students/${id}/overview`) });
  const close = () => setDialog(null);
  const toLead = useMutation({
    mutationFn: () => api.post(`/admin/students/${id}/to-lead`),
    onSuccess: () => {
      toast.success(uz.retention.toLeadDone);
      void qc.invalidateQueries({ queryKey: [LEADS_KEY] });
    },
    onError: toast.error,
  });
  const refresh = () => {
    for (const key of ['/admin/students', '/admin/finance', '/admin/finance/students', '/admin/finance/debtors', '/admin/finance/payments']) void qc.invalidateQueries({ queryKey: [key] });
  };
  const openTab = (x: Tab) => {
    setTab(x);
    // yangilansa yoki orqaga qaytilsa ham shu tab
    window.history.replaceState(null, '', x === 'study' ? window.location.pathname : `?tab=${x}`);
  };

  const d = q.data;
  if (!d)
    return (
      <>
        <BackLink {...back} />
        <ErrorText>{q.error?.message}</ErrorText>
        {q.isLoading && <Skeleton kind="detail" />}
      </>
    );
  const s = d.student;
  const p = s.studentProfile;
  const status = p?.status ?? 'ACTIVE';
  const pay = () => (s.studentGroups.length ? setDialog('pay') : toast.error(t.noGroupToPay));

  return (
    <>
      <BackLink {...back} />
      <div className="mb-4 grid grid-cols-1 gap-3 xl:grid-cols-3">
        <Card className="min-w-0 space-y-4 xl:col-span-2">
          <div className="flex items-start gap-4">
            <PersonAvatar name={fullName(s)} src={s.photoPath} size={64} onClick={edit ? () => setDialog('face') : undefined} label={uz.face.photo} />
            <div className="min-w-0 flex-1 space-y-1.5">
              <h1 className="text-2xl break-words">{fullName(s)}</h1>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone={studentStatusTone[status]}>{uz.studentStatus[status]}</Badge>
                {!s.isActive && <Badge tone="red">{uz.common.inactive}</Badge>}
                {p?.birthDate && <span className="text-xs text-ink-muted">{t.birth(formatDateOnly(p.birthDate))}</span>}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {s.phone && <CallLink label={uz.retention.student} phone={s.phone} />}
            {p?.parentPhone && <CallLink label={[uz.retention.parent, p.parentName].filter(Boolean).join(': ')} phone={p.parentPhone} />}
          </div>
          {d.risk && <RiskChips reasons={d.risk.reasons} high={d.risk.score >= RISK_HIGH} />}
          {p?.note && <p className="text-sm break-words whitespace-pre-line text-ink-soft">{p.note}</p>}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" keepLabel onClick={() => setDialog('contact')}>
              <PhoneCall className="size-4" aria-hidden />
              {uz.retention.contact}
            </Button>
            {adminCan(user, 'PAYMENTS', 'FINANCE') && (
              <Button size="sm" keepLabel variant="secondary" onClick={pay}>
                <Banknote className="size-4" aria-hidden />
                {t.pay}
              </Button>
            )}
            {edit && (
              <>
                <Button size="sm" variant="secondary" onClick={() => setDialog('edit')}>
                  <Pencil className="size-4" aria-hidden />
                  {uz.common.edit}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setDialog('parents')}>
                  <Send className="size-4" aria-hidden />
                  {uz.parents.button}
                </Button>
              </>
            )}
            {edit && !d.groups.some((g) => g.active) && (
              <Button size="sm" variant="secondary" title={uz.retention.toLeadHint} disabled={toLead.isPending || toLead.isSuccess} onClick={() => toLead.mutate()}>
                <Undo2 className="size-4" aria-hidden />
                {uz.retention.toLead}
              </Button>
            )}
            {edit && status !== 'LEFT' && (
              <Button size="sm" variant="danger" onClick={() => setDialog('leave')}>
                <LogOut className="size-4" aria-hidden />
                {uz.retention.leave}
              </Button>
            )}
          </div>
        </Card>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-1">
          <StatCard
            icon={Wallet}
            label={uz.finance.balance}
            value={<span className="text-base whitespace-nowrap sm:text-xl">{formatSum(d.balance)}</span>}
            tone={d.balance < 0 ? 'alert' : 'brand'}
            hint={d.balance < 0 ? t.debt : t.noDebt}
            onClick={() => openTab('finance')}
          />
          <StatCard icon={Gem} label={uz.nav.coins} value={d.coins} tone="amber" />
        </div>
      </div>

      <div role="tablist" aria-label={fullName(s)} className="mb-4 flex w-full gap-1 rounded-xl bg-sand-100 p-1 sm:w-fit">
        {TABS.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => openTab(k)}
            className={cx('rounded-lg px-5 py-2 text-sm font-medium transition-colors max-sm:grow max-sm:px-2', tab === k ? 'bg-white text-ink shadow-sm' : 'text-ink-muted hover:text-ink')}
          >
            {t.tabs[k]}
          </button>
        ))}
      </div>
      {tab === 'study' && <StudyTab data={d} />}
      {tab === 'finance' && <StudentFinanceTab student={s} onPay={pay} onReceipt={setReceipt} />}
      {tab === 'contacts' && <ContactsTab data={d} />}

      {dialog === 'contact' && <ContactModal studentId={id} name={fullName(s)} onClose={close} />}
      {dialog === 'parents' && <ParentTelegramModal studentId={id} name={fullName(s)} onClose={close} />}
      {dialog === 'face' && (
        <FacePhotoModal
          studentId={id}
          name={fullName(s)}
          onClose={() => {
            close();
            refresh();
          }}
        />
      )}
      {dialog === 'leave' && (
        <LeaveModal
          student={s}
          onClose={close}
          onDone={() => {
            close();
            refresh();
          }}
        />
      )}
      {dialog === 'edit' && (
        <EntityForm
          title={uz.common.edit}
          isEdit
          fields={studentFields}
          initial={studentToForm(s)}
          schema={studentUpdateSchema}
          onClose={close}
          onSubmit={async (data) => {
            await api.patch(`/admin/students/${id}`, data);
            close();
            toast.success(uz.common.saved);
            refresh();
          }}
        />
      )}
      {dialog === 'pay' && (
        <EntityForm
          title={uz.finance.newPayment}
          fields={[
            { name: 'groupId', label: uz.finance.group, type: 'select', options: s.studentGroups.map((g) => ({ value: g.group.id, label: g.group.name })) },
            { name: 'amount', label: uz.finance.amount, type: 'money', hint: d.balance < 0 ? `${uz.finance.debt}: ${formatSum(-d.balance)}` : undefined },
            { name: 'method', label: uz.finance.method, type: 'select', options: methodOptions },
            { name: 'paidAt', label: uz.finance.paidAt, type: 'datetime-local', hint: uz.finance.nowHint },
            { name: 'note', label: uz.finance.note },
          ]}
          initial={{ method: 'CASH', groupId: s.studentGroups[0]?.group.id ?? '' }}
          schema={paymentCreateSchema.omit({ studentId: true })}
          onClose={close}
          onSubmit={async (data) => {
            const paid = await api.post<PaymentRow>('/admin/finance/payments', { ...(data as object), studentId: id });
            close();
            toast.success(t.paid);
            refresh();
            setReceipt(paid.id);
          }}
        />
      )}
      {receipt && <ReceiptModal paymentId={receipt} onClose={() => setReceipt(null)} />}
    </>
  );
}
