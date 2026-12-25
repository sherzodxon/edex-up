import { Stack, router } from 'expo-router';
import { useState } from 'react';
import { Text, TextInput } from 'react-native';
import { uz } from '@edex/shared';
import { api } from '../api';
import { Btn, Card, ErrorBox, Screen, s } from '../ui';
import { toast } from '../feedback';

const t = uz.profile;

export default function Password() {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '' });
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await api.post('/me/password', form);
      toast.success(t.passwordChanged);
      router.back();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen>
      <Stack.Screen options={{ title: t.password }} />
      <Card>
        <Text style={s.label}>{t.currentPassword}</Text>
        <TextInput style={s.input} secureTextEntry value={form.currentPassword} onChangeText={(v) => setForm({ ...form, currentPassword: v })} />
        <Text style={s.label}>{t.newPassword}</Text>
        <TextInput style={s.input} secureTextEntry value={form.newPassword} onChangeText={(v) => setForm({ ...form, newPassword: v })} />
        <Text style={s.muted}>{t.passwordSeen}</Text>
      </Card>
      <ErrorBox error={error} />
      <Btn label={busy ? uz.common.loading : uz.common.save} onPress={save} disabled={busy || form.newPassword.length < 6 || !form.currentPassword} />
    </Screen>
  );
}
