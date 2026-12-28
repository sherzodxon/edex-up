import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { uz, type ChatContacts, type ChatListItem } from '@edex/shared';
import { api } from '../../api';
import { c } from '../../theme';
import { Avatar, Badge, Card, Empty, ErrorBox, Skeleton, s, Segmented, Title } from '../../ui';

const t = uz.chat;
type Tab = 'chats' | 'staff' | 'students';

export default function ChatList() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('chats');
  const [q, setQ] = useState('');
  const chats = useQuery({ queryKey: ['chats'], queryFn: () => api.get<ChatListItem[]>('/chats'), refetchInterval: 5000 });
  const contacts = useQuery({ queryKey: ['contacts'], queryFn: () => api.get<ChatContacts>('/chats/contacts'), enabled: tab !== 'chats' });
  const unread = (chats.data ?? []).reduce((n, x) => n + x.unread, 0);
  const match = (x: string) => x.toLowerCase().includes(q.toLowerCase());

  const openDirect = async (userId: string) => {
    const r = await api.post<{ id: string }>('/chats/direct', { userId });
    await qc.invalidateQueries({ queryKey: ['chats'] });
    router.push(`/chat/${r.id}`);
  };

  const people = tab === 'staff' ? (contacts.data?.staff ?? []) : (contacts.data?.students ?? []);

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <View style={[s.screenInner, { paddingBottom: 0 }]}>
        <Title>{t.title}</Title>
        <Text style={[s.muted, { marginTop: -8 }]}>{t.unread(unread)}</Text>
        <TextInput style={s.input} placeholder={t.search} placeholderTextColor={c.inkMuted} value={q} onChangeText={setQ} />
        <Segmented
          items={[
            { key: 'chats', label: t.title },
            { key: 'staff', label: t.staff },
            { key: 'students', label: t.students },
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>
      {tab === 'chats' ? (
        <>
          {chats.isLoading && <View style={{ padding: 16 }}><Skeleton /></View>}
          <ErrorBox error={chats.error} />
          <FlatList
            showsVerticalScrollIndicator={false}
            data={(chats.data ?? []).filter((x) => match(x.title))}
            keyExtractor={(x) => x.id}
            contentContainerStyle={{ padding: 16, gap: 8 }}
            ListEmptyComponent={chats.data ? <Empty icon="chatbubbles-outline" text={t.noChats} /> : undefined}
            renderItem={({ item }) => (
              <Card onPress={() => router.push(`/chat/${item.id}`)} style={s.rowBetween}>
                <View style={[s.row, { flexShrink: 1 }]}>
                  <Avatar name={item.title} size={48} />
                  <View style={{ flexShrink: 1 }}>
                    <View style={[s.row, { gap: 6 }]}>
                      <Text style={s.name} numberOfLines={1}>
                        {item.title}
                      </Text>
                      {item.kind === 'GROUP' && <Badge text={t.groupChat} />}
                      {item.kind === 'COURSE' && <Badge text={t.courseChat} tone="amber" />}
                    </View>
                    <Text style={s.muted} numberOfLines={1}>
                      {item.lastMessage?.mine && item.kind === 'DIRECT' && (
                        <Ionicons name={item.lastMessage.read ? 'checkmark-done' : 'checkmark'} size={13} color={item.lastMessage.read ? c.brand600 : c.inkMuted} />
                      )}
                      {item.lastMessage ? ` ${item.lastMessage.mine ? `${t.you}: ` : ''}${item.lastMessage.text}` : (item.subtitle ?? '')}
                    </Text>
                  </View>
                </View>
                {item.unread > 0 && (
                  <View style={{ backgroundColor: c.brand600, borderRadius: 12, minWidth: 24, paddingHorizontal: 7, paddingVertical: 2 }}>
                    <Text style={{ color: c.white, fontFamily: 'Faustina_700Bold', textAlign: 'center' }}>{item.unread}</Text>
                  </View>
                )}
              </Card>
            )}
          />
        </>
      ) : (
        <FlatList
          showsVerticalScrollIndicator={false}
          data={people.filter((p) => match(`${p.firstName} ${p.lastName}`))}
          keyExtractor={(p) => p.id}
          contentContainerStyle={{ padding: 16, gap: 8 }}
          ListEmptyComponent={contacts.isLoading ? <Skeleton /> : <Empty text={uz.common.empty} />}
          renderItem={({ item }) => (
            <Pressable onPress={() => openDirect(item.id)}>
              <Card style={s.row}>
                <Avatar name={`${item.firstName} ${item.lastName}`} size={44} />
                <View>
                  <Text style={s.name}>
                    {item.firstName} {item.lastName}
                  </Text>
                  {'role' in item && <Text style={s.muted}>{uz.roles[(item as { role: 'ADMIN' }).role]}</Text>}
                </View>
              </Card>
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}
