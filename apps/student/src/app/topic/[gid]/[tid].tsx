import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { bidi, formatDateTimeTashkent, uz, VOCAB_LEARNED_BOX, type AttemptResult, type TopicDetail } from '@edex/shared';
import { api } from '../../../api';
import { arabicStyle, mixed } from '../../../arabic';
import { c } from '../../../theme';
import { Badge, Btn, Card, Empty, ErrorBox, Skeleton, Screen, s } from '../../../ui';
import { SpeakButton, VocabPractice } from '../../../vocab';

const t = uz.lms;

/** Til kursi mavzusi: matn, lug'at va test (javob tekshiruvi serverda). */
export default function TopicScreen() {
  const { gid, tid } = useLocalSearchParams<{ gid: string; tid: string }>();
  const q = useQuery({ queryKey: ['lms', gid, 'topic', tid], queryFn: () => api.get<TopicDetail>(`/groups/${gid}/topics/${tid}`) });
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const [practicing, setPracticing] = useState(false);
  const qc = useQueryClient();
  const tp = q.data;
  const byQ = new Map(result?.results.map((r) => [r.questionId, r]));

  async function submit() {
    if (!tp) return;
    setError(undefined);
    if (tp.questions.some((x) => answers[x.id] === undefined)) return setError(new Error(uz.errors.answerAll));
    setBusy(true);
    try {
      setResult(await api.post<AttemptResult>(`/groups/${gid}/topics/${tid}/attempts`, { answers }));
      q.refetch();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: tp?.title ?? '' }} />
      {q.isLoading && <Skeleton kind="text" />}
      <ErrorBox error={q.error} />
      {tp && (
        <>
          {tp.body && (
            <Card>
              {tp.body.split('\n').map((line, i) => (
                <Text key={i} style={[{ fontSize: 16, color: c.ink, lineHeight: 23, fontFamily: 'Onest_400Regular' }, arabicStyle(line, 16)]}>
                  {bidi(line)}
                </Text>
              ))}
            </Card>
          )}

          <Text style={[s.muted, { fontFamily: 'Onest_700Bold', marginTop: 4 }]}>{`${t.vocab} (${tp.vocab.length})`.toUpperCase()}</Text>
          {practicing ? (
            <VocabPractice
              groupId={gid}
              words={tp.vocab}
              language={tp.language}
              onClose={() => {
                setPracticing(false);
                // mavzu va unitlar ro'yxatidagi «takrorlash» soni
                void qc.invalidateQueries({ queryKey: ['lms', gid] });
              }}
            />
          ) : (
            <Card>
              {tp.vocab.length === 0 && <Empty icon="language-outline" text={t.noVocab} />}
              {tp.vocab.length > 0 && (
                <>
                  <Text style={s.muted}>{t.learnedCount(tp.vocab.filter((v) => (v.box ?? 0) >= VOCAB_LEARNED_BOX).length, tp.vocab.length)}</Text>
                  <Btn label={t.practice(tp.vocab.filter((v) => v.due).length)} icon="albums-outline" onPress={() => setPracticing(true)} />
                </>
              )}
              {tp.vocab.map((v) => (
                <View key={v.id} style={[s.row, { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.sand100 }]}>
                  <SpeakButton text={v.word} language={tp.language} />
                  <View style={{ flex: 1 }}>
                    <Text style={s.name}>
                      {/* qator boshidagi belgi: arabcha so'z ham chapda, tarjimasi undan keyin tursin */}
                      {'\u200e'}
                      <Text style={arabicStyle(v.word, 16, true)}>{v.word}</Text>
                      <Text style={{ fontFamily: 'Onest_400Regular', color: c.inkMuted }}>{` — ${v.translation}`}</Text>
                    </Text>
                    {v.example && <Text style={[s.muted, { fontStyle: 'italic', fontSize: 13 }, arabicStyle(v.example, 14), { textAlign: 'left' }]}>{bidi(v.example)}</Text>}
                  </View>
                  {(v.box ?? 0) >= VOCAB_LEARNED_BOX && <Badge text={t.learned} />}
                </View>
              ))}
            </Card>
          )}

          {tp.questions.length > 0 && (
            <>
              <Text style={[s.muted, { fontFamily: 'Onest_700Bold', marginTop: 4 }]}>{`${t.test} (${tp.questions.length})`.toUpperCase()}</Text>
              {tp.questions.map((x, i) => {
                const r = byQ.get(x.id);
                return (
                  <Card key={x.id}>
                    <View style={s.rowBetween}>
                      <Text style={[s.name, { flex: 1 }, arabicStyle(x.text, 16, true)]}>{mixed(`${i + 1}. ${x.text}`, 16, true)}</Text>
                      {r && <Badge text={r.chosen === r.correctIndex ? t.correct : t.wrong} tone={r.chosen === r.correctIndex ? 'brand' : 'alert'} />}
                    </View>
                    {x.options.map((o, oi) => {
                      const on = answers[x.id] === oi;
                      const right = r && oi === r.correctIndex;
                      const wrong = r && oi === r.chosen && r.chosen !== r.correctIndex;
                      return (
                        <Pressable
                          key={oi}
                          disabled={!!result}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: on }}
                          onPress={() => setAnswers({ ...answers, [x.id]: oi })}
                          style={[
                            { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: c.sand200 },
                            !r && on && { backgroundColor: c.brand50, borderColor: c.brand500 },
                            right && { backgroundColor: c.brand50, borderColor: c.brand600 },
                            wrong && { backgroundColor: c.alert50, borderColor: c.alert600 },
                          ]}
                        >
                          <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? c.brand600 : c.sand300, alignItems: 'center', justifyContent: 'center' }}>
                            {on && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.brand600 }} />}
                          </View>
                          <Text style={[{ fontSize: 15, color: c.ink, flexShrink: 1, fontFamily: right ? 'Onest_700Bold' : 'Delius_400Regular' }, arabicStyle(o, 16, !!right)]}>{bidi(o)}</Text>
                        </Pressable>
                      );
                    })}
                  </Card>
                );
              })}
              <ErrorBox error={error} />
              {result ? (
                <Card style={[s.rowBetween, { backgroundColor: c.brand50, borderColor: c.brand500 }]}>
                  <Text style={s.name}>{t.result(result.score, result.total)}</Text>
                  <Pressable
                    onPress={() => {
                      setResult(null);
                      setAnswers({});
                    }}
                  >
                    <Text style={{ color: c.brand700, fontFamily: 'Onest_700Bold' }}>{t.startTest}</Text>
                  </Pressable>
                </Card>
              ) : (
                <Btn label={busy ? uz.common.loading : t.submitTest} disabled={busy} onPress={submit} />
              )}
            </>
          )}

          {tp.attempts.length > 0 && (
            <>
              <Text style={[s.muted, { fontFamily: 'Onest_700Bold', marginTop: 4 }]}>{t.attempts.toUpperCase()}</Text>
              <Card>
                {tp.attempts.map((a) => (
                  <View key={a.id} style={[s.rowBetween, { paddingVertical: 6 }]}>
                    <Text style={s.muted}>{formatDateTimeTashkent(a.createdAt)}</Text>
                    <Text style={s.name}>{`${a.score} / ${a.total}`}</Text>
                  </View>
                ))}
              </Card>
            </>
          )}
        </>
      )}
    </Screen>
  );
}
