import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { canDo, uz, type ChatListItem } from '@edex/shared';
import { api } from '../../api';
import { useAuth } from '../../auth';
import { c } from '../../theme';
import type { IconName } from '../../ui';

const icon = (name: IconName) =>
  function TabIcon({ color, focused }: { color: import("react-native").ColorValue; focused: boolean }) {
    return <Ionicons name={(focused ? name : `${name}-outline`) as IconName} size={24} color={color as string} />;
  };

export default function TabsLayout() {
  const { user } = useAuth();
  const chats = useQuery({ queryKey: ['chats'], queryFn: () => api.get<ChatListItem[]>('/chats'), refetchInterval: 10_000 });
  const unread = (chats.data ?? []).reduce((n, x) => n + x.unread, 0);
  // Android 3 tugmali boshqaruv / iPhone indikatori ustida turadi
  const bottom = useSafeAreaInsets().bottom + 12;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.brand600,
        tabBarInactiveTintColor: c.inkMuted,
        // suzib turadigan dumaloq panel (o'quvchi ilovasidagidek)
        tabBarStyle: {
          position: 'absolute',
          left: 10,
          right: 10,
          bottom,
          height: 66,
          paddingTop: 6,
          paddingBottom: 8,
          borderRadius: 26,
          borderTopWidth: 0,
          backgroundColor: c.white,
          shadowColor: c.brand700,
          shadowOpacity: 0.16,
          shadowRadius: 18,
          shadowOffset: { width: 0, height: 8 },
          elevation: 10,
        },
        tabBarItemStyle: { borderRadius: 20, paddingHorizontal: 0 },
        // telefon shrifti kattalashtirilsa ham yozuvlar kesilmasin
        tabBarAllowFontScaling: false,
        tabBarLabelStyle: { fontFamily: 'Faustina_600SemiBold', fontSize: 10 },
        sceneStyle: { backgroundColor: c.sand50, paddingBottom: bottom + 66 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: uz.nav.home, tabBarIcon: icon('home') }} />
      <Tabs.Screen name="students" options={{ title: uz.teacherHome.students, tabBarIcon: icon('school') }} />
      <Tabs.Screen
        name="chat"
        options={{ title: uz.chat.title, tabBarIcon: icon('chatbubble'), tabBarBadge: unread ? unread : undefined }}
      />
      {/* yordamchi ustozda uy vazifasi ruxsati bo'lmasa — yashirin */}
      <Tabs.Screen name="results" options={{ title: uz.teacherHome.resultsTab, tabBarIcon: icon('clipboard'), href: canDo(user, 'HOMEWORK') ? undefined : null }} />
      <Tabs.Screen name="profile" options={{ title: uz.profile.title, tabBarIcon: icon('person') }} />
    </Tabs>
  );
}
