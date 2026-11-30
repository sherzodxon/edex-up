import type { MetadataRoute } from 'next';
import { uz } from '@edex/shared';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: uz.appName,
    short_name: uz.appName,
    description: uz.appDescription,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#FBFAF7',
    theme_color: '#53BC00',
    lang: 'uz',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
