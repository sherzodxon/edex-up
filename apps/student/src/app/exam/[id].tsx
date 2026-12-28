import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Image, Text, TextInput, View } from 'react-native';
import { formatDateTimeTashkent, pollUntil, uz, type StudentExamView } from '@edex/shared';
import { api, mediaUrl } from '../../api';
import { RichText } from '../../rich';
import { c } from '../../theme';
import { Badge, Btn, Card, Empty, ErrorBox, IconBtn, Skeleton, Screen, s } from '../../ui';
import { TONE } from '../../exam-tone';
import { toast } from '../../feedback';
import { Solver } from '../../solver';

const t = uz.exam;
const pct = (v: number | null | undefined) => (v === null || v === undefined ? uz.common.none : `${v}%`);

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
        <TextInput style={[s.input, { flex: 1 }]} value={url} onChangeText={setUrl} placeholder={uz.exam.linkPlaceholder} placeholderTextColor={c.inkMuted} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        <IconBtn icon="send" label={uz.exam.sendLink} busy={busy} disabled={!url.trim()} onPress={send} />
      </View>
      <Text style={[s.muted, { fontSize: 12 }]}>{uz.exam.linkNoAi}</Text>
      <ErrorBox error={error} />
    </View>
  );
}

export default function ExamScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['exam', id],
    queryFn: () => api.get<StudentExamView>(`/student/exams/${id}`),
    // qoidabuzarlik bilan yopilgan: ustoz qayta ochsa, test shu yerda davom etadi
    refetchInterval: (x) => {
      const d = x.state.data;
      if (d?.attempt?.finished && d.attempt.finishReason === 'VIOLATION') return 10_000;
      // boshlanishini kutyapti: vaqti kelganda sahifa o'zi ochiladi
      return d?.status === 'SCHEDULED' && !d.canAnswer ? pollUntil(d.startsAt, d.serverNow) : false;
    },
  });
  const [busy, setBusy] = useState(false);
  const set = useCallback((v: StudentExamView) => qc.setQueryData(['exam', id], v), [qc, id]);

  if (q.isLoading) return <Screen><Skeleton kind="detail" /></Screen>;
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

      {solving && <Solver view={v} base={`/student/exams/${v.id}`} onUpdate={set} />}

      {!solving && a?.finished && (
        <Card style={{ gap: 8 }}>
          <View style={s.rowBetween}>
            <Text style={s.h2}>{t.testPart}</Text>
            {a.score !== null && <Text style={{ fontSize: 24, fontFamily: 'Onest_800ExtraBold', color: c.brand700 }}>{pct(a.score)}</Text>}
          </View>
          {a.finishReason && <Badge text={t.finishReason[a.finishReason]} tone={a.finishReason === 'VIOLATION' ? 'alert' : 'muted'} />}
          {a.finishReason === 'VIOLATION' && <Text style={{ color: c.alert600, fontFamily: 'Onest_400Regular' }}>{t.violationEnded}</Text>}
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
                <Text style={[s.name, { flexShrink: 0 }]}>{`${i + 1}.`}</Text>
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
          {v.project.task && <Text style={{ color: c.ink, lineHeight: 22, fontFamily: 'Onest_400Regular' }}>{v.project.task}</Text>}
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
                <Text style={[s.name, { flexShrink: 0 }]}>{`${cr.score ?? uz.common.none} / ${cr.maxPoints}`}</Text>
              </View>
              {cr.comment && <Text style={[s.muted, { fontSize: 13 }]}>{cr.comment}</Text>}
            </View>
          ))}
          {v.result.teacherComment && <Text style={{ color: c.ink, fontFamily: 'Onest_400Regular' }}>{v.result.teacherComment}</Text>}
        </Card>
      )}
      {!solving && !v.result && (v.status === 'GRADING' || a?.finished) && <Text style={s.muted}>{t.resultPending}</Text>}
    </Screen>
  );
}
