import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatDateTimeTashkent, uz, type ChatListItem, type ChatMessageRow } from '@edex/shared';
import { api } from '../../api';
import { c } from '../../theme';
import { ErrorBox, Loading, s } from '../../ui';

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
      <Stack.Screen options={{ title: chat?.title ?? uz.chat.title }} />
      {msgs.isLoading && <Loading />}
      <FlatList
        ref={listRef}
        data={msgs.data ?? []}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 16, gap: 8 }}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
        ListEmptyComponent={msgs.data ? <Text style={[s.muted, { textAlign: 'center' }]}>{uz.chat.empty}</Text> : undefined}
        renderItem={({ item }) => (
          <View style={{ alignItems: item.mine ? 'flex-end' : 'flex-start' }}>
            <View style={{ maxWidth: '82%', borderRadius: 18, padding: 10, backgroundColor: item.mine ? c.brand600 : c.white, borderWidth: item.mine ? 0 : 1, borderColor: c.sand200 }}>
              {!item.mine && chat?.kind === 'GROUP' && item.sender && (
                <Text style={{ color: c.brand700, fontFamily: 'Onest_700Bold', fontSize: 12 }}>
                  {item.sender.firstName} {item.sender.lastName}
                </Text>
              )}
              <Text style={{ color: item.mine ? c.white : c.ink, fontSize: 15 }}>{item.text}</Text>
              <Text style={{ color: item.mine ? '#ffffffb3' : c.inkMuted, fontSize: 10, textAlign: 'right', marginTop: 2 }}>
                {formatDateTimeTashkent(item.createdAt)}
              </Text>
            </View>
          </View>
        )}
      />
      <ErrorBox error={send.error} />
      <View style={{ flexDirection: 'row', gap: 8, padding: 12, borderTopWidth: 1, borderColor: c.sand200, backgroundColor: c.white }}>
        <TextInput style={[s.input, { flex: 1 }]} placeholder={uz.chat.placeholder} value={text} onChangeText={setText} multiline />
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
