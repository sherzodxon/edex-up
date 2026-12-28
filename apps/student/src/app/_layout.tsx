import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { uz } from '@edex/shared';
import { AuthProvider, useAuth } from '../auth';
import { FeedbackHost } from '../feedback';
import { FONTS } from '../fonts';
import { createQueryClient, OfflineBar, useOnline } from '../network';
import { c } from '../theme';
import { Btn, Empty, ErrorBox, Loading, Logo, s } from '../ui';

function Login() {
  const { login } = useAuth();
  const [form, setForm] = useState({ login: '', password: '' });
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await login(form.login, form.password);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'center', padding: 20 }}>
      <View style={[s.card, { borderRadius: 32, padding: 24, gap: 8 }]}>
        <View style={{ alignSelf: 'center', marginBottom: 4 }}>
          <Logo size={72} />
        </View>
        <Text style={[s.h2, { textAlign: 'center' }]}>{uz.studentApp.appName}</Text>
        <Text style={[s.muted, { textAlign: 'center' }]}>{uz.studentApp.loginTitle}</Text>
        <Text style={s.label}>{uz.studentApp.phone}</Text>
        <TextInput style={s.input} value={form.login} onChangeText={(v) => setForm({ ...form, login: v })} keyboardType="phone-pad" autoComplete="tel" placeholder="+998 90 123 45 67" placeholderTextColor={c.inkMuted} autoCapitalize="none" autoCorrect={false} />
        <Text style={s.label}>{uz.auth.password}</Text>
        <TextInput style={s.input} value={form.password} onChangeText={(v) => setForm({ ...form, password: v })} secureTextEntry onSubmitEditing={submit} />
        <ErrorBox error={error} />
        <Btn label={busy ? uz.common.loading : uz.auth.submit} onPress={submit} disabled={busy || !form.login || !form.password} />
      </View>
    </KeyboardAvoidingView>
  );
}

function Gate() {
  const { user, booting, offline, retry } = useAuth();
  const online = useOnline();
  // internetsiz ochilgan ilova aloqa qaytishi bilan o'zi davom etadi
  useEffect(() => (offline ? onlineManager.subscribe((on) => on && retry()) : undefined), [offline, retry]);
  if (booting) return <Loading full />;
  if (offline)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.sand50, justifyContent: 'center', padding: 20 }}>
        <Empty icon="cloud-offline-outline" text={online ? uz.errors.network : uz.common.offline} />
        <Btn label={uz.common.retry} icon="refresh" onPress={retry} />
      </SafeAreaView>
    );
  if (!user)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.sand50 }}>
        <Login />
      </SafeAreaView>
    );
  return (
    <Stack
      screenOptions={{
        headerShadowVisible: false,
        headerStyle: { backgroundColor: c.sand50 },
        headerTintColor: c.brand700,
        headerTitleStyle: { color: c.ink, fontFamily: 'Onest_700Bold' },
        headerBackTitle: uz.common.back,
        contentStyle: { backgroundColor: c.sand50 },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [qc] = useState(createQueryClient);
  // shrift yuklanmasa (xato) ham ilova tizim shrifti bilan ochiladi
  const [fontsReady, fontError] = useFonts(FONTS);
  if (!fontsReady && !fontError) return <Loading full />;
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={qc}>
        <AuthProvider>
          <StatusBar style="dark" />
          <View style={{ flex: 1 }}>
            <Gate />
          </View>
          <OfflineBar />
          <FeedbackHost />
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
