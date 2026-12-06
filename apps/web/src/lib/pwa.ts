import type { Metadata, MetadataRoute } from 'next';
import { uz } from '@edex/shared';

/** Har panel alohida o'rnatiladigan ilova: iOS'da «Bosh ekranga qo'shish», Android'da «O'rnatish». */
// app — umumiy (bosh sahifa va /login): kirgan foydalanuvchini o'z paneliga yo'naltiradi
export const PWA_ROLES = ['app', 'admin', 'teacher', 'student'] as const;
export type PwaRole = (typeof PWA_ROLES)[number];

// admin — asosiy logo; ustoz — Mentor, o'quvchi — EdEx Up ikonkasi (Expo ilovalari bilan bir xil)
const ICON: Record<PwaRole, string> = { app: 'icon', admin: 'icon', teacher: 'mentor', student: 'student' };
const BG: Record<PwaRole, string> = { app: '#FBFAF7', admin: '#FBFAF7', teacher: '#53BC00', student: '#FBF7EE' };

export function roleManifest(role: PwaRole): MetadataRoute.Manifest {
  const i = ICON[role];
  const path = role === 'app' ? '/' : `/${role}`;
  const name = role === 'app' ? uz.appName : uz.pwa[role];
  return {
    id: path,
    name,
    short_name: name,
    description: uz.appDescription,
    start_url: path,
    // kirish sahifasi (/login) ham ilova ichida qolsin
    scope: '/',
    display: 'standalone',
    background_color: BG[role],
    theme_color: '#53BC00',
    lang: 'uz',
    icons: [
      { src: `/icons/${i}-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: `/icons/${i}-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: `/icons/${i === 'icon' ? 'icon-512' : `${i}-maskable-512`}.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}

export function roleMetadata(role: Exclude<PwaRole, 'app'>): Metadata {
  return {
    manifest: `/manifests/${role}`,
    appleWebApp: { capable: true, title: uz.pwa[role], statusBarStyle: 'default' },
    ...(role !== 'admin' && { icons: { icon: `/icons/${ICON[role]}-48.png`, apple: `/icons/${ICON[role]}-180.png` } }),
  };
}
