# Baza zaxirasi va tiklash

Bazada o'quvchilar (ko'pi voyaga yetmagan), to'lovlar va yuz rasmlari bog'lanishi bor — zaxira fayli **maxfiy**.
Uni repo'ga, chatga, ochiq diskka qo'ymang. `backups/` papkasi `.gitignore`da.

## 1. Neon ichki tiklashi (birinchi yo'l)

Neon har o'zgarishni tarix sifatida saqlaydi (muddati tarifga bog'liq: Neon → Settings → Storage → history retention).
Xato o'chirish yoki buzilishda:

1. Neon → **Branches → Create branch** → "Past data" → xatodan oldingi vaqtni tanlang.
2. Yangi branch'ning `DATABASE_URL`i bilan ma'lumotni tekshiring.
3. To'g'ri bo'lsa: Render'da `DATABASE_URL`ni yangi branch'ga almashtiring (yoki Neon'da "Restore" bilan asosiy branch'ni qaytaring).

## 2. Qo'lda zaxira (haftasiga kamida 1 marta va har katta o'zgarishdan oldin)

```bash
DATABASE_URL='<Neon manzili>' scripts/db-backup.sh
```

- Natija: `backups/edexup-YYYYMMDD-HHMM.dump` (pg_dump custom format, faqat egasi o'qiydi).
- `pg_dump` o'rnatilmagan bo'lsa Docker ishlatiladi; versiya serverga moslanadi (`PG_IMAGE=postgres:17` bilan o'zgartiriladi).
- Faylni shifrlangan joyda saqlang (masalan parolli arxiv yoki shifrlangan disk), kamida oxirgi 4 tasini.

## 3. Zaxiradan tiklash

Tiklash faqat **bo'sh** bazaga (skript jadvali bor bazaga yozmaydi — prod ustidan yozib yuborish imkoni yo'q):

1. Neon'da yangi bo'sh branch yoki loyiha yarating (yoki lokal: `create database edex_restore`).
2. ```bash
   DATABASE_URL='<bo‘sh baza manzili>' scripts/db-restore.sh backups/edexup-....dump
   ```
3. Tekshiring: foydalanuvchilar, to'lovlar soni, `_prisma_migrations` — zaxira olingan bazadagi bilan bir xil.
4. Render'da `DATABASE_URL`ni yangi bazaga almashtiring va API'ni qayta ishga tushiring.

Fayllar (R2) va videolar (Bunny) bazadan alohida — ular o'chirilmaydi, kalitlar (`StoredFile.key`) o'zgarmaydi.

## 4. Mashq (oyiga 1 marta)

Oxirgi zaxirani lokal bo'sh bazaga tiklab, sonlarni solishtiring. Tiklab ko'rilmagan zaxira — zaxira emas.

## Xato xabarlari

`ALERT_WEBHOOK_URL` (Render env) — Slack yoki Discord webhook. Server 500 xatosi va fon ishlari (eslatmalar, imtihon,
Face ID pull) xatosi shu yerga keladi; bir xil xato 10 daqiqada bir marta. Xabarda faqat joy va xato matni bo'ladi.
