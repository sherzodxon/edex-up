import path from 'node:path';
import type { NextConfig } from 'next';

try {
  process.loadEnvFile(path.resolve(process.cwd(), '../../.env'));
} catch {
  /* Vercel'da env platformada */
}

const config: NextConfig = {
  transpilePackages: ['@edex/shared'],
  // Fayl yuklash proxy'dan o'tmaydi (Next proxy so'rov tanasini 10 MB da kesadi) — to'g'ridan-to'g'ri API'ga.
  env: { NEXT_PUBLIC_API_URL: process.env.API_URL ?? 'http://localhost:4000' },
  // API bir xil origin orqali: refresh cookie first-party bo'ladi.
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${process.env.API_URL ?? 'http://localhost:4000'}/:path*` }];
  },
};

export default config;
