# EdEx Up — Play Market'ga chiqarish

Ilova: **EdEx Up** (o'quvchilar uchun). Paket nomi: `uz.edexacademy.edexup`.
Bu nom Play Market'ga yuklangandan keyin **o'zgartirib bo'lmaydi**.

## 1. Akkauntlar (bir marta, buni siz qilasiz)

1. **Expo akkaunti:** https://expo.dev da ro'yxatdan o'ting.
2. **Google Play Developer akkaunti:** https://play.google.com/console. Bir martalik to'lov $25, shaxsni tasdiqlash bir necha kun olishi mumkin.
3. **Firebase loyihasi** (push bildirishnomalar uchun):
   - `uz.edexacademy.edexup` paketi bilan Android ilova qo'shing.
   - FCM V1 kalitini (service account JSON) EAS'ga yuklang: `npx eas-cli@latest credentials`.

## 2. Loyihani EAS'ga ulash

Bu buyruqlarni `apps/student` papkasida ishga tushiring:

```bash
npx eas-cli@latest login
```

```bash
npx eas-cli@latest init
```

`eas init` `app.json` ga `extra.eas.projectId` va `owner` qo'shadi. Bu o'zgarishni commit qiling: push token shu projectId bilan olinadi.

API manzilini EAS muhitiga yozing. Haqiqiy domen — API Render'ga deploy qilingandan keyingi manzil:

```bash
npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_API_URL --value https://<api-domen> --visibility plaintext
```

```bash
npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_API_URL --value https://<api-domen> --visibility plaintext
```

> Bu o'zgaruvchi bo'lmasa ilova `http://localhost:4000` ga ulanadi va telefonda ishlamaydi.

## 3. Sinov build'i (APK, telefonga to'g'ridan-to'g'ri)

```bash
npx eas-cli@latest build --platform android --profile preview
```

Build tugagach, havola orqali APK'ni telefonga o'rnating. Quyidagilarni tekshiring:
- kirish;
- video darslar;
- zip yuborish;
- push bildirishnomalar;
- imtihon: ilovadan chiqish hisoblanishi.

## 4. Play Market build'i (AAB)

```bash
npx eas-cli@latest build --platform android --profile production
```

Birinchi marta AAB'ni Play Console'da **qo'lda** yuklang: Release → Testing → Internal testing → Create release.
Keyingi versiyalarni EAS bilan yuborish mumkin. Buning uchun Play Console'da service account yarating va kalitini EAS'ga bering:

```bash
npx eas-cli@latest submit --platform android --profile production
```

`versionCode` EAS'da avtomatik oshadi (`appVersionSource: remote`). Ko'rinadigan versiyani (`1.0.0`) `app.json` dagi `version` maydonida o'zgartiring.

## 5. Play Console'da to'ldiriladigan narsalar

- **Maxfiylik siyosati (privacy policy) havolasi — majburiy.** Ilovada akkaunt, telefon raqami, rasm va to'lovlar bor. Siyosatni EdEx Academy saytiga joylashtiring.
- **Data safety:**
  - yig'iladi: ism, telefon raqam, profil rasmi, o'quv natijalari, to'lov tarixi (faqat ko'rish);
  - shifrlangan holda uzatiladi (HTTPS);
  - foydalanuvchi akkauntni o'chirishni admin orqali so'raydi.
- **Akkaunt o'chirish:** ilovada akkaunt yaratilmaydi (uni admin ochadi). Agar Play Console baribir so'rasa, o'chirish so'rovi uchun yo'l ko'rsating: sayt yoki admin telefoni.
- **Content rating anketasi:** ta'lim ilovasi, zo'ravonlik yoki qimor yo'q.
- **Target audience:** o'quvchilar orasida 13 yoshdan kichiklar bo'lsa, "Families" siyosati talablari qo'shiladi. Yosh chegarasini o'zingiz belgilang.
- **Test login:** ko'rib chiquvchilar (Google review) uchun sinov o'quvchi login va paroli kerak. Ilovaga faqat admin bergan parol bilan kiriladi.

### Do'kon matnlari (taklif)

**Qisqa tavsif (80 belgigacha):**
EdEx Academy o'quvchilari uchun: darslar, vazifalar, coinlar va imtihonlar.

**To'liq tavsif:**
EdEx Up — EdEx Academy o'quv markazi o'quvchilari uchun rasmiy ilova.

- Dars jadvali va bugungi darslar
- Video darslar (faqat guruh a'zolari uchun)
- Uy vazifalari: zip faylni telefondan yuborish, baho va izohlar
- Til kurslari: unitlar, lug'at va testlar
- Davomat tarixi
- Coinlar va coin do'koni
- To'lovlar va balans
- Oylik imtihonlar: test topshirish va natijalar
- Ustoz bilan chat va bildirishnomalar

Ilovaga kirish uchun login va parolni o'quv markazi administratori beradi.

**Grafika:**
- ikonka 512×512: `assets/icon.png` dan;
- feature graphic 1024×500 — tayyorlanishi kerak;
- kamida 2 ta telefon skrinshoti.

## 6. iOS (keyinroq)

`ios.bundleIdentifier` ham `uz.edexacademy.edexup`. App Store uchun Apple Developer akkaunti kerak ($99/yil). Keyin quyidagi buyruq bilan build qilinadi:

```bash
npx eas-cli@latest build --platform ios
```
