'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, CalendarDays, CheckCircle2, ChevronDown, Circle, CircleDot, ClipboardPen, CornerDownRight, FileSpreadsheet, FileText, Lightbulb, Lock, MapPin, Pencil, Plus, Sparkles, Trash2, TimerReset, Undo2, Upload, Video } from 'lucide-react';
import { useRef, useState } from 'react';
import { ApiError, canDo, formatDateOnly, pinMove, todayTashkent, uz, type ContentViews, type GroupPlan, type GroupPlanItem, type PlanLessonDraft, type PlanLessonText, type PlanReportRow } from '@edex/shared';
import { api, downloadFile, uploadFile } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Badge, Button, Card, cx, EmptyState, ErrorText, Field, Modal, Select, Skeleton, Textarea } from '../ui';
import { LessonVideo, VideoPanel } from '../lms/lesson-video';
import { SeenButton, useViews } from '../lms/seen';
import { VideoPick } from './video-pick';
import { LessonEditor } from './lesson-editor';
import { LessonView } from './lesson-view';
import { Markdown } from './markdown';
import { downloadPlanTemplate } from './template';
import { ask, confirmDialog, toast } from '@/components/feedback';
import { AiQuotaNote } from '../ai-quota';
import { AiLoader, TypeText } from '../ai-motion';

const t = uz.plan;
const ICON = { done: CheckCircle2, today: CircleDot, partial: TimerReset, upcoming: Circle } as const;
const errText = (e: unknown) => (e instanceof ApiError ? e.message : uz.errors.unknown);

/** own — kursda umumiy reja yo'q, darslarning hammasi guruhniki */
type Ctx = { groupId: string; plan: GroupPlan; own: boolean; views?: ContentViews; refresh: () => Promise<unknown> };

// ---------- Hisobot ----------
function ReportModal({ ctx, item, dates, report, onClose }: { ctx: Ctx; item: GroupPlanItem; dates: string[]; report?: PlanReportRow; onClose: () => void }) {
  const [date, setDate] = useState(report?.date ?? dates.at(-1) ?? '');
  const existing = report ?? item.reports.find((r) => r.date === date);
  const [status, setStatus] = useState<'DONE' | 'PARTIAL'>(existing?.status ?? 'DONE');
  const [note, setNote] = useState(existing?.note ?? '');
  const [leftover, setLeftover] = useState(existing?.leftover ?? '');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    setError(undefined);
    try {
      await api.put(`/groups/${ctx.groupId}/plan/reports/${date}`, { itemId: item.id, status, note, leftover });
      await ctx.refresh();
      onClose();
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  }
  const options = [
    { v: 'DONE' as const, label: t.statusDone, hint: t.statusDoneHint, Icon: CheckCircle2 },
    { v: 'PARTIAL' as const, label: t.statusPartial, hint: t.statusPartialHint, Icon: TimerReset },
  ];
  return (
    <Modal title={`${t.reportTitle}: ${item.title}`} onClose={onClose}>
      <div className="space-y-4">
        {dates.length > 1 && !report && (
          <Field label={t.reportDate}>
            <Select value={date} onChange={(e) => setDate(e.target.value)}>
              {dates.map((d) => (
                <option key={d} value={d}>
                  {formatDateOnly(d)}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={t.reportTitle}>
          {options.map(({ v, label, hint, Icon }) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={status === v}
              onClick={() => setStatus(v)}
              className={cx(
                'flex items-start gap-3 rounded-xl p-3 text-left ring-1 transition-colors',
                status === v ? 'bg-brand-50 ring-2 ring-brand-500' : 'bg-white ring-sand-200 hover:bg-sand-50',
              )}
            >
              <Icon className={cx('mt-0.5 size-5 shrink-0', status === v ? 'text-brand-600' : 'text-ink-muted')} aria-hidden />
              <span>
                <span className="block text-sm font-semibold">{label}</span>
                <span className="block text-xs text-ink-muted">{hint}</span>
              </span>
            </button>
          ))}
        </div>
        <Field label={t.note}>
          <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {status === 'PARTIAL' && (
          <Field label={t.leftover} error={error && !leftover.trim() ? t.leftoverRequired : undefined}>
            <Textarea rows={3} value={leftover} onChange={(e) => setLeftover(e.target.value)} />
          </Field>
        )}
        <ErrorText>{error}</ErrorText>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {uz.common.cancel}
          </Button>
          <Button onClick={save} disabled={busy || !date}>
            {busy ? uz.common.loading : uz.common.save}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function ReportCard({ ctx, item, r }: { ctx: Ctx; item: GroupPlanItem; r: PlanReportRow }) {
  const [edit, setEdit] = useState(false);
  const [busy, setBusy] = useState(false);
  // AI maslahati so'ralmoqda / hozirgina keldi (faqat yangisi yozilib chiqadi)
  const [thinking, setThinking] = useState(false);
  const [fresh, setFresh] = useState(false);
  const [error, setError] = useState<string>();
  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(undefined);
    try {
      await fn();
      await ctx.refresh();
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  }
  const url = `/groups/${ctx.groupId}/plan/reports/${r.date}`;
  return (
    <div className="space-y-3 rounded-xl bg-white p-4 ring-1 ring-sand-200">
      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
        <ClipboardPen className="size-4 text-brand-600" aria-hidden />
        <span className="font-mono">{formatDateOnly(r.date)}</span>
        <Badge tone={r.status === 'DONE' ? 'green' : 'amber'}>{r.status === 'DONE' ? t.statusDone : t.statusPartial}</Badge>
        {r.authorName && <span>{r.authorName}</span>}
        <span className="ml-auto flex gap-1">
          <Button size="sm" variant="ghost" aria-label={t.edit} onClick={() => setEdit(true)}>
            <Pencil className="size-3.5" aria-hidden />
          </Button>
          <Button size="sm" variant="ghost" aria-label={t.deleteReport} onClick={() => ask(t.confirmDeleteReport, () => run(() => api.delete(url)))}>
            <Trash2 className="size-3.5" aria-hidden />
          </Button>
        </span>
      </div>
      {r.note && <p className="text-sm whitespace-pre-line">{r.note}</p>}
      {r.leftover && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm whitespace-pre-line text-amber-900">
          <span className="font-semibold">{t.leftover}: </span>
          {r.leftover}
        </p>
      )}
      <section className="rounded-lg bg-sand-50 p-3 ring-1 ring-sand-200">
        <h4 className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-ink-soft uppercase">
          <Lightbulb className="size-3.5 text-brand-600" aria-hidden />
          {t.advice}
        </h4>
        {r.advice ? (
          fresh ? <TypeText id={`advice:${ctx.groupId}:${r.date}`} text={r.advice} render={(x) => <Markdown text={x} />} /> : <Markdown text={r.advice} />
        ) : thinking ? (
          <AiLoader label={t.adviceThinking} />
        ) : ctx.plan.aiEnabled ? (
          <>
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => {
              setThinking(true);
              void run(() => api.post(`${url}/advice`, {}).then(() => setFresh(true))).finally(() => setThinking(false));
            }}
          >
            <Sparkles className="size-3.5" aria-hidden />
            {t.askAdvice}
          </Button>
          <AiQuotaNote className="ml-3" />
          </>
        ) : (
          <p className="text-xs text-ink-muted">{t.aiOff}</p>
        )}
      </section>
      <ErrorText>{error}</ErrorText>
      {edit && <ReportModal ctx={ctx} item={item} dates={[r.date]} report={r} onClose={() => setEdit(false)} />}
    </div>
  );
}

// ---------- Dars muharriri ----------
type LessonDraft = Pick<GroupPlanItem, 'title' | 'afterLessonId'> & PlanLessonText;

/** `item` yo'q — yangi dars; kurs rejasidagi dars tahrirlansa faqat shu guruhda o'zgaradi. */
function LessonModal({ ctx, initial, item, onClose }: { ctx: Ctx; initial: LessonDraft; item?: GroupPlanItem; onClose: () => void }) {
  const anchors = ctx.plan.items.filter((x) => x.kind === 'plan');
  const base = `/groups/${ctx.groupId}/plan`;
  const fromPlan = item?.kind === 'plan';
  return (
    <Modal title={item ? t.editTitle : anchors.length ? t.addExtra : t.newLesson} onClose={onClose} wide>
      <p className="mb-4 text-sm text-ink-muted">{fromPlan ? t.editHint : anchors.length ? t.extraHint : t.ownPlanHint}</p>
      <LessonEditor
        initial={initial}
        enrichUrl={ctx.plan.aiEnabled ? `${base}/enrich` : undefined}
        head={
          fromPlan || !anchors.length
            ? undefined
            : (d, set) => (
                <Field label={t.extraAfter}>
                  <Select value={d.afterLessonId ?? ''} onChange={(e) => set({ ...d, afterLessonId: e.target.value || null })}>
                    {anchors.map((a, i) => (
                      <option key={a.id} value={a.id}>
                        {`${t.lesson(i + 1)}: ${a.title}`}
                      </option>
                    ))}
                    <option value="">{t.extraEnd}</option>
                  </Select>
                </Field>
              )
        }
        onCancel={onClose}
        onSave={async (d) => {
          const body = { title: d.title, content: d.content, terms: d.terms };
          if (fromPlan) await api.put(`${base}/lessons/${item.id}`, body);
          else if (item) await api.patch(`${base}/extras/${item.id}`, { ...body, afterLessonId: d.afterLessonId });
          else await api.post(`${base}/extras`, { ...body, afterLessonId: d.afterLessonId });
          await ctx.refresh();
          onClose();
        }}
      />
    </Modal>
  );
}

/** Kursda umumiy reja yo'q: ustoz o'z guruhi rejasini fayldan yuklaydi yoki bittalab qo'shadi. */
function OwnPlanTools({ ctx, onAdd }: { ctx: Ctx; onAdd: () => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const base = `/groups/${ctx.groupId}/plan`;
  async function onFile(f: File | undefined) {
    if (!f) return;
    setBusy(true);
    try {
      const drafts = await uploadFile<PlanLessonDraft[]>(`${base}/parse`, f);
      if (await confirmDialog({ message: t.ownImportConfirm(drafts.length), confirmLabel: t.import })) {
        await api.post(`${base}/extras/import`, drafts);
        await ctx.refresh();
      }
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
      if (file.current) file.current.value = '';
    }
  }
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Button variant="ghost" size="sm" onClick={downloadPlanTemplate}>
        <FileText className="size-3.5" aria-hidden />
        {t.templateMd}
      </Button>
      <Button variant="ghost" size="sm" onClick={() => downloadFile(`${base}/template.xlsx`, 'kurs-rejasi-shablon.xlsx').catch(toast.error)}>
        <FileSpreadsheet className="size-3.5" aria-hidden />
        {t.templateXlsx}
      </Button>
      <input ref={file} type="file" accept=".md,.markdown,.txt,.xlsx" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      <Button variant="secondary" size="sm" keepLabel disabled={busy} title={t.ownImportHint} onClick={() => file.current?.click()}>
        <Upload className="size-3.5" aria-hidden />
        {busy ? t.importing : t.import}
      </Button>
      <Button size="sm" keepLabel onClick={onAdd}>
        <Plus className="size-3.5" aria-hidden />
        {t.newLesson}
      </Button>
    </span>
  );
}

// ---------- Qator ----------
/** O'quvchi: kelajakdagi dars — faqat tartibi va sanasi, ochilmaydi */
function LockedRow({ item, n }: { item: GroupPlanItem; n: number }) {
  return (
    <li aria-disabled className="flex cursor-not-allowed items-center gap-3 rounded-xl bg-sand-100/60 px-4 py-3 text-ink-muted ring-1 ring-sand-200" title={t.lockedHint}>
      <Lock className="size-5 shrink-0 text-sand-400" aria-hidden />
      <span className="w-14 shrink-0 font-mono text-xs">{n > 0 && t.lesson(n)}</span>
      <span className="min-w-0 flex-1 truncate text-sm">{item.title}</span>
      {item.date && <span className="shrink-0 font-mono text-xs">{formatDateOnly(item.date)}</span>}
    </li>
  );
}

function Row({ ctx, item, n, open, onToggle, staff }: { ctx: Ctx; item: GroupPlanItem; n: number; open: boolean; onToggle: () => void; staff: boolean }) {
  const Icon = ICON[item.state];
  const extra = item.kind === 'extra' && !ctx.own;
  const url = `/groups/${ctx.groupId}/plan/${item.kind === 'plan' ? 'lessons' : 'extras'}/${item.id}`;
  // o'z rejasida faqat hali o'tilmagan darslar o'rin almashadi
  const rows = ctx.plan.items;
  const at = rows.indexOf(item);
  const swappable = (dir: -1 | 1) => staff && ctx.own && item.state === 'upcoming' && rows[at + dir]?.state === 'upcoming';
  const move = (dir: -1 | 1) => {
    const ids = rows.map((x) => x.id);
    [ids[at], ids[at + dir]] = [ids[at + dir], ids[at]];
    api.post(`/groups/${ctx.groupId}/plan/extras/reorder`, { ids }).then(ctx.refresh).catch(toast.error);
  };
  const [reporting, setReporting] = useState(false);
  const [editing, setEditing] = useState(false);
  // konspekt va terminlar ro'yxatda kelmaydi — dars ochilganda yuklanadi
  const key = `/groups/${ctx.groupId}/plan`;
  const text = useQuery({ queryKey: [key, item.id], queryFn: () => api.get<PlanLessonText>(`${key}/${item.id}`), enabled: open });
  const today = todayTashkent();
  const reported = new Set(item.reports.map((r) => r.date));
  const reportable = item.dates.filter((d) => d <= today && !reported.has(d));
  const last = item.dates.at(-1);
  const shift = staff ? pinMove(ctx.plan, item.id) : null;
  async function pin() {
    const text = shift === 'back' ? t.pinBack : t.pinForward;
    if (!(await confirmDialog({ title: t.pinHere, message: text(item.title, formatDateOnly(ctx.plan.nextDate!)), confirmLabel: t.pinHere }))) return;
    api.put(`${key}/current`, { itemId: item.id }).then(ctx.refresh).then(() => toast.success(t.pinDone)).catch(toast.error);
  }
  const unpin = () => api.delete(`${key}/current`).then(ctx.refresh).then(() => toast.success(t.pinDone)).catch(toast.error);
  return (
    <li
      className={cx(
        'rounded-xl ring-1 transition-colors',
        item.state === 'today' ? 'bg-brand-50 ring-brand-500' : extra ? 'bg-sand-50 ring-sand-200' : 'bg-white ring-sand-200',
      )}
    >
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <Icon className={cx('size-5 shrink-0', item.state === 'upcoming' ? 'text-sand-300' : item.state === 'partial' ? 'text-amber-600' : 'text-brand-600')} aria-hidden />
        <span className="w-14 shrink-0 font-mono text-xs text-ink-muted">{extra ? <CornerDownRight className="size-4" aria-hidden /> : t.lesson(n)}</span>
        <span className={cx('min-w-0 flex-1 truncate text-sm font-medium', item.state === 'upcoming' && 'text-ink-soft')}>{item.title}</span>
        {item.videoFile && <Video className="size-4 shrink-0 text-brand-600" role="img" aria-label={t.hasVideo} />}
        {extra && <Badge tone="slate">{t.extra}</Badge>}
        {item.edited && <Badge tone="slate">{t.edited}</Badge>}
        {item.state === 'today' && <Badge tone="brand">{t.today}</Badge>}
        {item.state === 'partial' && <Badge tone="amber">{t.partial}</Badge>}
        {item.date && (
          <span className="hidden shrink-0 font-mono text-xs text-ink-muted sm:inline">
            {formatDateOnly(item.date)}
            {last && last !== item.date && ` – ${formatDateOnly(last)}`}
          </span>
        )}
        <ChevronDown className={cx('size-4 shrink-0 text-ink-muted transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <div className="space-y-5 border-t border-sand-200 px-5 py-5">
          {staff && (
            <div className="flex flex-wrap items-center justify-end gap-1">
              {item.state !== 'upcoming' && !item.videoFile && (
                <span className="mr-auto">
                  <SeenButton views={ctx.views} itemId={item.id} title={item.title} />
                </span>
              )}
              {swappable(-1) && (
                <Button size="sm" variant="ghost" aria-label={t.moveUp} title={t.moveUp} onClick={() => move(-1)}>
                  <ArrowUp className="size-3.5" aria-hidden />
                </Button>
              )}
              {swappable(1) && (
                <Button size="sm" variant="ghost" aria-label={t.moveDown} title={t.moveDown} onClick={() => move(1)}>
                  <ArrowDown className="size-3.5" aria-hidden />
                </Button>
              )}
              {shift && (
                <Button size="sm" variant="secondary" keepLabel onClick={pin}>
                  <MapPin className="size-3.5" aria-hidden />
                  {t.pinHere}
                </Button>
              )}
              <Button size="sm" variant="secondary" disabled={!text.data} onClick={() => setEditing(true)}>
                <Pencil className="size-3.5" aria-hidden />
                {t.edit}
              </Button>
              {item.edited && (
                <Button size="sm" variant="ghost" onClick={() => ask(t.confirmReset, () => api.delete(url).then(ctx.refresh))}>
                  <Undo2 className="size-3.5" aria-hidden />
                  {t.resetLesson}
                </Button>
              )}
              {item.kind === 'extra' && (
                <Button size="sm" variant="ghost" onClick={() => ask(ctx.own ? t.confirmDelete : t.confirmDeleteExtra, () => api.delete(url).then(ctx.refresh))}>
                  <Trash2 className="size-3.5" aria-hidden />
                  {uz.common.delete}
                </Button>
              )}
            </div>
          )}
          {staff && ctx.plan.pinnedId === item.id && item.state !== 'done' && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-700">
              <MapPin className="size-4 shrink-0" aria-hidden />
              <span className="mr-auto">{t.pinned}</span>
              <Button size="sm" variant="ghost" keepLabel onClick={unpin}>
                <Undo2 className="size-3.5" aria-hidden />
                {t.pinUndo}
              </Button>
            </div>
          )}
          {staff && (item.state !== 'upcoming' || item.videoFile) && (
            <VideoPanel video={item.videoFile} endpoint={`${url}/video`} onDone={ctx.refresh}>
              {item.kind === 'plan' && item.state !== 'upcoming' && <VideoPick url={url} replacing={!!item.videoFile} onDone={ctx.refresh} />}
              {item.videoFile && <SeenButton views={ctx.views} itemId={item.id} title={item.title} remindUrl={`/groups/${ctx.groupId}/views/remind`} />}
            </VideoPanel>
          )}
          {staff && item.carry && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm whitespace-pre-line text-amber-900">
              <span className="font-semibold">{t.carry}: </span>
              {item.carry}
            </p>
          )}
          <LessonView
            lesson={{ ...item, content: text.data?.content ?? '', terms: text.data?.terms ?? [] }}
            video={
              item.videoFile && (
                <LessonVideo
                  key={item.videoFile.id}
                  endpoint={`${key}/${item.id}/video-url`}
                  onFirstPlay={staff ? undefined : () => void api.post(`${key}/${item.id}/watched`).catch(() => undefined)}
                />
              )
            }
            meta={extra ? t.extraHint : undefined}
          />
          {text.isLoading && <Skeleton kind="text" />}
          {!text.data && <ErrorText>{text.error?.message}</ErrorText>}
          {staff && (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="mr-auto text-lg">{t.report}</h3>
                {reportable.length > 0 && (
                  <Button size="sm" onClick={() => setReporting(true)}>
                    <ClipboardPen className="size-3.5" aria-hidden />
                    {t.report}
                  </Button>
                )}
              </div>
              {item.reports.map((r) => (
                <ReportCard key={r.date} ctx={ctx} item={item} r={r} />
              ))}
              {!item.reports.length && item.state !== 'upcoming' && <p className="text-xs text-ink-muted">{t.noReport}</p>}
            </section>
          )}
          {reporting && <ReportModal ctx={ctx} item={item} dates={reportable} onClose={() => setReporting(false)} />}
          {editing && text.data && <LessonModal ctx={ctx} item={item} initial={{ ...item, ...text.data }} onClose={() => setEditing(false)} />}
        </div>
      )}
    </li>
  );
}

/** Guruh rejasi: staff — butun reja sanalari, hisobotlar va qo'shimcha darslar bilan; o'quvchi — o'tilgan mavzular, qolganlari qulflangan. */
export function GroupPlanTab({ groupId, staff }: { groupId: string; staff: boolean }) {
  const key = `/groups/${groupId}/plan`;
  const qc = useQueryClient();
  const plan = useQuery({ queryKey: [key], queryFn: () => api.get<GroupPlan>(key) });
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const { user } = useAuth();
  const views = useViews(groupId, 'LESSON', staff && canDo(user, 'LESSONS'));
  const d = plan.data;
  if (plan.isLoading) return <Skeleton />;
  if (!d) return <ErrorText>{plan.error?.message}</ErrorText>;
  if (!d.course) return <EmptyState text={t.emptyCourse} />;
  if (!d.items.length && !staff) return <EmptyState text={t.nothingPassed} />;

  const ctx: Ctx = {
    groupId,
    plan: d,
    own: !d.items.some((x) => x.kind === 'plan'),
    views: views.data,
    refresh: () => Promise.all([qc.invalidateQueries({ queryKey: [key] }), qc.invalidateQueries({ queryKey: ['/me/today-topics'] }), qc.invalidateQueries({ queryKey: ['lms', groupId, 'views'] })]),
  };
  const opened = open ?? d.items.find((x) => x.state === 'today')?.id ?? null;
  const months = [...new Set(d.items.map((x) => x.month))];
  const planNo = new Map(d.items.filter((x) => ctx.own || x.kind === 'plan').map((x, i) => [x.id, i + 1]));
  const current = d.items.find((x) => x.state === 'today' || x.state === 'partial') ?? d.items.findLast((x) => x.state === 'done');
  return (
    <div className="space-y-4">
      {staff && (
        <Card className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-medium">{d.course.name}</span>
            <span className="flex items-center gap-3">
              {d.total > 0 && <span className="font-mono text-ink-muted">{t.progress(d.done, d.total)}</span>}
              {!ctx.own && (
                <Button size="sm" variant="secondary" onClick={() => setAdding(true)}>
                  <Plus className="size-3.5" aria-hidden />
                  {t.addExtra}
                </Button>
              )}
            </span>
          </div>
          <div className="h-2 rounded-full bg-sand-100">
            <div className="h-2 rounded-full bg-brand-600" style={{ width: `${d.total ? (d.done / d.total) * 100 : 0}%` }} />
          </div>
          {ctx.own && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-ink-muted">{t.ownPlanHint}</span>
              <OwnPlanTools ctx={ctx} onAdd={() => setAdding(true)} />
            </div>
          )}
          {!d.hasSchedule && (
            <p className="flex items-center gap-2 text-xs text-amber-700">
              <CalendarDays className="size-4" aria-hidden />
              {t.noSchedule}
            </p>
          )}
        </Card>
      )}
      {!d.items.length && <EmptyState text={t.ownPlanEmpty} hint={t.ownPlanEmptyHint} />}
      {months.map((m) => (
        <section key={m}>
          {!ctx.own && <h3 className="mb-2 text-lg">{t.month(m)}</h3>}
          <ol className="space-y-2">
            {d.items
              .filter((x) => x.month === m)
              .map((x) =>
                !staff && x.state === 'upcoming' ? (
                  <LockedRow key={x.id} item={x} n={planNo.get(x.id) ?? 0} />
                ) : (
                  <Row
                    key={x.id}
                    ctx={ctx}
                    item={x}
                    n={planNo.get(x.id) ?? 0}
                    staff={staff}
                    open={opened === x.id}
                    onToggle={() => setOpen(opened === x.id ? '' : x.id)}
                  />
                ),
              )}
          </ol>
        </section>
      ))}
      {adding && (
        <LessonModal
          ctx={ctx}
          initial={{ title: '', content: '', terms: [], afterLessonId: (current?.kind === 'plan' ? current.id : current?.afterLessonId) ?? d.items.find((x) => x.kind === 'plan')?.id ?? null }}
          onClose={() => setAdding(false)}
        />
      )}
    </div>
  );
}
