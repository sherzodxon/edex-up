# EdEx Up

EdEx Academy o'quv markazi uchun LMS + CRM tizimi: o'qitish, davomat, to'lovlar,
buxgalteriya, coin tizimi va coin shop bitta platformada.

## Kurslar
- Kompyuter kurslari: Dasturlash, Kiberxavfsizlik, Komp savodxonligi.
  Kontent: video darslar, vazifalar, imtihon maketlari, zip topshiriqlar.
- Til kurslari: Ingliz, Rus, Nemis, Arab.
  Kontent: Unit → Mavzu → Lug'at → Test.
- Imtihon turi har bir kurs uchun alohida sozlanadi: TEST | PROJECT | MIXED.

## Rollar
- ADMIN — hamma narsani boshqaradi (o'quvchi/ustoz yaratish, guruh, jadval, moliya, coin shop).
  Lavozimi bor: direktor — cheklovsiz, administrator / buxgalter — faqat berilgan bo'limlar.
- TEACHER — faqat o'z guruhlari. Login: username + parol (parolni admin beradi).
- STUDENT — faqat o'z ma'lumotlari. Login: telefon raqam + parol (parolni admin beradi).

## Monorepo tuzilmasi (pnpm workspaces + Turborepo)
apps/
  api/        Express + TypeScript + Prisma — yagona backend
  web/        Next.js (App Router) + TypeScript + Tailwind — Admin, Teacher, Student panellari (PWA)
  mentor/     Expo — EdEx Up Mentor, to'liq ustoz ilovasi (bosh sahifa, guruh, davomat, baho, vazifa, coin, chat, oylik)
  student/    Expo — EdEx Up, o'quvchi ilovasi, Play Market (keyinroq, 7-bosqich)
packages/
  db/         Prisma schema, migratsiyalar, seed
  shared/     Zod sxemalar, umumiy tiplar, API klient (web va Expo ilovalar uchun)
  config/     tsconfig, eslint umumiy sozlamalari

## Texnologiyalar
- Backend: Express, Prisma, PostgreSQL, Zod (validatsiya), bcrypt, JWT (access + refresh).
- Frontend: Next.js App Router, Tailwind, TanStack Query.
- Fayllar: Cloudflare R2 (S3-mos API, presigned URL). Video: Bunny Stream.
- AI tekshiruv: OpenAI API (6-bosqich).
- Deploy: api → Render, web → Vercel.

## Qat'iy qoidalar
1. Interfeys FAQAT o'zbek tilida (lotin). Matnlarni bitta `messages/uz.ts` faylda saqlang.
2. Vaqt: bazada UTC, hisob-kitob va ko'rsatish Asia/Tashkent (UTC+5) bo'yicha.
   Kunlik/oylik chegaralarni (davomat, oylik imtihon, oylik to'lov) doim Tashkent vaqtida hisoblang.
3. Pul: so'mda, butun son (Int) sifatida. Float ishlatilmasin.
4. Telefon raqam doim `+998XXXXXXXXX` formatiga normallashtiriladi (shared/utils/phone.ts).
5. Har bir endpoint rol tekshiruvidan o'tadi. Teacher faqat o'z guruhlarini, student faqat o'zini ko'radi.
6. Bosqichma-bosqich ishlang. Har bir bosqich oxirida TO'XTANG, nima qilinganini va qanday
   tekshirishni yozing, keyingi bosqichga o'tishdan oldin tasdiq kuting.
7. Mavjud kodni to'liq qayta yozmang — faqat kerakli fayllarga aniq o'zgartirish kiriting.
8. Coin va moliyaviy amallar faqat tranzaksiya (ledger) yozuvlari orqali o'zgaradi;
   balans to'g'ridan-to'g'ri tahrirlanmaydi.

## Bosqichlar
1. Asos: monorepo, auth, admin CRUD (o'quvchi, ustoz, kurs, guruh, xona), dars jadvali.
2. LMS: video darslar (Bunny), vazifalar, zip topshirish (R2), til kurslari (unit, lug'at, test).
3. Moliya: to'lovlar, qarzdorlik, ustoz foizi va oyligi, xarajatlar, hisobotlar.
4. Davomat va coin: qo'lda davomat, coin qoidalari, coin shop, EdEx Up Mentor (Expo).
5. Face ID: 4 ta Hikvision terminali integratsiyasi.
6. Imtihonlar va AI: oylik imtihon slotlari, AI tekshiruv, admin nazorat jadvali.
7. EdEx Up o'quvchi ilovasi (Expo) → Play Market.

## Qabul qilingan qarorlar (2026-11-28)
1. O'chirish: admin o'quvchi/ustoz/guruh va boshqa yozuvlarni har doim o'chira oladi (soft-delete yo'q).
   Keyingi bosqichlarda bog'liq yozuvlar o'chirishni to'smasligi kerak.
2. R2 va Bunny: kod tayyor (env bilan yoqiladi, quyidagi "R2 va Bunny" bo'limi); standart — lokal disk.
3. Til kurslari: Unit → Mavzu → Lug'at → Test rejasini har bir guruh uchun o'sha guruh ustozi alohida tuzadi.
4. Zip topshiriq: standart maksimal hajm 10 MB, ustoz har bir vazifa uchun o'zgartira oladi.
5. Video: faqat guruh a'zolari ko'radi, yuklab olish imkoni bo'lmasin.

## Texnik eslatmalar (1-bosqich)
- `messages/uz.ts` joyi: `packages/shared/src/messages/uz.ts` (api va web birga ishlatadi).
- Web API'ga `/api/*` orqali murojaat qiladi (Next rewrites → API_URL), refresh cookie first-party bo'ladi.
- Barcha `.env` qiymatlari repo ildizidagi bitta `.env` faylda.

## Texnik eslatmalar (2-bosqich)
- LMS API: `/groups/:gid/*` (lessons, assignments, units, topics, vocab, questions, attempts).
  Ruxsat `routes/lms/access.ts`: admin va guruh ustozi — staff, guruhdagi faol o'quvchi — member.
- Fayl yuklash Next proxy'dan o'tmaydi (u 10 MB da kesadi): web to'g'ridan-to'g'ri `NEXT_PUBLIC_API_URL`'ga yuboradi.
- Video/fayl havolasi: qisqa muddatli media token (`/media/:token`, Range qo'llab-quvvatlanadi).
- Fayllar: `services/storage.ts` (lokal). Ishlatilmayotgan fayllar `sweepOrphanFiles()` bilan tozalanadi.

## Texnik eslatmalar (3-bosqich)
- Moliya yozuvlari (Charge, Payment, Expense, TeacherPayout) faqat qo'shiladi va "bekor qilinadi" (voidedAt + sabab).
  Balans = to'lovlar − hisoblangan (bekor qilinmaganlar). O'quvchi/guruh/ustoz o'chirilsa yozuv qoladi, ism snapshot'da.
- Oylik hisoblash: `POST /admin/finance/charges/generate {month}` — faol guruhdagi faol o'quvchilarga, guruh jadvalidagi
  darslar bo'yicha (chegirma bilan), takror bosilsa takrorlanmaydi:
  - yangi o'quvchi — faollashtirilgan kundan boshlab (`GroupStudent.activatedAt`; «Faollashtirish va muzlatish» bo'limi);
  - sababsiz qoldirilgan dars — to'liq to'lanadi;
  - admin belgilagan sababli kun (`ExcusedAbsence`) — o'sha kundagi dars olinmaydi. Oy hisoblangan bo'lsa manfiy
    `Charge` (kind EXCUSED) yoziladi, bekor qilinsa u ham bekor bo'ladi.
- To'lov turi — `PAYMENT_METHODS` («To'lov turlari va kassa» bo'limi).
- Ustoz oyligi: oy ichidagi to'lovlar × to'lov paytidagi ustoz foizi (`Payment.teacherPercent` snapshot).
- Oy chegaralari `monthRange()` (shared/utils/money.ts), Asia/Tashkent.

## Texnik eslatmalar (4-bosqich)
- Davomat: `/groups/:gid/attendance` (ustoz/admin belgilaydi, o'quvchi o'zining oylik jadvalini ko'radi). Kelajak sanaga ruxsat yo'q.
  Davomat qoidasi (ATTENDANCE_*) bo'lsa coin avtomatik; holat o'zgarsa eski tranzaksiya bekor qilinadi.
  Davomatdagi "Kelmadi" to'lovga ta'sir qilmaydi — sababli kunni faqat admin moliyada belgilaydi.
- Coin ledger: `CoinTransaction` (balans = bekor qilinmaganlar yig'indisi). Ustoz faqat MANUAL qoidalar bo'yicha beradi,
  bugun bergan coinni bekor qila oladi. Admin istalgan summani tuzatadi.
- Do'kon: xarid o'quvchi bo'yicha advisory lock bilan (`lockStudent`), bekor qilinsa coin qaytadi va zaxira tiklanadi.
- EdEx Up Mentor: `apps/mentor` (Expo SDK 58, `pnpm mentor`). API manzili `EXPO_PUBLIC_API_URL` (standart localhost:4000).
  Refresh token Keychain/Keystore'da (expo-secure-store); web rejim faqat dev tekshiruvi uchun.

## 5-bosqich (Face ID) — qarorlar (2026-11-29)
- Terminal modeli va ulanish usuli (push/pull, ISAPI) hali noma'lum — foydalanuvchi keyin aytadi. Shu sababli
  Hikvision bilan bog'liq kod alohida adapter bo'lib yoziladi, qolgan qism terminal turiga bog'liq bo'lmaydi.
- Face ID qayd etsa — davomat "Keldi" (PRESENT). Face ID hech qachon "Kechikdi" qo'ymaydi.
- Ustoz davomatni qo'lda belgilash imkoni saqlanadi (Face ID belgisini ham o'zgartira oladi).
- Yuz rasmlarini terminalga admin yuklaydi (admin panel orqali).

## Texnik eslatmalar (5-bosqich, terminalsiz qism)
- Terminal → server: `POST /face/events {personId, occurredAt?}`, sarlavha `X-Device-Key: <deviceId>.<secret>`
  (kalit admin terminal qo'shganda bir marta ko'rsatiladi). personId = o'quvchi id (terminalda employeeNo).
- Qayd dars vaqtiga moslanadi: boshlanishdan 60 daqiqa oldindan tugashigacha → "Keldi" (source FACE, coin qoidasi bilan).
  Mavjud belgi (ustozniki) o'zgartirilmaydi. Barcha qaydlar `FaceEvent` jurnalida.
- Terminal bilan aloqa: `services/face/adapter.ts` (`FACE_ADAPTER`: `mock` | `hikvision`).

## Hikvision adapteri (2026-12-02)
- Model hali aniq emas — umumiy ISAPI (AccessControl + FDLib) adapteri: avval yangi so'rovlar (UserInfo/SetUp, FDLib/FDSetUp),
  qo'llab-quvvatlanmasa eskilari (Record/Modify, FaceDataRecord/FDModify). Model "Ulanishni tekshirish"da aniqlanadi (`deviceInfo`).
- Ulanish: statik IP orqali, server → terminal (Digest auth, `services/face/isapi.ts`). HTTPS'da o'zi imzolagan sertifikat qabul qilinadi.
- Terminal paroli `lib/secret-box.ts` (AES-256-GCM, `FACE_SECRET_KEY`) bilan shifrlangan; API javobida qaytmaydi.
- Qaydlar: push `POST /face/hik/<deviceId>.<secret>` (terminal "HTTP Listening") va pull — har 30 s `AcsEvent` (`services/face/events.ts`).
  `FaceEvent.externalId` (serialNo) — ikkalasi bir qaydni ikki marta yozmaydi. Hodisa: major 5, minor 75 (`FACE_EVENT_MINORS`).
- Yuz rasmi terminalga ≤200 KB JPEG qilib yuboriladi (`sharp`).
- Yuz rasmi: `StudentProfile.facePhotoId` (StoredFile), yuklanganda barcha faol terminallarga sinxron (`FaceEnrollment`).

## Ustoz ilovasi (EdEx Up Mentor) — 2026-11-29
- Ustoz tanlovi: Mentor to'liq ustoz ilovasiga aylantirildi (expo-router, 5 tab: Bosh sahifa, O'quvchilar, Chat, Natijalar, Profil).
  Guruh ekrani: Davomat, Baho (1–5), Uy vazifasi (foiz), Reyting (baho / coin), Coin.
- Ustoz reytingi avtomatik (`services/rating.ts`, joriy oy): davomat 50%, darsdagi baho 30%, uy vazifasi 20%; 0–10.
- Oylik = to'lovlardan foiz + bonus − jarima (`TeacherAdjustment`, admin yozadi, faqat bekor qilinadi).
- Chat: `/chats` (DIRECT va GROUP), real vaqt o'rniga 4–10 soniyalik so'rov (polling). Ruxsatlar `services/chat.ts`.
- `/me`: profil rasmi, ustoz Telegram/Instagram, parolni o'zi almashtirish (boshqa sessiyalar yopiladi).
- Til va tungi rejim sozlamasi qo'shilmadi: interfeys faqat o'zbek (1-qoida).

## Push bildirishnomalar — 2026-11-30
- `notify(userIds, {kind, title, body, data, dedupeKey?})` (`apps/api/src/services/notify`): ilova ichidagi ro'yxatga yozadi
  (`Notification`) va qurilmalarga Expo Push yuboradi (`PushDevice`). O'chirilgan turlar (`User.mutedNotifications`) yuborilmaydi.
  Triggerlarda doim `notifyLater` (fon rejimi) — asosiy amalni to'xtatmasin.
- Turlar: CHAT, COIN, GRADE, HOMEWORK, PAYMENT, ORDER, SALARY, SCHEDULE, LESSON_REMINDER.
- Dars eslatmasi: API ichidagi har daqiqalik ish (`startReminderJob`), 30 daqiqa oldin; `dedupeKey` takrorni to'xtatadi.
  `REMINDERS_DISABLED=1` / `PUSH_DISABLED=1` bilan o'chiriladi. Render bepul tarifi uxlasa eslatma ketmaydi.
- Yaroqsiz token (DeviceNotRegistered) avtomatik o'chiriladi. `EXPO_ACCESS_TOKEN` ixtiyoriy.
- Mentor: `src/push.ts` — kirgandan keyin token, chiqishda o'chirish, bosilganda ekranga o'tish.
  Haqiqiy push uchun EAS projectId (`eas init`), Android uchun FCM, iOS uchun APNs (Apple Developer) kerak.

## R2 va Bunny (2026-12-04)
- `services/storage.ts`: `STORAGE_DRIVER=local|r2` (R2 — S3 API, `@aws-sdk/client-s3`, checksum `WHEN_REQUIRED`). Kalitlar o'zgarmaydi.
  `/media/:token` ruxsatni tekshiradi, R2'da presigned URL'ga 302 qiladi (muddat = token qolgan vaqti), lokalda o'zi uzatadi.
- `services/video.ts`: `VIDEO_DRIVER=local|bunny`. Bunny'da `StoredFile.key = bunny/<guid>`, `storage.remove` uni Bunny'dan o'chiradi.
  `video-url` → `{ url, hls: true }` (papka CDN tokeni yo'lda, HLS bo'laklari ham ochiladi) yoki 409 (tayyorlanmoqda / xato); lokalda `{ path }`.
- Web pleyer HLS'ni Safari'da o'zi, boshqalarda `hls.js` (dinamik import) bilan o'ynaydi; o'quvchi ilovasida `expo-video`.
- Eski lokal fayllarni R2'ga ko'chirish skripti yo'q — prod hali ishga tushmagan, boshidan R2 bilan boshlanadi.

## UI qoidalari (barcha ilovalar uchun bir xil)
- Ha/yo'q sozlamalar faqat `Toggle` (web `components/ui.tsx`, Mentor — RN `Switch` brend rangida). Oddiy checkbox ishlatilmaydi.
- Ro'yxatdan bir nechta tanlash — `SelectRow` (butun qator bosiladi). Variant tanlash — maxsus radio kartalar.
- Ikonkalar: web — `lucide-react`, Mentor — `@expo/vector-icons` (Ionicons). Matnli belgilar (✕ ✓ ← → ★ ◆) ishlatilmaydi.
- Orqaga — `BackLink`, bo'sh holat — `EmptyState` (rasmli; karta ichida `bare`, ixcham `small`), select — chevronli `Select`.
  Oddiy "ma'lumot yo'q" matni yozilmaydi.
- Web: brauzer `confirm/alert/prompt` ishlatilmaydi — `components/feedback.tsx`: `ask(matn, onYes)` (o'chirish), `confirmDialog`, `promptDialog`,
  `toast.success/error/info` (tepadan chiqadi). Yangi bildirishnoma ham tepada ko'rinadi (shell). Xavfli tugma — `Button variant="destructive"`.
- Sahifa yiqilsa — `components/error-page.tsx` (ildiz va har panelning `error.tsx` i): menyu qoladi, «Qayta urinish» sahifani to'liq yuklaydi.
- Odam rasmi — `PersonAvatar` (profil rasmi, o'quvchida bo'lmasa yuz rasmi; API `photoPath`). Do'kon — rasmli to'r (`components/shop-card.tsx`).
- Video faqat `components/video-player.tsx` orqali (brend pleyer: 10 s o'tkazish, tezlik, to'liq ekran, klaviatura; yuklab olish yo'q).
- Admin menyusi bo'limlarga ajratilgan (O'quv markazi, Moliya, Coin va do'kon, Face ID).
- Mobil web menyu (`shell.tsx`): chapdan siljib chiqadigan panel, qoraytirilgan fon, ochiqda sahifa aylanmaydi; sahifa almashsa / fon / Esc — yopiladi. Tugma ☰ ↔ ✕.
- Web `Button`: ikonka (aria-hidden) + matn bo'lsa, <640px da faqat ikonka (matn title/aria-label). `w-full` yoki `keepLabel` — matn qoladi.
  Ro'yxat amallariga ikonka qo'yiladi; oynadagi «Saqlash/Bekor qilish» — matnli. Ilovalarda maydon yonidagi yuborish — `IconBtn`, asosiy amallar — matnli `Btn`.
- Jadval telefonda gorizontal aylanmaydi: `CrudPage` <640px da ro'yxat (1-ustun + 2-ustun), qator bosilsa «Batafsil» oynasi (barcha ustunlar + amallar).
  Boshqa jadvallarda ikkinchi darajali ustunlar `max-sm:hidden`, `sm:min-w-[…]`; to'liq ma'lumot element sahifasida.

## Texnik eslatmalar (6-bosqich — oylik imtihonlar)
- Slot: `MonthlyExam` @@unique(groupId, month), `ensureMonthSlots` (soatlik) va guruh yaratilganda `ensureGroupSlot`. Oy — Tashkent "YYYY-MM".
- Sof qoidalar `services/exams/rules.ts` (grace 2 daqiqa, 3 chiqish → VIOLATION, qayta topshirish huquqi, natija oynasi, MIXED vazni, coin bir marta). Testlar shu faylda.
- Yechish: `POST /student/exams/:id/start` urinish va shaxsiy tartibni yaratadi; savollar faqat shundan keyin. Yozuvlar `FOR UPDATE` bilan. To'g'ri javob klientga hech qachon ketmaydi.
- Fon ishlari `services/exams/jobs.ts` (holatlar, sweeper, eslatmalar, AI navbati); `EXAM_JOBS_DISABLED=1` bilan o'chadi.
- AI: `services/exams/ai*.ts`. Model nomlari `ai-config.ts` da. Natija structured outputs + Zod; noto'g'ri bo'lsa bir marta qayta so'raladi.
  `OPENAI_API_KEY` bo'lmasa ishlar FAILED bo'ladi va ustoz qo'lda baholaydi. AI bahosi faqat ustoz tasdiqlagach hisoblanadi.
- Zip: `services/exams/zip.ts` — diskka ochilmaydi, zip-slip/absolyut yo'l rad, ≤50 MB / ≤500 fayl, ~60K token.
- Formula: `@edex/shared/exam` (KaTeX, Tiptap formati). Mobil bundle'ga tushmasligi uchun asosiy index'dan alohida.
- Admin imtihonni tahrirlay olmaydi: faqat ko'radi, qayta topshirish ochadi, chegaralarni sozlaydi.

## 7-bosqich (EdEx Up o'quvchi ilovasi) — qarorlar (2026-12-02)
- Ilova: `apps/student` (Expo SDK 58, `pnpm student`), nomi "EdEx Up", paket `uz.edexacademy.edexup` (o'zgarmaydi).
- Web'dagi o'quvchi imkoniyatlarining hammasi: jadval, guruh (video, unit/lug'at/test, vazifa zip), davomat, coin va do'kon, to'lovlar, chat, bildirishnomalar, oylik imtihon.
- Oylik imtihon testi ilovada yechiladi: ilova fonga o'tsa (AppState "background") — chiqish, 3 marta → VIOLATION. Loyiha zip'i faqat web orqali.
- Expo va Google Play akkauntlarini foydalanuvchi ochadi; build va yuklash yo'riqnomasi `apps/student/PLAY-MARKET.md` da.

## Texnik eslatmalar (7-bosqich)
- Mentor'dan ko'chirilgan asos: `api.ts`, `auth.tsx` (faqat STUDENT), `push.ts` (`app: 'student'`), `ui.tsx`, chat va bildirishnoma ekranlari.
  shortcut: umumiy RN kod ikki ilovada nusxa; uchinchi ilova paydo bo'lsa `packages/mobile` ga ajratish.
- Formula: `src/rich.tsx` — KaTeX → MathML (`renderLatex(..., { output: 'mathml' })`), telefonda kichik WebView, web dev rejimida DOM.
- Video `expo-video` (yuklab olish yo'q, PiP o'chiq), zip `expo-document-picker` → `uploadFile`.
- API manzili EAS muhitidagi `EXPO_PUBLIC_API_URL`; `eas.json`: preview (APK) va production (AAB, versionCode avtomatik).

## Kurs rejasi — qarorlar (2026-12-06)
- Bitta kurs — bitta reja (butun markaz), faqat admin kiritadi va o'zgartiradi. Ustoz almashsa ham guruh rejadagidek davom etadi.
- Til kurslarida eski Unit → Mavzu → Lug'at → Test (guruh ustozi tuzadi) ham qoladi.
- Dars soni rejadan olinadi: i-dars → guruh jadvalidagi i-dars kuni; admin belgilagan dam olish kunlari (`Holiday`) tashlab ketiladi.
- Ustoz o'z guruhi uchun qo'shimcha qila oladi (boshqa guruhlarga ta'sir qilmaydi), admin nazorat qiladi — 2-bosqich.
- Oylik test faqat haqiqatda o'tilgan mavzulardan generatsiya qilinadi — 3-bosqich. AI kaliti keyin beriladi, ungacha AI'siz ishlaydi.
- Import: Markdown (`# 1-oy`, `## 1-dars: Mavzu`, `### Terminlar` ro'yxati) yoki Excel shablon (Oy | Mavzu | Konspekt (Markdown) | Terminlar).

## Texnik eslatmalar (kurs rejasi, 1-bosqich)
- Model: `PlanLesson` (courseId, month, position, title, content — Markdown, terms — JSON), `Holiday` (date @id). Tartib — `planOrder` (oy, keyin position).
- Sof funksiyalar `@edex/shared` `utils/plan.ts`: `parsePlanMarkdown`, `sessionDates` (testlar shu yerda).
- API: admin `/admin/courses/:id/plan` (GET, PUT — to'liq almashtirish), `/admin/courses/:id/plan/lessons|reorder`, `/admin/plan-lessons/:id`,
  `/admin/plan/parse` (fayl → darslar, saqlamaydi), `/admin/plan/template.xlsx`, `/admin/holidays`. Guruh: `/groups/:gid/plan`
  (o'quvchiga faqat o'tilgan va bugungi). Bugungi mavzu: `/me/today-topics` (`services/plan/core.ts`).
- Web: Markdown faqat `components/plan/markdown.tsx` orqali (react-markdown + remark-gfm, HTML o'chiq).

## Texnik eslatmalar (kurs rejasi, 2-bosqich)
- Guruh ketma-ketligi = kurs rejasi + ustozning qo'shimcha darslari (`GroupExtraLesson`, `afterLessonId` dan keyin; null — oxirida). Faqat shu guruhga ta'sir qiladi.
- Dars hisoboti `GroupLessonReport` (guruh+kun bo'yicha bitta): DONE | PARTIAL (+ `leftover`). PARTIAL — mavzu keyingi dars kunida davom etadi, qolganlari suriladi.
  Hisobotsiz o'tgan dars — rejadagidek o'tilgan. Taqsimlash sof funksiyasi `layoutPlan` / `mergeExtras` (`@edex/shared` `utils/plan.ts`, testlar shu yerda).
- API: `/groups/:gid/plan/reports/:date` (PUT, DELETE; kelajak sana yo'q), `.../advice` (POST, AI — `services/plan/advice.ts`, model `AI_MODELS.planAdvice`; kalitsiz 409),
  `/groups/:gid/plan/extras` (POST, PATCH, DELETE). Hammasi staff (guruh ustozi yoki admin) va audit qilinadi. O'quvchiga hisobot va `carry` ketmaydi.
- Admin nazorati: `GET /admin/plan/monitor` → web `/admin/plan-monitor` (guruhlar holati + so'nggi hisobot/qo'shimcha darslar).
- Web: dars muharriri `components/plan/lesson-editor.tsx` (kurs rejasi va qo'shimcha dars uchun umumiy).

## Texnik eslatmalar (kurs rejasi, 3-bosqich — oylik test)
- Test o'tilgan mavzulardan: `GET /teacher/exams/:id/plan-topics` (guruh rejasida bugungacha o'tilganlar, `inMonth` — imtihon oyida),
  `POST /teacher/exams/:id/questions/generate {topicIds, max}` — o'tilmagan mavzu rad etiladi, savol soni chegarasidan oshmaydi.
- AI'siz generator `termQuestions` (`@edex/shared/exam` `generate.ts`, testlar shu yerda): termin → ta'rif va teskarisi, chalg'ituvchilar kurs terminlaridan;
  4 tadan kam ta'rifli termin bo'lsa savol tuzilmaydi. AI (konspektdan) — kalit berilgach.
- `ExamQuestion.topic` — mavzu nomi (snapshot). Admin imtihon sahifasida "Test tuzilmasi" (faqat ko'rish, mavzular bo'yicha soni).
- Loyiha: zip yoki havola (`ProjectSubmission.url`, `fileId` ixtiyoriy) — `POST /student/exams/:id/project-link`, muddatgacha. Havola AI'ga ketmaydi, ustoz baholaydi.

## Texnik eslatmalar (kurs rejasi, 4-bosqich — mobil)
- `apps/{mentor,student}/src/plan.tsx` — bir xil nusxa (o'zgartirsangiz ikkalasini): `TodayTopics` (bosh sahifa), `GroupPlanView` (staff — hisobot va maslahat;
  o'quvchi — o'tilgan mavzular), oddiy `Markdown` renderer (sarlavha, ro'yxat, iqtibos, kod, **qalin**, `kod`, havola). Qo'shimcha dars qo'shish — faqat web.
- Mentor guruh ekrani standart tabi — "Kurs rejasi". O'quvchi ilovasida loyiha havolasini yuborish mumkin (zip — faqat web).
- Shriftlar (`src/fonts.ts`, `useFonts` root layout'da): matn — Mentor'da Faustina, o'quvchi ilovasida Onest (`fontFamily: 'Faustina_700Bold'` kabi — `fontWeight` ishlatilmaydi, Android'da ishlamaydi),
  Marcellus (`s.title`, `s.h2`), JetBrains Mono (sana, termin), o'quvchi ilovasida Delius (test matni, `rich.tsx`).

## Imtiyoz, o'qildi belgilari, mobil UI (2026-12-06)
- Imtiyoz: `GroupStudent.discountPercent` (100 — to'lovdan ozod) va `teacherPercent` (null — ustozning umumiy `salaryPercent`).
  `PATCH /admin/groups/:id/students/:sid` (web: guruh → «Imtiyoz»). To'lovda `Payment.teacherPercent` = o'quvchi ulushi ?? ustoz foizi. Eski yozuvlar o'zgarmaydi.
- Chat o'qildi: `ChatMember.lastReadAt` asosida; xabarda `receipt {readCount,total,readers}` (faqat o'zimnikida), ro'yxatda `lastMessage.read`.
  Guruhda total = ustoz + faol o'quvchilar (adminlar kirmaydi). Ustoz/admin DIRECT'da o'quvchi telefoni (`phone`) — qo'ng'iroq tugmasi.
- Ko'rdi: `ContentView` (LESSON | ASSIGNMENT). Video — `video-url` ochilganda serverda; matnli dars va vazifa — ro'yxat ko'rsatilganda `POST /groups/:gid/views`.
  Ustoz: `GET /groups/:gid/views?kind=` → web «Ko'rdi n/t» (kim ko'rmadi + qo'ng'iroq). Video dars ixtiyoriy («Matnli dars»).
- Mobil: `src/feedback.tsx` (ikkala ilovada bir xil) — `ask`, `toast`, `notice`; tizim `Alert` ishlatilmaydi. `Empty` — rasmli.
  O'quvchi ilovasi o'z ranglari (binafsha, `theme.ts`) va suzuvchi pastki menyu bilan; Mentor — yashil, oddiy menyu.
  O'quvchi video pleyeri — `src/video.tsx` (o'z boshqaruvi, ±10 s, tezlik, to'liq ekran; `nativeControls` yo'q).
- `/media/:token` javobida `Cross-Origin-Resource-Policy: cross-origin` (havola tokenli; Expo web dev'da video/rasm ochilishi uchun).

## Yordamchi ustoz va admin shrifti (2026-12-06)
- Admin panel shrifti — Barlow (matn, sarlavha, sidebar, oynalar): `html[data-role='ADMIN']` (shell o'rnatadi, globals.css). Ustoz/o'quvchi panellari o'zgarmagan.
- Yordamchi ustoz = `TEACHER` + `TeacherProfile.isAssistant` + `permissions` (`ASSISTANT_PERMISSIONS`: ATTENDANCE, GRADES, HOMEWORK, COINS, LESSONS, PLAN, EXAMS, CHAT).
  Alohida rol emas — Mentor va `/teacher` kabinetidan foydalanadi. Admin: «Yordamchi ustozlar» (`/admin/teachers?assistant=1`).
- Guruhga biriktirish: `GroupAssistant` (guruh formasida `assistantIds`, to'liq almashtiriladi). Jadvalda `ScheduleSlot.assistantId` — darsni yordamchi o'tadi
  (to'qnashuv tekshiruvida u band hisoblanadi).
- Ruxsat: `groupAccess` yordamchini staff qiladi va `req.perms` beradi; `need(perm)` (routes/lms/index.ts) bo'lim bo'yicha 403.
  Ustoz ro'yxatlari `teacherGroupsWhere(uid)` (services/assistants.ts) — ustoz yoki yordamchi guruhlari. Chat — CHAT, imtihon — EXAMS.
- Klientda: `canDo(user, perm)` (`@edex/shared`) — web GroupContent/teacher menyu, Mentor guruh tablari va «Natijalar»/imtihonlar.

## Grafiklar, eslatmalar, kurs chati (2026-12-06)
- Dashboard grafiklari — Recharts, `apps/web/src/components/charts.tsx` (to'lovlar, kurslar, o'quvchilar holati halqasi, davomat ko'rsatkichi). Ranglar — CSS tokenlar.
- Ustoz eslatmalari (`TASK`, `services/notify/tasks.ts`, har 5 daqiqada): darsdan 30 daqiqa keyin davomat/baho yo'q (dam olish kuni emas);
  oy oxiri (20, 24, 27, oxirgi 2 kun, 10:00 dan) oylik imtihon NOT_CREATED/DRAFT; oluvchi — ustoz + shu ruxsatli yordamchilar (+ darsni o'tgan yordamchi).
- O'quvchiga yangi push turlari: `LESSON` (yangi dars/vazifa), `ATTENDANCE` (kelmadi, kuniga bir marta), vazifa muddatiga <24 soat (HOMEWORK, topshirmaganlarga).
  Dars eslatmasida bugungi mavzu (kurs rejasi). Hammasi dedupeKey bilan.
- Kurs chati: `ChatKind.COURSE` (`Chat.courseId`) — kursning faol guruhlari ustozlari, yordamchilari, o'quvchilari va adminlar. Avtomatik yaratiladi (`ensureCourseChats`).

## Vazifa tekshirish tartibi — qarorlar (2026-12-06)
- Usullar: `IN_CLASS` (keyingi darsda; `Homework` avtomatik — Mentor'da baho %), `MANUAL` (platformada ustoz), `AI` (AI izoh + ball taklifi, baho faqat ustoz tasdig'i bilan).
- Formatlar (bir nechtasi): ZIP, GITHUB (topshirilgan commit nusxasi saqlanadi), LINK, IMAGE (≤10, qayta kodlangan JPEG), TEXT. Flag (kiber) — 4-bosqich.
- O'quvchi AI izohini darhol ko'radi (ball yo'q); muddatgacha `maxAttempts` (standart 2) marta yuboradi; kechikkan — "Kechikdi" belgisi bilan qabul.
- Kod serverda ISHGA TUSHIRILMAYDI (faqat o'qib tekshirish + AI). Testlarni bajarish — keyinroq alohida izolyatsiyalangan runner bilan.
- 0–100% baho (ustoz reytingi shunga bog'liq).

## Texnik eslatmalar (vazifa, 1-bosqich)
- API: `POST /groups/:gid/assignments/:id/submission` (zip, eski yo'l), `PUT .../submission {url, githubUrl, text}`, `POST|DELETE .../submission/images[/:imgId]`.
  Urinish — zip/GitHub/havola/matn; rasm qo'shish hisoblanmaydi. Baholangan topshiriq o'zgarmaydi. Usulni topshiriq/baho bo'lsa o'zgartirib bo'lmaydi.
- GitHub: `services/tasks/github.ts` — faqat `https://github.com/owner/repo`, so'rov faqat api.github.com/codeload.github.com (SSRF yo'q), hajm chegarasi, `readZip` xavfsizligi. `GITHUB_TOKEN` ixtiyoriy (limit).
- Web: `components/lms/assignment-parts.tsx` (forma, topshiriq ko'rinishi, o'quvchi paneli). Ilovada hozircha faqat zip.
- Ustoz materiallari: `AssignmentAttachment` — havola (formada `links`, to'liq almashtiriladi; Figma maket, namuna) yoki rasm
  (`POST|DELETE .../attachments/images|:aid`, staff, qayta kodlangan, ≤10). Hammaga ko'rinadi (web `Materials`, o'quvchi ilovasi).

## Texnik eslatmalar (vazifa, 2-bosqich — validator)
- `services/tasks/validate.ts` (`validateFiles`, testlar shu yerda): kod ISHGA TUSHIRILMAYDI. HTML — parse5 xatolari + teglar balansi (`tagBalance`),
  alt/title/lang/viewport; CSS — css-tree; JS/TS/JSX — TypeScript parser (`parseDiagnostics`, qatorga bitta); JSON; majburiy fayllar (`Assignment.requiredFiles`);
  .env (xato), node_modules, bajariladigan fayllar; maxfiy kalitlar (AWS, GitHub, Google, Stripe, AI, Slack, Telegram, private key, ochiq parol) — niqoblanadi.
- Natija `Submission.validation` (zip va GitHub nusxasida), o'quvchi ham ko'radi (web `ValidationPanel`). AI promptiga `<validator>` bo'lib beriladi —
  AI xatolarni fayl:qator bilan tushuntiradi. `typescript`, `parse5`, `css-tree` — api `dependencies` (prod'da kerak).
- `readZip` endi `allFiles` (barcha matn fayllar) va `allNames` (.env, node_modules bilan) ham qaytaradi.

## Texnik eslatmalar (vazifa, 3-bosqich — AI mezonlar bilan)
- AI usulida mezonlar majburiy (`AssignmentCriterion`: nomi, tavsifi, maks. ball; formada `criteria`, to'liq almashtiriladi).
- `services/tasks/ai-task.ts` (testlar shu yerda): `buildTaskParams` — topshiriq, mezonlar, ustoz materiallari (havola + ≤4 maket rasmi), validator, kod (zip/GitHub),
  matn, havola (ochilmaydi), o'quvchi rasmlari (base64 JPEG). Structured outputs (`task_review`), `effort: medium`.
  `parseTaskReview` — har mezon bir marta, 0..maks; `percent` = ballar yig'indisi / maks. Noto'g'ri — bir marta qayta so'raladi.
- Model `AI_MODELS.task` (standart `gpt-6.2-sol`, `AI_TASK_MODEL` bilan o'zgaradi).
- Navbat: AI usulida har hisoblanadigan yuborishda (zip, GitHub, havola, matn) yoki `POST .../submission/check` (masalan faqat rasm) — urinish hisoblanadi.
  Eski kutilayotgan ish o'chiriladi. Kalit yo'q bo'lsa navbatga qo'yilmaydi (ustoz qo'lda).
- Ko'rinish: ustoz — mezon ballari, `percent` (baho formasi shu bilan to'ladi, ustoz o'zgartirib saqlaydi); o'quvchi — `hideScores` (ballar va foizsiz):
  xulosa, aniq xatolar (fayl:qator + tuzatish), maslahatlar.
- Mezon nomi va maks. balli `aiResult.criteria` ichida saqlanadi: vazifa tahrirlansa `AssignmentCriterion` id'lari yangilanadi, eski izoh ularga tayanmasin.

## Texnik eslatmalar (vazifa, 4-bosqich — flag, ko'chirmachilik, ilova)
- FLAG (CTF): ustoz `flag` yozadi, bazada faqat `Assignment.flagHash` = sha256(`id:flag` kichik harfda, trim). Klientga xesh emas, `hasFlag` ketadi.
  O'quvchi `PUT .../submission {flag}` — `timingSafeEqual`, natija `Submission.flagOk`; flagning o'zi saqlanmaydi, har yuborish urinish hisoblanadi.
- Laboratoriya hisoboti — alohida format emas: Matn + Rasm (skrinshot).
- Ko'chirmachilik: `services/tasks/similarity.ts` (MinHash, 64 xesh, 5 tokenli bo'laklar, izohlarsiz; testlar shu yerda). Izi `Submission.fingerprint`
  zip/GitHub fayllari va matndan yuborishda hisoblanadi. `GET .../assignments/:id/similarity` (staff) — ≥50% juftlar; web «O'xshashlik».
- O'quvchi ilovasi: `src/task.tsx` — GitHub, havola, matn, flag, rasm (expo-image-picker), AI tekshiruvi va izohi (ballarsiz). Zip — guruh ekranida.

## PWA va ilova ikonkalari (2026-12-07)
- iOS uchun App Store hozircha yo'q — web panellar alohida PWA: `/manifests/{app|admin|teacher|student}` (`lib/pwa.ts`, rol layout'i `roleMetadata`).
  Rol layout'lari server fayl (metadata), menyu va shell — `<role>-shell.tsx` (client). Nomlar `uz.pwa`.
- Ikonkalar: admin — asosiy logo; Mentor — qiya oq kartochkada kesik yulduz (yashil gradient); EdEx Up — krem fonda yashil «U» va oltin yulduz.
  Web: `public/icons/{mentor,student}-{48,180,192,512,maskable-512}.png`; Expo `assets/` (adaptiv foreground belgisi 78% — xavfsiz doira).

## AI xabarlari animatsiyasi (2026-12-07)
- Web `components/ai-motion.tsx`: `AiLoader` (miltillovchi yulduzchalar + yaltiroq yozuv), `useTyped`/`TypeText` (chapdan o'ngga yozilish, kursor), `Rise` (bloklar ketma-ket).
  Kalitlar globals.css (`ai-*`), prefers-reduced-motion'da o'chadi. Xabar sessiyada bir marta yoziladi (sessionStorage), yozish tugagach belgilanadi.
- Mobil `src/ai-motion.tsx` — ikkala ilovada bir xil nusxa (RN Animated, «Harakatni kamaytirish»da o'chadi).
- Ishlatiladi: vazifa AI izohi (web, o'quvchi ilovasi), dars maslahati (web, Mentor — faqat yangi so'ralgani yoziladi), imtihon AI xulosasi (web).
  AI ishlayotganda ro'yxat har 4 s yangilanadi (`useLms(..., poll)`).

## Foundation kursi — qarorlar (2026-12-09)
- Dasturlashdan boshlang'ich kurs: 12 dars (4 savodxonlik, 4 dasturlash, 4 kiberxavfsizlik), keyin yo'nalish testi (oylik imtihon o'rniga). `Course.isFoundation`.
- Test 25 savol: savodxonlik 5, dasturlash 10, kiber 10; 40 daqiqa. Savollar kurs bo'yicha umumiy bankdan (admin va Foundation guruhi ustozi yozadi), har urinishga tasodifiy.
- Xulosa: jami ≥70% — o'tdi, dasturlash/kiberdan yuqorisi taklif qilinadi (teng — ikkalasi); jami 60–69% va bir yo'nalish ≥70% — shartli (majburiyat bilan) o'sha yo'nalishga; qolgani — o'tmadi.
- Qayta topshirish: 1 marta, 1-urinish tugaganidan ≥12 soat keyin, faqat ≥70% olmaganlar. Yana 25 savol, 1-urinishdagilar tushmaydi. Natija — oxirgi urinish.
- Yo'nalish guruhiga o'tkazishni admin qo'lda qiladi.
- 12 darslik reja: `docs/foundation-plan.md` (Markdown import, har darsda 6 ta ta'rifli termin). Admin: Kurslar → Foundation kursi → Kurs rejasi → Yuklash.

## Texnik eslatmalar (Foundation, 1-bosqich)
- Model: `FoundationQuestion` (courseId, section), `FoundationExam` (guruhga bitta, oyna startsAt..endsAt), `FoundationAttempt` (number 1|2, savollar snapshot, bo'lim foizlari, verdict, tracks).
- Sof qoidalar `@edex/shared` `utils/foundation.ts` (testlar shu yerda): `pickFoundationQuestions`, `scoreFoundation`, `foundationVerdict`, `foundationCanStart`, `foundationFinal`.
  Bankda kamida 10/20/20 savol (`FOUNDATION_BANK_MIN`) — qayta topshirishga ham yetsin.

## Texnik eslatmalar (Foundation, 2-bosqich — API)
- `services/foundation.ts`, `routes/foundation.ts`. Bank: `/foundation/courses/:cid/questions` (GET, POST), `/foundation/questions/:id` (PUT, DELETE),
  `.../question-image` — admin yoki shu kurs guruhining ustozi/yordamchisi (`assertCourseStaff`). Admin: `GET /foundation/admin/overview`.
- Guruh: `/groups/:gid/foundation` (lmsRouter ichida). GET — staff: oyna + o'quvchilar natijasi; o'quvchi: oyna, `canStart`, natija, ishlayotgan urinish.
  PUT/DELETE oyna (staff, EXAMS; urinish bo'lsa o'chmaydi). O'quvchi: `POST start`, `PUT answers`, `POST submit`, `POST leave` (3 → VIOLATION).
- Urinishga savollar snapshot (variantlar aralashtirilgan); to'g'ri javob klientga ketmaydi; savol bo'yicha natija ko'rsatilmaydi (faqat bo'lim foizlari).
  Muddat = boshlangan vaqt + 40 daqiqa (+2 daqiqa grace). Tugamaganlar `finishAbandonedFoundation` (exam jobs, har daqiqa) — AUTO.
- 12 dars: server kurs rejasi bo'yicha tekshiradi (`lessonsProgress`, `groupPlan` — jadval, dam olish kunlari, PARTIAL surilishi; bugungi dars o'tilgan hisoblanadi).
  Oyna qo'yishda — boshlanish kunigacha 12-dars o'tilgan bo'lsin, 1-urinish boshlashda — bugungacha (409). Rejada <12 dars bo'lsa oyna qo'yilmaydi.
  Staff ko'rinishida `lessons {have, done, at}` (web va Mentor: «O'tilgan darslar: n / 12 · 12-dars — sana»).

## Texnik eslatmalar (Foundation, 3-bosqich — web)
- Kurs formasida «Foundation (yo'nalish testi)» toggle. Foundation guruhida «Yo'nalish testi» tabi (`components/foundation/group-tab.tsx`, GroupContent `isFoundation` bo'yicha):
  staff — oyna (boshlanish/tugash) va o'quvchilar natijasi; o'quvchi — qoidalar, boshlash, yechish, natija (bo'lim chiziqlari, xulosa, tavsiya, qayta topshirish vaqti).
- Test yechish — umumiy `Solver` (`components/exam/solve.tsx`, `base` + `storeKey`), savol formasi — umumiy `QuestionEditor` (`question-form.tsx`).
- Bank: `components/foundation/bank.tsx` — `/admin/foundation/bank`, `/teacher/foundation` (menyu: EXAMS ruxsati). Admin natijalari — `/admin/foundation` (Imtihonlar bo'limi).
- O'quvchi ilovasi: guruh ekranida «Yo'nalish testi» tabi (holat + tugma), yechish — `app/foundation/[gid].tsx` (yechayotganda orqaga qaytish yopiq).
  Umumiy `src/solver.tsx` (oylik imtihon ham shuni ishlatadi): ilova fonga o'tsa chiqish sanaladi. Mentor: guruh ekranida «Yo'nalish testi» tabi (EXAMS) — oyna (sana + SS:DD, Tashkent) va o'quvchilar natijasi; savollar banki faqat web.
- Bildirishnomalar (kind EXAM, `data.screen = 'foundation'`, id = guruh): oyna qo'yilsa/o'zgarsa — faol o'quvchilarga (vaqt bo'yicha dedupe);
  urinish yakunlansa (har qanday sabab) — ustoz + EXAMS ruxsatli yordamchilarga natija; 1-urinishdan 12 soat o'tib 70% olmaganlarga — «Qayta topshirish ochildi»
  (`sendFoundationRetakeNotices`, exam jobs); oyna yopilishiga ≤3 soat qolganda urinishi yo'q o'quvchilarga — «tugashiga oz qoldi» (`sendFoundationClosingNotices`). Bosilganda: o'quvchi ilovasi — `/foundation/:gid`, Mentor va web — guruh sahifasi.

## Xavfsizlik va ishlatish (2026-12-12, idrok-system bilan solishtirishdan)
- Login: akkaunt bloklanmaydi. Cheklov login (10) va IP (50) bo'yicha alohida, 15 daqiqalik oynada → 429 (`FailCounter`, `services/auth-rules.ts`).
  Foydalanuvchi bo'lmasa ham bcrypt ishlaydi, xato matni bitta (akkaunt borligi bilinmaydi). shortcut: hisoblagich xotirada (bitta API nusxasi).
  `User.failedLoginCount/lockedUntil` endi ishlatilmaydi.
- Ilova `app.ts` (listen va fon ishlarisiz), `index.ts` ishga tushiradi. `route-guard.test.ts` barcha route'larni yig'ib, `PUBLIC` ro'yxatidan
  tashqari har biri token'siz 401 berishini tekshiradi — yangi ochiq route faqat shu ro'yxatga sababi bilan qo'shiladi.
- Xato xabari: `lib/alert.ts` `alertError(where, err)` — 500 xatolar va fon ishlari, `ALERT_WEBHOOK_URL` (Slack/Discord), bir xil xato 10 daqiqada bir marta.
- Zaxira: `scripts/db-backup.sh`, `scripts/db-restore.sh` (faqat bo'sh bazaga), yo'riqnoma `docs/BACKUP.md`.
- CI: `.github/workflows/ci.yml` — gitleaks (`.gitleaks.toml`), lint, typecheck, test, web build, `pnpm audit` (ma'lumot uchun).

## Ota-onalar Telegram boti — 1-bosqich (2026-12-13)
- Ota-ona alohida rol emas: `ParentChat` (Telegram chat) ↔ `ParentLink` (o'quvchi, via CONTACT | CODE). Bitta chat — bir nechta farzand.
- Bog'lash: kontakt (faqat o'z kontakti, `contact.user_id === from.id`) → `StudentProfile.parentPhone` mos faol, ketmagan o'quvchilar;
  yoki admin bergan bir martalik kod (`ParentLinkCode`, 10 belgi, faqat HMAC xeshi, 72 soat, yangisi eskisini o'chiradi; xato kod — chat bo'yicha 5/15 daq).
- Admin o'quvchini saqlasa `resyncStudentParents` — CONTACT bog'lanishlar yangi ota-ona telefoniga moslanadi (eski raqam egasi uziladi). CODE tegilmaydi.
- Webhook `POST /telegram/webhook` (ochiq, `route-guard` PUBLIC): `X-Telegram-Bot-Api-Secret-Token` timing-safe, `TelegramUpdate` bilan idempotent (7 kun).
- Bot (`services/telegram/bot.ts`): /start [kod], kontakt, kod matni, /holat (balans, coin, shu oy davomati), /uzish, /yordam. Faqat shaxsiy chat. Matnlar `uz.parentBot`.
- `services/telegram/api.ts`: token bo'lmasa xabar `outbox`ga (lokal/test). Webhook'ni prod'da API har ishga tushganda o'zi o'rnatadi
  (`setupBot`, `services/telegram/setup.ts`; manzil `RENDER_EXTERNAL_URL` yoki `API_PUBLIC_URL`), qo'lda — `tg:setup [--check]`. Yo'riqnoma DEPLOY.md.
- Admin: O'quvchilar → «Telegram» (`components/parent-telegram-modal.tsx`): bog'langanlar, kod berish (bir marta ko'rinadi, t.me havola), uzish (ota-onaga xabar).

## Ustoz intizomi va o'z-o'zini belgilash — qarorlar (2026-12-13)
- Davomat, baho, uy vazifasi foizini ustoz faqat oxirgi 2 kun ichida kiritadi/o'zgartiradi (bugun + 2 kun oldin); undan eskisini faqat admin.
- Belgilanmagan darslar (davomat, baho, uy vazifasi) ustoz bosh sahifasida doim ko'rinadi; admin ustozlar intizomi hisobotini ko'radi.
- Lokatsiya bilan «keldim/ketdim» (keyingi bosqich): hozircha bitta filial (koordinata va radius admin sozlamasida, standart 150 m).
  O'quvchi «keldim» — davomat avtomatik «Keldi» (Face ID qoidasi kabi, ustoz tasdig'isiz). «Ketdim» — faqat filial hududidan TASHQARIDA bosiladi.
  Ustoz keldi/ketdi — jarima yo'q; kechikish ogohlantirishi, mezonini (necha daqiqa) admin sozlamada belgilaydi.

## Texnik eslatmalar (ustoz intizomi, A bosqich)
- Sof funksiyalar `@edex/shared` `utils/discipline.ts` (testlar shu yerda): `canEditDate` (`EDIT_WINDOW_DAYS` = 2), `pendingLessons` (dars kuni — jadval kuni,
  dam olish emas, guruh boshlangan, a'zosi bor, bugungi dars tugagan). Hamma kelmagan darsda faqat davomat so'raladi.
- Uy vazifasi: «berilmagan» — shu kuni `Homework` yoki `Assignment` yaratilmagan (createdAt, Tashkent kuni); «tekshirilmagan» — `Homework.date` = shu kun, natijasi yo'q.
- Server: `assertEditableDate(req, date)` (`routes/lms/access.ts`) — davomat, baho, uy vazifasi (yaratish, o'chirish, natija). Kelmagan (ABSENT) o'quvchiga baho — 400.
- `GET /teacher/pending` (oxirgi 7 kun, `editable`), `GET /admin/discipline?month=` (ustoz bo'yicha darslar va belgilanmaganlari), loader `services/discipline.ts`.
- UI: web `components/pending-lessons.tsx` (ustoz bosh sahifasi), Mentor `src/pending.tsx`, admin `/admin/discipline` («Ustozlar intizomi»).
- Push (`notify/tasks.ts`): davomat, baho, uy vazifasi berilmagan, tekshirilmagan — darsdan 30 daqiqa keyin, dedupeKey bilan; hamma kelmagan darsda faqat davomat.

## Texnik eslatmalar (keldim/ketdim, B bosqich)
- `BranchSettings` (bitta yozuv, id 1): koordinata (bo'lmasa — o'chiq), `radiusM` (standart 150), `teacherLateMinutes` (null — ogohlantirish yo'q).
  Admin: «Keldi-ketdi» (`/admin/checkins`) — sozlama («Joriy joylashuv» brauzerdan) va kun bo'yicha qaydlar. API `/admin/branch` (GET, PUT), `/admin/checkins?date=`.
- `POST /checkin {kind, latitude, longitude, accuracy, mocked}` — faqat TEACHER/STUDENT, vaqt server vaqti; `GET /checkin` — bugungi qaydlar.
  Qoidalar `@edex/shared` `utils/geo.ts` (testlar shu yerda): «Keldim» — hudud ichida, «Ketdim» — faqat tashqarida, aniqlik ≤100 m, Android `mocked` — rad. 2 daqiqada takror — yangi qayd yo'q.
- O'quvchi «keldim» — `autoMarkPresent` (Face ID bilan umumiy, `services/face/index.ts`): mos darsda "Keldi", manba `GEO`, mavjud belgi o'zgarmaydi.
- Ustoz: kunning birinchi «keldim»ida birinchi darsiga kechikish (`lateMinutes`, mezondan kam bo'lsa null). `runLateTeacherAlerts` (har 5 daqiqa):
  dars boshlanganiga mezon bo'ldi, «keldim» yo'q — adminlarga va ustozga TASK (kuniga bir marta). Jarima yo'q.
- Mobil: `src/checkin.tsx` (Mentor va o'quvchi ilovasida bir xil nusxa), bosh sahifada; `expo-location` (faqat ilova ochiqligida joylashuv). Web panellarda yo'q.
  shortcut: GPS'ni iOS'da soxtalashtirishni aniqlab bo'lmaydi (faqat Android `mocked`); kerak bo'lsa Face ID bilan solishtirish.

## Baho tarixi va baho uchun coin (2026-12-14)
- Coin qoidasi turlari: `GRADE` (darsdagi baho, `minPercent` = eng kam baho 1–5) va `HOMEWORK_RESULT` (uy vazifasi foizi, `minPercent` majburiy).
  Eng yuqori mos chegara beriladi (`pickExamCoinRule`). Admin formasida tekshiriladi (`ruleThresholdError`).
- `LessonGrade.coinTxId`, `HomeworkResult.coinTxId`: baho o'zgarsa eski coin bekor qilinib yangi qoida bo'yicha yoziladi, o'chirilsa — bekor
  (`services/score-coins.ts`, sof qoida `scoreCoinChange` — `coin-rules.ts`, testlar shu yerda). Vazifa o'chirilsa uning coinlari ham bekor.
- Har o'zgarish `AuditLog` (entity `Grade`, entityId = guruh, meta `{studentId, date|title, from, to}`); qiymat o'zgarmasa yozuv/push yo'q.
- Admin: `GET /admin/grade-log?month=&groupId=` → web `/admin/grade-log` («Baho tarixi»: kim, qachon, eski → yangi).

## Paketlar xavfsizligi (2026-12-15)
- zod 4 (3.x tuzatilmaydi). Tahrirlash sxemalari faqat `patchOf(schema)` bilan: zod 4'da `.partial()` default'larni qo'yadi
  (PATCH yuborilmagan maydonni, masalan `isActive`, qayta yozardi). `.partial()` ishlatilmasin. Testlar `shared/src/schemas.test.ts`.
- Xato matnlari: `z.config({ customError })` — yo'q maydon «To'ldirilishi shart»; param `{ error }` (`required_error` yo'q).
- Tranzitiv tuzatishlar `pnpm-workspace.yaml` `overrides`da (2026-12-24: `pnpm audit` toza). `@expo/fingerprint>minimatch` — Expo o'zi 11 ga o'tsa olib tashlansin.

## Ota-onalar Telegram boti — 2-bosqich (2026-12-15)
- Navbat: `ParentMessage` (har chatga bitta yozuv), `services/telegram/parents.ts`; har 5 s `sendQueued` (`startParentJobs`). Triggerda `later(parent…(…))`.
  Sof qoidalar `parent-rules.ts` (testlar shu yerda): 403 / chat yo'q → `ParentChat.blockedAt`, 429 → butun navbat kutadi, tarmoq/5xx → 5 urinish, 24 soatdan eskisi ketmaydi.
- Turlar `PARENT_NOTICE_KINDS`: ATTENDANCE, SCHEDULE (dars ko'chirilishi), PAYMENT (to'lov va qarz), EXAM, COIN. Ota-ona `/sozlama` bilan o'chiradi (`ParentChat.muted`, inline tugma — `callback_query`).
- Davomat: «Kelmadi», «Kechikdi»; «Keldi» — faqat Face ID/lokatsiya (vaqti bilan) yoki avvalgi xabarni tuzatish. 2 kundan eski sana uchun xabar yo'q.
- Davomat (qo'lda), to'lov va coin 2 daqiqa kechiktiriladi: shu orada bekor qilinsa/tuzatilsa xabar ketmaydi. Yuborilgan to'lov bekor bo'lsa — tuzatish xabari; coinda yo'q.
- Dars ko'chirilishi (`parentMove`, 2026-12-26): 2 daqiqa kechiktiriladi; shu orada bekor qilinsa xabar ketmaydi, yuborilgan bo'lsa — «dars asl vaqtida» tuzatishi (`wantsMove`).
- Coin: faqat ustoz/admin qo'lda bergani (davomat, baho, imtihon uchun avtomatik coin xabar qilinmaydi). Imtihon: oylik (yakunlanganda) va yo'nalish testi.
- Qarz eslatmasi: 5, 15, 25-kunlari 10:00–20:00 (Tashkent), kuniga bir marta (`dedupeKey`). `REMINDERS_DISABLED=1` bilan o'chadi.

## Mobil build (2026-12-15)
- `apps/mentor/eas.json` — o'quvchi ilovasidagi kabi: `preview` (APK), `production` (AAB). API manzili EAS muhitidagi `EXPO_PUBLIC_API_URL` (bo'lmasa localhost'ga ulanadi).
- Build'dan oldin: `npx expo install --check` va `npx expo export --platform android --platform ios` (Hermes bundle yig'ilishi) ikkala ilovada.
- Har `Text`/`TextInput`da `fontFamily` bo'lsin (`s.*` uslublarida bor; inline uslubda qo'lda) — aks holda tizim shrifti chiqadi.

## AI provayderi — OpenAI (2026-12-22)
- Claude o'rniga OpenAI Responses API (`openai` paketi, `OPENAI_API_KEY`). Umumiy qism `services/openai.ts`: `jsonFormat` (structured outputs, strict), `outputJson`/`outputText`
  (rad etilgan, kesilgan, bo'sh javob — null), `imagePart`, `store: false`. Fikrlash tokenlari `max_output_tokens`ga kiradi — limit kichik qo'yilmasin.
- Modellar `ai-config.ts`: vazifa va imtihon — `gpt-6.2-sol`, maslahat — `gpt-6-luna` (`AI_*_MODEL` bilan almashadi; yangi model narxi `PRICES`ga qo'shiladi).
- Imtihon Batch API: JSONL fayl (≤100 MB, 7 kunda o'chadi) → `/v1/responses`; natijasi yo'q ish to'g'ridan-to'g'ri qayta uriniladi.

## Login varaqasi (2026-12-23)
- Parollar faqat xesh holida: mavjud parolni eksport qilib bo'lmaydi. Varaqa tanlanganlarga YANGI parol beradi (sessiyalar yopiladi) va bir marta ko'rsatadi.
- `POST /admin/users/reset-passwords {userIds}` (≤100, faqat STUDENT/TEACHER, bitta tranzaksiya, audit `user.resetPassword` meta `{sheet: true}`).
- Web `components/login-sheet.tsx`: guruh sahifasi, Ustozlar, Yordamchi ustozlar. PDF — brauzerning chop etish oynasi (`#print-sheet`, globals.css), kutubxonasiz.

## Lug'at vositalari — 1-bosqich, ustoz (2026-12-23)
- Sof funksiyalar `@edex/shared` `utils/vocab.ts` (testlar shu yerda): `parseVocab` (qator: so'z - tarjima - misol; tab, tire, `=`, `;`), `vocabQuestions`
  (har so'zga 2 savol, 4 variant, ma'nodosh variantga tushmaydi, bor savol qaytarilmaydi).
- API (staff, LESSONS): `POST .../topics/:tid/vocab/bulk` (≤300, bor so'z o'tkaziladi), `POST .../topics/:tid/questions/generate {max, replace}`
  (chalg'ituvchilar guruhning butun lug'atidan), `GET .../units/sources`, `POST .../units/copy {fromGroupId, unitIds}` — manba guruhda ham staff bo'lishi shart.
- So'z tahrirlansa tuzilgan savollar o'zgarmaydi — «Eski savollarni o'chirish» bilan qayta tuziladi.

## Lug'at vositalari — 2-bosqich, o'quvchi (2026-12-23)
- `VocabProgress` (o'quvchi + so'z): `box`, `dueAt`. Qoida `reviewVocab` (`utils/vocab.ts`, testlar shu yerda): «Bilaman» — oraliq 1, 3, 7, 14, 30 kun
  (Tashkent kuni boshidan), «Bilmayman» — boshidan; muddati kelmagan so'z bosqichi oshmaydi. `box >= 3` (3 xil kun) — yodlangan.
- API: `POST .../vocab/:vid/review {known}` (faqat o'quvchi). `GET .../topics/:tid`: o'quvchiga so'zda `box`, `due`; ustozga `learners`. `GET .../units`: o'quvchiga mavzuda `due`.
- Talaffuz qurilma ovozi bilan (web — Web Speech, ilova — `expo-speech`), audio fayl yo'q. Til — `Course.language` (en, ru, de, ar; admin kurs formasi), bo'sh bo'lsa tugma chiqmaydi.
- Web `components/lms/vocab-cards.tsx`, ilova `src/vocab.tsx`.

## Avtomatik coin: to'lov muddati va vazifa bahosi (2026-12-23)
- Yangi qoida turi `PAYMENT_ON_TIME`: `minPercent` = oyning kuni (1–31, kun oxirigacha, Tashkent; qisqa oyda — oy oxirigacha). Bir nechta muddat bo'lsa eng ertasi beriladi.
  Shart: shu oy uchun oylik hisoblangan (>0) va muddatgacha oylik + eski qarz to'liq yopilgan. Shu oydagi qo'lda yozilgan qo'shimcha hisob (MANUAL) hisobga olinmaydi.
  Muddatidan keyin yaratilgan qoida o'sha oyga qo'llanmaydi. Sof qoidalar `coin-rules.ts` (`pickPaymentRule`, testlar shu yerda).
- `services/payment-coins.ts`: `syncPaymentCoins(month, studentId?)` — oyiga bir marta (`CoinTransaction.dedupeKey` = `pay:<o'quvchi>:<oy>`), takror chaqirish xavfsiz.
  Chaqiriladi (fon, `coinsLater`): to'lov, oyni hisoblash, sababli kun, hisobni bekor qilish, qoida saqlanganda. To'lov bekor qilinsa muddati buzilgan oy coini ham bekor bo'ladi;
  admin qo'lda bekor qilgan coin qayta berilmaydi. Ota-ona botiga xabar ketmaydi (avtomatik coin).
- `HOMEWORK_RESULT` endi platformadagi vazifa bahosiga ham (`Submission.coinTxId`, `applyScoreCoin`): baho o'zgarsa yangilanadi, vazifa o'chirilsa bekor bo'ladi.
- `EntityForm` maydonida `when(values)` — boshqa maydon qiymatiga qarab ko'rsatish (qoida turiga mos chegara maydoni).

## Konspektdan AI savol tuzish (2026-12-23)
- `POST /teacher/exams/:id/questions/generate {mode: 'TERMS' | 'AI', topicIds, max}` (standart TERMS — AI'siz). AI: bir so'rovda ko'pi bilan 30 ta savol, kalitsiz 409, AI javob bermasa 502.
- `services/exams/ai-questions.ts` (testlar shu yerda): savollar mavzularga teng bo'linadi, ≤10 talik parallel so'rovlar (web proxy 120 s kutadi, bizda 100 s).
  Bittasi yiqilsa qolganlari qo'shiladi. Yaroqsiz (bir xil variantli) va takror savollar tashlanadi, shuning uchun soni so'ralganidan kam chiqishi mumkin.
- Qisman o'tilgan mavzuning qolgan qismi (`leftover`) promptda `<not_taught>` — undan savol tuzilmaydi.
- Matn formulasiz saqlanadi (`fromText` emas): koddagi `$` va `[[` formula bo'lib ketmasin.
- Savollar to'g'ridan-to'g'ri imtihonga (qoralama) tushadi, ustoz tekshiradi. Model `AI_MODELS.questions` (`AI_QUESTIONS_MODEL`), sarf `AiReviewJob` kind EXAM_QUESTIONS → «AI xarajatlari».

## O'tilgan dars videosi (2026-12-28, foydalanuvchi qarori)
- Kurs rejasida video yo'q. Ustoz darsni o'tgach aynan shu darsga, faqat o'z guruhi uchun yuklaydi: `GroupLessonEdit.videoFileId` (reja darsi) yoki
  `GroupExtraLesson.videoFileId` (qo'shimcha dars). Hali o'tilmagan darsga yuklash 409 (`assertPassed`). Umumiy qism `services/lesson-video.ts`.
- API: `POST|DELETE /groups/:gid/plan/{lessons|extras}/:id/video`; tomosha `GET /groups/:gid/plan/:itemId/video-url` (o'quvchi — kelajakdagisi 404).
- «Ko'rdi» — o'quvchi videoni ijro etganda (`POST .../plan/:itemId/watched`), sahifa ochilganda emas. Yangi video yuklansa belgilar noldan (`resetViews`).
- Ko'rmaganlarni ogohlantirish: `POST /groups/:gid/views/remind {itemId}` (LESSONS ruxsati) — bir darsga bir o'quvchiga kuniga bir marta. Web: dars ichida «Ko'rdi n/t» → «Ogohlantirish».
- Bir kursdagi guruhlar bitta videoni ishlata oladi: «Boshqa guruhdan tanlash» (`GET .../plan/lessons/:id/videos`, `PUT .../plan/lessons/:id/video {fileId}`, `components/plan/video-pick.tsx`).
  Fayl nusxalanmaydi (`GroupLessonEdit.videoFileId` unique emas), oxirgi guruh voz kechganda o'chadi. Ustozga faqat o'z guruhlari videolari, adminga hammasi. Qo'shimcha darslarda yo'q.
- Videosi bor, lekin matni o'zgarmagan dars «O'zgartirilgan» hisoblanmaydi (`textEdited`); «Kurs rejasidagidek qilish» videoni o'chirmaydi.
- Reja qayta import qilinsa ustoz o'zgartirishlari, videolari, qo'shimcha darslar o'rni va hisobotlar mavzu nomi bo'yicha ko'chadi (`matchLessons`, `@edex/shared` `utils/plan.ts`, testlar shu yerda);
  nomi mos kelmaganiniki o'chadi, tasdiqda soni aytiladi.
- `StoredFile`ga yangi bog'lanish qo'shilsa `sweepOrphanFiles` shartiga ham qo'shilsin, aks holda fayl o'chib ketadi.
- Web yuklash holati komponentda emas, `lib/uploads.ts` da (kalit — endpoint): tab yoki sahifa almashsa ham davom etadi. Katta fayl — `FileButton background`:
  jarayon `UploadHost` kartasida, natija toast'da, sayt yopilsa brauzer ogohlantiradi. Sahifa yangilansa yuklash uziladi (davom ettirish yo'q).
- Ilovalar: o'quvchida pleyer (`GroupPlanView` `renderVideo`), Mentor'da faqat belgi (yuklash va ogohlantirish — web).

## Konspektni AI bilan boyitish va vazifa muddati (2026-12-24)
- Ixtiyoriy tugma dars muharririda (`lesson-editor.tsx`, `enrichUrl`): `POST /admin/courses/:id/plan/enrich` (admin) va `POST /groups/:gid/plan/enrich` (ustoz, qo'shimcha dars).
  Server saqlamaydi: natija muharrirga tushadi, «Oldingi holatga qaytarish» bor. Kalitsiz tugma ko'rinmaydi (API 409).
- «Qisqa darslarni boyitish» (admin reja sahifasi): konspekti 400 belgidan qisqa darslar, brauzerdan 3 tadan parallel va darhol saqlanadi; to'xtatish mumkin.
- `services/plan/enrich.ts` (testlar shu yerda): ustoz terminlari va izohlari hech qachon o'zgarmaydi (`mergeTerms`), matn ≤15 000 belgi. Model `AI_MODELS.planEnrich`
  (`AI_ENRICH_MODEL`), sarf `AiReviewJob` kind PLAN_ENRICH → «AI xarajatlari».
- Vazifa muddati: `GET /groups/:gid/assignments/next-lesson` (`nextLessonStart`, `utils/plan.ts`) — formada «Dars boshida / 1 soat / 3 soat / 1 kun oldin» tugmalari aniq `dueAt` qo'yadi
  (jadval keyin o'zgarsa surilmaydi). Kechikkan ish «Kechikdi» belgisi bilan qabul qilinadi.
- `DateInput` (`pickers.tsx`): yashirin input qiymatini faqat flatpickr yozadi (`defaultValue` o'zgarmaydi) — aks holda tashqaridan berilgan qiymat ko'rinmay qoladi.

## Yordam havolasi, PWA o'rnatish, tanishuv, AI xatolari (2026-12-25)
- «Parolni unutdingizmi?» (`/login`) → `t.me/<username>`. Username'ni admin «Sozlamalar» (`/admin/settings`) da kiritadi: `BranchSettings.supportTelegram`,
  `GET /auth/support` (ochiq), `PUT /admin/support`. Bo'sh bo'lsa faqat «Administratorga murojaat qiling» matni.
- PWA o'rnatish: `lib/install.ts` (`beforeinstallprompt` modul yuklanganda ushlanadi), `components/install-card.tsx` — bosh sahifada yopiladigan banner (admin, ustoz),
  profil/sozlamada doimiy karta. Brauzer o'zi o'rnata olmasa (iOS, Firefox) — bosqichma-bosqich qo'llanma.
- Tanishuv: `components/tour.tsx` (kutubxonasiz) — yoritilgan tugma, strelka, karta. Nishon — `data-tour` atributi, matn va qadamlar `uz.tour`. Mobilda menyu paneli o'zi ochiladi.
  Ko'rilgani qurilmada (`localStorage` `tour:<id>:<userId>`). `GROUP` — ustozning guruh sahifasi tablari. Yangi menyu bo'limi muhim bo'lsa `uz.tour.<rol>`ga qo'shiladi (kalit — href'ning 2-qismi).
- AI xatosi: `aiErrorText` (`services/openai.ts`) — mablag' tugagan, kalit xato, band, ulgurmadi; `alertError` bilan xabar ketadi.
  Imtihon savollarida bitta mavzuga ko'p savol ham ≤10 talik so'rovlarga bo'linadi (`groupParts`, `slice`).

## Admin joriy parollarni ko'radi (2026-12-25, foydalanuvchi qarori)
- `UserPassword` (faqat STUDENT/TEACHER): joriy parol AES-256-GCM bilan (`lib/secret-box.ts`, `FACE_SECRET_KEY`). Kirish tekshiruvi bcrypt'da qoladi; ADMIN paroli hech qachon saqlanmaydi.
- Parol yoziladigan har joyda `savePassword` / `passwordWrites` (`services/passwords.ts`) shu tranzaksiyada chaqirilsin, aks holda admin eskisini ko'radi.
  Eski foydalanuvchining paroli keyingi kirishida saqlanadi (`rememberPassword`). Kalit yo'q bo'lsa saqlanmaydi, sahifa ogohlantiradi; kirish buzilmaydi.
- `GET /admin/passwords` (parolsiz ro'yxat), `POST /admin/passwords/reveal {userIds}` (`no-store`, har biri audit `user.viewPassword`). Web `/admin/passwords`.
- «Login varaqasi» bo'limidagi «mavjud parolni eksport qilib bo'lmaydi» qoidasi eskirdi. Parol almashtirish formasida foydalanuvchiga administrator ko'rishi aytiladi.

## AI limitlari, dars jurnali (2026-12-25)
- AI haftalik limiti — so'rovlar soni (token emas), bir amal = bitta so'rov. Hafta dushanba 00:00 dan (Tashkent, `aiWeek`, `@edex/shared` `utils/ai-quota.ts`, testlar shu yerda).
  Standart: ustoz 40, o'quvchi 10 (`BranchSettings.aiTeacherWeekly/aiStudentWeekly`, null — cheksiz); istisno `User.aiWeeklyLimit` (null — standart, 0 — AI o'chiq). Admin cheklanmagan.
  Web `/admin/ai-limits`, API `/admin/ai-limits`, qoldiq `GET /me/ai-quota`.
- Yangi AI chaqiruvi `withAiQuota(userId, kind, targetId, call)` (`services/ai-quota.ts`) orqali bo'lsin: joy qulf bilan band qilinadi, AI yiqilsa qaytariladi; tugasa 429.
  Vazifada limit tugasa ish baribir qabul qilinadi (AI'siz, ustoz tekshiradi); qo'lda «AI tekshiruvi» 429, urinish ketmaydi. Oylik imtihon loyihasi o'quvchi limitidan yechilmaydi.
- Dars jurnali (`components/lms/journal.tsx`, guruhning birinchi tabi, staff): davomat, baho 1–5, uy vazifasi foizi, coin va tezkor uy vazifasi bitta ekranda; har bosish darhol saqlanadi.
  «Davomat» tabi — faqat oylik jadval. Havola: `?tab=journal&date=YYYY-MM-DD` («Belgilanmagan darslar» shunga olib boradi). Ruxsat — yordamchi `canDo` bo'yicha.
- Vazifa bahosi ro'yxatning o'zida (`Chips`, «AI taklifini tasdiqlash»); vazifadan nusxa olish, standart muddat — keyingi dars boshi, tayyor mezonlar (`uz.task.criteriaPresets`).
- Telefonda keng jadvalli `grid` doim `grid-cols-1` bilan yozilsin (aks holda sahifa yoyilib ketadi).
- O'quvchi baholari: guruhdagi «Baholar» tabi (web), `GET /groups/:gid/my-scores?month=` (faqat o'zi: baho va uy vazifasi foizi). Baho bildirishnomasi shu tabni ochadi (`NotificationData.tab`).

## Darsni vaqtincha ko'chirish (2026-12-25)
- `LessonMove` (slotId + fromDate @unique → toDate, vaqt, xona, sabab): faqat bitta dars o'zgaradi, haftalik jadval emas. Admin va guruh ustozi (yordamchi — yo'q).
- Dars kuni kerak bo'lgan HAMMA joyda `lessonsOn(slots, date)` / `sessionDates` (`@edex/shared` `utils/plan.ts`, testlar shu yerda) ishlatilsin, `s.weekday === …` yozilmasin;
  so'rovda slotga `moves: movesSelect`, kun bo'yicha qidiruvda `slotsOnDay(date)` (`lib/selects.ts`).
- To'lov: `lessonDates` — oy ichida ko'chirilsa yangi sana, boshqa oyga ko'chirilsa asl sana (oydagi darslar soni o'zgarmaydi; sababli kun ham asl sanaga yoziladi).
- API: `/groups/:gid/moves` (GET — a'zolar ham, `/options`, POST — qayta ko'chirish ham, DELETE), `GET /admin/schedule/moves`. Qoidalar `services/lesson-moves.ts`:
  davomat/baho qo'yilgan dars ko'chmaydi; guruhning boshqa darsi bor kun, dam olish kuni, band xona/ustoz — rad; ko'pi bilan 60 kun; asl vaqti o'tgach bekor qilinmaydi (qayta ko'chirsa bo'ladi).
- Bildirishnoma `SCHEDULE`: o'quvchilar, ustoz, darsni o'tadigan yordamchi; ustoz ko'chirsa — adminlarga ham.
- Web: `components/lesson-moves.tsx`; o'quvchi bosh sahifasida `WeekStrip` (shu hafta, soat chizig'isiz). Mentor'da ham ko'chiriladi va bekor qilinadi (`src/moves.tsx`, guruh ekrani; yordamchi faqat ko'radi). O'quvchi ilovasida faqat ko'rinadi.

## Vazifa qabulini yopish (2026-12-25)
- `Assignment.acceptLate` (standart true — kechikkan ish «Kechikdi» bilan qabul qilinadi). false — muddatdan keyin (muddatsizda darhol) topshirish, rasm o'chirish va AI tekshiruvi 409.
  Qoida bitta joyda: `submissionsClosed` (`@edex/shared` `utils/assignment.ts`, testlar shu yerda); serverda `openSubmission` tekshiradi. Ustoz baholashi yopilmaydi.
- Web: formada toggle, muddati o'tgan yoki muddatsiz vazifa kartasida «Qabulni yopish / ochish».

## Rollar birga, o'quvchi bildirishnomalari, e'lonlar (2026-12-25)
- Web sessiya har rolga alohida cookie: `edex_rt_{admin|teacher|student}` (`routes/auth.ts`). Bitta brauzerda uchta rol birga ochiladi; bitta rolda bitta akkaunt.
  Web `refresh`ga rolni manzildan yuboradi (`pathRole`, `lib/api.ts`), rol aytilmasa — birinchi yaroqli sessiya. Tablar orasida refresh Web Locks bilan navbatda.
  Eski `edex_rt` birinchi yangilashda rol cookie'siga o'tadi. `/login` kirgan odamni o'zi o'tkazmaydi — «Davom etish» tugmasi.
- O'quvchi bildirishnomani o'chira olmaydi: sozlama yo'q (web, ilova), API 403, `notify` o'quvchida `mutedNotifications`ga qaramaydi.
- E'lon (faqat admin, web «Chat» → «E'lon berish»): matn va/yoki rasm tanlangan guruhlar chatiga. Har guruhga alohida `ChatMessage`, `announcementId` bitta
  (birga o'chiriladi), rasm bitta fayl (`imageId`, kalit `chat/`). `services/announcements.ts`; bildirishnoma odamga bitta (dedupeKey `announcement:<id>`).
- API: `POST /chats/announcements/image`, `POST /chats/announcements`, `DELETE /chats/announcements/:id`. Chatda havolalar bosiladi (`splitLinks`, `@edex/shared` `utils/links.ts`).

## Test qulfi, qayta ochish, reja qulfi, statistika kartalari (2026-12-25)
- Test paytida (oylik va Foundation, umumiy `Solver`) web'da qolgan hamma narsa qulf va xira: `components/exam/use-exam-lock.ts` (`inert` + `[data-exam-locked]`),
  brauzerning «orqaga» tugmasi ushlanadi, bildirishnoma oynasi chiqmaydi. Ilovada `examLock` (`src/solver.tsx`): Android «orqaga» va push bosilishi ishlamaydi.
  Boshqa tab yoki dasturga o'tishni brauzer taqiqlay olmaydi — u chiqish hisoblanadi, 3-chisida test yakunlanadi (VIOLATION).
- Qayta ochish: ko'pi bilan 2 marta (`MAX_REOPENS`, `reopenError`, `@edex/shared` `utils/reopen.ts`, testlar shu yerda): 1-qayta ochish — ustoz yoki admin, 2-si — faqat admin.
  Ustoz faqat qoidabuzarlikdan keyin ochadi; qatnashmaganga — admin. Qolgan vaqt, savollar va javoblar saqlanadi, chiqishlar soni noldan.
  API: `POST /teacher/exams/:id/retakes`, `POST /groups/:gid/foundation/students/:sid/reopen` (`FoundationAttempt.reopens`).
- O'quvchiga oylik imtihon holati va vaqti qayta ochilgani bo'yicha ko'rinadi (`studentWindow`, `services/exams/rules.ts`): guruh imtihoni yakunlangan bo'lsa ham «O'tmoqda» yoki «Rejalashtirilgan».
- Foundation'ning 12 soatlik qayta topshirishi qoladi, lekin qoidabuzarlik bilan yopilgan urinishga berilmaydi — uni faqat ustoz/admin ochadi.
- O'quvchiga kelajakdagi dars mavzusi, matni, termini va videosi API'dan ham ketmaydi (`lockedItem`, `services/plan/core.ts`) — faqat raqami va sanasi, qulf bilan.
- Statistika raqami oddiy kartada yozilmaydi: web `components/stat-card.tsx` (`StatCard`, `shareTone`), ilovalarda `src/stat.tsx` (ikkalasida bir xil, faqat shrift farq qiladi).

## Arab tili (2026-12-25)
- Shrift: web — Noto Naskh Arabic (`src/app/fonts`, `EdEx Arabic`, `unicode-range` — faqat arab harflariga, sahifada arabcha matn bo'lsa yuklanadi). Yangi shrift to'plami qo'shilsa
  `"EdEx Arabic"` birinchi yozilsin. O'quvchi ilovasida — `src/arabic.tsx` (`arabicStyle`, `mixed`); Mentor'da va konspektda telefonning o'z shrifti.
- Yo'nalish: `dir="auto"` ishlatilmaydi («كتاب» tarjimasi qaysi? teskari chiqadi). Web'da foydalanuvchi matniga `textAttrs(matn)` (`lib/bidi.ts`), ilovada matn `bidi()` bilan.
  Sof funksiyalar `@edex/shared` `utils/arabic.ts` (testlar shu yerda). Arabchada kursiv, harf oralig'i va bir xil kenglikdagi shrift yo'q.
- Lug'at importi: arabcha raqam (١.), `؛`, ko'rinmas belgilar va "kitob - كتاب" (teskari) qator tushuniladi. `vocabKey`: harakati boshqa so'z — alohida so'z.
- Talaffuz va arabcha import namunasi uchun kurs formasida til «Arab» tanlangan bo'lishi kerak (`Course.language = 'ar'`).

## Lidlar doskasi (2026-12-25)
- Rejadagi bosqichlar: 1) doska (shu bo'lim); 2) saytdan ariza va voronka hisoboti; 3) xavfli o'quvchilar, ketish sabablari, qarzdor bilan aloqa; 4) xodimlar vazifalari va lavozimlar.
- Model: `LeadStage` (ustun, admin o'zgartiradi), `Lead` (OPEN — doskada, WON, LOST), `LeadEvent` (izoh va har o'zgarish — hisobot manbasi, shuning uchun lid o'zgarsa `logLead` chaqirilsin).
- API `/admin/leads` (faqat admin), `services/leads.ts`. Tartib o'zgartiradigan amallar `lockBoard` bilan, lidni o'zgartiradiganlari `openLead` (FOR UPDATE, yopilgan — 409) bilan.
  Joylash qoidasi `placeBefore` (`@edex/shared` `utils/leads.ts`, testlar shu yerda) — doska va serverda bir xil.
- Yo'qotishda sabab majburiy («Boshqa» — izoh ham). Ustun o'chirilsa lidlari birinchi ustunga o'tadi.
- Aylantirish (`convertLead`) bitta tranzaksiyada: o'quvchi (`createStudent`, `services/users.ts` — admin formasi bilan umumiy) + guruh. Shu raqamli o'quvchi bo'lsa yangi akkaunt ochilmaydi, o'sha qo'shiladi.
- Birinchi dars sanasi faqat guruhning haqiqiy dars kunlaridan (`leadGroups`: ko'chirishlar, dam olish kunlari, bugungi tugagan dars hisobda).
- Mas'ul — admin yoki ustoz; ustoz lidlar bo'limini ko'rmaydi, unga ism va raqam bildirishnomada boradi.
- Web: `components/leads/*`, surish — `@dnd-kit` (sichqoncha, barmoq bosib turib, klaviatura). Telefonda bitta ustun ko'rinadi, bosqich lid oynasidan ham almashadi.

## Saytdan ariza va voronka hisoboti (2026-12-26)
- Ochiq sahifa `/ariza?manba=instagram` (`app/ariza`, `components/leads/apply-form.tsx`): standart o'chiq (`BranchSettings.leadFormEnabled`), admin «Lidlar → Ariza havolasi»da yoqadi
  va har manba uchun alohida havola oladi. Noma'lum manba — SITE.
- API `GET|POST /apply` (tokensiz, `route-guard` PUBLIC). Cheklov 15 daqiqada: raqam 3, IP 30 (`FailCounter`); IP — `CF-Connecting-IP` (Render'da `req.ip` Cloudflare manzili bo'lib chiqadi); `website` — bot tuzog'i (201 qaytadi, yozilmaydi).
  Javob raqam bazada borligini bildirmaydi. Shu raqam va ismli ochiq lid bo'lsa yangisi ochilmaydi, ariza tarixiga yoziladi (`applyLead`, hodisa `APPLIED`). Adminlarga TASK bildirishnoma.
- Hisobot `GET /admin/leads/report?months=1|3|6|12` (`leadReport`): shu davrda QO'SHILGAN lidlar taqdiri; faqat «Oylar kesimida» yopilgan sanasi bo'yicha ham sanaydi.
  Voronka — `leadFunnel` (`@edex/shared` `utils/leads.ts`, testlar shu yerda): lid eng uzoq borgan bosqichi (`LeadEvent.toStageId`) va undan oldingilarda sanaladi, WON — hammasida.

## Dars jadvali: xona × soat (2026-12-26)
- `/admin/schedule`: kun / «Toq kunlar» (Du, Ch, Ju) / «Juft kunlar» (Se, Pa, Sh) — xona × soat (`components/schedule/room-grid.tsx`), «Hafta» — `WeekCalendar` (quyida). Telefonda — xonalar bo'yicha ro'yxat.
- Surish — boshqa xona/vaqt, chetidan tortish — davomiyligi (15 daqiqa qadam). Qo'yib yuborilganda hech narsa saqlanmaydi: `SlotModal` ochiladi (qaysi kunlar, xona, vaqt; «Faqat bir marta» → `LessonMove`).
- `PATCH /admin/schedule {ids, startTime, endTime, roomId}` — bitta guruhning bir nechta kuni birga yoki hech biri; audit `schedule.update`; ustoz, yordamchi va o'quvchilarga SCHEDULE.
  Hafta kuni o'zgartirilmaydi: o'tgan darslar, kurs rejasi va to'lov jadval kunlaridan hisoblanadi. Guruhning o'z xonasi tanlansa slotda `roomId = null`.
- Sof funksiyalar `@edex/shared` `utils/schedule.ts` (testlar shu yerda): `findConflicts` (server va web bir xil), `mergeSlots`, `lanesOf`, `dragTimes`, `busyShare` (bandlik 08:00–20:00 oralig'ida).
- Excel: `GET /admin/schedule/export` (`services/schedule-excel.ts`) — butun doimiy jadval, filtr va vaqtincha ko'chirishlarsiz: xona × kun (A4 yotiq) va ro'yxat varaqlari.
- Rang — kurs bo'yicha (`courseTones`). `ScheduleItem.group`da `students` (faol) va `held` (jadval bo'yicha o'tgan darslar).

## Hafta jadvali: darsni boshqa kunga surish (2026-12-26)
- Kun × soat, aniq sanalar bilan (`components/schedule/week-calendar.tsx`): admin — `/admin/schedule` «Hafta», ustoz — `/teacher/schedule`. Surilsa faqat o'sha dars ko'chadi (`LessonMove`);
  doimiy hafta kuni surish bilan o'zgarmaydi. Asl joyiga surilsa ko'chirish bekor bo'ladi. Telefonda — kunlar ro'yxati, ko'chirish oynasi bosib ochiladi.
- Suriladigan jadval asosi umumiy — `components/schedule/time-grid.tsx` (`TimeGrid`: qator — xona yoki kun). Yangi surish mantiqi shu yerga yozilsin.
- API: `GET /admin/schedule/week?date=`, `GET /teacher/schedule/week?date=` (`weekView`, `services/lesson-moves.ts`). Ustozga `lessons` — faqat o'z va yordamchi bo'lgan guruhlari,
  `all` — hamma darslarning vaqti, xonasi va guruh nomi (band vaqtni ko'rsatish uchun). `locked` — nega ko'chmasligi (marked, started, old, notOwner).
- To'qnashuv: `moveClash` (`@edex/shared` `utils/schedule.ts`, testlar shu yerda) — faqat darrov ko'rsatish uchun, yakuniy tekshiruv serverda (`moveLesson`).
- `lessonsOn` ko'chirilgan darsda `movedFrom` (asl sana) qaytaradi.

## Admin bosh sahifasi (2026-12-26)
- LC UP bilan solishtirishdan keyingi reja: 1) dashboard (shu bo'lim); 2) xavfli o'quvchilar, ketish sabablari, qarzdor bilan aloqa; 3) o'quvchi sahifasi va umumiy qidiruv;
  4) hisobotlar (kurs daromadi, chegirma, to'ldirilganlik, ustoz samaradorligi, Excel); 5) reja va fakt, lavozimlar, vazifalar, chek.
- `GET /admin/stats?from&to` (`services/dashboard.ts`; berilmasa — shu oy boshidan bugungacha, ko'pi bilan 366 kun). Karta ortidagi odamlar: `GET /admin/stats/people?kind=` (`STAT_PEOPLE_KINDS`, ≤200 qator).
- Davr funksiyalari `@edex/shared` `utils/period.ts` (testlar shu yerda): `presetPeriod`, `previousPeriod` (kun va hafta — 7 kun oldingisi; oy boshidan — oldingi oyning shu kunigacha;
  boshqasi — oldingi shuncha kun), `periodRange`, `percentChange` (oldingisi 0 bo'lsa null).
- Dashboard sonlari bitta SQL'da yig'iladi (`periodCounts`, `nowCounts`): prod'da baza ulanishlari kam, har alohida so'rov navbat kutadi. Yangi son shu so'rovlarga ustun bo'lib qo'shilsin.
  Xom SQL'da vaqt faqat `ts()` bilan (Date parametr sessiya mintaqasiga bog'liq), karta va ro'yxat qoidasi umumiy (`leftSql`, `firstPaidSql`).
- «Guruhdan chiqqan» — faol guruhda qolmaganlar (guruhdan guruhga o'tgan hisoblanmaydi). Faol o'quvchi, qarz, guruhlar va to'ldirilganlik — hozirgi holat, davrga bog'liq emas («hozir»).
- `StatCard`: `delta` (oldingi davr; `down` — kamayishi yaxshi), `href` / `onClick`. Ro'yxat sahifalari havoladagi filtrni oladi: `CrudPage` (`?status=`, `?month=`), lidlar (`?tab=WON`).

## Tezlik qoidalari (2026-12-26)
- Hozirgi serverlar (Render, Neon, Vercel) vaqtincha, faqat sinov uchun: ulardagi kechikish hisobga olinmaydi. Mezon — lokalda, 1000 o'quvchi va bir yillik ma'lumotda javob ≤100 ms.
- Siklda so'rov yo'q (`Promise.all(rows.map(async …prisma…))` ham): ro'yxat uchun bitta so'rov va `groupBy` (`lib/group-by.ts`).
  Ko'p guruh yoki imtihonga — `groupPlans`, `examRosters`, `computeResultsOf` (bittalik `groupPlan`, `examRoster`, `computeResults` shularni chaqiradi).
- Prisma ichki `take: 1` va `_count` butun bog'langan jadvalni o'qiydi: oxirgi yozuv — SQL `LATERAL` (`chatTails`), bor-yo'qligi — `some: {}`.
- Yig'indi va o'rtacha bazada hisoblanadi, yozuvlar xotiraga yuklanmaydi. Yangi filtr yoki tartib ustuni katta jadvalda bo'lsa — `@@index`.

## Ketish xavfi, ketish sabablari, qarzdor bilan aloqa (2026-12-26)
- Guruhdan chiqarish va «Ketgan» holati faqat `leaveStudent` (`services/retention.ts`, `POST /admin/students/:id/leave`) orqali, sabab majburiy (`LEAVE_REASONS`, «Boshqa» — izoh ham).
  `StudentLeave` — har guruhga bitta yozuv. `PATCH` bilan LEFT qilinmaydi (400); ketgan o'quvchi guruhga qo'shilsa holati o'zi ACTIVE bo'ladi.
- Xavf: `riskOf` (`@edex/shared` `utils/retention.ts`, testlar shu yerda), belgilari bitta SQL'da — `riskScores` (30 kun: ketma-ket ≥3 yoki 40% qoldirish, baho, uy vazifasi, oxirgi imtihon,
  o'tgan oylardan qarz). Sababli kunlar hisobga olinmaydi. Ball ≥2 — ro'yxatda, ≥4 — yuqori xavf.
- Suhbatlar jurnali `StudentContact` (`GET|POST /admin/students/:id/contacts`), tahrirlanmaydi. Va'da holati (`promiseState`) — oxirgi PROMISED yozuvi bo'yicha: «ko'tarmadi» uni bekor qilmaydi,
  undan keyingi istalgan to'lov yopadi.
- Ketganlar hisoboti (`leftReport`): hozir faol guruhda o'qiyotganlar va TRANSFER kirmaydi, FINISHED alohida; bitta o'quvchi bir marta (oxirgi sababi).
- Web: `/admin/retention`, `components/retention/*`. Hisobot qismlari umumiy — `components/report-parts.tsx` (`Pills`, `Section`, `BarRow`). `CrudPage` `iconActions` — qatorda amal ko'p bo'lsa faqat ikonkalar.

## O'quvchi sahifasi va umumiy qidiruv (2026-12-26)
- `/admin/students/:id` — o'quvchi haqida hammasi: tepada aloqa raqamlari, xavf belgilari, amallar, balans va coin; tablar `?tab=`: O'qish (standart), `finance`, `contacts`.
  O'quvchi ismi chiqadigan admin ro'yxatlari shu sahifaga olib borsin (moliya ro'yxatlari — `?tab=finance`). Eski `/finance` sahifasi yo'q.
- API (`services/student-page.ts`): `GET /admin/students/:id/overview`, `.../activity?month=` (davomat, baho, uy vazifasi kun va guruh bo'yicha). `riskScores(studentId)` — bitta o'quvchi uchun.
- O'quvchi formasi umumiy — `components/student/form.ts` (ro'yxat va sahifa).
- Qidiruv: `GET /admin/search?q=` (≥2 belgi, har turdan ≤6, `services/search.ts`): o'quvchi (ota-ona raqami bilan ham), guruh, ustoz, ochiq lid. Sahifalar menyudan, brauzerda qidiriladi.
  Web `components/global-search.tsx` — faqat admin, ⌘K / Ctrl+K; boshqa oyna ochiq bo'lsa ochilmaydi. Natija havolalari: `CrudPage` `?q=`, lidlar `?open=<id>`.
- `personSearch`: harfli so'zdagi raqam («EN-1») telefon deb qidirilmaydi.

## Oylik hisobotlar (2026-12-26)
- `/admin/reports` (`?tab=courses|discounts|fill|teachers`), API `GET /admin/reports?month=` va `/export` (Excel, 4 varaq). `services/reports.ts`, `reports-excel.ts`, web `components/reports/*`.
- Kurslar: tushgan — shu oyda qabul qilingan to'lovlar (`paidAt`), hisoblangan — shu oy uchun yozilgan (`Charge.month`). «Markazda qolgan» = tushum − ustoz ulushi (xarajat, bonus, jarimasiz).
- Chegirma summasi hisobdan tiklanadi (`discountLoss`, `finance-rules.ts`, testlar shu yerda). 100% imtiyozga `Charge` yozilmaydi — u bugungi a'zolik va guruhning hozirgi narxidan hisoblanadi.
- To'ldirilganlik — hozirgi holat, oyga bog'liq emas; sig'im guruhga biriktirilgan xonadan.
- Ustozlar: ball `teacherRatings` dan (u endi ko'rsatkichlarni ham qaytaradi); tushum va ulush — to'lov paytidagi ustozga (oylik bilan bir xil), qolgani — guruhning hozirgi ustoziga.

## Xodimlar vazifalari (2026-12-26)
- LC UP rejasining 5-bosqichi alohida PR'larga bo'lindi: 1) xodimlar vazifalari (shu bo'lim); 2) to'lov cheki; 3) reja va fakt; 4) lavozimlar va ruxsatlar.
- `StaffTask` — admin xodimga (admin, ustoz, yordamchi) bergan ish; o'quvchi vazifasi (`Assignment`, `services/tasks`) bilan aralashtirilmasin. Bir necha kishiga berilsa — har biriga alohida yozuv.
  Muddat (`dueDate`) majburiy — sana, kun oxirigacha; keyin tahrirlashda o'tgan sana ham mumkin.
- API: `/admin/tasks` (GET `?done=`, POST, PATCH, DELETE), `GET /tasks` (o'ziniki: bajarilmagan va bugun bajarilgan), `PUT /tasks/:id/done` (ustoz — faqat o'zinikini, admin — hammanikini).
- Bildirishnoma TASK, `data.screen = 'tasks'`: berilganda — xodimga, bajarilganda — bergan odamga, muddat kuni 9:00 dan — bajarmaganga bir marta (`runStaffTaskReminders`).
- Web: `/admin/tasks`, `components/staff-tasks.tsx` (`TaskLine`, ustoz bosh sahifasida `MyTasks`); Mentor — `src/tasks.tsx`. Muddati o'tganlari admin bosh sahifasida «E'tibor kerak»da.

## To'lov cheki (2026-12-26)
- `Payment.number` — ketma-ket chek raqami (`autoincrement`); bekor qilingan to'lov raqami qayta ishlatilmaydi, orada bo'sh raqam qolishi mumkin.
- `GET /admin/finance/payments/:id/receipt` (`paymentReceipt`). Balans chekda ochilgan paytdagi holat bo'yicha, sanasi yoziladi. Bu ichki chek, fiskal emas.
- Web `components/receipt-modal.tsx`: to'lov saqlangach o'zi ochiladi (To'lovlar, o'quvchi sahifasi), keyin «Chek» tugmasi bilan; bekor qilinganida tugma yo'q.
- Chop etish umumiy: `printSheet(nom)` (`lib/print.ts`) va `#print-sheet` (globals.css). Chek eni 72 mm — 80 mm li printerga ham, A4 ga ham sig'adi.
- `CrudPage` `onCreated` — yangi yozuv saqlangach chaqiriladi.

## Reja va fakt (2026-12-26)
- `MonthPlan` (oy — kalit): tushum va yangi o'quvchilar rejasi, markaz bo'yicha bitta; null — reja qo'yilmagan. Fakt saqlanmaydi, `planRows` (`services/reports.ts`) hisoblaydi —
  bosh sahifadagi «Tushum» va «Yangi o'quvchilar» bilan bir xil qoida (biri o'zgarsa ikkinchisi ham o'zgartirilsin).
- API: `GET /admin/reports/plan?month=` (shu oy va oldingi 5 oy), `PUT /admin/reports/plan/:month` (to'liq almashtiradi, audit `monthPlan.set`).
- Holat — `planProgress` (`@edex/shared` `utils/period.ts`, testlar shu yerda): bajarilgan ulush oyning o'tgan kunlari ulushidan kam bo'lsa — orqada (sariq), oy tugab yetmasa — qizil.
- Web: `/admin/reports?tab=plan`; bosh sahifadagi «Shu oy rejasi» faqat reja qo'yilganda ko'rinadi va tanlangan davrga bog'liq emas (`components/reports/plan.tsx`).

## Lavozimlar va ruxsatlar (2026-12-26)
- Rol ADMIN bo'lib qoladi, cheklov — `AdminProfile` (lavozim + `permissions`). DIRECTOR — cheklovsiz; profili yo'q admin — hech narsa. Migratsiya mavjud adminlarni direktor qiladi.
  Yangi admin faqat `AdminProfile` bilan yaratilsin. Tekshiruv — `adminCan(user, ...ruxsat)`, `isDirector` (`@edex/shared` `enums.ts`, testlar shu yerda); lavozim faqat boshlang'ich ruxsatlarni beradi (`POSITION_PRESETS`).
- `/admin/*` yopiq (`adminGate`): yangi route `services/admin-access.ts` jadvaliga yozilmasa hech kimga ochilmaydi, `route-guard.test.ts` ham yiqiladi.
  `/admin` dan tashqarida — `adminNeeds` (`app.ts`): guruh ichi STUDY, imtihon EXAMS, chat CHAT; guruh ichidagi imtihon va coin — `need()` / `canDo`.
- Faqat direktor: xodimlar, parollar, sozlama va filial, AI limiti va xarajati, savol chegaralari, oy rejasi, admin parolini tiklash.
  To'lovni bekor qilish, chegirma va sababli kun — FINANCE (PAYMENTS yetmaydi). Foyda ko'rinadigan bosh sahifa — REPORTS; ruxsatsiz xodimga o'z vazifalari va bo'limlari chiqadi.
- Adminlarga bildirishnoma `adminIds(ruxsat)` bilan. Ruxsat har so'rovda bazadan o'qiladi — o'zgarishi darhol ishlaydi (menyu sahifa yangilanganda).
- Web: `/admin/staff`; sahifalar va ularning ruxsati bitta joyda — `lib/admin-pages.ts` (menyu, qidiruv, `canOpen`). Server jadvali o'zgarsa u ham o'zgartirilsin.

## Kurs rejasi hajmi (2026-12-26)
- `GET /groups/:gid/plan` da konspekt va terminlar yo'q; dars ochilganda `GET /groups/:gid/plan/:itemId` (`PlanLessonText`; o'quvchiga kelajakdagisi 404).
  `groupPlan` / `groupPlans` matn yuklamaydi: serverda kerak bo'lsa `lessonTexts(groupIds, ids)` (`services/plan/core.ts`).

## Ommaviy yozuv va kutish sahifasi (2026-12-27)
- Tranzaksiya ichida siklda yozilmasin (`for … await tx.x.create`): baza uzoqroq bo'lsa Prisma'ning 5 soniyalik chegarasi tugaydi va hammasi qaytariladi.
  Ko'p yozuv — `createMany`, bog'liq yozuvlar uchun id oldindan `randomUUID()` (`insertQuestions`, `finalizeExam`).
- `finalizeExam` avval holatni band qiladi (FINISHED), keyin natija va coin yozadi — ikki marta chaqirilsa coin takrorlanmaydi.
- Boshlanishini kutayotgan imtihon va yo'nalish testi sahifasi vaqti kelganda o'zi ochiladi: `pollUntil` (`@edex/shared` `utils/waiting.ts`, testlar shu yerda), web va ilovada.

## Test ekrani va loaderlar (2026-12-27)
- Test yechishda ekranda bitta savol (web va ilova `Solver`): faqat «Oldingi / Keyingi» bilan yuriladi. EdexTest kabi (foydalanuvchi qarori): savol tanlab o'tilmaydi, javobsiz «Keyingi» ishlamaydi, «Yakunlash» faqat oxirgi savolda; sahifa yangilansa birinchi javobsiz savoldan.
  Savol va variantlar tartibi har o'quvchida har xil — serverda (`buildOrder`, Foundation'da urinish snapshot'i).
- Loaderlar: web `components/loaders.tsx`, ilovalarda `src/loaders.tsx` (ikkalasida bir xil nusxa). Sahifa va ro'yxat — kontent shaklidagi `Skeleton kind=…`;
  shakli noma'lum joyda va ilova ochilayotganda — ingichka chiziq (`Spinner` / `Loading`); tugma ichida — `DotsLoader` / `Dots`. `animate-spin`, `ActivityIndicator` ishlatilmaydi.

## Jurnal tugmalari, scroll, surib ko'chirish (2026-12-28)
- Davomat, baho va foiz belgilangach faqat tanlangan tugma qoladi, bosilsa hamma variant qayta ochiladi: web `useCollapse` (`components/lms/journal.tsx`), Mentor — davomat.
- Scroll uslubi butun web uchun bitta joyda — `globals.css` (`::-webkit-scrollbar`), alohida klass yozilmaydi; `tablist` qatorida chiziq ko'rinmaydi (yashil «kapsula»).
  Ilovalarda har `ScrollView`/`FlatList`da `showsVerticalScrollIndicator={false}` (gorizontalda `showsHorizontal…`).
- `ring` li qatorlar `overflow-y-auto` ichida bo'lsa ro'yxatga `-mx-1 p-1` beriladi, aks holda cheti kesiladi.
- Guruh sahifasidagi «Darsni ko'chirish» — shu guruhning hafta jadvali (`WeekCalendar`, `Modal full`). Surib tanlangan sana va vaqt qayta yozilmaydi; darsni bosib (telefonda ham) forma ochiladi.

## Darslar rejadan, ustoz tahriri, guruh rejasi (2026-12-28)
- Alohida «Darslar» bo'limi yo'q: darslar kurs rejasi va jadvaldan o'zi chiqadi. «Eski darslar» tabi va uning API'si olib tashlangan (2026-12-28);
  `Lesson` jadvali va fayllari bazada qolgan, lekin hech qayerda ko'rinmaydi.
- `GroupLessonEdit` (guruh + reja darsi): ustoz mavzu, konspekt va terminni faqat o'z guruhi uchun o'zgartiradi, o'tilgan darsga video yuklaydi. Faqat rejadan farq qilgan maydon saqlanadi
  (null — rejadagidek, admin yangilasa u ham yangilanadi). API `PUT|DELETE /groups/:gid/plan/lessons/:id`. DELETE — matnni kurs rejasidagi holatga qaytarish.
- Bitta reja darsining matni guruhlarda har xil bo'lishi mumkin: serverda matn faqat `lessonTexts` orqali olinadi, `PlanLesson.content` to'g'ridan-to'g'ri o'qilmaydi.
- Kursda reja bo'lmasa ustoz guruh rejasini tuzadi — bu `GroupExtraLesson` yozuvlari (`position`): `POST .../plan/parse`, `.../extras/import` (oxiriga qo'shadi), `.../extras/reorder`.
  Kurs rejasi keyin kiritilsa ular rejadan keyinga tushadi (admin sahifasida ogohlantirish, `ownPlanGroups`).
- «Ko'rdi» reja darslarida ham: matnli dars ochilganda, videolisi video ijro etilganda (`markViewed`). `ContentView` guruh bo'yicha ham alohida.
- Mentor'da mavzu va konspekt tahrirlanadi; termin, video, fayldan yuklash va tartib — faqat web.

## Sahifalash (2026-12-28)
- Web: raqamli `Pagination` (`components/pagination.tsx`) — ro'yxatdan keyingi qo'shni element qilib qo'yiladi, bitta sahifaga sig'sa ko'rinmaydi. To'liq yuklanadigan ro'yxatga `usePaged(items, filtr)`.
- Ilovalar: `src/feed.tsx` (ikkalasida bir xil nusxa) — `useFeed` + `Feed`, pastga yaqinlashganda keyingi sahifa yuklanadi.
- API: vaqt o'tishi bilan o'sadigan ro'yxat `paged()` bilan (standart 20 ta), `take: 100` kabi jim chegara qo'yilmaydi. Tartib oxirida doim `id` bo'lsin —
  aks holda vaqti bir xil yozuvlar (ommaviy yozuv) sahifalar orasida takrorlanadi yoki tushib qoladi.
- Chat: yuqoriga aylantirilganda eski 50 ta xabar (`before`). So'rov yangilanganda ular `mergeMessages` bilan saqlanadi (`@edex/shared` `utils/paging.ts`, testlar shu yerda).

## Ustoz paneli qulayligi (2026-12-28)
- Dam olish kuni hamma joyda hisobga olinadi: dars eslatmasi, Face ID va lokatsiya belgisi, davomat oyi, ustoz va o'quvchi bosh sahifasi. Klientda sanalar — `GET /me/holidays`
  (web `useHolidays`). Jadvaldan dars kunini chiqaradigan yangi kod `Holiday`ni ham tekshirsin.
- Davomatda tanlangan belgi qayta bosilsa olib tashlanadi (`status: null`): yozuv o'chadi, coin bekor bo'ladi, ota-onaga hali ketmagan xabar yuborilmaydi.
- «Vazifa berilmagan» — keyingi dars kunigacha istalgan kuni berilgan vazifa hisoblanadi (`homeworkState`, `@edex/shared` `utils/discipline.ts`, testlar shu yerda). Davomat muddati o'tsa ham berish mumkin.
- Ustoz bosh sahifasi: `TodayLessons` (bugungi darslar, bosilsa jurnal), `PendingLessons` (muddati o'tganlari yig'ilgan), `ToGrade` (`GET /teacher/to-grade`; `?tab=assignments&open=<id>` topshiriqlarni ochadi).
- Baholar tabi ustozda ham: `GET /groups/:gid/scores?month=` va `/scores/:sid?month=` (GRADES). O'quvchi bosh sahifasi: `GET /student/todo` (topshirilmagan vazifalar, oxirgi 5 baho).
- Ustoz jadvalida dars bosilsa — «Jurnalni ochish / Darsni ko'chirish» (`WeekCalendar groupHref`); surish avvalgidek.
- Til kursi vazifasi: standart — matn va rasm; Zip, GitHub va Flag ko'rinmaydi. Imtihon savollari unit lug'atidan ham tuziladi (`plan-topics` da `kind: 'unit'`, faqat TERMS usuli).
- Imtihon qadamlari (`examSteps`, web `editor-tabs.tsx`) serverdagi `/schedule` tekshiruvini takrorlaydi — biri o'zgarsa ikkinchisi ham o'zgartirilsin.
- O'quvchilar ro'yxati ustoz tomonida ism bo'yicha tartiblanadi va hamma joyda «Ism Familiya» ko'rinadi.

## Lidlar tarixi va lidga qaytarish (2026-12-28)
- «Tarix» tabi (`/admin/leads?tab=HISTORY`, `components/leads/history.tsx`): barcha lidlar bo'yicha `LeadEvent` lentasi. API `GET /admin/leads/history?q&kind&month`.
- Lidlarga qaytarish — `returnToLeads` (`services/leads.ts`): YANGI lid ochiladi (birinchi ustun, `studentId` bilan, hodisa `RETURNED`), eskisi WON bo'lib qoladi — o'tgan oylar hisoboti o'zgarmaydi.
  Doskada ochiq lidi bo'lsa ikkinchisi ochilmaydi. Ochiq lidda `student` bor — «Qaytgan o'quvchi» belgisi; guruhga qo'shilsa o'sha akkaunt ishlatiladi.
- Ikki joydan: ketish oynasidagi toggle (`toLead`, `POST /admin/students/:id/leave`) va o'quvchi sahifasidagi tugma (`POST /admin/students/:id/to-lead`, faol guruhi bo'lmasa).
- Lidda familiya ixtiyoriy, shuning uchun guruhga qo'shishda ham ixtiyoriy (`leadConvertSchema`).
- Doskada surish: saqlash so'rovlari navbat bilan (`useMutation` `scope`) — server `lockBoard` ushlaydi, parallel ketsa sekin bazada tranzaksiya muddati tugardi.
- Admin bosh sahifasi tartibi: O'quvchilar → Sotuv → O'quv jarayoni → grafiklar → Moliya (eng pastda).

## Admin menyusi (2026-12-28)
- Bo'limlar `lib/admin-pages.ts` da: ketma-ket turgan bir bo'lim (`section`) sahifalari menyuda bitta tugma bo'ladi. Desktopda sichqoncha ustiga kelganda yonida ixcham oyna ochiladi
  (klaviatura va sensorli ekranda — bosilganda), telefonda o'z joyida.
  Kunlik ishlar (Lidlar, O'quvchilar, Guruhlar, Dars jadvali, Vazifalar, Chat) bo'limsiz turadi. Yangi sahifa mavjud bo'limga qo'shilsin.

## Faollashtirish va muzlatish (2026-12-28)
- `GroupStudent.status`: PENDING (sinov darsida, oylik yo'q) → ACTIVE (`activatedAt` dan oylik) → FROZEN. Guruhga faqat `joinGroup` (`services/members.ts`) orqali qo'shiladi va doim PENDING bo'ladi.
  Sinovdagi o'quvchi jurnalda bor, muzlatilgani yo'q. Muzlatilgan o'quvchi kira oladi, o'tilgan darslarni ko'radi, jadvali bo'sh.
- `Freeze`: davr [fromDate, toDate), sabab majburiy; `studentId` null — butun guruh (`Group.status = FROZEN`). Muzlatish sanasi kelajakda bo'lmaydi.
- `StudentProfile.status = FROZEN` qo'lda qo'yilmaydi: hamma guruhida muzlatilgan bo'lsa o'zi chiqadi (`syncProfiles`).
- So'rovlarda: hozir darsga keladiganlar — `studying`, sana bo'yicha — `memberOn(groupId, date)` (`lib/selects.ts`); «guruhda bor» — `leftAt: null` va guruh FINISHED emas.
  Dars sanasini hisoblaydigan yangi kod guruh muzlatilgan kunlarni ham chiqarsin: `groupOffDays`.
- To'lov — `generateCharges` (`services/charges.ts`): oylik to'liq yoziladi, muzlatilgan darslar alohida `Charge` (kind FROZEN) bilan ayiriladi yoki qaytariladi. Holat o'zgarsa `rebill` —
  allaqachon hisoblangan oylar moslanadi. Sof qoidalar `finance-rules.ts` (`isFrozen`, `freezeCredit`, testlar shu yerda). Oylik bekor qilinsa uning FROZEN ayirmasi ham bekor bo'ladi.
- API: `POST /admin/groups/:id/freeze|unfreeze`, `.../students/activate|freeze`. PATCH bilan FROZEN qilinmaydi va undan chiqarilmaydi.

## Guruh moliyasi (2026-12-28)
- Guruh sahifasi → «Moliya» (`?view=finance`, PAYMENTS yoki FINANCE): jami, har o'quvchi hisobi, to'lov, qo'shimcha hisob, imtiyoz, shu guruhning oyini hisoblash, yozuvlar tarixi.
  `services/group-finance.ts`, web `components/group/finance.tsx`. Balans faqat shu guruh yozuvlari bo'yicha. Ustoz ulushi — faqat FINANCE.
- «Oylikni tahrirlash» (`PUT /admin/finance/groups/:id/monthly`, FINANCE, sabab majburiy): yozuv o'zgarmaydi — eski MONTHLY bekor bo'ladi, yangisi yoziladi.

## Coin cheklovlari, hisobot va reyting (2026-12-28)
- `BranchSettings.coinBlockDay / shopBlockDay` (null — o'chiq): qarzdorga coin yozilmaydi / do'kon yopiladi. Qarz `debtMonth` (`coin-rules.ts`, testlar shu yerda) oyigacha hisoblanadi:
  shu kundan — shu oy ham, undan oldin — faqat o'tgan oylar. Kelasi oyga yozilgan hisob qarz emas.
- Coin yozadigan yangi joy musbat miqdorda `coinBlocked` (`services/coins.ts`) ni tekshirsin. Istisno: jarima, admin tuzatishi, `PAYMENT_ON_TIME` va oldin berilgan coinni almashtirish (baho/davomat tuzatilsa).
  Qarz davrida o'tkazib yuborilgan coin keyin qaytarilmaydi.
- `teacherCoins = false` — ustoz va yordamchi qo'lda coin bera olmaydi (403, `GroupCoins.canGive`); avtomatik coin ishlaydi. Sozlama: «Coin qoidalari» sahifasi, `GET|PUT /admin/coins/settings`.
- Hisobot `/admin/coin-history` (`services/coin-report.ts`): jami kartalar filtr bo'yicha, Excel (oy yoki o'quvchi shart), «Reyting» tabi — davrda yig'ilgan coin, xaridlarsiz, teng natija — bir xil o'rin.
  Guruh filtri — o'quvchining hozirgi guruhi.
- `CrudPage`: `summary(data)` — ro'yxat ustidagi jami, `subheader` — tablar, `headerActions` filtrlarni oladigan funksiya bo'lishi mumkin.

## Mobil ilovalar tekshiruvi (2026-12-28)
- Sessiya (`api.ts`, `auth.tsx`, ikkala ilovada bir xil): `refreshSession` null — sessiya tugagan; aloqa yo'q yoki server xatosi — xato tashlaydi va token saqlanib qoladi
  (ilova ochilganda «Qayta urinish», kirish oynasi emas). Chiqish `endSession` orqali: token serverga body'da yuboriladi (cookie'ga tayanilmaydi). Chiqqanda so'rovlar keshi tozalanadi.
- Ekran ma'lumotni faqat boshqa ekran keshidan (`getQueryData`) olmasin: bildirishnomadan to'g'ridan-to'g'ri ochilganda kesh bo'sh bo'ladi — `useQuery` ishlatilsin.
- Matn maydoni bor pastki oyna (`Modal`) `KeyboardAvoidingView` ichida bo'lsin. `placeholderTextColor` doim yoziladi.
- Guruh ekrani `?tab=` oladi (Mentor'da `&date=` ham: «Belgilanmagan darslar» aynan o'sha darsni ochadi). `Segmented` tanlanganini o'zi ko'rinadigan joyga suradi.
- O'quvchi ilovasi: bosh sahifada qo'ng'iroqcha, «Vazifalarim» va «Oxirgi baholar»; guruhda «Baholar» tabi (`src/scores.tsx`); do'konda mahsulot rasmi.

## «Hozir shu mavzudamiz» (2026-12-28)
- `GroupPlanPin` (guruh + sana): shu sanadan guruh rejasi tanlangan darsdan davom etadi (`layoutPlan` `pins`, `@edex/shared` `utils/plan.ts`, testlar shu yerda). Faqat shu guruhga ta'sir qiladi.
  Orqaga — keyingi mavzular yana kutilayotgan (hisobot yozilgan kunlari qoladi, o'quvchida yana qulflanadi); oldinga — oradagilar sanasiz «o'tilgan».
- API (staff): `PUT|DELETE /groups/:gid/plan/current` — DELETE oxirgi belgini oladi. Sana — `GroupPlan.nextDate`: bugungi dars (hisobot yozilmagan bo'lsa) yoki keyingisi.
- Tugma web va Mentor'da, `pinMove` null bo'lmasa ko'rinadi. Reja qayta import qilinsa belgi ham mavzu nomi bo'yicha ko'chadi.

## Qarz yoshi va ketish tahlili (2026-12-28)
- Qarz yoshi: `DebtorRow.months` — qarz qaysi oylardan qolgani. To'lov eng eski hisobni yopadi deb hisoblanadi (`debtByMonth`, `debtAgeOf`, `@edex/shared` `utils/retention.ts`, testlar shu yerda);
  bazada saqlanmaydi, to'lov oyga biriktirilmaydi. Qarzdorlar eng eski qarzidan boshlab tartiblanadi.
- `StudentLeave.teacherId` — ketgan paytdagi ustoz (guruh ustozi almashsa ham o'zgarmaydi); «Ustozlar» hisobotidagi ketganlar soni ham shundan.
- Ketganlar hisobotida qolish foizi = hozir o'qiyotganlar / (hozir o'qiyotganlar + davrda ketganlar), kursni tugatganlar kirmaydi. O'qigan muddati — birinchi `joinedAt` dan ketguncha.

## Ilovalarda internet holati (2026-12-28)
- `src/network.tsx` (ikkala ilovada bir xil nusxa, `expo-network`): `createQueryClient` (`networkMode: 'always'` — so'rov jim kutib qolmaydi), `useOnline`, `OfflineBar` (ekran pastida).
  Aloqa qaytganda ekrandagi so'rovlar o'zi yangilanadi, internetsiz ochilgan ilova o'zi davom etadi. O'zgartirish amallari navbatga qo'yilmaydi: xato chiqadi, foydalanuvchi qayta bosadi.

## Foundation sharti va guruhsiz imtihon (2026-12-28)
- `Course.foundationTrack` (null — shart yo'q; PROGRAMMING | CYBER): shunday kurs guruhiga faqat Foundation imtihonidan o'tganlar qo'shiladi. O'tdi (≥70%) — istalgan yo'nalishga, shartli — faqat
  tavsiya qilinganiga (`foundationAllows`, `@edex/shared` `utils/foundation.ts`, testlar shu yerda). Tekshiruv bitta joyda — `joinGroup` ichida `assertFoundation`; shu yo'nalishda oldin o'qiganlarga (faollashtirilgan) qo'llanmaydi.
- `FoundationExam` yo guruhniki (`groupId`), yo bitta o'quvchiniki (`studentId`, savollar `courseId` bankidan). Kalit — `ExamKey` (`services/foundation.ts`). Guruhsiz imtihonda 12 dars va a'zolik tekshirilmaydi, oylik yo'q.
- Lid oynasi → «Foundation»: «Faqat imtihon» (`PUT /admin/leads/:id/foundation` — akkaunt ochadi yoki bor o'quvchiga, parol bir marta) yoki «Foundation guruhiga»; qayta ochish `.../foundation/reopen`.
  Lid ochiq qoladi, natija tarixga (`LeadEvent` FOUNDATION) yoziladi, LEADS ruxsatli adminlarga bildirishnoma boradi.
- O'quvchi: `/student/foundation` (GET, start, answers, submit, leave); web `/student/foundation`, ilova `/foundation/me`; bosh sahifadagi karta — `showPersonalFoundation`.
- Faqat imtihon uchun ochilgan akkaunt (guruhga hech qo'shilmagan) o'quvchilar soniga kirmaydi: yangi statistika so'rovida `notCandidate` / `candidateSql` ishlatilsin.
- Foundation guruhi o'chirilsa undagi natijalar ham o'chadi: bunday o'quvchiga lid orqali guruhsiz imtihon ochiladi.

## Uzun matn va tor ekran (2026-12-28)
- Tekshiruv o'lchami — 320 px, uzun havola, bo'shliqsiz kod, keng formula va uzun ism bilan. Web'da `body` da `overflow-wrap: break-word`, `.grid` ning standart ustuni `minmax(0, 1fr)`
  (globals.css) — `grid-cols-1` yozish endi shart emas. Flex ichidagi uzun matnga `min-w-0` baribir kerak.
- Formula sig'masa o'z ichida gorizontal suriladi (web `RichView`, ilova `RichText`), ekranni yoymaydi. Ilovada formulasiz qator bitta ichma-ich `Text` — har bo'lakka alohida `View`/`Text` berilsa qalin so'zdan keyin qator uziladi.
- Ilovalarda ism yonida tugmalar bo'lsa qator `flexWrap: 'wrap'`, ism `flexGrow: 1, flexBasis: 170` — tor ekranda tugmalar pastga tushadi. Pastki menyu yozuvi qisqa bo'lsin (`uz.nav.home` — «Asosiy»).

## To'lov turlari va kassa (2026-12-28)
- `PAYMENT_METHODS`: naqd, karta, Click, Payme, o'tkazma. Xodim qo'lda belgilaydi — Click/Payme bilan onlayn ulanish yo'q (merchant akkaunt kerak). `Expense` va `TeacherPayout`da ham `method`.
- Kassa — faqat naqd pul, qoldiq saqlanmaydi: naqd to'lovlar − naqd xarajat − naqd oylik + `CashEntry` (bekor qilinmaganlar), `services/cash.ts` (testlar shu yerda).
  Naqd pul harakatlanadigan yangi yozuv turi qo'shilsa `cashSums` va `cashDay`ga ham qo'shilsin.
- `CashEntry`: IN / OUT (izoh majburiy, hisobdagidan ko'p olinmaydi), COUNT — sanash: farq yozuv bo'ladi va hisob sanalgan summaga tenglashadi. Foydaga va hisobotga ta'sir qilmaydi.
  Yozish `lockCash` bilan; sanashda xodim ko'rgan summa (`expected`) o'zgargan bo'lsa 409.
- API `/admin/finance/cash` (GET `?date=`, POST), `/cash/count`, `/cash/:id/void` — faqat FINANCE. Web `/admin/cash`.

## Bayram bezagi (2026-12-29)
- Bayramlar, ranglar va kunlari bitta joyda — `@edex/shared` `utils/festival.ts` (`FESTIVALS`, `festivalOn`, testlar shu yerda), matnlari `uz.festival`. Bugungisini server aytadi: `GET /me/festival`.
  Hayit sanasi har yili o'zgaradi: direktor «Sozlamalar»da kiritadi (`BranchSettings.ramazonDate / qurbonDate`, `/admin/hayit`), birinchi kundan 3 kun ko'rinadi.
- Matnni direktor «Sozlamalar → Bayram tabriklari»da o'zgartiradi (`/admin/festivals`, jadval `FestivalText` — faqat o'zgartirilganlari). Yozuv yo'q bo'lsa `uz.festival` dagi standart matn;
  klientda matn `message ?? uz.festival[id]` orqali olinsin.
- Faqat bosh sahifada (test va boshqa sahifalarga chiqmaydi): tabrik kartasi va sayt/ilova ochilganda bir marta ~19 soniya uchadigan bezak; web menyusida logo yonida belgi.
  `fall: []` — harakatsiz (Xotira kuni). «Harakatni kamaytirish»da animatsiya yo'q. Web `components/festival.tsx`, ilovalar `src/festival.tsx` (ikkalasida bir xil nusxa).

## Ishlab turgan guruhni kiritish (2027-01-02)
- EdEx Up'dan oldin boshlangan guruh: guruh → O'quvchilar → «Excel'dan kiritish» (faqat direktor; `services/group-import.ts`, testlar shu yerda, web `components/group/import-modal.tsx`).
  API `/admin/groups/:id/import/template.xlsx`, `/import/parse` (saqlamaydi), `/import {date, rows}` — ≤100 qator, hammasi bitta tranzaksiyada, parollar faqat shu javobda (login varaqasi).
- `Group.importedFrom` — tizimga o'tgan sana: o'quvchilar shu kundan faol va oylik shu kundan, undan oldingi darslar «belgilanmagan» hisoblanmaydi. Bir marta qo'yiladi; eng erta — oldingi oy boshi (`groupImportRange`).
- Boshlang'ich qoldiq — `Charge` kind OPENING (qarz musbat, avans manfiy), o'tishdan oldingi oyga yoziladi. Balansga kiradi; tushum, kassa va ustoz ulushiga ham, «hisoblangan» hisobotiga ham kirmaydi.
  Xato bo'lsa: yozuvni bekor qilib, tuzatilgan faylni qayta yuklash — guruhda borlarga faqat qoldiq yoziladi (MEMBER), qoldig'i borlar o'zgarmaydi (SAME).
- Foundation sharti tekshirilmaydi. `User.createdAt` — haqiqiy kelgan kuni, shuning uchun «Yangi o'quvchilar» va «Birinchi to'lov»ga tushmaydi. Coin o'tishdan oldingi oyga yoziladi. Xabar va push yo'q.
- Eski davomat, baho va to'lovlar tarixi ko'chirilmaydi. Hozirgi mavzu — «Hozir shu mavzudamiz» (`GroupPlanPin`) shu oynadan qo'yiladi.
