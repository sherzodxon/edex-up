import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, Text, TextInput, View } from 'react-native';
import {
  assistantPerms,
  canDo,
  currentMonth,
  formatDateOnly,
  formatDateTimeTashkent,
  isoToTashkentLocal,
  tashkentLocalToIso,
  todayTashkent,
  uz,
  type AssistantPermission,
  type AttendanceDay,
  type AttendanceStatus,
  type AwardResult,
  type GroupCoins,
  type FoundationResult,
  type FoundationStaffView,
  type GradeDay,
  type HomeworkDay,
  type LeaderboardRow,
  type Person,
  type TeacherHome,
} from '@edex/shared';
import { api } from '../../api';
import { Reopen } from '../../reopen';
import { useAuth } from '../../auth';
import { GroupPlanView } from '../../plan';
import { LessonMoves, MoveLessonButton } from '../../moves';
import { c } from '../../theme';
import { Avatar, Badge, Btn, IconBadge, Card, DateStepper, Empty, ErrorBox, Skeleton, Screen, Segmented, s, type IconName } from '../../ui';
import { ask, toast } from '../../feedback';

type Tab = 'plan' | 'attendance' | 'grades' | 'homework' | 'rating' | 'coins' | 'foundation';
const name = (p: Person) => `${p.firstName} ${p.lastName}`;

/** Pastdan chiqadigan tanlov oynasi */
function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={{ flex: 1, backgroundColor: '#0f1a0a55' }} onPress={onClose} />
        <View style={{ backgroundColor: c.sand50, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, gap: 10, paddingBottom: 36 }}>
          <View style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: c.sand300 }} />
          <Text style={s.h2}>{title}</Text>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const ST: { key: AttendanceStatus; icon: IconName; color: string; bg: string }[] = [
  { key: 'ABSENT', icon: 'close', color: c.alert600, bg: c.alert50 },
  { key: 'PRESENT', icon: 'checkmark', color: c.brand700, bg: c.brand50 },
  { key: 'LATE', icon: 'time-outline', color: c.amber600, bg: c.amber50 },
];

function AttendanceTab({ gid, day }: { gid: string; day?: string }) {
  const qc = useQueryClient();
  const [date, setDate] = useState(day ?? todayTashkent());
  const [open, setOpen] = useState<string | null>(null);
  const key = ['attendance', gid, date];
  const q = useQuery({ queryKey: key, queryFn: () => api.get<AttendanceDay>(`/groups/${gid}/attendance?date=${date}`) });
  const mark = async (studentId: string, status: AttendanceStatus | null) => {
    // Darhol ko'rsatamiz, keyin serverga
    qc.setQueryData<AttendanceDay>(key, (d) => d && { ...d, students: d.students.map((x) => (x.student.id === studentId ? { ...x, status } : x)) });
    try {
      await api.put(`/groups/${gid}/attendance`, { date, records: [{ studentId, status }] });
    } catch (e) {
      toast.error(e);
    }
    qc.invalidateQueries({ queryKey: key });
  };
  const list = q.data?.students ?? [];
  const count = (st: AttendanceStatus) => list.filter((x) => x.status === st).length;
  return (
    <>
      <DateStepper value={date} onChange={setDate} max={todayTashkent()} />
      {q.data && (
        <Text style={s.muted}>
          {uz.attendance.stats(count('PRESENT'), count('LATE'), count('ABSENT'))}
          {!q.data.isLessonDay ? ` · ${uz.attendance.noLessonToday}` : ''}
        </Text>
      )}
      {q.isLoading && <Skeleton />}
      <ErrorBox error={q.error} />
      {list.map(({ student, status, source }) => (
        // tor ekranda ism siqilmaydi — tugmalar keyingi qatorga tushadi
        <Card key={student.id} style={[s.rowBetween, { flexWrap: 'wrap' }]}>
          <View style={[s.row, { flexGrow: 1, flexShrink: 1, flexBasis: 170 }]}>
            <Avatar name={name(student)} size={40} />
            <View style={{ flexShrink: 1 }}>
              <Text style={s.name}>{name(student)}</Text>
              {source !== 'MANUAL' && source && <Text style={[s.muted, { fontSize: 12 }]}>{source === 'FACE' ? uz.face.faceBadge : uz.checkin.geoBadge}</Text>}
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 6, marginLeft: 'auto' }}>
            {ST.filter((x) => !status || open === student.id || x.key === status).map((x) => {
              const on = status === x.key;
              return (
                <Pressable
                  key={x.key}
                  onPress={() => {
                    // belgilangach faqat bitta tugma qoladi; bosilsa uchalasi qayta ochiladi
                    if (status && open !== student.id) return setOpen(student.id);
                    setOpen(null);
                    // tanlangani qayta bosilsa — belgi olib tashlanadi
                    void mark(student.id, on ? null : x.key);
                  }}
                  accessibilityLabel={on && open === student.id ? uz.attendance.clear : uz.attendanceStatus[x.key]}
                  accessibilityState={{ selected: on }}
                  style={{ width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: on ? x.color : c.sand200, backgroundColor: on ? x.bg : c.white }}
                >
                  <Ionicons name={x.icon} size={20} color={on ? x.color : c.sand400} />
                </Pressable>
              );
            })}
          </View>
        </Card>
      ))}
    </>
  );
}

function GradesTab({ gid, day }: { gid: string; day?: string }) {
  const qc = useQueryClient();
  const [date, setDate] = useState(day ?? todayTashkent());
  const [who, setWho] = useState<Person | null>(null);
  const key = ['grades', gid, date];
  const q = useQuery({ queryKey: key, queryFn: () => api.get<GradeDay>(`/groups/${gid}/grades?date=${date}`) });
  const save = async (score: number | null) => {
    if (!who) return;
    setWho(null);
    try {
      await api.put(`/groups/${gid}/grades`, { date, studentId: who.id, score });
    } catch (e) {
      toast.error(e);
    }
    qc.invalidateQueries({ queryKey: key });
  };
  return (
    <>
      <DateStepper value={date} onChange={setDate} max={todayTashkent()} />
      {q.isLoading && <Skeleton />}
      {q.data?.students.map(({ student, score }) => (
        <Card key={student.id} style={s.rowBetween} onPress={() => setWho(student)}>
          <View style={[s.row, { flexShrink: 1 }]}>
            <Avatar name={name(student)} size={40} />
            <Text style={s.name}>{name(student)}</Text>
          </View>
          <View style={[s.row, { gap: 4, backgroundColor: score ? c.amber50 : c.sand100, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 }]}>
            <Ionicons name="star" size={16} color={score ? c.amber600 : c.sand400} />
            <Text style={{ fontFamily: 'Faustina_700Bold', color: c.ink }}>{score ?? uz.grades.none}</Text>
          </View>
        </Card>
      ))}
      {who && (
        <Sheet title={`${uz.grades.title}: ${name(who)}`} onClose={() => setWho(null)}>
          {[5, 4, 3, 2, 1].map((n) => (
            <Pressable key={n} onPress={() => save(n)} style={({ pressed }) => [s.card, s.row, pressed && { opacity: 0.7 }]}>
              <View style={{ flexDirection: 'row' }}>
                {Array.from({ length: n }, (_, i) => (
                  <Ionicons key={i} name="star" size={18} color={c.amber600} />
                ))}
              </View>
              <Text style={s.name}>{n}</Text>
            </Pressable>
          ))}
          <Btn label={uz.grades.clear} variant="danger" onPress={() => save(null)} />
        </Sheet>
      )}
    </>
  );
}

function HomeworkTab({ gid, day }: { gid: string; day?: string }) {
  const qc = useQueryClient();
  const [date, setDate] = useState(day ?? todayTashkent());
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [pick, setPick] = useState<{ hid: string; student: Person } | null>(null);
  const key = ['homework', gid, date];
  const q = useQuery({ queryKey: key, queryFn: () => api.get<HomeworkDay>(`/groups/${gid}/homework?date=${date}`) });
  const refresh = () => qc.invalidateQueries({ queryKey: key });
  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch (e) {
      toast.error(e);
    }
    refresh();
  };
  const dm = `${Number(date.slice(8))}.${date.slice(5, 7)}`;

  return (
    <>
      <DateStepper value={date} onChange={setDate} max={todayTashkent()} />
      <Pressable onPress={() => setAdding(true)} style={[s.card, s.row, { borderStyle: 'dashed', borderColor: c.brand500, backgroundColor: c.brand50 }]}>
        <Ionicons name="add" size={22} color={c.brand700} />
        <Text style={{ color: c.brand700, fontFamily: 'Faustina_700Bold' }}>{uz.homework.add(dm)}</Text>
      </Pressable>
      {q.isLoading && <Skeleton />}
      {q.data && q.data.homeworks.length === 0 && <Empty icon="document-text-outline" text={uz.homework.empty} />}
      {q.data?.homeworks.map((h) => (
        <Card key={h.id}>
          <View style={s.rowBetween}>
            <Text style={s.h2}>{h.title}</Text>
            <Pressable
              hitSlop={10}
              onPress={() =>
                ask(h.title, uz.homework.confirmDelete, uz.common.delete, () => run(() => api.delete(`/groups/${gid}/homework/${h.id}`)), true)
              }
            >
              <Ionicons name="trash-outline" size={20} color={c.alert600} />
            </Pressable>
          </View>
          {q.data!.students.map((st) => {
            const p = h.results[st.id];
            return (
              <Pressable key={st.id} onPress={() => setPick({ hid: h.id, student: st })} style={[s.rowBetween, { paddingVertical: 6 }]}>
                <View style={[s.row, { flexShrink: 1 }]}>
                  <Avatar name={name(st)} size={34} />
                  <Text style={s.name}>{name(st)}</Text>
                </View>
                <Badge text={p === undefined ? '—' : `${p}%`} tone={p === undefined ? 'muted' : p >= 60 ? 'brand' : 'alert'} />
              </Pressable>
            );
          })}
        </Card>
      ))}
      {adding && (
        <Sheet title={uz.homework.add(dm)} onClose={() => setAdding(false)}>
          <TextInput style={s.input} placeholder={uz.homework.title} placeholderTextColor={c.inkMuted} value={title} onChangeText={setTitle} autoFocus />
          <Btn
            label={uz.common.save}
            disabled={!title.trim()}
            onPress={() => {
              setAdding(false);
              run(() => api.post(`/groups/${gid}/homework`, { date, title: title.trim() }));
              setTitle('');
            }}
          />
        </Sheet>
      )}
      {pick && (
        <Sheet title={`${uz.homework.setPercent}: ${name(pick.student)}`} onClose={() => setPick(null)}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {[0, 25, 50, 75, 100].map((pct) => (
              <Pressable
                key={pct}
                onPress={() => {
                  setPick(null);
                  run(() => api.put(`/groups/${gid}/homework/${pick.hid}/results`, { studentId: pick.student.id, percent: pct }));
                }}
                style={[s.card, { minWidth: 76, alignItems: 'center' }]}
              >
                <Text style={s.h2}>{pct}%</Text>
              </Pressable>
            ))}
          </View>
          <Btn
            label={uz.grades.clear}
            variant="danger"
            onPress={() => {
              setPick(null);
              run(() => api.put(`/groups/${gid}/homework/${pick.hid}/results`, { studentId: pick.student.id, percent: null }));
            }}
          />
        </Sheet>
      )}
    </>
  );
}

function RatingTab({ gid }: { gid: string }) {
  const [by, setBy] = useState<'grade' | 'coins'>('grade');
  const month = currentMonth();
  const q = useQuery({ queryKey: ['leaderboard', gid, month], queryFn: () => api.get<LeaderboardRow[]>(`/groups/${gid}/leaderboard?month=${month}`) });
  const rows = [...(q.data ?? [])].sort((a, b) => (by === 'grade' ? (b.avgGrade ?? 0) - (a.avgGrade ?? 0) : b.coins - a.coins));
  const medal = ['#d4a017', '#9aa0a6', '#b06b3a'];
  return (
    <>
      <Segmented
        items={[
          { key: 'grade', label: uz.leaderboard.byGrade, icon: 'star-outline' },
          { key: 'coins', label: uz.leaderboard.byCoins, icon: 'diamond-outline' },
        ]}
        value={by}
        onChange={setBy}
      />
      {q.isLoading && <Skeleton />}
      {rows.map((r, i) => (
        <Card key={r.student.id} style={[s.rowBetween, i === 0 ? { borderColor: c.brand500, borderWidth: 1.5 } : null]}>
          <View style={[s.row, { flexShrink: 1 }]}>
            <Text style={{ width: 22, fontFamily: 'Faustina_700Bold', color: c.inkMuted }}>{i + 1}</Text>
            <Avatar name={name(r.student)} size={42} />
            <View style={{ flexShrink: 1, gap: 4 }}>
              <Text style={s.name}>{name(r.student)}</Text>
              <View style={[s.row, { gap: 6 }]}>
                <IconBadge icon="diamond" text={String(r.coins)} />
                <IconBadge icon="star" text={String(r.avgGrade ?? '—')} tone="amber" />
              </View>
            </View>
          </View>
          {i < 3 && (by === 'grade' ? r.avgGrade !== null : r.coins > 0) && (
            <Ionicons name={i === 0 ? 'trophy' : 'medal'} size={26} color={medal[i]} />
          )}
        </Card>
      ))}
    </>
  );
}

function CoinsTab({ gid }: { gid: string }) {
  const qc = useQueryClient();
  const key = ['coins', gid];
  const q = useQuery({ queryKey: key, queryFn: () => api.get<GroupCoins>(`/groups/${gid}/coins`) });
  const [ruleId, setRuleId] = useState<string>();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [last, setLast] = useState<AwardResult | null>(null);
  const [error, setError] = useState<unknown>();
  const give = async () => {
    setError(undefined);
    if (!ruleId) return setError(new Error(uz.coins.selectRule));
    if (!sel.size) return setError(new Error(uz.coins.selectStudents));
    try {
      const r = await api.post<AwardResult>(`/groups/${gid}/coins`, { ruleId, studentIds: [...sel] });
      setLast(r);
      if (r.skipped.length) toast.info(uz.coins.skipped(r.skipped.map(name).join(', ')));
      setSel(new Set());
      qc.invalidateQueries({ queryKey: key });
    } catch (e) {
      setError(e);
    }
  };
  const undo = async () => {
    if (!last) return;
    await Promise.all(last.txIds.map((id) => api.post(`/groups/${gid}/coins/${id}/undo`))).catch(setError);
    setLast(null);
    qc.invalidateQueries({ queryKey: key });
  };
  if (q.isLoading) return <Skeleton kind="detail" />;
  if (!q.data) return <ErrorBox error={q.error} />;
  if (!q.data.canGive) return <Empty icon="diamond-outline" text={uz.coins.teacherOff} />;
  return (
    <>
      {q.data.rules.length === 0 ? (
        <Text style={s.muted}>{uz.coins.noRules}</Text>
      ) : (
        <Segmented
          items={q.data.rules.map((r) => ({ key: r.id, label: `${r.name} ${r.amount > 0 ? '+' : ''}${r.amount}` }))}
          value={ruleId ?? ''}
          onChange={setRuleId}
        />
      )}
      {q.data.students.map(({ student, balance, blocked }) => {
        const on = sel.has(student.id);
        return (
          <Card
            key={student.id}
            style={[s.rowBetween, on ? { borderColor: c.brand500, backgroundColor: c.brand50 } : null]}
            onPress={() => {
              const n = new Set(sel);
              if (on) n.delete(student.id);
              else n.add(student.id);
              setSel(n);
            }}
          >
            <View style={[s.row, { flexShrink: 1 }]}>
              <Ionicons name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? c.brand600 : c.sand400} />
              <Text style={s.name}>{name(student)}</Text>
            </View>
            <View style={s.row}>
              {blocked && <Badge text={uz.coins.debtor} tone="amber" />}
              <Text style={s.muted}>{uz.coins.coin(balance)}</Text>
            </View>
          </Card>
        );
      })}
      <ErrorBox error={error} />
      {last && (
        <View style={[s.rowBetween, { backgroundColor: c.brand50, padding: 12, borderRadius: 14 }]}>
          <Text style={{ color: c.brand700, flexShrink: 1, fontFamily: 'Faustina_400Regular' }}>{uz.coins.given(last.txIds.length, last.amount)}</Text>
          <Pressable onPress={undo} hitSlop={10}>
            <Text style={{ color: c.brand700, fontFamily: 'Faustina_700Bold' }}>{uz.coins.undo}</Text>
          </Pressable>
        </View>
      )}
      <Btn label={`${uz.coins.give}${sel.size ? ` (${sel.size})` : ''}`} onPress={give} disabled={!q.data.rules.length} />
    </>
  );
}

const F = uz.foundation;
const VERDICT_TONE = { PASSED: 'brand', CONDITIONAL: 'amber', FAILED: 'alert' } as const;
const pct = (n: number | null) => (n === null ? '—' : `${n}%`);
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Sana (stepper) + soat (SS:DD) — Tashkent vaqti */
function DateTimeRow({ label, date, time, onDate, onTime }: { label: string; date: string; time: string; onDate: (d: string) => void; onTime: (t: string) => void }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.muted}>{label}</Text>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <DateStepper value={date} onChange={onDate} />
        </View>
        <TextInput style={[s.input, { width: 84, textAlign: 'center' }]} value={time} onChangeText={onTime} placeholder="09:00" placeholderTextColor={c.inkMuted} keyboardType="numbers-and-punctuation" maxLength={5} accessibilityLabel={`${label}: ${F.timeLabel}`} />
      </View>
    </View>
  );
}

function sectionLine(r: FoundationResult) {
  return `${F.section.LITERACY} ${pct(r.literacy)} · ${F.section.PROGRAMMING} ${pct(r.programming)} · ${F.section.CYBER} ${pct(r.cyber)}`;
}

/** Foundation yo'nalish testi: oyna (ustoz ochadi) va o'quvchilar natijasi. Savollar banki — web. */
function FoundationTab({ gid }: { gid: string }) {
  const q = useQuery({ queryKey: ['foundation', gid], queryFn: () => api.get<FoundationStaffView>(`/groups/${gid}/foundation`) });
  const [form, setForm] = useState<{ sd: string; st: string; ed: string; et: string } | null>(null);
  const [busy, setBusy] = useState(false);
  if (q.isLoading) return <Skeleton kind="detail" />;
  if (!q.data) return <ErrorBox error={q.error} />;
  const v = q.data;
  const hasAttempts = v.students.some((x) => x.attempts > 0);

  const open = () => {
    const a = isoToTashkentLocal(v.exam?.startsAt) || `${todayTashkent()}T09:00`;
    const b = isoToTashkentLocal(v.exam?.endsAt) || `${todayTashkent()}T21:00`;
    setForm({ sd: a.slice(0, 10), st: a.slice(11), ed: b.slice(0, 10), et: b.slice(11) });
  };
  const save = async () => {
    if (!form) return;
    if (!HHMM.test(form.st) || !HHMM.test(form.et)) return toast.error(F.errTime);
    setBusy(true);
    try {
      await api.put(`/groups/${gid}/foundation`, { startsAt: tashkentLocalToIso(`${form.sd}T${form.st}`), endsAt: tashkentLocalToIso(`${form.ed}T${form.et}`) });
      toast.success(uz.common.saved);
      setForm(null);
      q.refetch();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  const remove = () =>
    ask(F.removeWindow, F.confirmRemove, uz.common.delete, async () => {
      try {
        await api.delete(`/groups/${gid}/foundation`);
        q.refetch();
      } catch (e) {
        toast.error(e);
      }
    }, true);

  return (
    <View style={{ gap: 12 }}>
      <Card style={{ gap: 10 }}>
        <Text style={s.h2}>{F.window}</Text>
        {v.exam ? (
          <Text style={s.name}>{`${formatDateTimeTashkent(v.exam.startsAt)} — ${formatDateTimeTashkent(v.exam.endsAt)}`}</Text>
        ) : (
          <Text style={s.muted}>{F.noWindow}</Text>
        )}
        <Text style={{ fontSize: 14, fontFamily: 'Faustina_600SemiBold', color: v.lessons.done >= 12 ? c.brand700 : c.amber600 }}>
          {F.lessonsProgress(v.lessons.done) + (v.lessons.done < 12 && v.lessons.at ? ` · ${F.lessonsReadyAt(formatDateOnly(v.lessons.at))}` : '')}
        </Text>
        <Text style={s.muted}>{F.windowHint}</Text>
        <Btn label={v.exam ? uz.common.edit : F.openWindow} icon={v.exam ? 'create-outline' : 'time-outline'} variant={v.exam ? 'secondary' : 'primary'} onPress={open} />
        {v.exam && !hasAttempts && <Btn label={F.removeWindow} icon="trash-outline" variant="danger" onPress={remove} />}
        <Text style={s.muted}>{F.bankWeb}</Text>
      </Card>

      <Text style={s.h2}>{F.results}</Text>
      {v.students.length === 0 && <Empty icon="people-outline" text={uz.common.empty} />}
      {v.students.map(({ student, attempts, inProgress, result: r, reopen }) => (
        <Card key={student.id} style={{ gap: 6 }}>
          <View style={s.rowBetween}>
            <Text style={s.name}>{`${student.firstName} ${student.lastName}`}</Text>
            {r?.total != null && <Text style={{ fontSize: 18, fontFamily: 'Faustina_700Bold', color: c.brand700 }}>{`${r.total}%`}</Text>}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {inProgress && <Badge text={F.inProgress} tone="amber" />}
            {r?.verdict && <Badge text={F.verdict[r.verdict]} tone={VERDICT_TONE[r.verdict]} />}
            {!r && !inProgress && <Badge text={F.notTaken} tone="muted" />}
            {attempts > 0 && <Badge text={F.attemptN(attempts)} tone="muted" />}
          </View>
          {r && <Text style={s.muted}>{sectionLine(r)}</Text>}
          {r && r.verdict !== 'FAILED' && r.tracks.length > 0 && <Text style={s.muted}>{`${F.track}: ${r.tracks.map((x) => F.section[x]).join(', ')}`}</Text>}
          {reopen && <Reopen name={`${student.firstName} ${student.lastName}`} used={reopen.used} leftMs={reopen.leftMs} send={() => api.post(`/groups/${gid}/foundation/students/${student.id}/reopen`)} onDone={() => q.refetch()} />}
        </Card>
      ))}

      {form && (
        <Sheet title={F.window} onClose={() => setForm(null)}>
          <DateTimeRow label={F.startsAt} date={form.sd} time={form.st} onDate={(sd) => setForm({ ...form, sd })} onTime={(st) => setForm({ ...form, st })} />
          <DateTimeRow label={F.endsAt} date={form.ed} time={form.et} onDate={(ed) => setForm({ ...form, ed })} onTime={(et) => setForm({ ...form, et })} />
          <Btn label={F.saveWindow} icon="checkmark" disabled={busy} onPress={save} />
        </Sheet>
      )}
    </View>
  );
}

export default function GroupScreen() {
  // tab va date — «Belgilanmagan darslar» dan aynan shu darsga kirish uchun
  const { id, tab: startTab, date } = useLocalSearchParams<{ id: string; tab?: Tab; date?: string }>();
  const home = useQuery({ queryKey: ['home'], queryFn: () => api.get<TeacherHome>('/teacher/home') });
  const group = home.data?.groups.find((g) => g.id === id);
  const { user } = useAuth();
  // yordamchi ustoz — faqat ruxsat berilgan bo'limlar; reyting hammaga
  const items = (
    [
      { key: 'plan', label: uz.plan.title, icon: 'book-outline', perm: 'PLAN' },
      { key: 'attendance', label: uz.attendance.tab, icon: 'calendar-outline', perm: 'ATTENDANCE' },
      { key: 'grades', label: uz.grades.tab, icon: 'star-outline', perm: 'GRADES' },
      { key: 'homework', label: uz.homework.tab, icon: 'create-outline', perm: 'HOMEWORK' },
      { key: 'rating', label: uz.leaderboard.tab, icon: 'trophy-outline', perm: null },
      { key: 'coins', label: uz.coins.tab, icon: 'diamond-outline', perm: 'COINS' },
      ...(group?.course?.isFoundation ? [{ key: 'foundation', label: F.title, icon: 'compass-outline', perm: 'EXAMS' }] : []),
    ] as { key: Tab; label: string; icon: IconName; perm: AssistantPermission | null }[]
  ).filter((x) => !x.perm || canDo(user, x.perm));
  const [picked, setTab] = useState<Tab | null>(startTab ?? null);
  const tab = picked && items.some((x) => x.key === picked) ? picked : items[0].key;
  const canCoins = canDo(user, 'COINS');
  const canMove = !assistantPerms(user);

  return (
    <Screen>
      <Stack.Screen
        options={{
          title: group?.name ?? '',
          headerRight: () =>
            canCoins && (
            <Pressable
              onPress={() => setTab('coins')}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#f3a521', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6 }}
              accessibilityLabel={uz.coins.give}
            >
              <Ionicons name="add" size={18} color={c.white} />
              <Ionicons name="diamond" size={16} color={c.white} />
            </Pressable>
            ),
        }}
      />
      <View style={[s.rowBetween, { flexWrap: 'wrap' }]}>
        <Text style={[s.muted, { flexGrow: 1, flexShrink: 1, flexBasis: 170 }]}>{group?.course?.name}</Text>
        {canMove && <MoveLessonButton gid={id} />}
      </View>
      <LessonMoves gid={id} canManage={canMove} />
      <Segmented
        items={items}
        value={tab}
        onChange={setTab}
      />
      {tab === 'plan' && <GroupPlanView gid={id} staff />}
      {tab === 'attendance' && <AttendanceTab gid={id} day={date} />}
      {tab === 'grades' && <GradesTab gid={id} day={date} />}
      {tab === 'homework' && <HomeworkTab gid={id} day={date} />}
      {tab === 'rating' && <RatingTab gid={id} />}
      {tab === 'coins' && <CoinsTab gid={id} />}
      {tab === 'foundation' && <FoundationTab gid={id} />}
    </Screen>
  );
}
