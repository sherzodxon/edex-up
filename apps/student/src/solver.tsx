import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { AppState, BackHandler, Image, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { uz, type StudentExamView } from '@edex/shared';
import { api, mediaUrl } from './api';
import { toast } from './feedback';
import { RichText } from './rich';
import { c } from './theme';
import { ask, Badge, Btn, Card, notice, s } from './ui';

const t = uz.exam;
/** Test ketyapti: bildirishnoma bosilsa ham boshqa ekranga o'tilmaydi (push.ts) */
export const examLock = { on: false };
const MAX_LEAVES = 3;
const NAV_SIZE = 40;
const fmt = (ms: number) => {
  const x = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(x / 3600);
  const m = Math.floor((x % 3600) / 60);
  const p = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(x % 60)}` : `${p(m)}:${p(x % 60)}`;
};

type SolverView = Pick<StudentExamView, 'serverNow' | 'deadline' | 'questions' | 'answers'> & { attempt?: { leaves: number } | null };

/**
 * Test yechish (telefonda): server soati bo'yicha taymer, avtosaqlash (xato bo'lsa qayta urinadi),
 * ilovadan chiqish (fon rejimi) serverda sanaladi — 3 marta bo'lsa avtomatik "Qoidabuzarlik".
 * `base` — answers/submit/leave yo'llari va GET ko'rinish (oylik imtihon va Foundation testi bir xil).
 */
export function Solver<V>({ view, base, onUpdate }: { view: SolverView; base: string; onUpdate: (v: V) => void }) {
  const [answers, setAnswers] = useState<Record<string, string>>(view.answers);
  const [save, setSave] = useState<'saved' | 'saving' | 'offline'>('saved');
  const [leaves, setLeaves] = useState(view.attempt?.leaves ?? 0);
  const latest = useRef(answers);
  const dirty = useRef(false);
  const finishing = useRef(false);
  const offset = useRef(new Date(view.serverNow).getTime() - Date.now());
  const [now, setNow] = useState(() => Date.now() + offset.current);
  const left = view.deadline ? new Date(view.deadline).getTime() - now : Infinity;

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now() + offset.current), 500);
    return () => clearInterval(id);
  }, []);

  const flush = useCallback(async () => {
    if (!dirty.current || finishing.current) return;
    dirty.current = false;
    setSave('saving');
    try {
      await api.put(`${base}/answers`, { answers: latest.current });
      setSave('saved');
    } catch {
      dirty.current = true;
      setSave('offline');
    }
  }, [base]);

  useEffect(() => {
    const id = setTimeout(flush, 1000);
    return () => clearTimeout(id);
  }, [answers, flush]);
  useEffect(() => {
    const id = setInterval(flush, 5000);
    return () => clearInterval(id);
  }, [flush]);

  const finish = useCallback(
    async (reason: 'SUBMITTED' | 'TIME_UP') => {
      if (finishing.current) return;
      finishing.current = true;
      try {
        onUpdate(await api.post<V>(`${base}/submit`, { answers: latest.current, reason }));
      } catch (e) {
        finishing.current = false;
        toast.error(e);
      }
    },
    [base, onUpdate],
  );

  useEffect(() => {
    if (left <= 0) finish('TIME_UP');
  }, [left, finish]);

  // Android «orqaga» tugmasi testdan chiqarmaydi
  useEffect(() => {
    examLock.on = true;
    const sub = Platform.OS === 'android' ? BackHandler.addEventListener('hardwareBackPress', () => true) : null;
    return () => {
      examLock.on = false;
      sub?.remove();
    };
  }, []);

  // Ilovadan chiqish: faqat "background" (bildirishnoma pardasi — "inactive" — sanalmaydi)
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (st) => {
      if (st !== 'background' || finishing.current) return;
      try {
        const r = await api.post<{ leaves: number; finished: boolean }>(`${base}/leave`);
        if (r.finished) {
          finishing.current = true;
          onUpdate(await api.get<V>(base));
        } else {
          setLeaves(r.leaves);
          notice(uz.studentApp.leaveCounter(r.leaves, MAX_LEAVES), uz.studentApp.appLeaveWarning(MAX_LEAVES - r.leaves));
        }
      } catch {
        /* tarmoq yo'q — server keyingi so'rovda baribir tekshiradi */
      }
    });
    return () => sub.remove();
  }, [base, onUpdate]);

  function pick(qid: string, oid: string) {
    const next = { ...latest.current, [qid]: oid };
    latest.current = next;
    dirty.current = true;
    setAnswers(next);
  }

  const total = view.questions.length;
  const answered = view.questions.filter((q) => answers[q.id]).length;
  // ekranda bitta savol; test qayta ochilsa — birinchi javobsiz savoldan davom etadi
  const [index, setIndex] = useState(() => Math.max(0, view.questions.findIndex((q) => !answers[q.id])));
  const q = view.questions[index];
  const nav = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    nav.current?.scrollTo({ x: Math.max(0, (index - 3) * (NAV_SIZE + 8)) });
  }, [index]);
  const confirmFinish = () => ask(t.submit, `${t.confirmSubmit}\n\n${t.answered(answered, view.questions.length)}`, t.submit, () => finish('SUBMITTED'));

  return (
    <>
      <View style={[s.card, s.rowBetween, { paddingVertical: 12 }]}>
        <View style={s.row}>
          <Ionicons name="time" size={22} color={left < 5 * 60_000 ? c.alert600 : c.brand700} />
          <Text style={{ fontSize: 22, fontFamily: 'Onest_800ExtraBold', color: left < 5 * 60_000 ? c.alert600 : c.ink, fontVariant: ['tabular-nums'] }}>{fmt(left)}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={s.name}>{t.answered(answered, view.questions.length)}</Text>
          <Text style={[s.muted, { fontSize: 12, color: save === 'offline' ? c.amber600 : c.inkMuted }]}>
            {save === 'offline' ? t.offline : save === 'saving' ? t.saving : t.saved}
          </Text>
        </View>
      </View>
      <Badge text={uz.studentApp.leaveCounter(leaves, MAX_LEAVES)} tone={leaves ? 'amber' : 'muted'} />

      {total > 1 && (
        <ScrollView ref={nav} horizontal showsHorizontalScrollIndicator={false} accessibilityLabel={t.questionNav} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
          {view.questions.map((x, i) => {
            const done = !!answers[x.id];
            return (
              <Pressable
                key={x.id}
                accessibilityRole="button"
                accessibilityLabel={t.questionState(i + 1, done)}
                accessibilityState={{ selected: i === index }}
                onPress={() => setIndex(i)}
                style={{
                  width: NAV_SIZE,
                  height: NAV_SIZE,
                  borderRadius: 12,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: done ? c.brand600 : c.white,
                  borderWidth: i === index ? 3 : 1,
                  borderColor: i === index ? c.ink : done ? c.brand600 : c.sand200,
                }}
              >
                <Text style={{ fontFamily: 'Onest_700Bold', fontSize: 14, color: done ? c.white : c.inkMuted }}>{i + 1}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {q && (
        <Card key={q.id} style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Text style={[s.name, { color: c.inkMuted }]}>{`${index + 1}.`}</Text>
            <RichText content={q.content} />
          </View>
          {q.imagePath && <Image source={{ uri: mediaUrl(q.imagePath)! }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 14 }} resizeMode="contain" />}
          {q.options.map((o, j) => {
            const on = answers[q.id] === o.id;
            return (
              <Pressable
                key={o.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => pick(q.id, o.id)}
                style={[
                  { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: c.sand200, backgroundColor: c.white },
                  on && { backgroundColor: c.brand50, borderColor: c.brand500, borderWidth: 2 },
                ]}
              >
                <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.brand600 : c.sand100 }}>
                  <Text style={{ fontFamily: 'Onest_800ExtraBold', color: on ? c.white : c.inkMuted }}>{'ABCD'[j]}</Text>
                </View>
                <RichText content={o.content} size={15} />
              </Pressable>
            );
          })}
        </Card>
      )}

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Btn label={t.prevQuestion} icon="chevron-back" variant="secondary" disabled={index === 0} onPress={() => setIndex(index - 1)} />
        </View>
        <View style={{ flex: 1 }}>
          {index < total - 1 ? (
            <Btn label={t.nextQuestion} icon="chevron-forward" onPress={() => setIndex(index + 1)} />
          ) : (
            <Btn label={t.submit} icon="checkmark-done" onPress={confirmFinish} />
          )}
        </View>
      </View>
      {index < total - 1 && <Btn label={t.submit} variant="secondary" onPress={confirmFinish} />}
    </>
  );
}

