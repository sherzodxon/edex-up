'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Check, CheckCheck, Clock, Gem, Lock, Plus, Star, Undo2, Users, X, type LucideIcon } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  addMonths,
  canDo,
  canEditDate,
  EDIT_WINDOW_DAYS,
  todayTashkent,
  uz,
  weekdayOf,
  type AttendanceDay,
  type AttendanceMonth,
  type AttendanceStatus,
  type AwardResult,
  type CoinRule,
  type GroupCoins,
  type GradeDay,
  type HomeworkDay,
  type Person,
} from '@edex/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fullName } from '@/lib/options';
import { toast } from '../feedback';
import { Badge, Button, Card, cx, EmptyState, ErrorText, Input, Modal, PersonAvatar, Skeleton } from '../ui';
import { useLms } from './use-lms';

const t = uz.journal;
const STATUS: { key: AttendanceStatus; icon: LucideIcon; on: string }[] = [
  { key: 'PRESENT', icon: Check, on: 'bg-brand-600 text-white ring-brand-600' },
  { key: 'LATE', icon: Clock, on: 'bg-amber-500 text-white ring-amber-500' },
  { key: 'ABSENT', icon: X, on: 'bg-alert-500 text-white ring-alert-500' },
];
const SCORES = [1, 2, 3, 4, 5];
export const PERCENTS = [0, 25, 50, 75, 100];

/** Belgilangach faqat tanlangani qoladi; bosilsa hamma variant qayta ochiladi. */
function useCollapse(done: boolean) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const used = useRef(false);
  const collapsed = done && !open;
  // bosilgan tugma almashganda klaviatura fokusi yo'qolmasin
  useEffect(() => {
    if (used.current && document.activeElement === document.body) box.current?.querySelector('button')?.focus({ preventScroll: true });
    used.current = false;
  }, [collapsed]);
  const toggle = (v: boolean) => {
    used.current = true;
    setOpen(v);
  };
  return { box, collapsed, expand: () => toggle(true), close: () => toggle(false) };
}

const chipTone = (share: number) =>
  share >= 0.8 ? 'bg-brand-600 text-white ring-brand-600' : share >= 0.6 ? 'bg-amber-500 text-white ring-amber-500' : 'bg-alert-500 text-white ring-alert-500';

/** Bittadan bosiladigan tugmalar qatori (baho, foiz). Ochiq holatda tanlangani qayta bosilsa — o'chadi. */
export function Chips({ label, values, value, suffix = '', max, disabled, onPick }: { label: string; values: number[]; value: number | null; suffix?: string; /** eng yuqori qiymat: past baho sariq va qizil ko'rinadi */ max: number; disabled?: boolean; onPick: (v: number | null) => void }) {
  const { box, collapsed, expand, close } = useCollapse(value !== null);
  // ro'yxatda yo'q qiymat (masalan 80%) ham yig'ilgan holatda ko'rinadi
  const shown = collapsed ? [value!] : values;
  return (
    <div ref={box} role="group" aria-label={label} className="flex gap-1">
      {shown.map((v) => {
        const on = value === v;
        return (
          <button
            key={v}
            type="button"
            aria-pressed={on}
            aria-expanded={collapsed ? false : undefined}
            title={collapsed && !disabled ? t.change : undefined}
            disabled={disabled}
            onClick={() => {
              if (collapsed) return expand();
              close();
              onPick(on ? null : v);
            }}
            className={cx(
              'h-10 rounded-xl px-1.5 font-mono text-sm font-semibold ring-1 transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 sm:flex-none',
              collapsed ? 'min-w-10' : 'min-w-0 flex-1 sm:min-w-10',
              on ? chipTone(v / max) : 'bg-white text-ink-soft ring-sand-200 hover:bg-sand-100',
            )}
          >
            {v}
            {suffix && <span className="text-[10px] opacity-70">{suffix}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Davomat: belgilanmaganda uchta tugma, keyin faqat belgilangani */
function MarkButtons({ label, status, disabled, onMark }: { label: string; status?: AttendanceStatus | null; disabled: boolean; onMark: (s: AttendanceStatus | null) => void }) {
  const { box, collapsed, expand, close } = useCollapse(!!status);
  return (
    <div ref={box} role="group" aria-label={label} className="flex shrink-0 justify-end gap-1 lg:w-32">
      {STATUS.filter((x) => !collapsed || x.key === status).map(({ key, icon: Icon, on }) => (
        <button
          key={key}
          type="button"
          aria-pressed={status === key}
          aria-expanded={collapsed ? false : undefined}
          aria-label={uz.attendanceStatus[key]}
          title={disabled ? uz.attendanceStatus[key] : `${uz.attendanceStatus[key]}${collapsed ? ` · ${t.change}` : status === key ? ` · ${uz.attendance.clear}` : ''}`}
          disabled={disabled}
          onClick={() => {
            if (collapsed) return expand();
            close();
            // tanlangani qayta bosilsa — belgi olib tashlanadi (adashib bosilgan bo'lsa)
            onMark(status === key ? null : key);
          }}
          className={cx(
            'grid size-10 place-items-center rounded-xl ring-1 transition active:scale-95 disabled:cursor-not-allowed',
            status === key ? on : 'bg-white text-sand-400 ring-sand-200 hover:bg-sand-100 disabled:opacity-40',
          )}
        >
          <Icon className="size-4.5" strokeWidth={2.5} aria-hidden />
        </button>
      ))}
    </div>
  );
}

/** `ref`: tanlangan tugma (kun, tab) gorizontal qatorda ko'rinib tursin (sahifani siljitmaydi) */
export const showInRow = (el: HTMLElement | null) => {
  if (el?.parentElement) el.parentElement.scrollLeft = el.offsetLeft - el.parentElement.offsetLeft - el.parentElement.clientWidth + el.offsetWidth + 8;
};

/** Ketma-ket yuboradi: bir vaqtda ko'p tranzaksiya bazani band qilmasin */
async function each<T>(items: T[], fn: (x: T) => Promise<unknown>) {
  for (const x of items) await fn(x);
}

/** Dars jurnali: bitta ekranda davomat, baho, uy vazifasi foizi, coin. Har bosish darhol saqlanadi. */
export function Journal({ groupId }: { groupId: string }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const asked = useSearchParams().get('date');
  const today = todayTashkent();
  const [picked, setPicked] = useState(asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked <= today ? asked : '');
  const can = { att: canDo(user, 'ATTENDANCE'), grade: canDo(user, 'GRADES'), hw: canDo(user, 'HOMEWORK'), coin: canDo(user, 'COINS'), give: canDo(user, 'LESSONS') };

  // dars kunlari: shu va oldingi oy jadvalidan
  const month = today.slice(0, 7);
  const cur = useLms<AttendanceMonth>(groupId, `/attendance/month?month=${month}`, can.att);
  const prev = useLms<AttendanceMonth>(groupId, `/attendance/month?month=${addMonths(month, -1)}`, can.att);
  const days = [...(prev.data?.dates ?? []), ...(cur.data?.dates ?? [])].filter((d) => d <= today).slice(-5);
  // kun aniq bo'lmaguncha so'rov yuborilmaydi (bugun emas, oxirgi dars kuni ochiladi)
  const ready = !can.att || !!picked || (!cur.isLoading && !prev.isLoading);
  const date = picked || days.at(-1) || today;
  // taqvimdan tanlangan boshqa kun ham qatorda ko'rinadi (telefonda sana maydoni faqat belgi)
  const shown = days.includes(date) ? days : [...days, date].sort();

  const paths = { att: `/attendance?date=${date}`, grade: `/grades?date=${date}`, hw: `/homework?date=${date}`, coin: '/coins' };
  const att = useLms<AttendanceDay>(groupId, paths.att, ready && can.att);
  const grades = useLms<GradeDay>(groupId, paths.grade, ready && can.grade);
  const hw = useLms<HomeworkDay>(groupId, paths.hw, ready && can.hw);
  const coins = useLms<GroupCoins>(groupId, paths.coin, can.coin);

  const [awarding, setAwarding] = useState<Person | null>(null);
  const [last, setLast] = useState<{ text: string; txIds: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!last) return;
    const id = setTimeout(() => setLast(null), 8000);
    return () => clearTimeout(id);
  }, [last]);

  const editable = canEditDate(date, today, user?.role === 'ADMIN');
  const students: Person[] = att.data?.students.map((x) => x.student) ?? grades.data?.students.map((x) => x.student) ?? hw.data?.students ?? coins.data?.students.map((x) => x.student) ?? [];
  const marks = new Map(att.data?.students.map((x) => [x.student.id, x]));
  const scores = new Map(grades.data?.students.map((x) => [x.student.id, x.score]));
  const balances = new Map(coins.data?.students.map((x) => [x.student.id, x.balance]));
  const homeworks = hw.data?.homeworks ?? [];
  const debtor = !!awarding && !!coins.data?.students.find((x) => x.student.id === awarding.id)?.blocked;

  /** Darhol ko'rsatadi, keyin saqlaydi; xato bo'lsa serverdagi holatga qaytadi. */
  async function save<T>(path: string, change: (d: T) => T, request: () => Promise<unknown>) {
    const key = ['lms', groupId, path];
    await qc.cancelQueries({ queryKey: key });
    qc.setQueryData<T>(key, (d) => d && change(d));
    try {
      await request();
    } catch (e) {
      toast.error(e);
      await qc.invalidateQueries({ queryKey: key });
    }
    // «Belgilanmagan darslar» va oylik jadval yangilansin
    void qc.invalidateQueries({ queryKey: ['/teacher/pending'] });
    // davomat, baho va foiz uchun avtomatik coin qoidasi balansni o'zgartirishi mumkin
    if (can.coin) void qc.invalidateQueries({ queryKey: ['lms', groupId, paths.coin] });
    if (path === paths.att) void qc.invalidateQueries({ queryKey: ['lms', groupId, `/attendance/month?month=${date.slice(0, 7)}`] });
  }

  const mark = (ids: string[], status: AttendanceStatus | null) =>
    save<AttendanceDay>(
      paths.att,
      (d) => ({ ...d, students: d.students.map((x) => (ids.includes(x.student.id) ? { ...x, status, source: status && 'MANUAL' } : x)) }),
      () => api.put(`/groups/${groupId}/attendance`, { date, records: ids.map((studentId) => ({ studentId, status })) }),
    );
  const grade = (studentId: string, score: number | null) =>
    save<GradeDay>(
      paths.grade,
      (d) => ({ ...d, students: d.students.map((x) => (x.student.id === studentId ? { ...x, score } : x)) }),
      () => api.put(`/groups/${groupId}/grades`, { date, studentId, score }),
    );
  const setPercent = (hid: string, ids: string[], percent: number | null) =>
    save<HomeworkDay>(
      paths.hw,
      (d) => ({
        ...d,
        homeworks: d.homeworks.map((h) => {
          if (h.id !== hid) return h;
          const results = { ...h.results };
          for (const id of ids) {
            if (percent === null) delete results[id];
            else results[id] = percent;
          }
          return { ...h, results };
        }),
      }),
      () => each(ids, (studentId) => api.put(`/groups/${groupId}/homework/${hid}/results`, { studentId, percent })),
    );

  async function award(rule: CoinRule) {
    if (!awarding || busy) return;
    setBusy(true);
    try {
      const r = await api.post<AwardResult>(`/groups/${groupId}/coins`, { ruleId: rule.id, studentIds: [awarding.id] });
      setLast({ text: t.awarded(fullName(awarding), r.amount, rule.name), txIds: r.txIds });
      setAwarding(null);
      void qc.invalidateQueries({ queryKey: ['lms', groupId, paths.coin] });
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  }
  async function undo() {
    if (!last) return;
    setLast(null);
    try {
      await each(last.txIds, (id) => api.post(`/groups/${groupId}/coins/${id}/undo`));
      void qc.invalidateQueries({ queryKey: ['lms', groupId, paths.coin] });
    } catch (e) {
      toast.error(e);
    }
  }

  const unmarked = students.filter((s) => !marks.get(s.id)?.status).map((s) => s.id);
  const here = students.filter((s) => marks.get(s.id)?.status !== 'ABSENT').map((s) => s.id);
  const loading = !ready || att.isLoading || grades.isLoading || hw.isLoading;
  const error = att.error ?? grades.error ?? hw.error;

  return (
    <div className="space-y-3 pb-16">
      <div className="flex items-center gap-2">
        <div role="radiogroup" aria-label={uz.attendance.date} className="flex min-w-0 flex-1 gap-1.5 [scrollbar-width:none] overflow-x-auto p-px">
          {shown.map((d) => (
            <button
              key={d}
              ref={d === date ? showInRow : undefined}
              type="button"
              role="radio"
              aria-checked={d === date}
              onClick={() => setPicked(d)}
              className={cx(
                'flex min-w-12 shrink-0 flex-col items-center rounded-2xl px-2.5 py-1.5 ring-1 transition',
                d === date ? 'bg-ink text-white ring-ink' : 'bg-white text-ink-soft ring-sand-200 hover:bg-sand-100',
              )}
            >
              <span className="text-[11px] opacity-70">{d === today ? t.today : t.weekdays[weekdayOf(d) - 1]}</span>
              <span className="font-mono text-base font-semibold">{Number(d.slice(8))}</span>
            </button>
          ))}
        </div>
        <Input type="date" aria-label={uz.attendance.date} className="w-40 shrink-0 max-sm:w-12 max-sm:[&_input]:px-0 max-sm:[&_input]:text-transparent" max={today} value={date} onChange={(e) => e.target.value && setPicked(e.target.value)} />
      </div>

      {!editable && (
        <p className="flex items-center gap-2 rounded-xl bg-sand-100 p-3 text-sm text-ink-muted">
          <Lock className="size-4 shrink-0" aria-hidden />
          {uz.attendance.editWindow(EDIT_WINDOW_DAYS)}
        </p>
      )}
      {att.data && !att.data.isLessonDay && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{uz.attendance.noLessonToday}</p>}
      <ErrorText>{error?.message}</ErrorText>
      {loading && <Skeleton />}
      {!loading && !error && !students.length && <EmptyState icon={Users} text={uz.common.empty} />}

      {!loading && students.length > 0 && (
        <>
          {editable && (
            <div className="flex flex-wrap items-center gap-2">
              {can.att && unmarked.length > 0 && (
                <Button size="sm" keepLabel onClick={() => void mark(unmarked, 'PRESENT')}>
                  <CheckCheck className="size-4" aria-hidden />
                  {unmarked.length === students.length ? uz.attendance.allPresent : t.restPresent(unmarked.length)}
                </Button>
              )}
              {homeworks.map((h) => {
                const rest = here.filter((id) => h.results[id] === undefined);
                return rest.length > 0 ? (
                  <Button key={h.id} size="sm" variant="secondary" keepLabel onClick={() => void setPercent(h.id, rest, 100)}>
                    <CheckCheck className="size-4" aria-hidden />
                    {t.restDone(h.title, rest.length)}
                  </Button>
                ) : null;
              })}
              <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-ink-muted">
                <Check className="size-3.5 text-brand-600" aria-hidden />
                {t.saved}
              </span>
            </div>
          )}

          <ul className="overflow-hidden rounded-(--radius-card) bg-white ring-1 ring-sand-200">
            {students.map((s) => {
              const m = marks.get(s.id);
              const absent = m?.status === 'ABSENT';
              return (
                <li key={s.id} className={cx('grid gap-x-6 gap-y-2.5 border-b border-sand-100 p-4 transition-colors last:border-0 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center', absent && 'bg-sand-50')}>
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="max-sm:hidden">
                      <PersonAvatar name={fullName(s)} size={40} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 font-medium">
                        <span className="min-w-0 break-words">{fullName(s)}</span>
                        {m?.source === 'FACE' && <Badge tone="brand">{uz.face.faceBadge}</Badge>}
                        {m?.source === 'GEO' && <Badge tone="brand">{uz.checkin.geoBadge}</Badge>}
                      </div>
                      {can.coin && (
                        <button type="button" onClick={() => setAwarding(s)} aria-label={`${uz.coins.give}: ${fullName(s)}`} className="-ml-1 inline-flex items-center gap-1 rounded-lg px-1 py-0.5 text-sm text-ink-muted transition hover:bg-brand-50 hover:text-brand-700">
                          <Gem className="size-3.5" aria-hidden />
                          <span className="font-mono">{balances.get(s.id) ?? 0}</span>
                          <Plus className="size-3.5 text-brand-600" aria-hidden />
                        </button>
                      )}
                    </div>
                    {can.att && (
                      <MarkButtons key={date} label={`${uz.attendance.tab}: ${fullName(s)}`} status={m?.status} disabled={!editable} onMark={(key) => void mark([s.id], key)} />
                    )}
                  </div>
                  {/* kelmaganga baho yo'q; kompyuterda ustunlar siljimasin deb joyi saqlanadi */}
                  <div className={cx('grid gap-2 lg:flex lg:gap-6', absent && 'max-lg:hidden lg:invisible')}>
                    {can.grade && (
                      <div className="flex items-center gap-2">
                        <span className="inline-flex w-14 shrink-0 items-center gap-1 text-xs text-ink-muted">
                          <Star className="size-3.5 text-amber-500" aria-hidden />
                          {uz.grades.tab}
                        </span>
                        <div className="flex-1 lg:w-54">
                          <Chips key={date} label={`${uz.grades.tab}: ${fullName(s)}`} values={SCORES} max={5} value={scores.get(s.id) ?? null} disabled={!editable} onPick={(v) => void grade(s.id, v)} />
                        </div>
                      </div>
                    )}
                    {homeworks.map((h) => (
                      <div key={h.id} className="min-w-0 lg:w-60">
                        <div className="mb-1 line-clamp-2 text-xs text-ink-muted lg:max-w-60 lg:truncate" title={h.title}>
                          {h.title}
                        </div>
                        <Chips label={`${h.title}: ${fullName(s)}`} values={PERCENTS} max={100} value={h.results[s.id] ?? null} suffix="%" disabled={!editable} onPick={(v) => void setPercent(h.id, [s.id], v)} />
                      </div>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
          {/* vazifa oxirgi darsdan keyin ham, keyingi darsgacha berilishi mumkin */}
          {can.give && (date === today || date === days.at(-1)) && <QuickHomework groupId={groupId} />}
        </>
      )}

      {awarding && (
        <Modal title={fullName(awarding)} onClose={() => setAwarding(null)}>
          {!coins.data?.rules.length && <EmptyState bare small icon={Gem} text={coins.data?.canGive === false ? uz.coins.teacherOff : uz.coins.noRules} />}
          {debtor && <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">{uz.coins.allBlocked}</p>}
          <div className="grid gap-2 sm:grid-cols-2">
            {coins.data?.rules.map((r) => (
              <button key={r.id} type="button" disabled={busy || (debtor && r.amount > 0)} onClick={() => void award(r)} className="flex min-h-14 items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 text-left text-sm font-medium ring-1 ring-sand-200 transition hover:bg-sand-50 active:scale-[.98] disabled:opacity-60">
                {r.name}
                <span className={cx('font-mono text-lg font-semibold', r.amount < 0 ? 'text-alert-600' : 'text-brand-700')}>{r.amount > 0 ? `+${r.amount}` : r.amount}</span>
              </button>
            ))}
          </div>
        </Modal>
      )}
      {last && (
        <div role="status" className="fixed inset-x-4 bottom-[max(env(safe-area-inset-bottom),1rem)] z-40 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-ink py-2 pr-2 pl-4 text-sm text-white shadow-2xl">
          <Gem className="size-4 shrink-0 text-brand-300" aria-hidden />
          <span className="min-w-0 flex-1 truncate">{last.text}</span>
          <button type="button" onClick={() => void undo()} className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 font-medium transition hover:bg-white/25">
            <Undo2 className="size-4" aria-hidden />
            {t.undo}
          </button>
        </div>
      )}
    </div>
  );
}

/** Uyga vazifa bir qatorda: keyingi darsda tekshiriladi. To'liq shakl — «Vazifalar» tabida. */
function QuickHomework({ groupId }: { groupId: string }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  async function give() {
    setBusy(true);
    try {
      await api.post(`/groups/${groupId}/assignments`, { title: title.trim(), checkMode: 'IN_CLASS', formats: [] });
      setTitle('');
      toast.success(t.given);
      void qc.invalidateQueries({ queryKey: ['lms', groupId, '/assignments'] });
      void qc.invalidateQueries({ queryKey: ['/teacher/pending'] });
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card>
      <h3 className="font-semibold">{t.homework}</h3>
      <p className="mb-3 text-sm text-ink-muted">{t.homeworkHint}</p>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (title.trim()) void give();
        }}
      >
        <Input value={title} placeholder={t.homeworkPlaceholder} aria-label={t.homework} onChange={(e) => setTitle(e.target.value)} />
        <Button type="submit" className="shrink-0" disabled={busy || !title.trim()}>
          {t.give}
        </Button>
      </form>
    </Card>
  );
}
