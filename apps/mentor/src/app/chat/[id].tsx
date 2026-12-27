import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { FlatList, Image, KeyboardAvoidingView, Linking, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { bidi, formatDateTimeTashkent, splitLinks, uz, type ChatListItem, type ChatMessageRow } from '@edex/shared';
import { api, mediaUrl } from '../../api';
import { c } from '../../theme';
import { Empty, ErrorBox, Skeleton, s } from '../../ui';

/** Birinchi kelgan havola saqlanadi: har so'rovda token yangi, rasm qayta yuklanmasin */
function MessageImage({ path }: { path: string }) {
  const [uri] = useState(mediaUrl(path)!);
  return (
    <Pressable onPress={() => void Linking.openURL(uri)} accessibilityLabel={uz.chat.photo} style={{ marginBottom: 6 }}>
      <Image source={{ uri }} resizeMode="contain" style={{ width: 250, maxWidth: '100%', height: 190, borderRadius: 12, backgroundColor: c.sand100 }} />
    </Pressable>
  );
}

export default function ChatThread() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const listRef = useRef<FlatList<ChatMessageRow>>(null);
  const chat = (qc.getQueryData<ChatListItem[]>(['chats']) ?? []).find((x) => x.id === id);
  const msgs = useQuery({
    queryKey: ['chat', id],
    queryFn: () => api.get<ChatMessageRow[]>(`/chats/${id}/messages`),
    refetchInterval: 4000,
  });
  const send = useMutation({
    mutationFn: (body: string) => api.post(`/chats/${id}/messages`, { text: body }),
    onSuccess: () => {
      setText('');
      qc.invalidateQueries({ queryKey: ['chat', id] });
      qc.invalidateQueries({ queryKey: ['chats'] });
    },
  });

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <Stack.Screen
        options={{
          title: chat?.title ?? uz.chat.title,
          // ustoz o'quvchiga qo'ng'iroq qilib ogohlantirishi uchun
          headerRight: chat?.phone
            ? () => (
                <Pressable onPress={() => void Linking.openURL(`tel:${chat.phone}`)} hitSlop={10} accessibilityLabel={uz.chat.call} style={{ padding: 6 }}>
                  <Ionicons name="call" size={22} color={c.brand600} />
                </Pressable>
              )
            : undefined,
        }}
      />
      {msgs.isLoading && <Skeleton kind="chat" />}
      <FlatList
        ref={listRef}
        data={msgs.data ?? []}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 16, gap: 8 }}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
        ListEmptyComponent={msgs.data ? <Empty icon="chatbubbles-outline" text={uz.chat.empty} /> : undefined}
        renderItem={({ item }) => (
          <View style={{ alignItems: item.mine ? 'flex-end' : 'flex-start' }}>
            <View style={{ maxWidth: '82%', borderRadius: 18, padding: 10, backgroundColor: item.mine ? c.brand600 : c.white, borderWidth: item.mine ? 0 : item.announcementId ? 2 : 1, borderColor: item.announcementId ? c.brand500 : c.sand200 }}>
              {!!item.announcementId && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4 }}>
                  <Ionicons name="megaphone" size={14} color={c.brand700} />
                  <Text style={{ color: c.brand700, fontFamily: 'Faustina_700Bold', fontSize: 13 }}>{uz.chat.announcement}</Text>
                </View>
              )}
              {!item.mine && chat?.kind !== 'DIRECT' && item.sender && (
                <Text style={{ color: c.brand700, fontFamily: 'Faustina_700Bold', fontSize: 12 }}>
                  {item.sender.firstName} {item.sender.lastName}
                </Text>
              )}
              {item.imagePath && <MessageImage path={item.imagePath} />}
              {!!item.text && (
                <Text style={{ color: item.mine ? c.white : c.ink, fontSize: 15, fontFamily: 'Faustina_400Regular' }}>
                  {splitLinks(bidi(item.text)).map((p, i) =>
                    p.href ? (
                      <Text key={i} onPress={() => void Linking.openURL(p.href!)} style={{ textDecorationLine: 'underline', fontFamily: 'Faustina_400Regular' }}>
                        {p.text}
                      </Text>
                    ) : (
                      p.text
                    ),
                  )}
                </Text>
              )}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginTop: 2 }}>
                <Text style={{ color: item.mine ? '#ffffffb3' : c.inkMuted, fontSize: 10, fontFamily: 'Faustina_400Regular' }}>{formatDateTimeTashkent(item.createdAt)}</Text>
                {item.mine && item.receipt && (
                  // Telegram kabi: bitta belgi — yuborildi, ikkita — o'qildi; guruhda nechta a'zo o'qigani
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }} accessibilityLabel={item.receipt.readCount ? uz.chat.read : uz.chat.sent}>
                    <Ionicons name={item.receipt.readCount ? 'checkmark-done' : 'checkmark'} size={14} color={item.receipt.readCount ? c.white : '#ffffffb3'} />
                    {chat?.kind !== 'DIRECT' && item.receipt.total > 0 && (
                      <Text style={{ color: '#ffffffcc', fontSize: 10, fontFamily: 'JetBrainsMono_500Medium' }}>{`${item.receipt.readCount}/${item.receipt.total}`}</Text>
                    )}
                  </View>
                )}
              </View>
            </View>
          </View>
        )}
      />
      <ErrorBox error={send.error} />
      <View style={{ flexDirection: 'row', gap: 8, padding: 12, borderTopWidth: 1, borderColor: c.sand200, backgroundColor: c.white }}>
        <TextInput style={[s.input, { flex: 1, paddingVertical: 12 }]} placeholder={uz.chat.placeholder} value={text} onChangeText={setText} multiline />
        <Pressable
          onPress={() => text.trim() && send.mutate(text.trim())}
          disabled={send.isPending || !text.trim()}
          style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: c.brand600, alignItems: 'center', justifyContent: 'center', opacity: text.trim() ? 1 : 0.5 }}
          accessibilityLabel={uz.chat.send}
        >
          <Ionicons name="send" size={20} color={c.white} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
