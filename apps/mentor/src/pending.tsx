import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { formatDateOnly, uz, type TeacherPending } from '@edex/shared';
import { api } from './api';
import { c } from './theme';
import { Badge, Card, s } from './ui';

const t = uz.discipline;

/** Bosh sahifa: oxirgi 7 kunda belgilanmagan darslar (bo'lmasa ko'rinmaydi). Bosilsa — guruh ekrani. */
export function PendingLessons() {
  const q = useQuery({ queryKey: ['teacher-pending'], queryFn: () => api.get<TeacherPending>('/teacher/pending'), refetchInterval: 60_000 });
  const items = q.data?.items ?? [];
  if (!items.length) return null;
  return (
    <Card style={{ borderColor: c.amber600, borderWidth: 1, gap: 8 }}>
      <View style={s.row}>
        <Ionicons name="alert-circle-outline" size={20} color={c.amber600} />
        <Text style={s.name}>{t.cardTitle}</Text>
        <Badge text={String(items.length)} tone="amber" />
      </View>
      <Text style={s.muted}>{t.cardHint(q.data!.editWindowDays)}</Text>
      {items.map((i) => (
        <Pressable
          key={`${i.groupId}|${i.date}`}
          onPress={() => router.push(`/group/${i.groupId}`)}
          style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.sand200, gap: 6 }}
        >
          <View style={s.rowBetween}>
            <Text style={{ fontFamily: 'Onest_600SemiBold', color: c.ink, flexShrink: 1 }} numberOfLines={1}>
              {i.groupName}
            </Text>
            <Text style={{ fontFamily: 'JetBrainsMono_500Medium', color: c.inkMuted, fontSize: 12 }}>
              {formatDateOnly(i.date)} {i.startTime}
            </Text>
          </View>
          <View style={[s.row, { flexWrap: 'wrap', gap: 6 }]}>
            {i.missing.map((m) => (
              <Badge key={m} text={t.kind[m]} tone={i.editable ? 'amber' : 'muted'} />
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
    </Card>
  );
}
