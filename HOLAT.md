# EdEx Up — loyiha holati

Sana: 2026-12-04

Bu hujjatda qaysi ishlar tugagani, qaysilari qisman qilingani va nima qolgani yozilgan.
Loyihaning doimiy qoidalari va texnik tafsilotlari [CLAUDE.md](CLAUDE.md) faylida.

## Umumiy holat

| Bosqich | Holat |
|---|---|
| 1. Asos: monorepo, auth, admin CRUD, dars jadvali | ✅ Tugadi |
| 2. LMS: video darslar, vazifalar, zip, til kurslari | ✅ Tugadi (fayllar hozircha lokal diskda) |
| 3. Moliya: to'lovlar, qarzdorlik, ustoz oyligi, xarajatlar, hisobotlar | ✅ Tugadi |
| 4. Davomat va coin: davomat, coin qoidalari, coin do'kon, EdEx Up Mentor | ✅ Tugadi |
| 5. Face ID (Hikvision) | 🟡 Kod tayyor (umumiy ISAPI adapteri, PR #3); haqiqiy terminalda sinash qoldi |
| Ustoz ilovasi (Mentor) — to'liq versiya | ✅ Tugadi |
| Push bildirishnomalar | ✅ Kod tayyor, telefonda sinash uchun sozlash kerak |
| Yagona UI (toggle, ikonkalar, video pleyer) | ✅ Tugadi |
| 6. Imtihonlar va AI tekshiruv | ✅ Tugadi (AI uchun `ANTHROPIC_API_KEY` kerak) |
| 7. EdEx Up o'quvchi ilovasi (Play Market) | 🟡 Ilova tayyor (PR #2 orqali merge qilingan); Play Market'ga yuklash akkauntlar ochilgach |

Tekshiruv natijalari (oxirgi):
- `pnpm typecheck`, `pnpm lint`: xatosiz.
- `pnpm test`: 141 ta test o'tadi (api 117, shared 24).
- Bazada 13 ta migratsiya bor.

Kod GitHub'da: `main` (1–7-bosqichlar; 6-bosqich PR #1, 7-bosqich PR #2, Hikvision adapteri PR #3).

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
- **Hikvision adapteri** (statik IP orqali, model aniq emas — ko'p modellarga mos umumiy ISAPI):
  - admin terminal manzili, login va parolini kiritadi; parol shifrlangan holda saqlanadi;
  - "Ulanishni tekshirish" terminal modelini va proshivkasini ko'rsatadi;
  - yuz rasmi terminalga avtomatik yuklanadi va o'chiriladi (rasm ≤200 KB JPEG qilib kichraytiriladi);
  - qaydlar ikki yo'l bilan keladi: terminal o'zi yuboradi (HTTP Listening) va server har 30 soniyada so'raydi. Bir qayd ikki marta yozilmaydi.

Qolgan:
- Haqiqiy terminalda sinash. Kod soxta (mock) ISAPI serveri bilan tekshirilgan.
- Prod uchun `FACE_ADAPTER=hikvision` va `FACE_SECRET_KEY` o'rnatish.
- Routerda port ochish (port forwarding). Terminal portini faqat server IP'siga ochish va kuchli parol qo'yish tavsiya etiladi.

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

## 6-bosqich — Oylik imtihonlar va AI ✅

- **Imtihon slotlari:** har bir faol guruhga oyiga bitta imtihon avtomatik yaratiladi. Oy o'rtasida ochilgan guruhga ham darhol yaratiladi.
- **Turlari:** Test, Loyiha, Aralash (standart 50/50) va Oflayn (qog'ozda, ustoz ball kiritadi). Standart tur kursdan olinadi.
- **Holatlar:** Tuzilmagan → Qoralama → Rejalashtirilgan → O'tmoqda → Baholanmoqda → Yakunlangan. Imtihon boshlangach savol va topshiriq o'zgarmaydi.
- **Test (EdexTest'dan ko'chirildi):**
  - formula (LaTeX + jonli KaTeX + belgilar paneli), qalin/qiya/tagiga chizilgan, rasm;
  - 4 variant, bittasi to'g'ri;
  - savollar banki;
  - Excel: shablon, qator xatolari bilan ko'rib chiqish, keyin qo'shish; eksport;
  - savol soni chegarasi admin sozlaydi (standart va ustoz/kurs bo'yicha qoidalar).
- **Yechish:**
  - har o'quvchiga o'z tartibi (bazada saqlanadi);
  - avtosaqlash va qurilmada zaxira;
  - server soati bo'yicha taymer, 2 daqiqa qo'shimcha muhlat;
  - sahifadan 3 marta chiqsa — avtomatik "Qoidabuzarlik";
  - tashlab ketilgan urinishlarni server o'zi yakunlaydi.
- **Qayta topshirish (admin):** qoidabuzarlikda qolgan vaqt, qatnashmaganga to'liq vaqt; bekor qilish mumkin; hammasi audit jurnalida.
- **Loyiha:**
  - topshiriq, mezonlar (jami 100) va mezon shablonlari;
  - maket rasmi, namuna yechim (o'quvchiga ko'rinmaydi), boshlang'ich shablon, Figma havolasi;
  - zip xavfsiz o'qiladi va kod hech qachon ishga tushirilmaydi.
- **AI tekshiruv (Claude):**
  - oylik imtihon — Sonnet 5.5, uyga vazifa "AI yordam" — Haiku 5.5 (standart o'chiq);
  - AI bahosi yakuniy emas: ustoz har mezonni o'zgartirib tasdiqlaydi, faqat tasdiqlangani hisoblanadi;
  - xato bo'lsa 3 marta qayta urinadi, keyin ustoz o'zi baholaydi;
  - imtihon tugagach Batch API (50% arzon);
  - admin "AI xarajatlari" sahifasi.
- **Natija va coin:** aralash imtihonda vaznli o'rtacha. "Oylik imtihon natijasi" coin qoidasi foiz chegarasi bilan beriladi: faqat yakunlanganda, bir marta, ledger orqali.
- **Push:** o'quvchiga — rejalashtirildi, ertaga, natija chiqdi; ustozga — AI tayyor, oy tugashiga 3 kun qoldi va imtihon tuzilmagan.
- **Interfeys:**
  - admin: "Oylik nazorat" (3 kun qolganda qizil qatorlar), natijalar, qayta topshirish, Excel;
  - ustoz (web): imtihon muharriri, bank, natijalar va AI tasdiqlash ekrani;
  - Mentor: imtihonlar va natijalar (faqat ko'rish);
  - o'quvchi (web): yechish ekrani, zip yuklash, natija.

## 7-bosqich — EdEx Up o'quvchi ilovasi 🟡

- `apps/student` — Expo ilovasi, Android paketi `uz.edexacademy.edexup`.
- **Ekranlar:**
  - bosh sahifa: bugungi darslar, coin, balans, yaqin imtihon;
  - guruhlar: video darslar, til kursi (unit, lug'at, test), vazifalar (zip telefondan), davomat;
  - coinlar va do'kon, to'lovlar, chat, bildirishnomalar, profil.
- **Oylik imtihon:** test ilovada yechiladi — formula, server taymeri, avtosaqlash. Ilovadan chiqish sanaladi, 3 marta bo'lsa qoidabuzarlik. Loyiha zip'i web orqali.
- **Tekshirildi:** brauzer rejimida kirish, bosh sahifa, guruh, vazifa, imtihonni boshlash, javob va yakunlash.
- **Sinalmagan:** haqiqiy telefonda — video, zip tanlash, push va fonga o'tish hisoblanishi.
- **Play Market:** `eas.json` tayyor, yo'riqnoma `apps/student/PLAY-MARKET.md` da. Expo va Google Play akkauntlari, maxfiylik siyosati va do'kon grafikasi kerak.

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

Kod bo'yicha 1–7-bosqichlarning hammasi yozilgan. Qolgani — sinov, sozlash va ishga chiqarish.

### A. Siz qiladigan ishlar (akkaunt, qurilma, kalit)

1. **AI tekshiruvi (6-bosqich):**
   - `.env` ga `ANTHROPIC_API_KEY` qo'shing.
   - Haqiqiy loyiha zip'i bilan AI tekshiruvini sinang.
2. **Hikvision terminali (5-bosqich):**
   - Routerda terminal portini oching (port forwarding). Portga faqat server IP'sidan kirish mumkin bo'lsin.
   - Terminalga kuchli parol qo'ying.
   - Admin panelda: manzil, login, parol → "Ulanishni tekshirish" → o'quvchi rasmini yuklash → terminalda yuz qaydi → davomatda "Keldi".
   - Terminalning HTTP Listening sozlamasiga push manzilini yozing (admin panelda ko'rsatiladi).
   - Terminal modelini ayting: kerak bo'lsa adapter shu modelga moslanadi.
3. **EdEx Up — Play Market (7-bosqich):** Expo va Google Play akkauntlari, `eas init`, maxfiylik siyosati, do'kon rasmlari (`apps/student/PLAY-MARKET.md`).
4. **Push telefonda:** Expo/EAS akkaunti, Android uchun Firebase (FCM), iPhone uchun Apple Developer akkaunti.
5. **Fayl va video xizmatlari:** Cloudflare R2 (bucket + API token) va Bunny Stream (kutubxona, API kaliti, CDN manzili, Token Authentication kaliti) akkauntlari. Kalitlar bilan haqiqiy yuklash va tomoshani sinash.

### B. Ishga chiqarish (deploy)

Sinov serveri (Neon + Render + Vercel + R2) yo'riqnomasi: [DEPLOY.md](DEPLOY.md), Render sozlamasi `render.yaml`.

1. **API — Render, Web — Vercel:**
   - Render'da PostgreSQL bazasi va migratsiyalar (`prisma migrate deploy`).
   - `.env` qiymatlari: JWT sirlari, `FACE_ADAPTER=hikvision`, `FACE_SECRET_KEY` (`openssl rand -base64 32`), `ANTHROPIC_API_KEY`, `EXPO_ACCESS_TOKEN`.
2. **R2 va Bunny'ni yoqish:** kod tayyor — Render'da `STORAGE_DRIVER=r2`, `VIDEO_DRIVER=bunny` va kalitlarni (`.env.example`) qo'ying. Usiz fayllar serverdagi `uploads/` da qoladi va Render qayta ishga tushganda yo'qoladi.
3. **Baza backup'i** (avtomatik, kunlik).
4. **Render tarifi:** bepul tarifda server uxlaydi — dars eslatmasi, Face ID pull va imtihon fon ishlari to'xtaydi. Pullik tarif kerak.
5. Mentor va EdEx Up ilovalarida `EXPO_PUBLIC_API_URL` ni prod manzilga qo'yish.

### C. Haqiqiy qurilmada sinash

- Mentor va EdEx Up — telefonda: video, zip tanlash, push, imtihonda ilovadan chiqishni sanash.
- Hikvision — haqiqiy terminalda (yuqoridagi A.2).

### D. Kichik qo'shimchalar (keyin, xohlasangiz)

- Qarz va to'lov muddati eslatmasi.
- Ota-onalarga SMS yoki Telegram xabar.
- O'quvchining "sinov darsi" holati.
- Web'dagi ustoz paneliga baho, uy vazifasi va reyting (hozir faqat Mentor'da).
- Sana tanlash maydonlarini o'z dizaynimizga o'tkazish.
- Lug'atni ko'p qatorlab birdaniga kiritish.

### E. Kodda belgilangan soddalashtirishlar (kerak bo'lganda)

- Terminal HTTPS sertifikati tekshirilmaydi — kerak bo'lsa sertifikat barmoq izini bog'lash (`services/face/isapi.ts`).
- Chat real vaqtda emas (4–10 soniyalik so'rov) — kerak bo'lsa WebSocket.
- Web'dagi tanlash ro'yxatlari 500 tagacha — ko'paysa qidiruvli tanlagich (`apps/web/src/lib/options.ts`).
- Ilovada har formula alohida WebView — savolda formula ko'p bo'lsa sekinlashishi mumkin (`apps/student/src/rich.tsx`).
- Umumiy mobil kod Mentor va EdEx Up'da nusxa — uchinchi ilova bo'lsa `packages/mobile` ga ajratish.

## Ma'lum cheklovlar

- **Mentor telefonda sinalmagan.** U faqat brauzer rejimida tekshirildi; iOS simulyatori ishlashi uchun Xcode'ni bir marta ochib, sozlashni tugatish kerak.
- **Chat real vaqtda emas:** yangi xabarlar har 4–10 soniyada tekshiriladi.
- **Dars eslatmasi** API serverining ichida ishlaydi. Render'ning bepul tarifida server uxlab qolsa, eslatma ketmaydi.
- **Imtihonda sahifadan chiqish** brauzer hodisalari bilan aniqlanadi. Ikkinchi qurilma yoki telefon kamerasidan foydalanishni to'xtatib bo'lmaydi.
- **Aralash imtihonda** loyiha zip'i test yakunlangach yuklanadi: fayl tanlash oynasi "sahifadan chiqish" deb sanalmasligi uchun.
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
- EdEx Up (o'quvchi) ilovasi:
  ```bash
  pnpm student
  ```

## Sinov loginlari (seed)

| Rol | Login | Parol |
|---|---|---|
| Admin | `admin` | `admin123` |
| Ustoz | `ustoz1`, `ustoz2` | `ustoz123` |
| O'quvchi | `+998901112201` … `+998901112210` | `oquvchi123` |
