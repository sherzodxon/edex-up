import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { Switch, Text, View } from 'react-native';
import { uz, type NotificationKind } from '@edex/shared';
import { api } from '../api';
import { c } from '../theme';
import { Card, ErrorBox, Loading, Screen, s } from '../ui';

// Ustozga tegishli turlar (o'quvchi ilovasida boshqa ro'yxat bo'ladi)
const KINDS: NotificationKind[] = ['CHAT', 'LESSON_REMINDER', 'LESSON', 'ATTENDANCE', 'SCHEDULE', 'COIN', 'GRADE', 'HOMEWORK', 'PAYMENT', 'ORDER', 'EXAM'];

export default function NotificationSettings() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['notification-settings'], queryFn: () => api.get<{ muted: NotificationKind[] }>('/me/notification-settings') });
  const toggle = async (kind: NotificationKind, on: boolean) => {
    const muted = new Set(q.data?.muted ?? []);
    if (on) muted.delete(kind);
    else muted.add(kind);
    qc.setQueryData(['notification-settings'], { muted: [...muted] });
    await api.put('/me/notification-settings', { muted: [...muted] }).catch(() => qc.invalidateQueries({ queryKey: ['notification-settings'] }));
  };
  return (
    <Screen>
      <Stack.Screen options={{ title: uz.notify.settings }} />
      {q.isLoading && <Loading />}
      <ErrorBox error={q.error} />
      {q.data && (
        <Card>
          {KINDS.map((k) => (
            <View key={k} style={[s.rowBetween, { paddingVertical: 8 }]}>
              <Text style={s.name}>{uz.notify.kind[k]}</Text>
              <Switch
                value={!q.data!.muted.includes(k)}
                onValueChange={(v) => toggle(k, v)}
                trackColor={{ true: c.brand500, false: c.sand300 }}
                thumbColor={c.white}
              />
            </View>
          ))}
        </Card>
      )}
      <Text style={s.muted}>{uz.notify.settingsHint}</Text>
    </Screen>
  );
}
