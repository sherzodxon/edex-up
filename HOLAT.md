# EdEx Up — loyiha holati

Sana: 2026-11-30

Bu hujjatda qaysi ishlar tugagani, qaysilari qisman qilingani va nima qolgani yozilgan.
Loyihaning doimiy qoidalari va texnik tafsilotlari [CLAUDE.md](CLAUDE.md) faylida.

## Umumiy holat

| Bosqich | Holat |
|---|---|
| 1. Asos: monorepo, auth, admin CRUD, dars jadvali | ✅ Tugadi |
| 2. LMS: video darslar, vazifalar, zip, til kurslari | ✅ Tugadi (fayllar hozircha lokal diskda) |
| 3. Moliya: to'lovlar, qarzdorlik, ustoz oyligi, xarajatlar, hisobotlar | ✅ Tugadi |
| 4. Davomat va coin: davomat, coin qoidalari, coin do'kon, EdEx Up Mentor | ✅ Tugadi |
| 5. Face ID (Hikvision) | 🟡 Qisman: terminalga bog'liq bo'lmagan qism tayyor |
| Ustoz ilovasi (Mentor) — to'liq versiya | ✅ Tugadi |
| Push bildirishnomalar | ✅ Kod tayyor, telefonda sinash uchun sozlash kerak |
| Yagona UI (toggle, ikonkalar, video pleyer) | ✅ Tugadi |
| 6. Imtihonlar va AI tekshiruv | ⬜ Boshlanmagan |
| 7. EdEx Up o'quvchi ilovasi (Play Market) | ⬜ Boshlanmagan |

Tekshiruv natijalari (oxirgi):
- `pnpm typecheck`, `pnpm lint`: xatosiz.
- `pnpm test`: 96 ta test o'tadi.
- Bazada 10 ta migratsiya bor.

> ⚠️ Muhim: loyiha hali **git'ga saqlanmagan** (git repo yo'q, birorta commit yo'q).

---

## 1-bosqich — Asos ✅

- Monorepo (pnpm + Turborepo). Ilovalar:
  - `apps/api` — backend;
  - `apps/web` — web panel;
  - `apps/mentor` — ustoz ilovasi.

  Paketlar:
  - `packages/db` — Prisma va baza;
  - `packages/shared` — Zod sxemalar, tiplar, matnlar;
  - `packages/config` — umumiy sozlamalar.
- **Kirish:**
  - O'quvchi telefon raqam bilan, ustoz va admin login bilan kiradi.
  - 5 marta xato parol kiritilsa, hisob 15 daqiqaga bloklanadi.
  - Kirish tokeni 15 daqiqa, uzoq muddatli token (refresh) 30 kun amal qiladi va har yangilanishda almashadi.
  - O'quvchi bir vaqtda ko'pi bilan 2 ta qurilmadan kira oladi.
- **Admin boshqaruvi:** o'quvchilar, ustozlar (foizi bilan), kurslar, guruhlar, xonalar.
  - Qidiruv, filtr va sahifalash bor.
  - Admin parolni tiklasa, yangi parol bir marta ko'rsatiladi.
- **Dars jadvali:** haftalik ko'rinish. Bir xona yoki bir ustoz bir vaqtda ikki joyda bo'la olmaydi — tizim buni tekshiradi.
- Barcha o'zgarishlar AuditLog'ga yoziladi.
- **Web panel:**
  - Admin, ustoz va o'quvchi panellari.
  - PWA — telefonga o'rnatsa bo'ladi.
  - Faqat o'zbek tilida, telefon ekraniga moslashgan.
  - Dizayn Kirish-test bilan bir xil: Onest shrifti, brend yashil rangi, EdEx logosi.

## 2-bosqich — LMS ✅

- **Video darslar:**
  - Faqat guruh a'zosi ko'radi.
  - Video havolasi qisqa muddatli, yuklab olish yo'q.
- **Vazifalar (zip):**
  - Standart chegara 10 MB, ustoz o'zgartira oladi.
  - O'quvchi baholanmaguncha qayta topshira oladi.
  - Muddatdan keyin topshirilsa "Kechikkan" belgisi chiqadi.
  - Ustoz faylni yuklab oladi va 0–100 baho qo'yadi.
- **Til kurslari:**
  - Unit → Mavzu → Lug'at → Test. Rejani har bir guruh uchun o'sha guruh ustozi tuzadi.
  - Test serverda baholanadi, to'g'ri javoblar o'quvchiga oldindan yuborilmaydi.
- **Fayllar:**
  - Hozircha diskda, `uploads/` papkasida saqlanadi.
  - R2/Bunny'ga o'tishda faqat saqlash moduli almashtiriladi.
  - Ishlatilmayotgan fayllar avtomatik o'chiriladi.

## 3-bosqich — Moliya ✅

- **Yozuvlar o'zgarmaydi:** to'lovlar, hisoblangan oyliklar, xarajatlar, ustoz oyliklari, bonus va jarimalar tahrirlanmaydi. Xato bo'lsa, sabab yozilib "bekor qilinadi".
- **Oyni hisoblash** guruh jadvalidagi darslar bo'yicha:
  - yangi o'quvchi qo'shilgan kundan keyingi darslar uchun to'laydi;
  - sababsiz qoldirilgan dars to'liq to'lanadi;
  - admin belgilagan sababli kunlik dars olinmaydi.
- **Qarzdorlar ro'yxati**, har bir o'quvchining moliya sahifasi.
- **Ustoz oyligi:** shu oyda tushgan to'lovlar × ustoz foizi. Foiz to'lov qabul qilingan paytdagisi olinadi. Bunga bonus qo'shiladi, jarima ayiriladi.
- **Hisobot sahifasi:** tushum, xarajat, foyda, umumiy qarz, oxirgi 6 oy grafigi.
- To'lov turi hozircha faqat naqd.

## 4-bosqich — Davomat va coin ✅

- **Davomat** qo'lda belgilanadi: Keldi / Kechikdi / Kelmadi, oylik jadval bilan.
- **Coin qoidalari:**
  - ustoz qo'lda beradigan qoidalar;
  - davomat uchun avtomatik coin;
  - ustoz o'zi bugun bergan coinni bekor qila oladi.
- **Coin do'kon:**
  - o'quvchi sotib oladi, admin "Berildi" yoki "Bekor qilish"ni bosadi;
  - bekor qilinsa coin qaytadi;
  - bir vaqtda bir nechta xarid bo'lsa ham balans manfiyga tushmaydi.

## 5-bosqich — Face ID 🟡

Tayyor qismlar:
- Terminallar ro'yxati. Har bir terminal uchun maxsus kalit beriladi va faqat bir marta ko'rsatiladi.
- Admin o'quvchining yuz rasmini yuklaydi. Har bir terminalga yuklanganlik holati ko'rinadi.
- Terminal qaydi kelganda:
  - shu kuni darsi bor guruhda "Keldi" qo'yiladi (darsdan 60 daqiqa oldindan dars tugaguncha);
  - "Kechikdi" hech qachon qo'yilmaydi;
  - ustoz qo'ygan belgi o'zgartirilmaydi.
- Qaydlar jurnali va terminalsiz "sinov qaydi".

Qolgan:
- Hikvision bilan haqiqiy ulanish. Terminal modeli va ulanish usuli aytilishini kutyapmiz.
- Hozir rasm terminalga haqiqatda yuborilmaydi — o'rnida sinov qismi turibdi.

## Ustoz ilovasi — EdEx Up Mentor ✅

Expo SDK 58, pastda 5 ta tab:
- **Bosh sahifa:**
  - salomlashish, bugungi darslar soni;
  - ustoz reytingi va ustozlar orasidagi o'rni;
  - oylik (yashirish tugmasi bilan);
  - guruhlar "Barchasi / Bugun" filtri bilan.
- **O'quvchilar:** barcha guruhlardagi o'quvchilar, qidiruv, balans va qarz.
- **Chat:** xodimlar, o'quvchilar va guruh chati.
- **Natijalar:** uy vazifasi foizlari — o'tgan, o'tmagan, o'rtacha.
- **Profil:** rasm, shaxsiy ma'lumot, Telegram/Instagram, ish haqi (oylik, bonus, jarima), parol, bildirishnoma sozlamalari.

Guruh ekranidagi bo'limlar:
- Davomat;
- Baho (1–5);
- Uy vazifasi (foiz);
- Reyting (baho yoki coin bo'yicha);
- Coin.

**Ustoz reytingi** avtomatik, 0–10 ball: davomat 50%, darsdagi baho 30%, uy vazifasi 20%.

Web panelga ham qo'shildi:
- chat (barcha rollar uchun);
- profil (ustoz va o'quvchi uchun);
- admin uchun bonus/jarima yozish.

## Push bildirishnomalar ✅ (sozlash kerak)

- 9 ta tur: chat, coin, baho, uy vazifasi, to'lov, buyurtma, oylik/bonus/jarima, jadval o'zgarishi, dars eslatmasi (30 daqiqa oldin).
- Bildirishnoma ilova ichidagi ro'yxatga yoziladi va telefonga Expo Push orqali yuboriladi.
- Foydalanuvchi qaysi turlarni olishni o'zi tanlaydi.
- Web'da menyuda "Bildirishnomalar" bo'limi va o'qilmaganlar soni.

## Yagona UI ✅

- Barcha ha/yo'q sozlamalari toggle bilan, ro'yxatdan tanlash qatorni bosish bilan.
- Matnli belgilar o'rniga ikonkalar.
- Admin menyusi bo'limlarga ajratilgan.
- **Video pleyer:** EdEx dizaynidagi o'z pleyerimiz:
  - 10 soniya orqaga va oldinga;
  - tezlik;
  - to'liq ekran;
  - klaviatura bilan boshqarish;
  - yuklab olish yo'q.

---

## Qolgan ishlar

1. **6-bosqich — imtihonlar va AI:**
   - oylik imtihon vaqtlari;
   - test, loyiha yoki aralash imtihon;
   - loyihani Claude API tekshiradi;
   - admin uchun nazorat jadvali.
2. **7-bosqich — EdEx Up o'quvchi ilovasi** (Expo) va Play Market'ga chiqarish.
3. **Hikvision ulanishi** — terminal modeli aytilgach.
4. **Ishga chiqarishdan oldin:**
   - git repo va birinchi commit;
   - Cloudflare R2 va Bunny Stream'ga o'tish;
   - Render (API) va Vercel (web) ga deploy;
   - baza backup'i.
5. **Push'ni telefonda yoqish** — buni siz qilasiz:
   - Expo/EAS akkaunti va `eas init`;
   - Android uchun Firebase (FCM);
   - iPhone uchun Apple Developer akkaunti;
   - telefonga o'rnatiladigan development build.
6. **Kichik qolgan ishlar:**
   - qarz va to'lov muddati eslatmasi;
   - ota-onalarga SMS yoki Telegram xabar (agar kerak bo'lsa);
   - o'quvchining "sinov darsi" holati;
   - web'dagi ustoz paneliga baho, uy vazifasi va reytingni qo'shish (hozir faqat Mentor'da);
   - sana tanlash maydonlarini o'zimizning dizaynga o'tkazish;
   - lug'atni ko'p qatorlab birdaniga kiritish.

## Ma'lum cheklovlar

- **Mentor telefonda sinalmagan.** U faqat brauzer rejimida tekshirildi; iOS simulyatori ishlashi uchun Xcode'ni bir marta ochib, sozlashni tugatish kerak.
- **Chat real vaqtda emas:** yangi xabarlar har 4–10 soniyada tekshiriladi.
- **Dars eslatmasi** API serverining ichida ishlaydi. Render'ning bepul tarifida server uxlab qolsa, eslatma ketmaydi.
- **Video** yuklab olish tugmasisiz ko'rsatiladi, lekin ekranni yozib olishni to'xtatib bo'lmaydi. Kuchli himoya Bunny DRM bilan bo'ladi.

---

## Lokal ishga tushirish

```bash
cp .env.example .env
pnpm install
pnpm db:up
pnpm db:migrate
pnpm db:seed
pnpm dev
```

- Web: http://localhost:3000
- API: http://localhost:4000
- Mentor ilovasi:
  ```bash
  pnpm mentor
  ```

## Sinov loginlari (seed)

| Rol | Login | Parol |
|---|---|---|
| Admin | `admin` | `admin123` |
| Ustoz | `ustoz1`, `ustoz2` | `ustoz123` |
| O'quvchi | `+998901112201` … `+998901112210` | `oquvchi123` |
