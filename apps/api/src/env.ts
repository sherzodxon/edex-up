import { fileURLToPath } from 'node:url';

try {
  // Lokal: repo ildizidagi .env. Prod (Render): env o'zgaruvchilari platformada.
  process.loadEnvFile(fileURLToPath(new URL('../../../.env', import.meta.url)));
} catch {
  /* fayl yo'q — normal holat */
}

function required(key: string): string {
  const v = process.env[key];
  if (!v) throw new Error(`${key} env o'zgaruvchisi o'rnatilmagan`);
  return v;
}

required('DATABASE_URL');

export const env = {
  PORT: Number(process.env.PORT ?? 4000),
  JWT_ACCESS_SECRET: required('JWT_ACCESS_SECRET'),
  JWT_REFRESH_SECRET: required('JWT_REFRESH_SECRET'),
  WEB_URL: process.env.WEB_URL ?? 'http://localhost:3000',
  isProd: process.env.NODE_ENV === 'production',
};
