import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { bidi, currentMonth, formatDateOnly, formatDateTimeTashkent, uz, weekdayOf, type MyScores as Scores, type StudentTodo } from '@edex/shared';
import { api } from './api';
import { shareTone, StatCard } from './stat';
import { c } from './theme';
import { Badge, Card, Empty, ErrorBox, MonthStepper, s, Skeleton } from './ui';

const t = uz.myScores;
const avg = (v: number[]) => (v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null);

/** O'quvchining darsdagi baholari va uy vazifasi foizlari, kunlar bo'yicha (yangisi tepada). */
export function MyScores({ groupId }: { groupId: string }) {
  const [month, setMonth] = useState(currentMonth());
  const q = useQuery({ queryKey: ['lms', groupId, 'scores', month], queryFn: () => api.get<Scores>(`/groups/${groupId}/my-scores?month=${month}`) });
  const { grades = [], homeworks = [] } = q.data ?? {};
  const days = [...new Set([...grades, ...homeworks].map((x) => x.date))].sort().reverse();
  const grade = avg(grades.map((g) => g.score));
  const percent = avg(homeworks.flatMap((h) => (h.percent === null ? [] : [h.percent])));
  return (
    <>
      <MonthStepper value={month} onChange={setMonth} max={currentMonth()} />
      {q.isLoading && <Skeleton />}
      <ErrorBox error={q.error} />
      {q.data && !days.length && <Empty icon="star-outline" text={t.empty} />}
      {days.length > 0 && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <StatCard icon="star" label={t.avgGrade} value={grade ?? '—'} tone={grade === null ? 'brand' : shareTone(grade / 5)} share={grade === null ? null : grade / 5} hint={uz.stat.outOf(5)} />
          <StatCard
            icon="create"
            label={t.avgHomework}
            value={percent === null ? '—' : `${Math.round(percent)}%`}
            tone={percent === null ? 'brand' : shareTone(percent / 100)}
            share={percent === null ? null : percent / 100}
            hint={uz.stat.outOf(100)}
          />
        </View>
      )}
      {days.map((d) => {
        const g = grades.find((x) => x.date === d);
        return (
          <Card key={d}>
            <View style={s.rowBetween}>
              <Text style={s.name}>{`${formatDateOnly(d)} · ${uz.journal.weekdays[weekdayOf(d) - 1]}`}</Text>
              {g && <Score score={g.score} />}
            </View>
            {homeworks
              .filter((h) => h.date === d)
              .map((h) => (
                <View key={h.id} style={s.rowBetween}>
                  <Text style={[s.muted, { flexShrink: 1 }]}>{bidi(h.title)}</Text>
                  <Badge text={h.percent === null ? t.notChecked : `${h.percent}%`} tone={h.percent === null ? 'muted' : shareTone(h.percent / 100)} />
                </View>
              ))}
          </Card>
        );
      })}
    </>
  );
}

function Score({ score }: { score: number }) {
  const [bg, fg] = { brand: [c.brand50, c.brand700], amber: [c.amber50, c.amber600], alert: [c.alert50, c.alert600] }[shareTone(score / 5)];
  return (
    <View accessibilityLabel={`${uz.grades.tab}: ${score}`} style={{ width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: bg }}>
      <Text style={{ fontFamily: 'Onest_700Bold', fontSize: 18, color: fg }}>{score}</Text>
    </View>
  );
}

/** Bosh sahifa: topshirilmagan vazifalar va oxirgi baholar (yo'q bo'lsa ko'rinmaydi). */
export function Todo({ data }: { data: StudentTodo }) {
  const d = uz.studentTodo;
  const now = new Date().toISOString();
  const title = (text: string) => <Text style={[s.muted, { fontFamily: 'Onest_700Bold', marginTop: 4 }]}>{text.toUpperCase()}</Text>;
  const row = ({ pressed }: { pressed: boolean }) => [s.rowBetween, { paddingVertical: 8 }, pressed && { opacity: 0.6 }];
  return (
    <>
      {data.tasks.length > 0 && (
        <>
          {title(d.tasks)}
          <Card>
            {data.tasks.map((x) => {
              const late = !!x.dueAt && x.dueAt < now;
              return (
                <Pressable key={x.id} onPress={() => router.push(`/group/${x.groupId}?tab=assignments`)} style={row}>
                  <View style={{ flexShrink: 1, gap: 2 }}>
                    <Text style={s.name}>{bidi(x.title)}</Text>
                    <Text style={[s.muted, { fontSize: 12 }, late && { color: c.alert600 }]}>
                      {`${x.groupName} · ${x.checkDate ? d.inClass(formatDateOnly(x.checkDate)) : x.dueAt ? (late ? d.late : d.due)(formatDateTimeTashkent(x.dueAt)) : d.noDue}`}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={c.sand400} />
                </Pressable>
              );
            })}
          </Card>
        </>
      )}
      {data.grades.length > 0 && (
        <>
          {title(d.grades)}
          <Card>
            {data.grades.map((g) => (
              <Pressable key={`${g.groupId}|${g.date}`} onPress={() => router.push(`/group/${g.groupId}?tab=grades`)} style={row}>
                <Text style={s.name}>{`${g.groupName} · ${formatDateOnly(g.date)}`}</Text>
                <Score score={g.score} />
              </Pressable>
            ))}
          </Card>
        </>
      )}
    </>
  );
}
