import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { formatDateOnly, uz, type TeacherPending } from '@edex/shared';
import { api } from './api';
import { c } from './theme';
import { Badge, Card, s } from './ui';

const t = uz.discipline;

const TAB = { ATTENDANCE: 'attendance', GRADES: 'grades', HOMEWORK_GIVEN: 'homework', HOMEWORK_CHECK: 'homework' } as const;
/** Birinchi belgilanmagan bo'lim, shu dars kuni bilan; muddati o'tgan darsga vazifa bugungi kun bilan beriladi */
const target = (i: TeacherPending['items'][number]) =>
  i.editable ? (`/group/${i.groupId}?tab=${TAB[i.missing[0]]}&date=${i.date}` as const) : (`/group/${i.groupId}?tab=homework` as const);

/** Bosh sahifa: oxirgi 7 kunda belgilanmagan darslar (bo'lmasa ko'rinmaydi). Bosilsa — guruhning o'sha bo'limi. */
export function PendingLessons() {
  const q = useQuery({ queryKey: ['teacher-pending'], queryFn: () => api.get<TeacherPending>('/teacher/pending'), refetchInterval: 60_000 });
  const all = q.data?.items ?? [];
  // muddati o'tganini ustoz tuzata olmaydi — faqat soni; berilmagan vazifani esa keyingi darsgacha berish mumkin
  const items = all.filter((i) => i.editable || i.missing.includes('HOMEWORK_GIVEN'));
  const locked = all.length - items.length;
  if (!all.length) return null;
  return (
    <Card style={{ borderColor: items.length ? c.amber600 : c.sand200, borderWidth: 1, gap: 8 }}>
      <View style={s.row}>
        <Ionicons name="alert-circle-outline" size={20} color={items.length ? c.amber600 : c.inkMuted} />
        <Text style={s.name}>{t.cardTitle}</Text>
        {items.length > 0 && <Badge text={String(items.length)} tone="amber" />}
      </View>
      {items.map((i) => (
        <Pressable
          key={`${i.groupId}|${i.date}`}
          onPress={() => router.push(target(i))}
          style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.sand200, gap: 6 }}
        >
          <View style={s.rowBetween}>
            <Text style={{ fontFamily: 'Faustina_600SemiBold', color: c.ink, flexShrink: 1 }} numberOfLines={2}>
              {i.groupName}
            </Text>
            <Text style={{ fontFamily: 'JetBrainsMono_500Medium', color: c.inkMuted, fontSize: 12, flexShrink: 0 }} numberOfLines={1}>
              {formatDateOnly(i.date)} {i.startTime}
            </Text>
          </View>
          <View style={[s.row, { flexWrap: 'wrap', gap: 6 }]}>
            {i.missing.map((m) => (
              <Badge key={m} text={t.kind[m]} tone={i.editable || m === 'HOMEWORK_GIVEN' ? 'amber' : 'muted'} />
            ))}
            {!i.editable && (
              <View style={[s.row, { gap: 4 }]}>
                <Ionicons name="lock-closed-outline" size={12} color={c.inkMuted} />
                <Text style={[s.muted, { fontSize: 12 }]}>{t.locked}</Text>
              </View>
            )}
          </View>
        </Pressable>
      ))}
      {locked > 0 && <Text style={[s.muted, { fontSize: 12 }]}>{t.lockedCount(locked)}</Text>}
    </Card>
  );
}
