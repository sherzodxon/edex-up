'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Columns3, Funnel, Link2, Plus } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  formatDateTashkent,
  formatPhone,
  leadCreateSchema,
  placeBefore,
  toQuery,
  uz,
  type Course,
  type LeadBoard as Board,
  type LeadRow,
  type Paginated,
} from '@edex/shared';
import { EntityForm } from '@/components/entity-form';
import { toast } from '@/components/feedback';
import { LeadBoard } from '@/components/leads/board';
import { ConvertModal, LoseModal, StagesModal, type Converted } from '@/components/leads/dialogs';
import { leadFields, leadName, LEADS_KEY, sourceOptions } from '@/components/leads/fields';
import { LeadHistory } from '@/components/leads/history';
import { LinksModal } from '@/components/leads/links-modal';
import { LeadModal, lostBadge } from '@/components/leads/lead-modal';
import { PasswordModal } from '@/components/password-modal';
import { Button, cx, EmptyState, ErrorText, Input, PageHeader, Select, Skeleton } from '@/components/ui';
import { Pagination } from '@/components/pagination';
import { api } from '@/lib/api';
import { fullName, useAll } from '@/lib/options';

// grafik kutubxonasi faqat hisobot ochilganda yuklanadi
const LeadReportView = dynamic(() => import('@/components/leads/report'), { loading: () => <Skeleton kind="stats" /> });

const t = uz.leads;
const TABS = [
  { key: 'OPEN', label: t.board },
  { key: 'WON', label: t.won },
  { key: 'LOST', label: t.lost },
  { key: 'HISTORY', label: t.history },
  { key: 'REPORT', label: t.report },
] as const;
const BOARD = [LEADS_KEY, 'board'];
const MOVE = ['lead-move'];
const PAGE = 20;

export default function LeadsPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('OPEN');
  // ?tab=WON — bosh sahifadagi kartadan, ?open=<id> — umumiy qidiruvdan
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const asked = TABS.find((x) => x.key === params.get('tab'));
    if (asked) setTab(asked.key);
    setOpenId(params.get('open'));
  }, []);
  const [search, setSearch] = useState('');
  const q = useDeferredValue(search.trim());
  const [filter, setFilter] = useState({ course: '', source: '', assignee: '' });
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [links, setLinks] = useState(false);
  const [editStages, setEditStages] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [converting, setConverting] = useState<{ id: string; foundation?: boolean } | null>(null);
  const [losing, setLosing] = useState<Pick<LeadRow, 'id' | 'firstName' | 'lastName'> | null>(null);
  const [issued, setIssued] = useState<Converted | null>(null);

  const board = useQuery({ queryKey: BOARD, queryFn: () => api.get<Board>(LEADS_KEY), refetchInterval: 60_000 });
  const closed = useQuery({
    queryKey: [LEADS_KEY, 'closed', tab, q, page],
    queryFn: () => api.get<Paginated<LeadRow>>(`${LEADS_KEY}/closed${toQuery({ status: tab, q, page, pageSize: PAGE })}`),
    enabled: tab === 'WON' || tab === 'LOST',
    placeholderData: keepPreviousData,
  });
  const courses = useAll<Course>('/admin/courses');
  const staff = useQuery({ queryKey: [LEADS_KEY, 'staff'], queryFn: () => api.get<{ id: string; firstName: string; lastName: string }[]>(`${LEADS_KEY}/staff`) });
  const courseOptions = (courses.data ?? []).filter((c) => c.isActive).map((c) => ({ value: c.id, label: c.name }));
  const staffOptions = (staff.data ?? []).map((s) => ({ value: s.id, label: fullName(s) }));
  const refresh = () => qc.invalidateQueries({ queryKey: [LEADS_KEY] });

  /** navbatda boshqa surish qolmagan: aks holda yangilangan ro'yxat hali saqlanmagan kartani orqaga qaytarardi */
  const lastMove = () => qc.isMutating({ mutationKey: MOVE }) <= 1;
  const move = useMutation({
    mutationKey: MOVE,
    // tez-tez surilsa so'rovlar parallel emas, ketma-ket ketadi (server doskani qulflaydi, parallel so'rovlar bir-birini kutib qolardi)
    scope: { id: 'lead-move' },
    mutationFn: ({ id, ...d }: { id: string; stageId: string; beforeId: string | null }) => api.post(`${LEADS_KEY}/${id}/move`, d),
    // karta darhol joyiga o'tadi, xato bo'lsa qaytadi
    onMutate: async ({ id, stageId, beforeId }) => {
      await qc.cancelQueries({ queryKey: BOARD });
      const old = qc.getQueryData<Board>(BOARD);
      const lead = old?.leads.find((l) => l.id === id);
      if (old && lead) {
        const byId = new Map(old.leads.map((l) => [l.id, l]));
        if (lead.stageId !== stageId) byId.set(id, { ...lead, stageId, stageAt: new Date().toISOString() });
        const column = placeBefore(old.leads.filter((l) => l.stageId === stageId).map((l) => l.id), id, beforeId);
        const inColumn = new Set(column);
        qc.setQueryData<Board>(BOARD, { ...old, leads: [...old.leads.filter((l) => !inColumn.has(l.id)), ...column.map((x) => byId.get(x)!)] });
      }
      return old;
    },
    onError: (e, _v, old) => {
      if (old && lastMove()) qc.setQueryData(BOARD, old);
      toast.error(e);
    },
    onSettled: () => (lastMove() ? refresh() : undefined),
  });

  const leads = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return (board.data?.leads ?? []).filter(
      (l) =>
        (!filter.course || l.courseId === filter.course) &&
        (!filter.source || l.source === filter.source) &&
        (!filter.assignee || (filter.assignee === 'none' ? !l.assignee : l.assignee?.id === filter.assignee)) &&
        words.every((w) => {
          const digits = w.replace(/\D/g, '');
          return leadName(l).toLowerCase().includes(w) || (!!digits && `${l.phone} ${l.parentPhone ?? ''}`.includes(digits));
        }),
    );
  }, [board.data, q, filter]);

  const closeAll = () => {
    setConverting(null);
    setLosing(null);
    setOpenId(null);
    void refresh();
  };

  return (
    <>
      <PageHeader
        title={t.title}
        actions={
          <>
            <Button variant="secondary" onClick={() => setLinks(true)}><Link2 className="size-4" aria-hidden />{t.links}</Button>
            <Button variant="secondary" disabled={!board.data} onClick={() => setEditStages(true)}><Columns3 className="size-4" aria-hidden />{t.stages}</Button>
            <Button onClick={() => setCreating(true)}><Plus className="size-4" aria-hidden />{t.add}</Button>
          </>
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div role="tablist" className="flex gap-1 overflow-x-auto rounded-xl bg-sand-100 p-1 max-sm:w-full">
          {TABS.map((x) => (
            <button
              key={x.key}
              type="button"
              role="tab"
              aria-selected={tab === x.key}
              onClick={() => {
                setTab(x.key);
                setPage(1);
              }}
              className={cx('rounded-lg px-4 py-2 text-sm font-medium transition-colors shrink-0 max-sm:grow max-sm:px-2.5', tab === x.key ? 'bg-white text-ink shadow-sm' : 'text-ink-muted hover:text-ink')}
            >
              {x.label}
            </button>
          ))}
        </div>
        {tab !== 'REPORT' && <Input
          className="sm:max-w-56"
          placeholder={uz.common.search}
          aria-label={uz.common.search}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />}
        {tab === 'OPEN' && (
          <div className="grid w-full grid-cols-3 gap-2 sm:flex sm:w-auto">
            {(
              [
                ['course', t.course, courseOptions],
                ['source', t.source, sourceOptions],
                ['assignee', t.assignee, [{ value: 'none', label: t.noAssignee }, ...staffOptions]],
              ] as const
            ).map(([key, label, options]) => (
              <Select key={key} className="sm:w-40" aria-label={label} value={filter[key]} onChange={(e) => setFilter({ ...filter, [key]: e.target.value })}>
                <option value="">{label}</option>
                {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>
            ))}
          </div>
        )}
      </div>

      {tab === 'REPORT' ? (
        <LeadReportView />
      ) : tab === 'HISTORY' ? (
        <LeadHistory q={q} onOpen={setOpenId} />
      ) : tab === 'OPEN' ? (
        board.error ? (
          <ErrorText>{board.error.message}</ErrorText>
        ) : !board.data ? (
          <Skeleton kind="board" />
        ) : !board.data.leads.length ? (
          <EmptyState icon={Funnel} text={t.empty} hint={t.emptyHint} action={<Button keepLabel onClick={() => setCreating(true)}><Plus className="size-4" aria-hidden />{t.add}</Button>} />
        ) : (
          <LeadBoard
            stages={board.data.stages}
            leads={leads}
            onMove={(id, stageId, beforeId) => move.mutate({ id, stageId, beforeId })}
            onOpen={setOpenId}
            onWon={(l) => setConverting({ id: l.id })}
            onLost={setLosing}
          />
        )
      ) : (
        <>
          <div className="rounded-(--radius-card) bg-white ring-1 ring-sand-200">
            <ul className="divide-y divide-sand-100">
              {closed.data?.items.map((l) => (
                <li key={l.id}>
                  <button type="button" onClick={() => setOpenId(l.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm hover:bg-sand-50">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{leadName(l)}</span>
                      <span className="block truncate text-xs text-sand-500">{[formatPhone(l.phone), l.course?.name].filter(Boolean).join(' · ')}</span>
                    </span>
                    {tab === 'LOST' && lostBadge(l)}
                    <span className="shrink-0 text-xs text-sand-500 max-sm:hidden">{l.closedAt && formatDateTashkent(l.closedAt)}</span>
                    <ChevronRight className="size-4 shrink-0 text-sand-400" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
            {closed.isLoading && <Skeleton />}
            {closed.error && <ErrorText>{closed.error.message}</ErrorText>}
            {closed.data?.total === 0 && <EmptyState bare small icon={Funnel} text={q ? uz.common.nothingFound : t.emptyClosed} />}
          </div>
          {closed.data && <Pagination page={page} pageSize={PAGE} total={closed.data.total} onPage={setPage} />}
        </>
      )}

      {creating && (
        <EntityForm
          title={t.add}
          fields={leadFields(courseOptions)}
          initial={{}}
          schema={leadCreateSchema}
          onClose={() => setCreating(false)}
          onSubmit={async (d) => {
            await api.post(LEADS_KEY, d);
            setCreating(false);
            toast.success(uz.common.saved);
            void refresh();
          }}
        />
      )}
      {links && <LinksModal onClose={() => setLinks(false)} />}
      {editStages && board.data && (
        <StagesModal
          stages={board.data.stages}
          onClose={() => setEditStages(false)}
          onSaved={() => {
            setEditStages(false);
            toast.success(uz.common.saved);
            void refresh();
          }}
        />
      )}
      {openId && (
        <LeadModal
          key={openId}
          id={openId}
          stages={board.data?.stages ?? []}
          courses={courseOptions}
          staff={staffOptions}
          onOpen={setOpenId}
          onClose={() => setOpenId(null)}
          onMove={(id, stageId) => move.mutate({ id, stageId, beforeId: board.data?.leads.find((l) => l.stageId === stageId)?.id ?? null })}
          onConvert={(l, foundation) => setConverting({ id: l.id, foundation })}
          onLose={setLosing}
        />
      )}
      {converting && (
        <ConvertModal
          leadId={converting.id}
          foundation={converting.foundation}
          onClose={() => setConverting(null)}
          onDone={(r) => {
            closeAll();
            void qc.invalidateQueries({ queryKey: ['/admin/students'] });
            if (r.password) setIssued(r);
            else toast.success(t.converted);
          }}
        />
      )}
      {losing && (
        <LoseModal
          lead={losing}
          onClose={() => setLosing(null)}
          onDone={() => {
            closeAll();
            toast.success(uz.common.done);
          }}
        />
      )}
      {issued?.password && <PasswordModal value={{ login: issued.login, password: issued.password }} onClose={() => setIssued(null)} />}
    </>
  );
}
