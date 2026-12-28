'use client';

import {
  closestCenter,
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
} from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { CalendarCheck, Clock, Phone, UserPlus, UserRound, UserX, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatDateOnly, formatPhone, placeBefore, todayTashkent, uz, type LeadRow, type LeadStageRow } from '@edex/shared';
import { textAttrs } from '@/lib/bidi';
import { fullName } from '@/lib/options';
import { Badge, cx } from '../ui';
import { leadName } from './fields';
import { FoundationBadge } from './foundation-panel';

const t = uz.leads;
const WON = 'zone:won';
const LOST = 'zone:lost';
const DAY = 86_400_000;
type Columns = Record<string, string[]>;

export type BoardProps = {
  stages: LeadStageRow[];
  /** filtrdan o'tgan lidlar, doska tartibida */
  leads: LeadRow[];
  onMove: (id: string, stageId: string, beforeId: string | null) => void;
  onOpen: (id: string) => void;
  onWon: (lead: LeadRow) => void;
  onLost: (lead: LeadRow) => void;
};

/** Surib o'tkaziladigan doska: sichqoncha, barmoq (bosib turib) va klaviatura (Space, strelkalar). */
export function LeadBoard({ stages, leads, onMove, onOpen, onWon, onLost }: BoardProps) {
  const byId = useMemo(() => new Map(leads.map((l) => [l.id, l])), [leads]);
  const columns = useMemo<Columns>(() => Object.fromEntries(stages.map((s) => [s.id, leads.filter((l) => l.stageId === s.id).map((l) => l.id)])), [stages, leads]);
  // surish paytidagi vaqtinchalik tartib; qo'yilgach kesh yangilanadi va bu null bo'ladi
  const [draft, setDraft] = useState<Columns | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  // telefonda bitta ustun ko'rinadi
  const [tab, setTab] = useState(stages[0]?.id);
  const shown = stages.some((s) => s.id === tab) ? tab : stages[0]?.id;
  const cols = draft ?? columns;
  const active = activeId ? byId.get(activeId) : undefined;

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates, keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] } }),
  );

  const columnOf = (c: Columns, id: string) => (id in c ? id : Object.keys(c).find((k) => c[k].includes(id)));

  // karta boshqa ustunga o'tgan zahoti o'lchamlar o'zgaradi: shu kadrda eski nishon qoladi (aks holda ikki ustun orasida titraydi)
  const lastOver = useRef<string | null>(null);
  const justMoved = useRef(false);
  useEffect(() => {
    const f = requestAnimationFrame(() => (justMoved.current = false));
    return () => cancelAnimationFrame(f);
  }, [draft]);

  const collision: CollisionDetection = (args) => {
    if (!args.pointerCoordinates) return closestCorners(args);
    const hits = pointerWithin(args);
    const zone = hits.find((h) => h.id === WON || h.id === LOST);
    if (zone) return [zone];
    const col = hits.map((h) => String(h.id)).find((id) => id in cols);
    if (col) {
      const cards = args.droppableContainers.filter((d) => cols[col].includes(String(d.id)));
      const near = cards.length ? closestCenter({ ...args, droppableContainers: cards }) : [];
      lastOver.current = String(near[0]?.id ?? col);
      return near.length ? near : [{ id: col }];
    }
    if (justMoved.current && activeId) lastOver.current = activeId;
    return lastOver.current ? [{ id: lastOver.current }] : [];
  };

  function dragOver({ active: a, over, activatorEvent }: DragOverEvent) {
    if (!over || over.id === WON || over.id === LOST) return;
    const id = String(a.id);
    const overId = String(over.id);
    setDraft((d) => {
      const c = d ?? columns;
      const from = columnOf(c, id);
      const to = columnOf(c, overId);
      if (!from || !to || from === to) return d;
      // nishon kartaning pastki yarmida bo'lsa — undan keyin
      const at = c[to].indexOf(overId);
      const below = !(activatorEvent instanceof KeyboardEvent) && a.rect.current.translated && a.rect.current.translated.top > over.rect.top + over.rect.height / 2;
      const before = at < 0 ? null : (c[to][below ? at + 1 : at] ?? null);
      justMoved.current = true;
      return { ...c, [from]: c[from].filter((x) => x !== id), [to]: placeBefore(c[to], id, before) };
    });
  }

  function reset() {
    setDraft(null);
    setActiveId(null);
    lastOver.current = null;
  }

  function dragEnd({ active: a, over }: DragEndEvent) {
    const id = String(a.id);
    const lead = byId.get(id);
    reset();
    if (!over || !lead) return;
    if (over.id === WON) return onWon(lead);
    if (over.id === LOST) return onLost(lead);
    const to = columnOf(cols, id);
    if (!to) return;
    let ids = cols[to];
    const overAt = ids.indexOf(String(over.id));
    if (overAt >= 0 && String(over.id) !== id) {
      // bir ustun ichida: pastga surilsa nishondan keyin, yuqoriga — oldin
      const down = ids.indexOf(id) < overAt;
      ids = placeBefore(ids, id, down ? (ids[overAt + 1] ?? null) : String(over.id));
    }
    const old = lead.stageId ? (columns[lead.stageId] ?? []) : [];
    if (to === lead.stageId && ids.join() === old.join()) return;
    onMove(id, to, ids[ids.indexOf(id) + 1] ?? null);
  }

  return (
    <DndContext
      id="leads"
      sensors={sensors}
      collisionDetection={collision}
      onDragStart={({ active: a }) => {
        setActiveId(String(a.id));
        setDraft(columns);
      }}
      onDragOver={dragOver}
      onDragEnd={dragEnd}
      onDragCancel={reset}
      accessibility={{
        screenReaderInstructions: { draggable: t.dragHelp },
        announcements: {
          onDragStart: () => undefined,
          onDragOver: ({ over }) => stages.find((s) => over && s.id === columnOf(cols, String(over.id)))?.name,
          onDragEnd: () => uz.common.done,
          onDragCancel: () => uz.common.cancel,
        },
      }}
    >
      <div role="tablist" aria-label={t.stage} className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 py-0.5 sm:hidden">
        {stages.map((s) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={s.id === shown}
            onClick={() => setTab(s.id)}
            className={cx('flex min-h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium ring-1', s.id === shown ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-ink-soft ring-sand-200')}
          >
            {s.name}
            <span className="font-mono text-xs tabular-nums opacity-80">{cols[s.id]?.length ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="flex gap-3 sm:-mx-4 sm:overflow-x-auto sm:px-4 sm:pt-0.5 sm:pb-4 md:-mx-6 md:px-6">
        {stages.map((s) => (
          <Column key={s.id} stage={s} ids={cols[s.id] ?? []} hidden={s.id !== shown}>
            {(cols[s.id] ?? []).map((id) => {
              const l = byId.get(id);
              return l && <SortableCard key={id} lead={l} onOpen={onOpen} />;
            })}
          </Column>
        ))}
      </div>

      {active && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center gap-3 px-4 pb-[max(env(safe-area-inset-bottom),1rem)]">
          <Zone id={WON} icon={UserPlus} label={t.dropWon} tone="border-brand-500 text-brand-700" over="bg-brand-600 text-white" idle="bg-brand-50" />
          <Zone id={LOST} icon={UserX} label={t.dropLost} tone="border-alert-500 text-alert-600" over="bg-alert-600 text-white" idle="bg-alert-50" />
        </div>
      )}
      <DragOverlay dropAnimation={null}>{active && <CardBody lead={active} lifted />}</DragOverlay>
    </DndContext>
  );
}

function Column({ stage, ids, hidden, children }: { stage: LeadStageRow; ids: string[]; hidden: boolean; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });
  return (
    <section
      ref={setNodeRef}
      aria-label={stage.name}
      className={cx('flex w-full flex-col rounded-2xl bg-sand-100/70 p-2 ring-1 transition-shadow sm:max-w-sm sm:min-w-64 sm:flex-1', isOver ? 'ring-brand-500' : 'ring-sand-200', hidden && 'max-sm:hidden')}
    >
      <header className="flex items-center justify-between gap-2 px-2 py-2 max-sm:hidden">
        <h2 className="min-w-0 truncate text-sm font-semibold">{stage.name}</h2>
        <span className="rounded-full bg-white px-2 py-0.5 font-mono text-xs tabular-nums ring-1 ring-sand-200">{ids.length}</span>
      </header>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ul className="flex min-h-28 flex-col gap-2 sm:max-h-[calc(100dvh-18rem)] sm:overflow-y-auto sm:p-0.5">
          {children}
          {!ids.length && <li className="grid min-h-24 flex-1 place-items-center rounded-xl border-2 border-dashed border-sand-200 text-xs text-sand-500">{t.emptyStage}</li>}
        </ul>
      </SortableContext>
    </section>
  );
}

function Zone({ id, icon: Icon, label, tone, over, idle }: { id: string; icon: LucideIcon; label: string; tone: string; over: string; idle: string }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div ref={setNodeRef} className={cx('flex h-20 w-full max-w-xs items-center justify-center gap-2 rounded-2xl border-2 border-dashed text-sm font-semibold shadow-2xl transition-colors', tone, isOver ? over : idle)}>
      <Icon className="size-5" aria-hidden />
      {label}
    </div>
  );
}

function SortableCard({ lead, onOpen }: { lead: LeadRow; onOpen: (id: string) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: lead.id });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={cx(isDragging && 'opacity-40')}>
      <div
        {...attributes}
        {...listeners}
        aria-roledescription={t.dragHandle}
        onClick={(e) => !(e.target as HTMLElement).closest('a') && onOpen(lead.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && e.target === e.currentTarget) onOpen(lead.id);
          else if (e.target === e.currentTarget) listeners?.onKeyDown?.(e);
        }}
        // iOS: bosib turganda matn belgilash va havola menyusi chiqmasin
        className="cursor-grab touch-manipulation rounded-xl select-none [-webkit-touch-callout:none] active:cursor-grabbing"
      >
        <CardBody lead={lead} />
      </div>
    </li>
  );
}

function CardBody({ lead, lifted }: { lead: LeadRow; lifted?: boolean }) {
  const days = Math.floor((Date.now() - new Date(lead.stageAt).getTime()) / DAY);
  const trialPast = !!lead.trialDate && lead.trialDate.slice(0, 10) < todayTashkent();
  const name = leadName(lead);
  return (
    <div className={cx('space-y-2 rounded-xl bg-white p-3 text-sm ring-1', lifted ? 'rotate-2 cursor-grabbing shadow-2xl ring-brand-500' : 'ring-sand-200 transition-shadow hover:ring-brand-500')}>
      <div className="flex items-start justify-between gap-2">
        <span {...textAttrs(name)} className="min-w-0 font-semibold break-words">
          {name}
        </span>
        <span title={t.ageTitle} className={cx('inline-flex shrink-0 items-center gap-1 text-xs tabular-nums', days >= 3 ? 'font-medium text-amber-700' : 'text-sand-500')}>
          <Clock className="size-3" aria-hidden />
          {t.age(days)}
        </span>
      </div>
      <a href={`tel:${lead.phone}`} draggable={false} className="inline-flex items-center gap-1.5 text-ink-muted hover:text-brand-700">
        <Phone className="size-3.5" aria-hidden />
        <span className="tabular-nums">{formatPhone(lead.phone)}</span>
      </a>
      {(lead.course || lead.source || lead.student) && (
        <div className="flex flex-wrap gap-1">
          {lead.student && (lead.student.foundationExam ? <FoundationBadge exam={lead.student.foundationExam} /> : <Badge tone="amber">{t.returned}</Badge>)}
          {lead.course && <Badge tone="brand">{lead.course.name}</Badge>}
          {lead.source && <Badge>{t.sources[lead.source]}</Badge>}
        </div>
      )}
      {lead.trialDate && (
        <div className={cx('flex items-center gap-1.5 text-xs', trialPast ? 'text-amber-700' : 'text-brand-700')}>
          <CalendarCheck className="size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 truncate">
            {formatDateOnly(lead.trialDate)}
            {lead.trialGroup && ` · ${lead.trialGroup.name}`}
            {trialPast && ` · ${t.trialPast}`}
          </span>
        </div>
      )}
      {lead.assignee && (
        <div className="flex items-center gap-1.5 text-xs text-sand-500">
          <UserRound className="size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 truncate">{fullName(lead.assignee)}</span>
        </div>
      )}
    </div>
  );
}
