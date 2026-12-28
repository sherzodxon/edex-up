import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { formatDateTimeTashkent, pollUntil, uz, type FoundationResult, type FoundationStudentView } from '@edex/shared';
import { api } from '../../api';
import { toast } from '../../feedback';
import { Solver } from '../../solver';
import { c } from '../../theme';
import { Badge, Btn, Card, Empty, ErrorBox, Skeleton, Screen, s } from '../../ui';

const t = uz.foundation;
const pct = (v: number | null) => (v === null ? uz.common.none : `${v}%`);
const TONE = { PASSED: 'brand', CONDITIONAL: 'amber', FAILED: 'alert' } as const;
const tracksText = (r: FoundationResult) => r.tracks.map((x) => t.section[x]).join(', ');

function Bars({ r }: { r: FoundationResult }) {
  const rows = [
    ['LITERACY', r.literacy],
    ['PROGRAMMING', r.programming],
    ['CYBER', r.cyber],
  ] as const;
  return (
    <View style={{ gap: 10 }}>
      {rows.map(([k, v]) => (
        <View key={k} style={{ gap: 4 }}>
          <View style={s.rowBetween}>
            <Text style={s.muted}>{t.section[k]}</Text>
            <Text style={[s.name, { flexShrink: 0, fontVariant: ['tabular-nums'] }]}>{pct(v)}</Text>
          </View>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: c.sand100, overflow: 'hidden' }}>
            <View style={{ width: `${v ?? 0}%`, height: '100%', borderRadius: 4, backgroundColor: (v ?? 0) >= 70 ? c.brand600 : c.sand200 }} />
          </View>
        </View>
      ))}
    </View>
  );
}

function Result({ r, attempts }: { r: FoundationResult; attempts: FoundationResult[] }) {
  return (
    <Card style={{ gap: 12 }}>
      <View style={s.rowBetween}>
        <Text style={s.h2}>{t.yourResult}</Text>
        <Text style={{ fontSize: 28, fontFamily: 'Onest_800ExtraBold', color: c.brand700 }}>{pct(r.total)}</Text>
      </View>
      {r.verdict && <Badge text={t.verdict[r.verdict]} tone={TONE[r.verdict]} />}
      {r.finishReason === 'VIOLATION' && <Text style={{ color: c.alert600, fontFamily: 'Onest_400Regular' }}>{`${uz.exam.violationEnded}. ${uz.exam.askReopen}`}</Text>}
      <Bars r={r} />
      {r.verdict && r.verdict !== 'FAILED' ? (
        <View style={{ backgroundColor: c.brand50, borderRadius: 14, padding: 12, gap: 2 }}>
          <Text style={[s.muted, { fontSize: 12, color: c.brand700 }]}>{t.recommended}</Text>
          <Text style={{ fontSize: 18, fontFamily: 'Onest_700Bold', color: c.brand700 }}>{tracksText(r)}</Text>
          <Text style={{ color: c.brand700, fontFamily: 'Onest_400Regular' }}>{r.verdict === 'PASSED' ? t.passedNote : t.conditionalNote}</Text>
        </View>
      ) : (
        <Text style={s.muted}>{t.failedNote}</Text>
      )}
      {attempts.length > 1 && <Text style={[s.muted, { fontSize: 12 }]}>{attempts.map((a) => `${t.attemptN(a.number)}: ${pct(a.total)}`).join(' · ')}</Text>}
    </Card>
  );
}

/** Foundation yo'nalish testi: qoidalar, boshlash, yechish (orqaga qaytish yopiq), natija. */
export default function FoundationScreen() {
  const { gid } = useLocalSearchParams<{ gid: string }>();
  const qc = useQueryClient();
  // `me` — guruhsiz imtihon (lid oynasidan ochilgan)
  const base = gid === 'me' ? '/student/foundation' : `/groups/${gid}/foundation`;
  const key = ['lms', gid, '/foundation'];
  const q = useQuery({
    queryKey: key,
    queryFn: () => api.get<FoundationStudentView>(base),
    // qoidabuzarlik bilan yopilgan: ustoz qayta ochsa, test shu yerda davom etadi
    refetchInterval: (x) => {
      const d = x.state.data;
      if (!d || d.current) return false;
      if (d.result?.finishReason === 'VIOLATION') return 10_000;
      return d.canStart && !d.canStart.ok ? pollUntil(d.canStart.at, d.serverNow) : false;
    },
  });
  const [busy, setBusy] = useState(false);
  const set = useCallback((v: FoundationStudentView) => qc.setQueryData(['lms', gid, '/foundation'], v), [qc, gid]);

  if (q.isLoading) return <Screen><Skeleton kind="detail" /></Screen>;
  const v = q.data;
  if (!v) return <ErrorBox error={q.error} />;
  const solving = !!v.current;

  async function start() {
    setBusy(true);
    try {
      set(await api.post<FoundationStudentView>(`${base}/start`));
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  }

  const can = v.canStart;
  return (
    <Screen>
      <Stack.Screen options={{ title: t.title, headerBackVisible: !solving, gestureEnabled: !solving, headerLeft: solving ? () => null : undefined }} />
      {!v.exam && <Empty icon="compass-outline" text={t.errNoExam} />}

      {v.current && (
        <Solver<FoundationStudentView>
          view={{ serverNow: v.serverNow, deadline: v.current.deadline, questions: v.current.questions, answers: v.current.answers, attempt: { leaves: v.current.leaves } }}
          base={base}
          onUpdate={set}
        />
      )}

      {!solving && v.result && <Result r={v.result} attempts={v.attempts ?? []} />}
      {!solving && v.result && can && !can.ok && can.reason === 'wait' && can.at && (
        <Card style={{ backgroundColor: c.amber50, borderColor: c.amber50 }}>
          <Text style={{ color: c.amber600, fontFamily: 'Onest_600SemiBold' }}>{t.retakeAt(formatDateTimeTashkent(can.at))}</Text>
        </Card>
      )}

      {!solving && v.exam && (!v.result || can?.ok) && (
        <Card style={{ gap: 10 }}>
          <Text style={s.h2}>{t.title}</Text>
          <Text style={{ color: c.ink, fontFamily: 'Onest_400Regular' }}>{v.result ? t.retakeNow : t.intro}</Text>
          {t.rules.map((x) => (
            <View key={x} style={{ flexDirection: 'row', gap: 8 }}>
              <Ionicons name="checkmark-circle-outline" size={18} color={c.brand600} />
              <Text style={[s.muted, { flex: 1 }]}>{x}</Text>
            </View>
          ))}
          <Text style={{ color: c.alert600, fontFamily: 'Onest_600SemiBold' }}>{uz.studentApp.examRules}</Text>
          <Text style={[s.muted, { fontSize: 12 }]}>{`${formatDateTimeTashkent(v.exam.startsAt)} – ${formatDateTimeTashkent(v.exam.endsAt)}`}</Text>
          {can?.ok ? (
            <Btn
              label={busy ? uz.common.loading : can.number === 2 ? t.startRetake : t.start}
              icon={can.number === 2 ? 'refresh' : 'play'}
              disabled={busy}
              onPress={start}
            />
          ) : (
            can && (
              <Text style={s.name}>
                {can.reason === 'notOpen' && can.at ? t.opensAt(formatDateTimeTashkent(can.at)) : can.reason === 'closed' ? t.errClosed : ''}
              </Text>
            )
          )}
        </Card>
      )}
    </Screen>
  );
}
