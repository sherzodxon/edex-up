import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { Stack, router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { formatDateTimeTashkent, uz, type NotificationList, type NotificationRow } from '@edex/shared';
import { api } from '../api';
import { Feed, useFeed } from '../feed';
import { openFromData } from '../push';
import { c } from '../theme';
import { Card, Empty, s, type IconName } from '../ui';

const ICON: Record<string, IconName> = {
  CHAT: 'chatbubble-outline',
  COIN: 'diamond-outline',
  GRADE: 'star-outline',
  HOMEWORK: 'create-outline',
  PAYMENT: 'cash-outline',
  ORDER: 'bag-outline',
  SALARY: 'wallet-outline',
  SCHEDULE: 'calendar-outline',
  LESSON_REMINDER: 'alarm-outline',
  LESSON: 'book-outline',
  ATTENDANCE: 'checkmark-done-outline',
  EXAM: 'clipboard-outline',
  TASK: 'alert-circle-outline',
};

export default function Notifications() {
  const qc = useQueryClient();
  const feed = useFeed<NotificationRow, NotificationList>(['notifications', 'list'], '/me/notifications', 15_000);
  const readAll = async () => {
    await api.post('/me/notifications/read', {});
    qc.invalidateQueries({ queryKey: ['notifications'] });
    qc.invalidateQueries({ queryKey: ['home'] });
  };
  return (
    <>
      <Stack.Screen
        options={{
          title: uz.notify.title,
          headerRight: () => (
            <Pressable onPress={() => router.push('/notification-settings')} hitSlop={10} accessibilityLabel={uz.notify.settings}>
              <Ionicons name="settings-outline" size={22} color={c.brand700} />
            </Pressable>
          ),
        }}
      />
      <Feed
        feed={feed}
        header={
          !!feed.first?.unread && (
            <Pressable onPress={readAll}>
              <Text style={{ color: c.brand700, fontFamily: 'Faustina_700Bold', textAlign: 'right' }}>{uz.notify.readAll}</Text>
            </Pressable>
          )
        }
        empty={<Empty icon="notifications-off-outline" text={uz.notify.empty} />}
        renderItem={(n) => (
          <Card
            style={[s.row, { alignItems: 'flex-start' }, !n.readAt ? { borderColor: c.brand500, backgroundColor: c.brand50 } : null]}
            onPress={async () => {
              if (!n.readAt) await api.post('/me/notifications/read', { ids: [n.id] }).catch(() => undefined);
              qc.invalidateQueries({ queryKey: ['notifications'] });
              openFromData(n.data);
            }}
          >
            <View style={{ backgroundColor: c.white, borderRadius: 12, padding: 8, borderWidth: 1, borderColor: c.sand200 }}>
              <Ionicons name={ICON[n.kind] ?? 'notifications-outline'} size={20} color={c.brand700} />
            </View>
            <View style={{ flexShrink: 1, gap: 2 }}>
              <Text style={s.name}>{n.title}</Text>
              <Text style={{ color: c.ink, fontFamily: 'Faustina_400Regular' }}>{n.body}</Text>
              <Text style={[s.muted, { fontSize: 12 }]}>{formatDateTimeTashkent(n.createdAt)}</Text>
            </View>
          </Card>
        )}
      />
    </>
  );
}
