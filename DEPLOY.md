# EdEx Up — sinov serveriga chiqarish (Neon + Render + Vercel)

Bu yo'riqnoma loyihani **vaqtincha sinash** uchun bepul xizmatlarga qo'yishni tushuntiradi.
Haqiqiy serverga o'tishda baza, API va web manzillari almashadi, qadamlar deyarli bir xil.

| Qism | Xizmat | Narx |
|---|---|---|
| Baza (PostgreSQL) | Neon | bepul |
| API | Render (web service) | bepul |
| Web panel | Vercel | bepul |
| Fayllar va videolar | Cloudflare R2 | 10 GB gacha bepul |

> Turso ishlatilmaydi: u SQLite, loyiha esa PostgreSQL'ga yozilgan (advisory lock, `FOR UPDATE`, migratsiyalar).

Qadamlarni shu tartibda bajaring — har biri oldingisidagi qiymatni ishlatadi.

---

## 1. Baza — Neon

1. neon.tech'da ro'yxatdan o'ting va loyiha yarating. Region: **Frankfurt (eu-central-1)** — Render bilan bir joyda.
2. **Connection string**'ni nusxa oling. "Pooled connection" belgisini **o'chiring** — Prisma migratsiyalari uchun to'g'ridan-to'g'ri ulanish kerak.
   Ko'rinishi: `postgresql://user:parol@ep-xxx.eu-central-1.aws.neon.tech/neondb?sslmode=require`
3. Bu — `DATABASE_URL`.

## 2. Fayllar — Cloudflare R2

1. Cloudflare dashboard → **R2** → bucket yarating (masalan `edex-up`). Ochiq (public) qilmang.
2. **R2 → Manage API tokens → Create API token**: ruxsat "Object Read & Write", faqat shu bucket.
3. Saqlab oling:
   - `R2_ACCOUNT_ID` — Cloudflare akkaunt ID (R2 sahifasining o'ng tomonida);
   - `R2_BUCKET` — bucket nomi;
   - `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` — token yaratilganda **bir marta** ko'rsatiladi.

CORS sozlash shart emas. Videolar ham R2'ga tushadi (`VIDEO_DRIVER=local`). Bunny Stream'ni keyin, haqiqiy serverda yoqasiz.

## 3. API — Render

1. render.com → **New → Blueprint** → GitHub'dagi `edex-up` reposini tanlang. Render `render.yaml`ni o'qiydi.
2. So'ralgan qiymatlarni kiriting:

| Kalit | Qiymat |
|---|---|
| `DATABASE_URL` | 1-qadamdagi Neon manzili |
| `WEB_URL` | hozircha `https://example.com`, 4-qadamdan keyin Vercel manziliga almashtiring |
| `FACE_SECRET_KEY` | terminalda `openssl rand -base64 32` natijasi. Admin «Parollar» sahifasi ham shu kalit bilan ishlaydi; almashtirilsa saqlangan parollar ochilmaydi |
| `R2_*` | 2-qadamdagi qiymatlar |
| `OPENAI_API_KEY` | ixtiyoriy — bo'sh qolsa AI tekshiruv o'chiq, ustoz qo'lda baholaydi |

`JWT_ACCESS_SECRET` va `JWT_REFRESH_SECRET`ni Render o'zi yaratadi.

3. Deploy tugagach API manzili chiqadi, masalan `https://edex-up-api.onrender.com`.
   Tekshirish: `https://edex-up-api.onrender.com/health` → `{"ok":true}`.

Har deploy'da migratsiyalar avtomatik ishga tushadi (`prisma migrate deploy`, build bosqichida). Neon pooler manzili (`-pooler`) berilsa, migratsiya uni o'zi to'g'ridan-to'g'ri manzilga almashtiradi (`packages/db/migrate-deploy.sh`).

## 4. Web — Vercel

1. vercel.com → **Add New → Project** → `edex-up` reposi.
2. Sozlamalar:
   - **Root Directory**: `apps/web`
   - Framework: Next.js (o'zi aniqlaydi)
3. Environment Variables:

| Kalit | Qiymat |
|---|---|
| `API_URL` | 3-qadamdagi Render manzili (oxirida `/` siz) |
| `ENABLE_EXPERIMENTAL_COREPACK` | `1` — loyiha `pnpm@12` ishlatadi (`packageManager`) |

`NEXT_PUBLIC_API_URL` alohida kerak emas — `API_URL`dan olinadi.

4. Deploy tugagach web manzili chiqadi, masalan `https://edex-up.vercel.app`.
5. **Render'ga qayting** → `WEB_URL`ni shu manzilga almashtiring → Save (API qayta ishga tushadi).
   Busiz brauzer API'ga to'g'ridan-to'g'ri so'rovlarni (fayl yuklash) CORS sababli rad etadi.

## 5. Birinchi ma'lumotlar (seed)

Bo'sh bazaga sinov ma'lumotlari (admin, ustozlar, o'quvchilar) **bir marta** yuklanadi. O'z kompyuteringizda:

```bash
SEED_REMOTE=1 DATABASE_URL='<Neon manzili>' pnpm --filter @edex/db exec tsx prisma/seed.ts
```

> **Diqqat:** seed bazadagi **hamma ma'lumotni o'chirib**, sinov ma'lumotlarini yozadi.
> Shuning uchun uzoqdagi bazada `SEED_REMOTE=1`siz ishlamaydi. Haqiqiy o'quvchilar kiritilgandan keyin uni qayta ishga tushirmang.

Kirish: `admin` / `admin123`. **Darhol parolni almashtiring** (Profil → Parol) — sinov serveri ham internetda ochiq.

## 6. Tekshirish ro'yxati

- [ ] Web ochiladi, admin bilan kirish ishlaydi, sahifani yangilaganda chiqib ketmaydi (refresh cookie).
- [ ] O'quvchi va ustoz yaratish, guruh, jadval.
- [ ] Video dars yuklash va tomosha qilish (R2) — 302 orqali R2 manziliga o'tadi.
- [ ] Vazifa zip'ini yuklash va ustozning yuklab olishi.
- [ ] To'lov, coin, do'kon.
- [ ] Oylik imtihon: test yechish (va kalit bo'lsa — AI tekshiruv).
- [ ] Mentor / EdEx Up ilovalari: `EXPO_PUBLIC_API_URL`ni Render manziliga qo'yib (`apps/*/eas.json` yoki `.env`) ishga tushirish.

## Ota-onalar Telegram boti (ixtiyoriy)

1. Telegram'da **@BotFather** → `/newbot` → nom (masalan "EdEx Academy ota-onalar") va username (masalan `edex_ota_ona_bot`). Token beriladi — hech kimga ko'rsatmang.
2. Render → API → Environment:
   - `TELEGRAM_BOT_TOKEN` — BotFather bergan token;
   - `TELEGRAM_BOT_USERNAME` — bot username (`@`siz);
   - `TELEGRAM_WEBHOOK_SECRET` — tasodifiy, kamida 16 belgi (masalan `openssl rand -hex 24`);
   - `API_PUBLIC_URL` — API manzili, masalan `https://edex-api.onrender.com`.
3. Lokal kompyuterda (shu to'rtta qiymat `.env`da bo'lsin) bir marta:
   ```bash
   pnpm --filter @edex/api tg:setup
   pnpm --filter @edex/api tg:setup --check
   ```
   `--check` da `url` API manzili bilan tugashi va `lastError` bo'sh bo'lishi kerak.
4. Sinov: botga `/start` → «Telefon raqamni yuborish». Raqam o'quvchi kartasidagi «Ota-ona telefoni»ga mos bo'lsa — bog'lanadi.
   Mos kelmasa: admin → O'quvchilar → «Telegram» → «Bir martalik kod berish», ota-ona kodni botga yozadi.

5. Bot avval sozlangan bo'lsa, 2-bosqich (xabarlar, `/sozlama`) deploy qilingach `tg:setup` ni **yana bir marta** ishga tushiring —
   aks holda `/sozlama` tugmalari ishlamaydi (webhook `callback_query` ni olmaydi).

## Bepul tarif cheklovlari

- **Render free** 15 daqiqa so'rov bo'lmasa uxlaydi. Birinchi so'rov ~50 soniya kutadi.
  Uxlab yotganda dars eslatmasi, ota-onalarga xabarlar, imtihon fon ishlari va Face ID pull ishlamaydi.
- **Render free** diski vaqtinchalik — shu sababli fayllar R2'da (`STORAGE_DRIVER=r2`).
- **Neon free** — 0.5 GB joy, ishlatilmasa baza uxlaydi (birinchi so'rov 1–2 soniya sekin).

## Haqiqiy serverga o'tishda

- Render pullik tarif (uxlamaydi) yoki o'z serveringiz; baza — Neon pullik yoki Render Postgres, kunlik backup bilan.
- `VIDEO_DRIVER=bunny` va `BUNNY_*` kalitlari (`.env.example`).
- `FACE_ADAPTER=hikvision` — terminal ulangandan keyin.
- Seed **ishlatilmaydi**. Yangi bazada birinchi admin uchun alohida skript kerak bo'ladi.
- O'z domeningiz (masalan `app.edexacademy.uz`): Vercel'da domen, Render'da `api.` subdomen, `WEB_URL` va `API_URL`ni yangilash.
