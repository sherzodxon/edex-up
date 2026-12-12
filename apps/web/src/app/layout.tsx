import type { Metadata, Viewport } from 'next';
import { Barlow, Delius, Fredoka, Marcellus, Onest } from 'next/font/google';
import { uz } from '@edex/shared';
import { Providers } from './providers';
import './globals.css';

// next/font shriftlarni build vaqtida o'zi joylaydi: Google'ga runtime so'rov yo'q.
const onest = Onest({ variable: '--font-onest', subsets: ['latin', 'latin-ext', 'cyrillic'] });
const barlow = Barlow({ variable: '--font-barlow', weight: ['400', '500', '600', '700'], subsets: ['latin', 'latin-ext'] });
// Sarlavhalar — Marcellus; o'quvchi test matni (tillar) — Delius; raqamlar/jadval — Barlow; asosiy matn — Onest.
const marcellus = Marcellus({ variable: '--font-marcellus', weight: '400', subsets: ['latin', 'latin-ext'] });
const delius = Delius({ variable: '--font-delius', weight: '400', subsets: ['latin'] });
// Admin panel — Fredoka (matn, sarlavha, menyu); raqamlar — Barlow qoladi.
const fredoka = Fredoka({ variable: '--font-fredoka', subsets: ['latin', 'latin-ext'] });

export const metadata: Metadata = {
  title: uz.appName,
  description: uz.appDescription,
  appleWebApp: { capable: true, title: uz.appName, statusBarStyle: 'default' },
  manifest: '/manifests/app',
};

export const viewport: Viewport = { themeColor: '#53BC00', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uz" className={`${onest.variable} ${barlow.variable} ${marcellus.variable} ${delius.variable} ${fredoka.variable} antialiased`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
