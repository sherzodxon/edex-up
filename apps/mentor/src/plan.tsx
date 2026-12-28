/**
 * Kurs rejasi (Mentor va EdEx Up ilovalarida bir xil nusxa): bugungi mavzu, guruh rejasi, konspekt (Markdown), terminlar,
 * ustoz uchun dars hisoboti va maslahat. Qo'shimcha darsni qo'shish/tahrirlash — faqat web.
 */
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Fragment, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, Text, TextInput, type TextStyle, View } from 'react-native';
import { bidi, formatDateOnly, hasArabic, pinMove, textDir, todayTashkent, uz, type GroupPlan, type GroupPlanItem, type PlanLessonText, type PlanReportRow, type TodayTopic } from '@edex/shared';
import { api } from './api';
import { c } from './theme';
import { Badge, Btn, Card, Empty, ErrorBox, Skeleton, s, type IconName } from './ui';
import { ask, toast } from './feedback';
import { AiLoader, TypeText } from './ai-motion';

const t = uz.plan;
const MONO = 'JetBrainsMono_500Medium';

// ---------- Markdown (sarlavha, ro'yxat, iqtibos, kod, **qalin**, *kursiv*, `kod`, havola) ----------
const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*|\[[^\]]+\]\([^)\s]+\))/g;

function Inline({ text, style }: { text: string; style?: TextStyle }) {
  return (
    // arabcha: yo'nalish belgisi qator boshida, shrift — telefonniki (Noto Naskh / Geeza)
    <Text style={[st.p, style, textDir(text) === 'rtl' && st.rtl]}>
      {bidi(text).split(INLINE).map((part, i) => {
        if (!part) return null;
        if (part.startsWith('**')) return <Text key={i} style={{ fontFamily: 'Faustina_700Bold' }}>{part.slice(2, -2)}</Text>;
        if (part.startsWith('`')) return <Text key={i} style={st.code}>{part.slice(1, -1)}</Text>;
        const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
        if (link)
          return (
            <Text key={i} style={{ color: c.brand700, textDecorationLine: 'underline' }} onPress={() => /^https?:/i.test(link[2]) && void Linking.openURL(link[2])}>
              {link[1]}
            </Text>
          );
        if (part.length > 2 && part.startsWith('*') && part.endsWith('*')) return <Text key={i} style={{ fontStyle: 'italic' }}>{part.slice(1, -1)}</Text>;
        return <Fragment key={i}>{part}</Fragment>;
      })}
    </Text>
  );
}

type Block = { kind: 'h' | 'p' | 'li' | 'ol' | 'quote' | 'code'; text: string; level?: number; n?: string };

function blocks(md: string): Block[] {
  const out: Block[] = [];
  let code: string[] | null = null;
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push({ kind: 'p', text: para.join(' ') });
    para = [];
  };
  for (const line of md.replace(/\r\n?/g, '\n').split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) {
      if (code) {
        out.push({ kind: 'code', text: code.join('\n') });
        code = null;
      } else {
        flush();
        code = [];
      }
      continue;
    }
    if (code) {
      code.push(line);
      continue;
    }
    const h = /^(#{1,6})\s+(.+)$/.exec(line);
    const li = /^\s*[-*+]\s+(.+)$/.exec(line);
    const ol = /^\s*(\d+)[.)]\s+(.+)$/.exec(line);
    const q = /^>\s?(.*)$/.exec(line);
    const b: Block | null = h
      ? { kind: 'h', text: h[2], level: h[1].length }
      : li
        ? { kind: 'li', text: li[1] }
        : ol
          ? { kind: 'ol', text: ol[2], n: ol[1] }
          : q
            ? { kind: 'quote', text: q[1] }
            : null;
    if (b) {
      flush();
      out.push(b);
    } else if (!line.trim()) flush();
    else para.push(line.trim());
  }
  if (code) out.push({ kind: 'code', text: code.join('\n') });
  flush();
  return out;
}

export function Markdown({ text }: { text: string }) {
  return (
    <View style={{ gap: 8 }}>
      {blocks(text).map((b, i) => {
        if (b.kind === 'h') return <Inline key={i} text={b.text} style={b.level! <= 2 ? st.h : st.h3} />;
        if (b.kind === 'code')
          return (
            <ScrollView showsHorizontalScrollIndicator={false} key={i} horizontal style={st.pre} contentContainerStyle={{ padding: 12 }}>
              <Text style={[st.code, { color: '#e9f5dd', backgroundColor: 'transparent' }]}>{b.text}</Text>
            </ScrollView>
          );
        if (b.kind === 'quote')
          return (
            <View key={i} style={st.quote}>
              <Inline text={b.text} />
            </View>
          );
        if (b.kind === 'li' || b.kind === 'ol')
          return (
            <View key={i} style={{ flexDirection: textDir(b.text) === 'rtl' ? 'row-reverse' : 'row', gap: 8, paddingHorizontal: 4 }}>
              <Text style={[st.p, { color: c.brand600, fontFamily: b.kind === 'ol' ? MONO : 'Faustina_700Bold' }]}>{b.kind === 'ol' ? `${b.n}.` : '•'}</Text>
              <View style={{ flex: 1 }}>
                <Inline text={b.text} />
              </View>
            </View>
          );
        return <Inline key={i} text={b.text} />;
      })}
    </View>
  );
}

export function TermList({ terms }: { terms: PlanLessonText['terms'] }) {
  if (!terms.length) return null;
  return (
    <View style={st.terms}>
      <View style={s.row}>
        <Ionicons name="book-outline" size={16} color={c.brand600} />
        <Text style={[s.label, { marginTop: 0 }]}>{t.terms}</Text>
      </View>
      {terms.map((x) => (
        <View key={x.term} style={{ gap: 2 }}>
          <Text style={[{ fontFamily: MONO, color: c.brand700, fontSize: 14, textAlign: 'left' }, hasArabic(x.term) && st.arabicTerm]}>{bidi(x.term)}</Text>
          {!!x.definition && <Text style={s.muted}>{bidi(x.definition)}</Text>}
        </View>
      ))}
    </View>
  );
}

// ---------- Bosh sahifa: bugungi mavzu ----------
export function TodayTopics() {
  const q = useQuery({ queryKey: ['today-topics'], queryFn: () => api.get<TodayTopic[]>('/me/today-topics'), refetchInterval: 5 * 60_000 });
  const rows = (q.data ?? []).filter((r) => r.lesson || r.next);
  if (!rows.length) return null;
  return (
    <View style={{ gap: 10 }}>
      <View style={s.row}>
        <Ionicons name="sparkles-outline" size={20} color={c.brand600} />
        <Text style={s.h2}>{t.todayTopic}</Text>
      </View>
      {rows.map((r) => (
        <Card key={r.groupId} onPress={() => router.push(`/group/${r.groupId}`)} style={r.lesson ? { borderColor: c.brand500 } : undefined}>
          <View style={s.rowBetween}>
            <Text style={[s.muted, { fontFamily: 'Faustina_600SemiBold', color: c.ink }]}>{r.groupName}</Text>
            {!!r.courseName && (
              <Text style={[s.muted, { fontSize: 12, flexShrink: 1 }]} numberOfLines={1}>
                {r.courseName}
              </Text>
            )}
          </View>
          {r.lesson ? (
            <>
              <Text style={{ fontSize: 19, fontFamily: 'Faustina_700Bold', color: c.ink, textAlign: 'left' }}>{r.lesson.title}</Text>
              {r.lesson.terms.length > 0 && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {r.lesson.terms.slice(0, 6).map((x) => (
                    <Text key={x.term} style={st.chip}>
                      {x.term}
                    </Text>
                  ))}
                </View>
              )}
            </>
          ) : (
            <Text style={s.muted}>{t.noLessonToday}</Text>
          )}
          {r.next && (
            <View style={[s.row, { gap: 6, borderTopWidth: 1, borderTopColor: c.sand100, paddingTop: 8, marginTop: 2 }]}>
              <Ionicons name="arrow-forward" size={14} color={c.inkMuted} />
              <Text style={[s.muted, { fontSize: 13, flex: 1 }]} numberOfLines={1}>
                {t.nextTopic}: <Text style={{ fontFamily: 'Faustina_600SemiBold', color: c.ink }}>{r.next.title}</Text>
              </Text>
              {r.next.date && <Text style={{ fontFamily: MONO, fontSize: 12, color: c.inkMuted }}>{formatDateOnly(r.next.date)}</Text>}
            </View>
          )}
        </Card>
      ))}
    </View>
  );
}

// ---------- Hisobot (ustoz) ----------
const confirmAsk = (message: string, onYes: () => void) => ask(uz.common.deleteTitle, message, uz.common.delete, onYes, true);

function ReportSheet({ gid, item, dates, report, onClose, onSaved }: {
  gid: string;
  item: GroupPlanItem;
  dates: string[];
  report?: PlanReportRow;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [date, setDate] = useState(report?.date ?? dates.at(-1) ?? '');
  const [status, setStatus] = useState<'DONE' | 'PARTIAL'>(report?.status ?? 'DONE');
  const [note, setNote] = useState(report?.note ?? '');
  const [leftover, setLeftover] = useState(report?.leftover ?? '');
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await api.put(`/groups/${gid}/plan/reports/${date}`, { itemId: item.id, status, note, leftover });
      onSaved();
      onClose();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  const options: { v: 'DONE' | 'PARTIAL'; label: string; hint: string; icon: IconName }[] = [
    { v: 'DONE', label: t.statusDone, hint: t.statusDoneHint, icon: 'checkmark-circle-outline' },
    { v: 'PARTIAL', label: t.statusPartial, hint: t.statusPartialHint, icon: 'timer-outline' },
  ];
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={{ flex: 1, backgroundColor: '#0f1a0a55' }} onPress={onClose} />
        <ScrollView showsVerticalScrollIndicator={false} style={st.sheet} contentContainerStyle={{ gap: 10, padding: 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <View style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: c.sand300 }} />
          <Text style={s.h2}>{t.reportTitle}</Text>
          <Text style={s.muted}>{item.title}</Text>
          {dates.length > 1 && !report && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {dates.map((d) => (
                <Pressable key={d} onPress={() => setDate(d)} style={[s.segItem, d === date && s.segOn]} accessibilityState={{ selected: d === date }}>
                  <Text style={[{ fontFamily: MONO, color: c.ink }, d === date && { color: c.white }]}>{formatDateOnly(d)}</Text>
                </Pressable>
              ))}
            </View>
          )}
          {options.map((o) => {
            const on = status === o.v;
            return (
              <Pressable
                key={o.v}
                onPress={() => setStatus(o.v)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={[st.radio, on && { borderColor: c.brand500, backgroundColor: c.brand50, borderWidth: 2 }]}
              >
                <Ionicons name={o.icon} size={22} color={on ? c.brand600 : c.inkMuted} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: 'Faustina_600SemiBold', color: c.ink, fontSize: 15 }}>{o.label}</Text>
                  <Text style={[s.muted, { fontSize: 12 }]}>{o.hint}</Text>
                </View>
              </Pressable>
            );
          })}
          <Text style={s.label}>{t.note}</Text>
          <TextInput style={[s.input, st.area]} value={note} onChangeText={setNote} multiline />
          {status === 'PARTIAL' && (
            <>
              <Text style={s.label}>{t.leftover}</Text>
              <TextInput style={[s.input, st.area]} value={leftover} onChangeText={setLeftover} multiline />
            </>
          )}
          <ErrorBox error={error} />
          <Btn label={busy ? uz.common.loading : uz.common.save} onPress={save} disabled={busy || !date || (status === 'PARTIAL' && !leftover.trim())} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function ReportCard({ gid, plan, item, r, onChanged }: { gid: string; plan: GroupPlan; item: GroupPlanItem; r: PlanReportRow; onChanged: () => void }) {
  const [edit, setEdit] = useState(false);
  const [busy, setBusy] = useState(false);
  // AI maslahati so'ralmoqda / hozirgina keldi (faqat yangisi yozilib chiqadi)
  const [thinking, setThinking] = useState(false);
  const [fresh, setFresh] = useState(false);
  const [error, setError] = useState<unknown>();
  const url = `/groups/${gid}/plan/reports/${r.date}`;
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(undefined);
    try {
      await fn();
      onChanged();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={st.report}>
      <View style={s.rowBetween}>
        <View style={[s.row, { gap: 8, flexShrink: 1 }]}>
          <Text style={{ fontFamily: MONO, fontSize: 12, color: c.inkMuted }}>{formatDateOnly(r.date)}</Text>
          <Badge text={r.status === 'DONE' ? t.statusDone : t.statusPartial} tone={r.status === 'DONE' ? 'brand' : 'amber'} />
        </View>
        <View style={[s.row, { gap: 14 }]}>
          <Pressable hitSlop={8} onPress={() => setEdit(true)} accessibilityLabel={t.edit}>
            <Ionicons name="create-outline" size={20} color={c.inkMuted} />
          </Pressable>
          <Pressable hitSlop={8} onPress={() => confirmAsk(t.confirmDeleteReport, () => void run(() => api.delete(url)))} accessibilityLabel={t.deleteReport}>
            <Ionicons name="trash-outline" size={20} color={c.alert600} />
          </Pressable>
        </View>
      </View>
      {!!r.note && <Text style={st.p}>{r.note}</Text>}
      {!!r.leftover && (
        <Text style={[st.p, st.amber]}>
          <Text style={{ fontFamily: 'Faustina_700Bold' }}>{t.leftover}: </Text>
          {r.leftover}
        </Text>
      )}
      <View style={st.advice}>
        <View style={[s.row, { gap: 6 }]}>
          <Ionicons name="bulb-outline" size={16} color={c.brand600} />
          <Text style={{ fontFamily: 'Faustina_700Bold', fontSize: 12, color: c.inkMuted }}>{t.advice.toUpperCase()}</Text>
        </View>
        {r.advice ? (
          fresh ? <TypeText id={`advice:${r.date}:${r.advice.length}`} text={r.advice} render={(x) => <Markdown text={x} />} /> : <Markdown text={r.advice} />
        ) : thinking ? (
          <AiLoader label={t.adviceThinking} />
        ) : plan.aiEnabled ? (
          <Btn
            variant="secondary"
            icon="sparkles-outline"
            label={t.askAdvice}
            disabled={busy}
            onPress={() => {
              setThinking(true);
              void run(() => api.post(`${url}/advice`, {}).then(() => setFresh(true))).finally(() => setThinking(false));
            }}
          />
        ) : (
          <Text style={[s.muted, { fontSize: 12 }]}>{t.aiOff}</Text>
        )}
      </View>
      <ErrorBox error={error} />
      {edit && <ReportSheet gid={gid} item={item} dates={[r.date]} report={r} onClose={() => setEdit(false)} onSaved={onChanged} />}
    </View>
  );
}

// ---------- Guruh rejasi ----------
const STATE_ICON: Record<GroupPlanItem['state'], { icon: IconName; color: string }> = {
  done: { icon: 'checkmark-circle', color: c.brand600 },
  today: { icon: 'radio-button-on', color: c.brand600 },
  partial: { icon: 'timer-outline', color: c.amber600 },
  upcoming: { icon: 'ellipse-outline', color: c.sand300 },
};

/** Mavzu va konspektni faqat shu guruh uchun tahrirlash. Terminlar, video va tartib — web'da. */
function LessonSheet({ gid, item, text, onClose, onSaved }: { gid: string; item: GroupPlanItem; text: PlanLessonText; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(item.title);
  const [content, setContent] = useState(text.content);
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const body = { title, content, terms: text.terms };
      await (item.kind === 'plan' ? api.put(`/groups/${gid}/plan/lessons/${item.id}`, body) : api.patch(`/groups/${gid}/plan/extras/${item.id}`, body));
      onSaved();
      onClose();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={{ flex: 1, backgroundColor: '#0f1a0a55' }} onPress={onClose} />
        <ScrollView showsVerticalScrollIndicator={false} style={st.sheet} contentContainerStyle={{ gap: 10, padding: 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <View style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: c.sand300 }} />
          <Text style={s.h2}>{t.editTitle}</Text>
          <Text style={s.muted}>{t.editHint}</Text>
          <Text style={s.label}>{t.lessonTitle}</Text>
          <TextInput style={s.input} value={title} onChangeText={setTitle} maxLength={200} />
          <Text style={s.label}>{t.content}</Text>
          <TextInput style={[s.input, { minHeight: 200, textAlignVertical: 'top' }]} multiline value={content} onChangeText={setContent} />
          <ErrorBox error={error} />
          <Btn label={busy ? uz.common.loading : uz.common.save} disabled={busy || !title.trim()} onPress={save} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** O'quvchi: kelajakdagi dars — faqat tartibi va sanasi, ochilmaydi */
function LockedRow({ item, n }: { item: GroupPlanItem; n: number }) {
  return (
    <View accessible accessibilityState={{ disabled: true }} accessibilityHint={t.lockedHint} style={[s.card, s.row, { gap: 10, backgroundColor: c.sand100, opacity: 0.75 }]}>
      <Ionicons name="lock-closed" size={20} color={c.sand400} />
      <View style={{ flex: 1, gap: 2 }}>
        {n > 0 && <Text style={{ fontFamily: MONO, fontSize: 11, color: c.inkMuted }}>{t.lesson(n)}</Text>}
        <Text style={s.muted}>{item.title}</Text>
      </View>
      {item.date && <Text style={{ fontFamily: MONO, fontSize: 11, color: c.inkMuted }}>{formatDateOnly(item.date)}</Text>}
    </View>
  );
}

function Row({ gid, plan, item, n, open, onToggle, staff, onChanged, renderVideo }: {
  gid: string;
  plan: GroupPlan;
  item: GroupPlanItem;
  n: number;
  open: boolean;
  onToggle: () => void;
  staff: boolean;
  onChanged: () => void;
  renderVideo?: (item: GroupPlanItem) => ReactNode;
}) {
  const [reporting, setReporting] = useState(false);
  const [editing, setEditing] = useState(false);
  // konspekt va terminlar ro'yxatda kelmaydi — dars ochilganda yuklanadi
  const text = useQuery({ queryKey: ['plan', gid, item.id], queryFn: () => api.get<PlanLessonText>(`/groups/${gid}/plan/${item.id}`), enabled: open });
  const today = todayTashkent();
  const reported = new Set(item.reports.map((r) => r.date));
  const reportable = item.dates.filter((d) => d <= today && !reported.has(d));
  const last = item.dates.at(-1);
  const shift = staff ? pinMove(plan, item.id) : null;
  const save = (call: Promise<unknown>) =>
    call.then(() => {
      onChanged();
      toast.success(t.pinDone);
    }).catch(toast.error);
  const pin = () =>
    ask(t.pinHere, (shift === 'back' ? t.pinBack : t.pinForward)(item.title, formatDateOnly(plan.nextDate!)), t.pinHere, () => save(api.put(`/groups/${gid}/plan/current`, { itemId: item.id })));
  const ic = STATE_ICON[item.state];
  return (
    <Card style={[item.state === 'today' && { borderColor: c.brand500, backgroundColor: c.brand50 }, !n && item.state !== 'today' && { backgroundColor: c.sand100 }]}>
      <Pressable onPress={onToggle} style={[s.row, { gap: 10 }]} accessibilityState={{ expanded: open }}>
        <Ionicons name={ic.icon} size={22} color={ic.color} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={[s.row, { gap: 6 }]}>
            <Text style={{ fontFamily: MONO, fontSize: 11, color: c.inkMuted }}>{n > 0 ? t.lesson(n) : t.extra}</Text>
            {item.edited && <Text style={[s.muted, { fontSize: 11 }]}>{t.edited}</Text>}
            {!!item.videoFile && <Ionicons name="videocam" size={14} color={c.brand600} accessibilityLabel={t.hasVideo} />}
            {item.state === 'today' && <Badge text={t.today} />}
            {item.state === 'partial' && <Badge text={t.partial} tone="amber" />}
          </View>
          <Text style={[s.name, { textAlign: 'left' }, item.state === 'upcoming' && { color: c.inkMuted }]}>{item.title}</Text>
          {item.date && (
            <Text style={{ fontFamily: MONO, fontSize: 11, color: c.inkMuted }}>
              {formatDateOnly(item.date)}
              {last && last !== item.date ? ` – ${formatDateOnly(last)}` : ''}
            </Text>
          )}
        </View>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={c.inkMuted} />
      </Pressable>
      {open && (
        <View style={{ gap: 12, marginTop: 8, borderTopWidth: 1, borderTopColor: c.sand200, paddingTop: 12 }}>
          {staff && !!item.carry && (
            <Text style={[st.p, st.amber]}>
              <Text style={{ fontFamily: 'Faustina_700Bold' }}>{t.carry}: </Text>
              {item.carry}
            </Text>
          )}
          {!n && <Text style={[s.muted, { fontSize: 12 }]}>{t.extraHint}</Text>}
          {staff && plan.pinnedId === item.id && item.state !== 'done' && (
            <View style={{ gap: 8, padding: 12, borderRadius: 12, backgroundColor: c.brand50 }}>
              <Text style={s.muted}>{t.pinned}</Text>
              <Btn label={t.pinUndo} icon="arrow-undo" variant="secondary" onPress={() => save(api.delete(`/groups/${gid}/plan/current`))} />
            </View>
          )}
          {shift && <Btn label={t.pinHere} icon="location" variant="secondary" onPress={pin} />}
          {staff && text.data && (
            <Pressable onPress={() => setEditing(true)} style={[s.row, { gap: 6, alignSelf: 'flex-end' }]} hitSlop={8} accessibilityRole="button">
              <Ionicons name="create-outline" size={16} color={c.brand700} />
              <Text style={{ color: c.brand700, fontFamily: 'Faustina_700Bold' }}>{t.editTitle}</Text>
            </Pressable>
          )}
          {!!item.videoFile && renderVideo?.(item)}
          {text.isLoading && <Skeleton kind="text" />}
          {!text.data && <ErrorBox error={text.error} />}
          {!!text.data?.content && <Markdown text={text.data.content} />}
          {text.data && <TermList terms={text.data.terms} />}
          {staff && (
            <View style={{ gap: 10 }}>
              <View style={s.rowBetween}>
                <Text style={s.h2}>{t.report}</Text>
                {reportable.length > 0 && (
                  <Pressable onPress={() => setReporting(true)} style={st.smallBtn}>
                    <Ionicons name="create-outline" size={16} color={c.white} />
                    <Text style={{ color: c.white, fontFamily: 'Faustina_700Bold' }}>{t.report}</Text>
                  </Pressable>
                )}
              </View>
              {item.reports.map((r) => (
                <ReportCard key={r.date} gid={gid} plan={plan} item={item} r={r} onChanged={onChanged} />
              ))}
              {!item.reports.length && item.state !== 'upcoming' && <Text style={[s.muted, { fontSize: 12 }]}>{t.noReport}</Text>}
            </View>
          )}
        </View>
      )}
      {editing && text.data && <LessonSheet gid={gid} item={item} text={text.data} onClose={() => setEditing(false)} onSaved={onChanged} />}
      {reporting && <ReportSheet gid={gid} item={item} dates={reportable} onClose={() => setReporting(false)} onSaved={onChanged} />}
    </Card>
  );
}

/** staff — ustoz (butun reja, hisobotlar); aks holda o'quvchi (faqat o'tilgan mavzular). `renderVideo` — dars videosi pleyeri (o'quvchi ilovasida; Mentor'da video faqat belgi). */
export function GroupPlanView({ gid, staff, renderVideo }: { gid: string; staff: boolean; renderVideo?: (item: GroupPlanItem) => ReactNode }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['plan', gid], queryFn: () => api.get<GroupPlan>(`/groups/${gid}/plan`) });
  const [open, setOpen] = useState<string | null>(null);
  const d = q.data;
  if (q.isLoading) return <Skeleton />;
  if (!d) return <ErrorBox error={q.error} />;
  if (!d.course) return <Empty icon="book-outline" text={t.emptyCourse} />;
  if (!d.items.length) return <Empty icon="book-outline" text={staff ? t.ownPlanEmpty : t.nothingPassed} hint={staff ? t.ownPlanWeb : undefined} />;
  const onChanged = () => {
    void qc.invalidateQueries({ queryKey: ['plan', gid] });
    void qc.invalidateQueries({ queryKey: ['today-topics'] });
  };
  const opened = open ?? d.items.find((x) => x.state === 'today')?.id ?? null;
  const months = [...new Set(d.items.map((x) => x.month))];
  // kursda umumiy reja bo'lmasa hamma dars guruhniki — oddiy raqamlanadi
  const own = !d.items.some((x) => x.kind === 'plan');
  const planNo = new Map(d.items.filter((x) => own || x.kind === 'plan').map((x, i) => [x.id, i + 1]));
  return (
    <View style={{ gap: 10 }}>
      {staff && (
        <Card>
          <View style={s.rowBetween}>
            <Text style={s.name}>{d.course.name}</Text>
            <Text style={{ fontFamily: MONO, fontSize: 12, color: c.inkMuted }}>{t.progress(d.done, d.total)}</Text>
          </View>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: c.sand100 }}>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: c.brand600, width: `${d.total ? (d.done / d.total) * 100 : 0}%` }} />
          </View>
          {!d.hasSchedule && <Text style={[s.muted, { color: c.amber600, fontSize: 12 }]}>{t.noSchedule}</Text>}
        </Card>
      )}
      {months.map((m) => (
        <View key={m} style={{ gap: 8 }}>
          {!own && <Text style={s.h2}>{t.month(m)}</Text>}
          {d.items
            .filter((x) => x.month === m)
            .map((x) =>
              !staff && x.state === 'upcoming' ? (
                <LockedRow key={x.id} item={x} n={planNo.get(x.id) ?? 0} />
              ) : (
              <Row
                key={x.id}
                gid={gid}
                plan={d}
                item={x}
                n={planNo.get(x.id) ?? 0}
                staff={staff}
                open={opened === x.id}
                onToggle={() => setOpen(opened === x.id ? '' : x.id)}
                onChanged={onChanged}
                renderVideo={renderVideo}
              />
              ),
            )}
        </View>
      ))}
    </View>
  );
}

const st = {
  rtl: { textAlign: 'right', lineHeight: 30, fontStyle: 'normal' } as TextStyle,
  // bir xil kenglikdagi shriftda arab harflari bir-biriga ulanmaydi
  arabicTerm: { fontFamily: 'Faustina_600SemiBold', fontSize: 17, lineHeight: 30 } as TextStyle,
  p: { fontSize: 15, lineHeight: 22, color: c.ink, fontFamily: 'Faustina_400Regular' } as TextStyle,
  h: { fontSize: 20, lineHeight: 26, fontFamily: 'Marcellus_400Regular', marginTop: 4 } as TextStyle,
  h3: { fontSize: 16, fontFamily: 'Faustina_700Bold', marginTop: 2 } as TextStyle,
  code: { fontFamily: MONO, fontSize: 13, backgroundColor: c.sand100, color: c.brand700 } as TextStyle,
  pre: { backgroundColor: '#14210d', borderRadius: 14, flexGrow: 0 },
  quote: { borderLeftWidth: 3, borderLeftColor: c.brand500, backgroundColor: c.brand50, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8 },
  terms: { backgroundColor: c.sand50, borderRadius: 16, borderWidth: 1, borderColor: c.sand200, padding: 12, gap: 8 },
  chip: { fontFamily: MONO, fontSize: 12, color: c.brand700, backgroundColor: c.brand50, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' } as TextStyle,
  sheet: { backgroundColor: c.sand50, borderTopLeftRadius: 28, borderTopRightRadius: 28, flexGrow: 0, maxHeight: '85%' as const },
  radio: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: c.sand200, backgroundColor: c.white },
  area: { minHeight: 80, paddingTop: 12, textAlignVertical: 'top' as const },
  report: { backgroundColor: c.white, borderRadius: 16, borderWidth: 1, borderColor: c.sand200, padding: 12, gap: 8 },
  amber: { backgroundColor: c.amber50, color: '#7a4a02', padding: 10, borderRadius: 12, overflow: 'hidden' as const },
  advice: { backgroundColor: c.sand50, borderRadius: 12, borderWidth: 1, borderColor: c.sand200, padding: 10, gap: 6 },
  smallBtn: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6, backgroundColor: c.brand600, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
};
