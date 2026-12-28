/** Bitta darsni vaqtincha ko'chirish (guruh ekrani). Qoidalar serverda (`services/lesson-moves.ts`), haftalik jadval o'zgarmaydi. */
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { addDays, addMonths, formatDateOnly, lessonMoveSchema, todayTashkent, uz, weekdayOf, type LessonMoveOptions, type LessonMoveRow } from '@edex/shared';
import { api } from './api';
import { ask, toast } from './feedback';
import { c } from './theme';
import { Btn, Card, Empty, ErrorBox, Skeleton, MonthStepper, Segmented, s } from './ui';

const t = uz.lessonMove;
const MAX_DAYS = 60;
type Lesson = LessonMoveOptions['lessons'][number];
const day = (d: string) => `${uz.weekdaysShort[weekdayOf(d)]}, ${formatDateOnly(d)}`;
const keyOf = (l: Lesson) => `${l.slotId}|${l.date}`;

/** Ko'chirilgan darslar (bo'sh bo'lsa ko'rinmaydi). `canManage` — guruh ustozi; yordamchi faqat ko'radi. */
export function LessonMoves({ gid, canManage }: { gid: string; canManage: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['moves', gid], queryFn: () => api.get<LessonMoveRow[]>(`/groups/${gid}/moves`) });
  const cancel = useMutation({
    mutationFn: (id: string) => api.delete(`/groups/${gid}/moves/${id}`),
    onSuccess: () => {
      toast.success(t.cancelled);
      void qc.invalidateQueries();
    },
    onError: (e) => toast.error(e),
  });
  if (!q.data?.length) return <ErrorBox error={q.error} />;
  return (
    <Card style={{ borderColor: c.amber600 }}>
      <View style={[s.row, { gap: 8 }]}>
        <Ionicons name="time-outline" size={18} color={c.amber600} />
        <Text style={s.name}>{t.list}</Text>
      </View>
      {q.data.map((m) => (
        <View key={m.id} style={[s.rowBetween, { borderTopWidth: 1, borderTopColor: c.sand100, paddingTop: 8 }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[s.muted, { textDecorationLine: 'line-through' }]}>{`${day(m.fromDate)} ${m.oldStart}`}</Text>
            <Text style={s.name}>{`${day(m.toDate)} ${m.startTime}–${m.endTime}`}</Text>
            {(!!m.room || !!m.reason) && <Text style={s.muted}>{[m.room?.name, m.reason].filter(Boolean).join(' · ')}</Text>}
          </View>
          {canManage && m.canCancel && (
            <Pressable
              hitSlop={8}
              disabled={cancel.isPending}
              accessibilityRole="button"
              accessibilityLabel={uz.weekMoves.restore}
              onPress={() => ask(uz.weekMoves.restore, t.cancelAsk(`${day(m.fromDate)} ${m.oldStart}`), uz.weekMoves.restoreYes, () => cancel.mutate(m.id))}
              style={{ width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.sand200, opacity: cancel.isPending ? 0.5 : 1 }}
            >
              <Ionicons name="arrow-undo-outline" size={20} color={c.ink} />
            </Pressable>
          )}
        </View>
      ))}
    </Card>
  );
}

export function MoveLessonButton({ gid }: { gid: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" style={({ pressed }) => [s.segItem, { paddingVertical: 8 }, pressed && { opacity: 0.7 }]}>
        <Ionicons name="swap-horizontal-outline" size={18} color={c.ink} />
        <Text style={s.segText}>{t.button}</Text>
      </Pressable>
      {open && <MoveSheet gid={gid} onClose={() => setOpen(false)} />}
    </>
  );
}

function MoveSheet({ gid, onClose }: { gid: string; onClose: () => void }) {
  const q = useQuery({ queryKey: ['move-options', gid], queryFn: () => api.get<LessonMoveOptions>(`/groups/${gid}/moves/options`), staleTime: 0, gcTime: 0 });
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={{ flex: 1, minHeight: 60, backgroundColor: '#0f1a0a55' }} onPress={onClose} accessibilityLabel={uz.common.cancel} />
        <ScrollView
          showsVerticalScrollIndicator={false}
          style={{ backgroundColor: c.sand50, borderTopLeftRadius: 28, borderTopRightRadius: 28, flexGrow: 0 }}
          contentContainerStyle={{ gap: 10, padding: 20, paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: c.sand300 }} />
          <Text style={s.h2}>{t.title}</Text>
          {q.isLoading && <Skeleton />}
          <ErrorBox error={q.error} />
          {q.data && (q.data.lessons.length ? <MoveForm gid={gid} options={q.data} onClose={onClose} /> : <Empty icon="calendar-outline" text={t.noLessons} />)}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Forma boshlang'ich qiymati: ko'chirilgan darsda — hozirgi yangi vaqti, aks holda asl vaqti (o'tgan bo'lsa bugun) */
const initial = (l: Lesson, today: string) => l.moved ?? { toDate: l.date < today ? today : l.date, startTime: l.startTime, endTime: l.endTime };

function MoveForm({ gid, options: { lessons, rooms }, onClose }: { gid: string; options: LessonMoveOptions; onClose: () => void }) {
  const qc = useQueryClient();
  const today = todayTashkent();
  const [lesson, setLesson] = useState(() => lessons.find((l) => l.date >= today && !l.moved) ?? lessons[0]!);
  const [form, setForm] = useState({ ...initial(lesson, today), roomId: '', reason: '' });
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  // guruhning boshqa darsi bor kunlar: bir kunda ikkita dars bo'lmaydi
  const taken = new Set(lessons.filter((l) => l !== lesson).map((l) => l.moved?.toDate ?? l.date));

  const save = async () => {
    const d = lessonMoveSchema.safeParse({ ...form, slotId: lesson.slotId, fromDate: lesson.date, roomId: form.roomId || null });
    if (!d.success) return setError(new Error(d.error.issues[0]?.message));
    setBusy(true);
    setError(undefined);
    try {
      await api.post(`/groups/${gid}/moves`, d.data);
      toast.success(t.saved);
      void qc.invalidateQueries();
      onClose();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };
  const time = (k: 'startTime' | 'endTime') => (
    <View style={{ flex: 1, gap: 6 }}>
      <Text style={s.label}>{uz.fields[k]}</Text>
      <TextInput
        style={[s.input, { textAlign: 'center' }]}
        value={form[k]}
        onChangeText={(v) => setForm({ ...form, [k]: v })}
        placeholder="09:00"
        placeholderTextColor={c.sand400}
        keyboardType="numbers-and-punctuation"
        maxLength={5}
        accessibilityLabel={uz.fields[k]}
      />
    </View>
  );

  return (
    <>
      <Text style={s.muted}>{t.hint}</Text>
      <Text style={s.label}>{t.lesson}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
        {lessons.map((l) => {
          const on = l === lesson;
          return (
            <Pressable
              key={keyOf(l)}
              onPress={() => {
                setLesson(l);
                setForm({ ...form, ...initial(l, today) });
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              style={[s.segItem, { flexDirection: 'column', alignItems: 'flex-start', gap: 2 }, on && s.segOn]}
            >
              <Text style={[s.segText, on && { color: c.white }]}>{day(l.date)}</Text>
              <Text style={[s.muted, { fontSize: 13 }, on && { color: c.white }]}>{`${l.startTime}–${l.endTime}`}</Text>
              {l.moved && <Text style={[s.muted, { fontSize: 12, color: on ? c.white : c.amber600 }]}>{`${t.moved}: ${day(l.moved.toDate)}`}</Text>}
            </Pressable>
          );
        })}
      </ScrollView>
      <Text style={s.label}>{t.toDate}</Text>
      <DayGrid key={keyOf(lesson)} value={form.toDate} min={today} max={addDays(lesson.date, MAX_DAYS)} taken={taken} onChange={(toDate) => setForm({ ...form, toDate })} />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {time('startTime')}
        {time('endTime')}
      </View>
      <Text style={s.label}>{t.room}</Text>
      <Segmented items={[{ key: '', label: t.sameRoom }, ...rooms.map((r) => ({ key: r.id, label: r.name }))]} value={form.roomId} onChange={(roomId) => setForm({ ...form, roomId })} />
      <Text style={s.label}>{t.reason}</Text>
      <TextInput
        style={s.input}
        value={form.reason}
        maxLength={200}
        onChangeText={(reason) => setForm({ ...form, reason })}
        placeholder={t.reasonHint}
        placeholderTextColor={c.sand400}
        accessibilityLabel={t.reason}
      />
      <ErrorBox error={error} />
      <Btn label={busy ? uz.common.loading : t.save} icon="checkmark" disabled={busy} onPress={save} />
    </>
  );
}

/** Oy kalendari: `min`–`max` oralig'i; `taken` kunlar nuqta bilan va tanlanmaydi. */
function DayGrid({ value, min, max, taken, onChange }: { value: string; min: string; max: string; taken: Set<string>; onChange: (d: string) => void }) {
  const [month, setMonth] = useState(value.slice(0, 7));
  const first = `${month}-01`;
  const last = addDays(`${addMonths(month, 1)}-01`, -1);
  const cells = [...Array<null>(weekdayOf(first) - 1).fill(null), ...Array.from({ length: Number(last.slice(8)) }, (_, i) => addDays(first, i))];
  return (
    <View style={[s.card, { gap: 8, padding: 12 }]}>
      <MonthStepper value={month} onChange={setMonth} min={min.slice(0, 7)} max={max.slice(0, 7)} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {uz.weekdaysShort.slice(1).map((w) => (
          <Text key={w} style={[s.muted, { width: `${100 / 7}%`, textAlign: 'center', fontSize: 12 }]}>
            {w}
          </Text>
        ))}
        {cells.map((d, i) => {
          if (!d) return <View key={i} style={{ width: `${100 / 7}%` }} />;
          const on = d === value;
          const busy = taken.has(d);
          const off = busy || d < min || d > max;
          return (
            <Pressable
              key={d}
              disabled={off}
              onPress={() => onChange(d)}
              accessibilityRole="button"
              accessibilityLabel={day(d)}
              accessibilityState={{ selected: on, disabled: off }}
              style={{ width: `${100 / 7}%`, height: 44, alignItems: 'center', justifyContent: 'center' }}
            >
              <View style={{ width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.brand600 : 'transparent' }}>
                <Text style={{ fontFamily: on ? 'Faustina_700Bold' : 'Faustina_500Medium', fontSize: 16, color: on ? c.white : off ? c.sand400 : c.ink }}>{Number(d.slice(8))}</Text>
                {busy && <View style={{ position: 'absolute', bottom: 4, width: 5, height: 5, borderRadius: 3, backgroundColor: c.amber600 }} />}
              </View>
            </Pressable>
          );
        })}
      </View>
      {taken.size > 0 && (
        <View style={[s.row, { gap: 6 }]}>
          <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: c.amber600 }} />
          <Text style={[s.muted, { fontSize: 12, flexShrink: 1 }]}>{t.takenHint}</Text>
        </View>
      )}
    </View>
  );
}
