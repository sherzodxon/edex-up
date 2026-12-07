import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Image, Pressable, Text, TextInput, View } from 'react-native';
import { formatDateTimeTashkent, uz, type StudentExamView } from '@edex/shared';
import { api, mediaUrl } from '../../api';
import { RichText } from '../../rich';
import { c } from '../../theme';
import { ask, Badge, Btn, Card, Empty, ErrorBox, IconBtn, Loading, notice, Screen, s } from '../../ui';
import { TONE } from '../../exam-tone';
import { toast } from '../../feedback';

const t = uz.exam;
const MAX_LEAVES = 3;
const pct = (v: number | null | undefined) => (v === null || v === undefined ? uz.common.none : `${v}%`);
const fmt = (ms: number) => {
  const x = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(x / 3600);
  const m = Math.floor((x % 3600) / 60);
  const p = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(x % 60)}` : `${p(m)}:${p(x % 60)}`;
};

/**
 * Test yechish (telefonda): server soati bo'yicha taymer, avtosaqlash (xato bo'lsa qayta urinadi),
 * ilovadan chiqish (fon rejimi) serverda sanaladi — 3 marta bo'lsa avtomatik "Qoidabuzarlik".
 */
/** Loyiha havolasi (GitHub, Figma, deploy) — zip faqat web'da, havolani ilovadan ham yuborish mumkin. */
function ProjectLink({ examId, initial, onUpdate }: { examId: string; initial: string; onUpdate: (v: StudentExamView) => void }) {
  const [url, setUrl] = useState(initial);
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    setError(undefined);
    try {
      onUpdate(await api.post<StudentExamView>(`/student/exams/${examId}/project-link`, { url: url.trim() }));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{uz.exam.orLink}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <TextInput style={[s.input, { flex: 1 }]} value={url} onChangeText={setUrl} placeholder={uz.exam.linkPlaceholder} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        <IconBtn icon="send" label={uz.exam.sendLink} busy={busy} disabled={!url.trim()} onPress={send} />
      </View>
      <Text style={[s.muted, { fontSize: 12 }]}>{uz.exam.linkNoAi}</Text>
      <ErrorBox error={error} />
    </View>
  );
}

function Solver({ view, onUpdate }: { view: StudentExamView; onUpdate: (v: StudentExamView) => void }) {
  const base = `/student/exams/${view.id}`;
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
        onUpdate(await api.post<StudentExamView>(`${base}/submit`, { answers: latest.current, reason }));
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

  // Ilovadan chiqish: faqat "background" (bildirishnoma pardasi — "inactive" — sanalmaydi)
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (st) => {
      if (st !== 'background' || finishing.current) return;
      try {
        const r = await api.post<{ leaves: number; finished: boolean }>(`${base}/leave`);
        if (r.finished) {
          finishing.current = true;
          onUpdate(await api.get<StudentExamView>(base));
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

  const answered = view.questions.filter((q) => answers[q.id]).length;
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

      {view.questions.map((q, i) => (
        <Card key={q.id} style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Text style={[s.name, { color: c.inkMuted }]}>{`${i + 1}.`}</Text>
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
      ))}
      <Btn label={t.submit} icon="checkmark-done" onPress={confirmFinish} />
    </>
  );
}

export default function ExamScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['exam', id], queryFn: () => api.get<StudentExamView>(`/student/exams/${id}`) });
  const [busy, setBusy] = useState(false);
  const set = useCallback((v: StudentExamView) => qc.setQueryData(['exam', id], v), [qc, id]);

  if (q.isLoading) return <Loading />;
  const v = q.data;
  if (!v) return <ErrorBox error={q.error} />;
  const hasTest = v.kind === 'TEST' || v.kind === 'MIXED';
  const solving = hasTest && v.canAnswer && !!v.attempt && !v.attempt.finished;
  const canStart = hasTest && v.canAnswer && (!v.attempt || v.attempt.finished);
  const a = v.attempt;
  const byId = new Map(v.review.questions?.map((r) => [r.id, r]));

  async function start() {
    setBusy(true);
    try {
      set(await api.post<StudentExamView>(`/student/exams/${id}/start`));
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: v.title || t.title, headerBackVisible: !solving, gestureEnabled: !solving, headerLeft: solving ? () => null : undefined }} />
      <View style={s.rowBetween}>
        <Text style={s.muted}>{v.group.name}</Text>
        <Badge text={t.status[v.status]} tone={TONE[v.status]} />
      </View>

      {v.status === 'SCHEDULED' && !v.canAnswer && (
        <Empty icon="calendar-outline" text={v.startsAt ? `${t.notOpenYet}: ${formatDateTimeTashkent(v.startsAt)}` : t.notOpenYet} />
      )}

      {canStart && (
        <Card style={{ gap: 10 }}>
          {v.deadline && <Text style={s.muted}>{`${t.endsAt}: ${formatDateTimeTashkent(v.deadline)}`}</Text>}
          <Text style={{ color: c.alert600, fontFamily: 'Onest_600SemiBold' }}>{uz.studentApp.examRules}</Text>
          <Btn label={busy ? uz.common.loading : a ? t.continue : t.start} disabled={busy} onPress={start} />
        </Card>
      )}

      {solving && <Solver view={v} onUpdate={set} />}

      {!solving && a?.finished && (
        <Card style={{ gap: 8 }}>
          <View style={s.rowBetween}>
            <Text style={s.h2}>{t.testPart}</Text>
            {a.score !== null && <Text style={{ fontSize: 24, fontFamily: 'Onest_800ExtraBold', color: c.brand700 }}>{pct(a.score)}</Text>}
          </View>
          {a.finishReason && <Badge text={t.finishReason[a.finishReason]} tone={a.finishReason === 'VIOLATION' ? 'alert' : 'muted'} />}
          {a.finishReason === 'VIOLATION' && <Text style={{ color: c.alert600 }}>{t.violationEnded}</Text>}
          {!v.review.open && <Text style={s.muted}>{t.reviewClosed}</Text>}
        </Card>
      )}

      {!solving &&
        v.review.open &&
        v.questions.map((x, i) => {
          const r = byId.get(x.id);
          return (
            <Card key={x.id} style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Ionicons name={r?.isCorrect ? 'checkmark-circle' : 'close-circle'} size={22} color={r?.isCorrect ? c.brand600 : c.alert600} />
                <Text style={s.name}>{`${i + 1}.`}</Text>
                <RichText content={x.content} size={15} />
              </View>
              {x.options.map((o, j) => {
                const mine = r?.selectedOptionId === o.id;
                return (
                  <View
                    key={o.id}
                    style={[
                      { flexDirection: 'row', gap: 10, alignItems: 'center', padding: 10, borderRadius: 12, borderWidth: 1, borderColor: c.sand200 },
                      mine && { backgroundColor: r.isCorrect ? c.brand50 : c.alert50, borderColor: r.isCorrect ? c.brand500 : c.alert600 },
                    ]}
                  >
                    <Text style={{ fontFamily: 'Onest_700Bold', color: c.inkMuted }}>{'ABCD'[j]}</Text>
                    <RichText content={o.content} size={14} />
                  </View>
                );
              })}
            </Card>
          );
        })}

      {!solving && v.project && (
        <Card style={{ gap: 8 }}>
          <Text style={s.h2}>{t.projectPart}</Text>
          {v.project.task && <Text style={{ color: c.ink, lineHeight: 22 }}>{v.project.task}</Text>}
          {v.project.mockupPath && <Image source={{ uri: mediaUrl(v.project.mockupPath)! }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 14 }} resizeMode="contain" />}
          {v.project.submission && (
            <Text style={s.muted}>{`${v.project.submission.fileName} · ${formatDateTimeTashkent(v.project.submission.submittedAt)}`}</Text>
          )}
          {v.project.canUpload && (
            <>
              {!v.project.submission && <Text style={{ color: c.amber600, fontFamily: 'Onest_600SemiBold' }}>{uz.studentApp.projectOnWeb}</Text>}
              <ProjectLink examId={v.id} initial={v.project.submission?.url ?? ''} onUpdate={set} />
            </>
          )}
        </Card>
      )}

      {!solving && v.result && (
        <Card style={{ gap: 8, borderColor: c.brand500 }}>
          <View style={s.rowBetween}>
            <Text style={s.h2}>{t.yourScore}</Text>
            <Text style={{ fontSize: 28, fontFamily: 'Onest_800ExtraBold', color: c.brand700 }}>{pct(v.result.finalPercent)}</Text>
          </View>
          {v.kind === 'MIXED' && <Text style={s.muted}>{`${t.testPart}: ${pct(v.result.testPercent)} · ${t.projectPart}: ${pct(v.result.projectPercent)}`}</Text>}
          {v.result.criteria.map((cr) => (
            <View key={cr.name} style={{ paddingVertical: 4 }}>
              <View style={s.rowBetween}>
                <Text style={s.name}>{cr.name}</Text>
                <Text style={s.name}>{`${cr.score ?? uz.common.none} / ${cr.maxPoints}`}</Text>
              </View>
              {cr.comment && <Text style={[s.muted, { fontSize: 13 }]}>{cr.comment}</Text>}
            </View>
          ))}
          {v.result.teacherComment && <Text style={{ color: c.ink }}>{v.result.teacherComment}</Text>}
        </Card>
      )}
      {!solving && !v.result && (v.status === 'GRADING' || a?.finished) && <Text style={s.muted}>{t.resultPending}</Text>}
    </Screen>
  );
}
