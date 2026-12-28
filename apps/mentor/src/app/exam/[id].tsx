import { useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { formatDateTimeTashkent, uz, type ExamResults } from '@edex/shared';
import { api } from '../../api';
import { Reopen } from '../../reopen';
import { Avatar, Badge, Card, ErrorBox, Skeleton, Screen, s } from '../../ui';
import { STATUS_TONE } from '../../exam-status';

const t = uz.exam;
const pct = (v: number | null | undefined) => (v === null || v === undefined ? uz.common.none : `${v}%`);

/** Imtihon natijalari va qoidabuzarlik bilan yopilgan testni qayta ochish. AI tekshiruvini tasdiqlash — web panelda. */
export default function ExamScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ['exam', id], queryFn: () => api.get<ExamResults>(`/teacher/exams/${id}/results`), refetchInterval: 20_000 });
  const e = q.data?.exam;
  const hasProject = e?.kind === 'PROJECT' || e?.kind === 'MIXED';
  const waiting = q.data?.students.filter((r) => r.submission && !r.submission.approvedAt).length ?? 0;

  return (
    <Screen>
      <Stack.Screen options={{ title: e ? e.group.name : t.title }} />
      {q.isLoading && <Skeleton />}
      <ErrorBox error={q.error} />
      {e && (
        <Card style={{ gap: 6 }}>
          <View style={s.rowBetween}>
            <Text style={s.name}>{e.title || t.kind[e.kind]}</Text>
            <Badge text={t.status[e.status]} tone={STATUS_TONE[e.status]} />
          </View>
          {e.startsAt && <Text style={s.muted}>{`${formatDateTimeTashkent(e.startsAt)} — ${e.endsAt ? formatDateTimeTashkent(e.endsAt) : ''}`}</Text>}
          {hasProject && waiting > 0 && (
            <View style={{ alignSelf: 'flex-start' }}>
              <Badge text={t.notifyAiReadyBody(waiting)} tone="amber" />
            </View>
          )}
        </Card>
      )}
      {q.data?.students.map((r) => (
        <Card key={r.student.id} style={{ gap: 10 }}>
          <View style={s.rowBetween}>
          <View style={[s.row, { flexShrink: 1 }]}>
            <Avatar name={`${r.student.firstName} ${r.student.lastName}`} size={40} />
            <View style={{ flexShrink: 1 }}>
              <Text style={s.name}>{`${r.student.firstName} ${r.student.lastName}`}</Text>
              <Text style={[s.muted, { fontSize: 12 }]}>
                {[
                  r.attempt?.finished ? `${t.testPart}: ${pct(r.attempt.score)}` : null,
                  r.attempt?.finishReason === 'VIOLATION' && !r.retake.openRetakeId ? t.finishReason.VIOLATION : null,
                  r.submission ? (r.submission.approvedAt ? `${t.projectPart}: ${pct(r.submission.score)}` : t.aiStatus[r.submission.aiStatus]) : null,
                ]
                  .filter(Boolean)
                  .join(' · ') || t.notStarted}
              </Text>
            </View>
          </View>
          <Badge text={r.result?.absent ? t.absent : pct(r.result?.finalPercent)} tone={r.result?.absent ? 'muted' : 'brand'} />
          </View>
          {r.retake.openRetakeId && (
            <View style={{ alignSelf: 'flex-start' }}>
              <Badge text={t.reopened} tone="brand" />
            </View>
          )}
          {r.retake.eligible && r.retake.basis === 'VIOLATION' && (
            <Reopen
              name={`${r.student.firstName} ${r.student.lastName}`}
              used={r.retake.used}
              send={() => api.post(`/teacher/exams/${id}/retakes`, { studentId: r.student.id, startsAt: new Date().toISOString() })}
              onDone={() => q.refetch()}
            />
          )}
        </Card>
      ))}
    </Screen>
  );
}
