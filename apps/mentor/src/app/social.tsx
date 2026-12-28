import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, TextInput } from 'react-native';
import { uz, type MyProfile } from '@edex/shared';
import { api } from '../api';
import { c } from '../theme';
import { Btn, Card, ErrorBox, Screen, s } from '../ui';

const t = uz.profile;

export default function Social() {
  const qc = useQueryClient();
  const me = useQuery({ queryKey: ['me'], queryFn: () => api.get<MyProfile>('/me') });
  const [form, setForm] = useState({ telegram: '', instagram: '' });
  const [error, setError] = useState<unknown>();
  useEffect(() => {
    if (me.data) setForm({ telegram: me.data.telegram ?? '', instagram: me.data.instagram ?? '' });
  }, [me.data]);
  const save = async () => {
    try {
      await api.patch('/me', { telegram: form.telegram || null, instagram: form.instagram || null });
      await qc.invalidateQueries({ queryKey: ['me'] });
      router.back();
    } catch (e) {
      setError(e);
    }
  };
  return (
    <Screen>
      <Stack.Screen options={{ title: t.social }} />
      <Card>
        <Text style={s.label}>{t.telegram}</Text>
        <TextInput style={s.input} placeholder="@username" placeholderTextColor={c.inkMuted} autoCapitalize="none" value={form.telegram} onChangeText={(v) => setForm({ ...form, telegram: v })} />
        <Text style={s.label}>{t.instagram}</Text>
        <TextInput style={s.input} placeholder="@username" placeholderTextColor={c.inkMuted} autoCapitalize="none" value={form.instagram} onChangeText={(v) => setForm({ ...form, instagram: v })} />
      </Card>
      <Text style={s.muted}>{t.socialHint}</Text>
      <ErrorBox error={error} />
      <Btn label={uz.common.save} onPress={save} />
    </Screen>
  );
}
