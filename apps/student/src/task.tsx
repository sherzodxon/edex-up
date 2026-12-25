/**
 * Vazifa topshirish (zipdan tashqari): GitHub, havola, matn, flag, rasmlar; AI tekshiruvi va izohi (ballarsiz).
 * Zip — guruh ekranidagi tugma. Kod ilovada ham faqat serverda o'qib tekshiriladi.
 */
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Image, Pressable, Text, TextInput, View } from 'react-native';
import { formatDateTimeTashkent, MAX_SUBMISSION_IMAGES, uz, type AiQuota, type Assignment, type MySubmission } from '@edex/shared';
import { api, mediaUrl, uploadImage } from './api';
import { toast } from './feedback';
import { AiLoader, Rise, useTyped } from './ai-motion';
import { c } from './theme';
import { Badge, Btn, IconBtn, s } from './ui';

const t = uz.task;

function SendRow({ label, placeholder, initial, multiline, disabled, onSend }: { label: string; placeholder: string; initial: string; multiline?: boolean; disabled: boolean; onSend: (v: string) => Promise<unknown> }) {
  const [v, setV] = useState(initial);
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    try {
      await onSend(v.trim());
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={{ gap: 6 }}>
      <Text style={[s.muted, { fontSize: 12 }]}>{label}</Text>
      {/* maydon va yonida faqat ikonkali «Yuborish» */}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
        <TextInput
          style={[s.input, { flex: 1 }, multiline && { minHeight: 110, paddingTop: 12, textAlignVertical: 'top' }]}
          value={v}
          onChangeText={setV}
          placeholder={placeholder}
          placeholderTextColor={c.inkMuted}
          multiline={multiline}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!disabled}
        />
        <IconBtn icon="send" label={t.send} busy={busy} disabled={disabled || !v.trim()} onPress={send} />
      </View>
    </View>
  );
}

/** Haftalik AI qoldig'i; limit tugasa ish baribir qabul qilinadi (ustoz tekshiradi) */
function QuotaNote({ watch }: { watch?: string }) {
  const { data } = useQuery({ queryKey: ['/me/ai-quota', watch], queryFn: () => api.get<AiQuota>('/me/ai-quota') });
  if (!data || data.limit === null) return null;
  const left = Math.max(0, data.limit - data.used);
  return <Text style={[s.muted, { fontSize: 12 }]}>{left ? uz.aiLimit.left(left, data.limit) : `${uz.aiLimit.none(formatDateTimeTashkent(data.resetsAt))}. ${uz.aiLimit.teacherChecks}`}</Text>;
}

/** AI izohi: xulosa, aniq xatolar (fayl:qator + tuzatish), maslahatlar. O'quvchiga ball kelmaydi. */
export function AiNotes({ mine }: { mine: MySubmission }) {
  if (mine.aiStatus === 'PENDING' || mine.aiStatus === 'RUNNING') return <AiLoader label={t.aiPending} />;
  if (mine.aiStatus === 'FAILED') return <Text style={[s.muted, { fontSize: 12 }]}>{t.aiFailed}</Text>;
  return mine.aiResult ? <AiBody mine={mine} r={mine.aiResult} /> : null;
}

/** Xulosa chapdan o'ngga yoziladi, keyin xatolar va maslahatlar ketma-ket chiqadi */
function AiBody({ mine, r }: { mine: MySubmission; r: NonNullable<MySubmission['aiResult']> }) {
  const { shown, done } = useTyped(`task:${mine.id}:${mine.submittedAt}`, r.summary);
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.name}>{t.aiFeedback}</Text>
      {!!r.summary && <Text style={s.muted}>{shown}{!done && <Text style={{ color: c.brand600, fontFamily: 'Onest_400Regular' }}>|</Text>}</Text>}
      {done && !!r.issues?.length && <Text style={[s.muted, { fontFamily: 'Onest_700Bold' }]}>{t.issues}</Text>}
      {done && r.issues?.map((i, k) => (
        <Rise key={k} step={k}><View style={{ borderLeftWidth: 3, borderLeftColor: i.severity === 'error' ? c.alert600 : c.amber600, paddingLeft: 8, gap: 2 }}>
          <Text style={{ fontFamily: 'JetBrainsMono_500Medium', fontSize: 12, color: c.inkMuted }}>{`${i.file}${i.line ? `:${i.line}` : ''}`}</Text>
          <Text style={{ color: c.ink, fontFamily: 'Onest_400Regular' }}>{i.message}</Text>
          {!!i.fix && <Text style={[s.muted, { fontSize: 13 }]}>{`${t.fix}: ${i.fix}`}</Text>}
        </View></Rise>
      ))}
      {done && r.suggestions.map((x, k) => (
        <Rise key={k} step={(r.issues?.length ?? 0) + k}><Text style={[s.muted, { fontSize: 13 }]}>{`• ${x}`}</Text></Rise>
      ))}
    </View>
  );
}

export function SubmitParts({ groupId, a, mine, onChange }: { groupId: string; a: Assignment; mine: MySubmission | undefined; onChange: () => void }) {
  const url = `/groups/${groupId}/assignments/${a.id}/submission`;
  const left = a.maxAttempts - (mine?.attempts ?? 0);
  const noMore = !!mine && left <= 0;
  const put = (body: object) => api.put(url, body).then(onChange);
  const [busy, setBusy] = useState(false);

  async function addImage() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (r.canceled) return;
    setBusy(true);
    try {
      await uploadImage(`${url}/images`, r.assets[0].uri, r.assets[0].mimeType ?? 'image/jpeg');
      onChange();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: 10 }}>
      <Text style={[s.muted, { fontSize: 12 }]}>{noMore ? t.noAttempts : t.attemptsLeft(mine ? left : a.maxAttempts)}</Text>
      {a.checkMode === 'AI' && !noMore && <QuotaNote watch={mine?.submittedAt} />}
      {a.formats.includes('GITHUB') && <SendRow label={t.format.GITHUB} placeholder={t.githubPlaceholder} initial={mine?.githubUrl ?? ''} disabled={noMore} onSend={(v) => put({ githubUrl: v })} />}
      {a.formats.includes('LINK') && <SendRow label={t.format.LINK} placeholder={t.linkPlaceholder} initial={mine?.url ?? ''} disabled={noMore} onSend={(v) => put({ url: v })} />}
      {a.formats.includes('TEXT') && <SendRow label={t.format.TEXT} placeholder={t.textPlaceholder} initial={mine?.text ?? ''} multiline disabled={noMore} onSend={(v) => put({ text: v })} />}
      {a.formats.includes('FLAG') && <SendRow label={t.format.FLAG} placeholder={t.flagPlaceholder} initial="" disabled={noMore} onSend={(v) => put({ flag: v })} />}
      {a.formats.includes('IMAGE') && (
        <View style={{ gap: 6 }}>
          {!!mine?.images.length && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {mine.images.map((i) => (
                <View key={i.id}>
                  <Image source={{ uri: mediaUrl(i.path)! }} style={{ width: 88, height: 88, borderRadius: 12, backgroundColor: c.sand100 }} />
                  <Pressable
                    accessibilityLabel={uz.common.delete}
                    onPress={() => void api.delete(`${url}/images/${i.id}`).then(onChange).catch(toast.error)}
                    style={{ position: 'absolute', top: 4, right: 4, backgroundColor: c.white, borderRadius: 12, padding: 2 }}
                  >
                    <Ionicons name="close" size={16} color={c.alert600} />
                  </Pressable>
                </View>
              ))}
            </View>
          )}
          {(mine?.images.length ?? 0) < MAX_SUBMISSION_IMAGES && <Btn label={busy ? uz.common.loading : t.addImage} icon="image-outline" variant="secondary" disabled={busy} onPress={addImage} />}
        </View>
      )}
      {a.checkMode === 'AI' && mine && !noMore && mine.aiStatus !== 'PENDING' && mine.aiStatus !== 'RUNNING' && (
        <Btn label={mine.aiResult ? t.aiRecheck : t.aiCheck} icon="sparkles" variant="secondary" onPress={() => void api.post(`${url}/check`, {}).then(onChange).catch(toast.error)} />
      )}
    </View>
  );
}

/** Topshiriq belgilari: flag natijasi */
export const FlagBadge = ({ mine }: { mine: MySubmission }) => (mine.flagOk === null ? null : <Badge text={mine.flagOk ? t.flagOk : t.flagWrong} tone={mine.flagOk ? 'brand' : 'alert'} />);
