import type { Metadata, Viewport } from 'next';
import { JetBrains_Mono, Onest } from 'next/font/google';
import { uz } from '@edex/shared';
import { Providers } from './providers';
import './globals.css';

// next/font shriftlarni build vaqtida o'zi joylaydi: Google'ga runtime so'rov yo'q.
const onest = Onest({ variable: '--font-onest', subsets: ['latin', 'latin-ext', 'cyrillic'] });
const jetbrains = JetBrains_Mono({ variable: '--font-jetbrains', subsets: ['latin'] });

export const metadata: Metadata = {
  title: uz.appName,
  description: uz.appDescription,
  appleWebApp: { capable: true, title: uz.appName, statusBarStyle: 'default' },
};

export const viewport: Viewport = { themeColor: '#53BC00', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uz" className={`${onest.variable} ${jetbrains.variable} antialiased`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
