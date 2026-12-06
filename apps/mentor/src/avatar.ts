import * as ImagePicker from 'expo-image-picker';

import { uploadImage } from './api';
import { toast } from './feedback';

/** Galereyadan kvadrat rasm tanlab, profil rasmi sifatida yuklaydi. */
export async function pickAvatar(onDone: () => void) {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
  if (r.canceled) return;
  try {
    await uploadImage('/me/avatar', r.assets[0].uri, r.assets[0].mimeType ?? 'image/jpeg');
    onDone();
  } catch (e) {
    toast.error(e);
  }
}
