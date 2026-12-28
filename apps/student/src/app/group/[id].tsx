import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Linking, Pressable, Text, View } from 'react-native';
import {
  currentMonth,
  formatBytes,
  formatDateOnly,
  formatDateTimeTashkent,
  submissionsClosed,
  uz,
  type Assignment,
  type AttendanceMonth,
  type AttendanceStatus,
  type FoundationStudentView,
  type GroupInfo,
  type Lesson,
  type Unit,
  type VideoLink,
} from '@edex/shared';
import { GroupPlanView } from '../../plan';
import { MyScores } from '../../scores';
import { LessonVideo } from '../../video';
import { api, mediaUrl, reportViews, uploadFile } from '../../api';
import { AiNotes, FlagBadge, SubmitParts } from '../../task';
import { c } from '../../theme';
import { Badge, Btn, Card, Empty, ErrorBox, Loading, Skeleton, MonthStepper, notice, Screen, Segmented, s } from '../../ui';
import { toast } from '../../feedback';

const t = uz.lms;
type Tab = 'plan' | 'lessons' | 'units' | 'assignments' | 'attendance' | 'grades' | 'foundation';
const MB = 1024 * 1024;

/** Video: faqat guruh a'zosi, qisqa muddatli havola, yuklab olish tugmasi yo'q. */
function Video({ endpoint, title, onFirstPlay }: { endpoint: string; title: string; onFirstPlay?: () => void }) {
  const [uri, setUri] = useState<string | null>(null);
  const [error, setError] = useState<unknown>();
  useEffect(() => {
    api
      .get<VideoLink>(endpoint)
      .then((r) => setUri(r.url ?? mediaUrl(r.path)))
      .catch(setError);
  }, [endpoint]);
  if (error) return <ErrorBox error={error} />;
  if (!uri) return <Loading />;
  return <LessonVideo uri={uri} title={title} onFirstPlay={onFirstPlay} />;
}

function Lessons({ groupId }: { groupId: string }) {
  const q = useQuery({ queryKey: ['lms', groupId, 'lessons'], queryFn: () => api.get<Lesson[]>(`/groups/${groupId}/lessons`) });
  const [open, setOpen] = useState<string | null>(null);
  // matnli darslar ro'yxatda o'qiladi (video — ochilganda serverda belgilanadi)
  const textIds = (q.data ?? []).filter((l) => !l.videoFile).map((l) => l.id).join(',');
  useEffect(() => reportViews(groupId, 'LESSON', textIds ? textIds.split(',') : []), [groupId, textIds]);
  if (q.isLoading) return <Skeleton />;
  return (
    <>
      <ErrorBox error={q.error} />
      {q.data?.map((l, i) => (
        <Card key={l.id}>
          <Pressable disabled={!l.videoFile} onPress={() => setOpen(open === l.id ? null : l.id)} style={s.rowBetween}>
            <View style={{ flexShrink: 1 }}>
              <Text style={s.name}>{`${i + 1}. ${l.title}`}</Text>
              <Text style={[s.muted, { fontSize: 12 }]}>{l.videoFile ? formatBytes(l.videoFile.size) : uz.studentApp.noVideo}</Text>
            </View>
            {l.videoFile && <Ionicons name={open === l.id ? 'chevron-up' : 'play-circle'} size={30} color={c.brand600} />}
          </Pressable>
          {l.body && <Text style={s.muted}>{l.body}</Text>}
          {open === l.id && <Video endpoint={`/groups/${groupId}/lessons/${l.id}/video-url`} title={l.title} />}
        </Card>
      ))}
    </>
  );
}

function Units({ groupId }: { groupId: string }) {
  const q = useQuery({ queryKey: ['lms', groupId, 'units'], queryFn: () => api.get<Unit[]>(`/groups/${groupId}/units`) });
  if (q.isLoading) return <Skeleton />;
  return (
    <>
      <ErrorBox error={q.error} />
      {q.data?.length === 0 && <Empty icon="layers-outline" text={t.noUnits} />}
      {q.data?.map((u) => (
        <Card key={u.id}>
          <Text style={s.h2}>{u.title}</Text>
          {u.topics.map((tp) => (
            <Pressable key={tp.id} onPress={() => router.push(`/topic/${groupId}/${tp.id}`)} style={({ pressed }) => [s.rowBetween, { paddingVertical: 10 }, pressed && { opacity: 0.6 }]}>
              <View style={{ flexShrink: 1 }}>
                <Text style={s.name}>{tp.title}</Text>
                <Text style={[s.muted, { fontSize: 12 }]}>{t.counts(tp._count.vocab, tp._count.questions)}</Text>
              </View>
              {!!tp.due && <Badge text={t.dueCount(tp.due)} tone="amber" />}
              <Ionicons name="chevron-forward" size={18} color={c.sand400} />
            </Pressable>
          ))}
        </Card>
      ))}
    </>
  );
}

function Assignments({ groupId }: { groupId: string }) {
  const qc = useQueryClient();
  const key = ['lms', groupId, 'assignments'];
  const q = useQuery({
    queryKey: key,
    queryFn: () => api.get<Assignment[]>(`/groups/${groupId}/assignments`),
    // AI tekshirayotgan bo'lsa natija chiqquncha so'rab turamiz
    refetchInterval: (x) => (x.state.data?.some((a) => ['PENDING', 'RUNNING'].includes(a.submissions?.[0]?.aiStatus ?? '')) ? 4000 : false),
  });
  const [busy, setBusy] = useState<string | null>(null);
  const ids = (q.data ?? []).map((a) => a.id).join(',');
  useEffect(() => reportViews(groupId, 'ASSIGNMENT', ids ? ids.split(',') : []), [groupId, ids]);

  async function submit(a: Assignment) {
    const r = await DocumentPicker.getDocumentAsync({ type: ['application/zip', 'application/x-zip-compressed'], copyToCacheDirectory: true });
    if (r.canceled) return;
    const f = r.assets[0];
    if (f.size && f.size > a.maxSizeMb * MB) return notice(uz.errors.fileTooLarge(a.maxSizeMb));
    setBusy(a.id);
    try {
      await uploadFile(`/groups/${groupId}/assignments/${a.id}/submission`, f.uri, f.name || 'ish.zip', 'application/zip');
      qc.invalidateQueries({ queryKey: key });
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(null);
    }
  }

  if (q.isLoading) return <Skeleton />;
  return (
    <>
      <ErrorBox error={q.error} />
      {q.data?.length === 0 && <Empty icon="document-text-outline" text={t.noAssignments} />}
      {q.data?.map((a) => {
        const mine = a.submissions?.[0];
        const closed = submissionsClosed(a);
        const late = !!mine && !!a.dueAt && new Date(mine.submittedAt) > new Date(a.dueAt);
        return (
          <Card key={a.id}>
            <Text style={s.name}>{a.title}</Text>
            <Text style={[s.muted, { fontSize: 12 }]}>
              {[uz.task.check[a.checkMode], a.dueAt && `${t.dueAt}: ${formatDateTimeTashkent(a.dueAt)}`, a.formats.map((f) => uz.task.format[f]).join(', ')].filter(Boolean).join(' · ')}
            </Text>
            {a.description && <Text style={s.muted}>{a.description}</Text>}
            {/* ustoz materiallari: Figma maket, namuna havola, skrinshot */}
            {a.attachments.length > 0 && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {a.attachments.map((x) =>
                  x.imagePath ? (
                    <Pressable key={x.id} onPress={() => void Linking.openURL(mediaUrl(x.imagePath)!)}>
                      <Image source={{ uri: mediaUrl(x.imagePath)! }} style={{ width: 120, height: 80, borderRadius: 12, backgroundColor: c.sand100 }} />
                    </Pressable>
                  ) : (
                    <Pressable key={x.id} onPress={() => void Linking.openURL(x.url!)} style={[s.segItem, { paddingVertical: 6 }]}>
                      <Ionicons name="open-outline" size={16} color={c.brand600} />
                      <Text style={[s.segText, { color: c.brand700 }]} numberOfLines={1}>
                        {x.title || x.url}
                      </Text>
                    </Pressable>
                  ),
                )}
              </View>
            )}
            {mine && (
              <View style={{ backgroundColor: c.sand50, borderRadius: 14, padding: 10, gap: 4 }}>
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                  <Badge text={t.submitted} />
                  {late && <Badge text={t.late} tone="amber" />}
                  <FlagBadge mine={mine} />
                  {mine.grade !== null && <Badge text={`${t.graded}: ${mine.grade}`} />}
                </View>
                <Text style={[s.muted, { fontSize: 12 }]}>{`${mine.file?.originalName ?? mine.githubUrl ?? mine.url ?? uz.task.submitted} · ${formatDateTimeTashkent(mine.submittedAt)}`}</Text>
                {mine.feedback && <Text style={s.muted}>{mine.feedback}</Text>}
                {mine.grade === null && <AiNotes mine={mine} />}
              </View>
            )}
            {a.checkMode === 'IN_CLASS' && !!a.checkDate && <Text style={[s.muted, { color: c.amber600 }]}>{uz.task.inClassNote(formatDateOnly(a.checkDate))}</Text>}
            {a.checkMode !== 'IN_CLASS' && mine?.grade == null && closed && <Text style={[s.muted, { color: c.amber600 }]}>{uz.task.closedStudent}</Text>}
            {a.checkMode !== 'IN_CLASS' && mine?.grade == null && !closed && (
              <SubmitParts groupId={groupId} a={a} mine={mine} onChange={() => qc.invalidateQueries({ queryKey: key })} />
            )}
            {a.checkMode !== 'IN_CLASS' && a.formats.includes('ZIP') && mine?.grade == null && !closed && (
              <Btn
                label={busy === a.id ? uz.common.loading : mine ? t.resubmitZip : t.submitZip}
                icon="cloud-upload"
                variant={mine ? 'secondary' : 'primary'}
                disabled={busy === a.id}
                onPress={() => submit(a)}
              />
            )}
          </Card>
        );
      })}
    </>
  );
}

const MARK: Record<AttendanceStatus, { icon: 'checkmark' | 'time' | 'close'; tone: 'brand' | 'amber' | 'alert' }> = {
  PRESENT: { icon: 'checkmark', tone: 'brand' },
  LATE: { icon: 'time', tone: 'amber' },
  ABSENT: { icon: 'close', tone: 'alert' },
};

function Attendance({ groupId }: { groupId: string }) {
  const [month, setMonth] = useState(currentMonth());
  const q = useQuery({
    queryKey: ['lms', groupId, 'attendance', month],
    queryFn: () => api.get<AttendanceMonth>(`/groups/${groupId}/attendance/month?month=${month}`),
  });
  const marks = q.data?.students[0]?.marks ?? {};
  const v = Object.values(marks);
  return (
    <>
      <MonthStepper value={month} onChange={setMonth} max={currentMonth()} />
      {q.isLoading && <Skeleton />}
      <ErrorBox error={q.error} />
      {q.data && (
        <Card>
          <Text style={s.muted}>{uz.attendance.stats(v.filter((x) => x === 'PRESENT').length, v.filter((x) => x === 'LATE').length, v.filter((x) => x === 'ABSENT').length)}</Text>
          {q.data.dates.length === 0 && <Empty icon="calendar-outline" text={uz.common.empty} />}
          {q.data.dates.map((d) => {
            const m = marks[d];
            return (
              <View key={d} style={[s.rowBetween, { paddingVertical: 8 }]}>
                <Text style={s.name}>{formatDateOnly(d)}</Text>
                {m ? (
                  <View style={[s.row, { gap: 6 }]}>
                    <Ionicons name={MARK[m].icon} size={16} color={MARK[m].tone === 'brand' ? c.brand700 : MARK[m].tone === 'amber' ? c.amber600 : c.alert600} />
                    <Badge text={uz.attendanceStatus[m]} tone={MARK[m].tone} />
                  </View>
                ) : (
                  <Badge text={uz.attendance.notMarked} tone="muted" />
                )}
              </View>
            );
          })}
        </Card>
      )}
    </>
  );
}

/** Foundation yo'nalish testi — qisqa holat; yechish alohida ekranda (orqaga qaytish yopiq) */
function Foundation({ groupId }: { groupId: string }) {
  const q = useQuery({ queryKey: ['lms', groupId, '/foundation'], queryFn: () => api.get<FoundationStudentView>(`/groups/${groupId}/foundation`) });
  const f = uz.foundation;
  if (q.isLoading) return <Skeleton kind="detail" />;
  if (!q.data) return <ErrorBox error={q.error} />;
  const v = q.data;
  if (!v.exam) return <Empty icon="compass-outline" text={f.errNoExam} />;
  const r = v.result;
  return (
    <Card style={{ gap: 10 }} onPress={() => router.push(`/foundation/${groupId}`)}>
      <View style={s.rowBetween}>
        <Text style={s.h2}>{f.title}</Text>
        {r ? (
          <Text style={{ fontSize: 22, fontFamily: 'Onest_800ExtraBold', color: c.brand700 }}>{`${r.total ?? 0}%`}</Text>
        ) : (
          <Ionicons name="chevron-forward" size={20} color={c.inkMuted} />
        )}
      </View>
      {r?.verdict && <Badge text={f.verdict[r.verdict]} tone={r.verdict === 'PASSED' ? 'brand' : r.verdict === 'CONDITIONAL' ? 'amber' : 'alert'} />}
      {r && r.verdict !== 'FAILED' && <Text style={s.name}>{`${f.recommended}: ${r.tracks.map((x) => f.section[x]).join(', ')}`}</Text>}
      {(v.current || !r) && <Text style={s.muted}>{v.current ? f.inProgress : f.intro}</Text>}
      <Btn label={v.current ? uz.exam.continue : r ? f.openResult : f.start} icon={r ? 'eye' : 'play'} onPress={() => router.push(`/foundation/${groupId}`)} />
    </Card>
  );
}

export default function GroupScreen() {
  const { id, tab: startTab } = useLocalSearchParams<{ id: string; tab?: Tab }>();
  const g = useQuery({ queryKey: ['lms', id, 'info'], queryFn: () => api.get<GroupInfo>(`/groups/${id}`) });
  const type = g.data?.course?.type;
  const tabs = [
    { key: 'plan' as Tab, label: uz.plan.passed, icon: 'book' as const },
    ...(g.data?.oldLessons ? [{ key: 'lessons' as Tab, label: t.tabLessons, icon: 'play-circle' as const }] : []),
    ...(type !== 'COMPUTER' ? [{ key: 'units' as Tab, label: t.tabUnits, icon: 'layers' as const }] : []),
    { key: 'assignments' as Tab, label: t.tabAssignments, icon: 'document-text' as const },
    { key: 'attendance' as Tab, label: uz.attendance.tab, icon: 'calendar' as const },
    { key: 'grades' as Tab, label: uz.myScores.tab, icon: 'star' as const },
    ...(g.data?.course?.isFoundation ? [{ key: 'foundation' as Tab, label: uz.foundation.title, icon: 'compass' as const }] : []),
  ];
  const [tab, setTab] = useState<Tab | null>(startTab ?? null);
  const active = tab && tabs.some((x) => x.key === tab) ? tab : tabs[0].key;

  return (
    <Screen>
      <Stack.Screen options={{ title: g.data?.name ?? '' }} />
      {g.isLoading && <Skeleton kind="detail" />}
      <ErrorBox error={g.error} />
      {g.data && (
        <>
          <Text style={s.muted}>
            {g.data.course?.name ?? t.noCourse}
            {g.data.teacher ? ` · ${g.data.teacher.firstName} ${g.data.teacher.lastName}` : ''}
          </Text>
          <Segmented items={tabs} value={active} onChange={setTab} />
          {active === 'plan' && <GroupPlanView gid={id} staff={false} renderVideo={(x) => <Video key={x.videoFile!.id} endpoint={`/groups/${id}/plan/${x.id}/video-url`} title={x.title} onFirstPlay={() => void api.post(`/groups/${id}/plan/${x.id}/watched`).catch(() => undefined)} />} />}
          {active === 'lessons' && <Lessons groupId={id} />}
          {active === 'units' && <Units groupId={id} />}
          {active === 'assignments' && <Assignments groupId={id} />}
          {active === 'attendance' && <Attendance groupId={id} />}
          {active === 'grades' && <MyScores groupId={id} />}
          {active === 'foundation' && <Foundation groupId={id} />}
        </>
      )}
    </Screen>
  );
}
