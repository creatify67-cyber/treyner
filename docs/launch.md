# Ishga tushirish (7-bosqich)

Narxlar 2026-yil 27-dekabrda rasmiy sahifalardan olingan. Toʻlashdan oldin qayta tekshiring.

## Tavsiya

| Nima | Tavsiya | Narxi |
|---|---|---|
| Baza | Supabase Pro | oyiga 25 dollardan |
| Sayt | Vercel Pro | oyiga 20 dollar |
| Email | Resend, bepul tarif | 0 (oyiga 3 000, kuniga 100 ta xat) |
| Domen | `treyner.uz` boʻsh boʻlsa oʻsha, boʻlmasa `treyner.app` | `.uz` yiliga 27 000 soʻm (ahost.uz); `.app` birinchi yil 9,99, keyin 15 dollar |

Jami: oyiga taxminan 45 dollar va domen.

- **Supabase Pro eng muhimi.** Bepul tarifda zaxira nusxa yoʻq, bir hafta ishlatilmasa loyiha toʻxtab qoladi. Pro har kuni nusxa oladi va 7 kun saqlaydi.
- **Vercel Pro.** Bepul Hobby tarifi faqat shaxsiy, notijorat ishlar uchun. Ilovadan daromad kutilsa, Pro shart. Hozir hisob Hobby tarifida.
- **Kirish uchun email shart emas.** Odamlar Telegram yoki Google orqali kiradi. Yangi parol kodlari Gmail orqali yuboriladi. Email bilan yangi hisob ochish esa domen va Resend ulangach, Sozlamalardagi bitta tugma bilan yoqiladi.
- `treyner.com` va `treyner.net` band. `treyner.fit` birinchi yil 2,99, keyin 28,13 dollar. `treyner.uz` boʻsh yoki bandligi tekshirilmagan.

## Qonun

Manba: "Shaxsga doir maʼlumotlar toʻgʻrisida"gi OʻRQ-547-son qonun, lex.uz, 2026-yil 26-mart tahriri. Bu yuridik maslahat emas; ishga tushirishdan oldin yuristga koʻrsating.

| Modda | Nima deydi | Ilovada |
|---|---|---|
| 21, 25 | Sogʻliq maʼlumoti uchun yozma yoki elektron rozilik | Birinchi kirishdan keyin bitta savol; rozi boʻlmaguncha baza hech narsa saqlamaydi, rozilik vaqti va matn sanasini yozib qoʻyadi |
| 21 | Voyaga yetmaganlar uchun ota-ona roziligi | Hisob faqat 18 yoshdan |
| 15 | Chet elga uzatish uchun rozilik | Shu belgining oʻzida aytilgan |
| 31 | Soʻrovga koʻra maʼlumotni oʻchirish | Profil, Hisobni oʻchirish |
| 27¹ | Chet elda saqlash uchta shartdan biri bilan: tan olingan davlat, tasdiqlangan shartnoma shartlari yoki tasdiqlangan standartlar | **Hal qilinmagan, yurist uchun savol** |
| 20 | Davlat reyestri faqat Oʻzbekistonda saqlanishi shart bazalar uchun | Bizning turdagi maʼlumotga tegishli emasga oʻxshaydi; yurist tasdiqlasin |

Yuristga savollar: baza Irlandiyada: bu davlat tan olinganlar roʻyxatida bormi; boʻlmasa qaysi shartnoma shartlari kerak; vazn va oʻlchamlar "salomatlik maʼlumoti"mi; saytdagi belgi yetarli rozilikmi.

## Zaxira va tiklash

1. Supabase Pro'ga oʻtilgach, Database, Backups boʻlimida har kungi nusxa borligini tekshiring.
2. Ishga tushirishdan oldin bir marta tiklab koʻring: nusxadan yangi loyiha yarating, odamlar, mashgʻulotlar va mashqlar sonini solishtiring. Keyin har uch oyda takrorlang.
3. Baza nusxasiga mashq rasmlari kirmaydi. Ular `npm run repdb:fetch` va `npm run seed` bilan qayta yuklanadi.
4. Baza tuzilishi `supabase/migrations` ichida, kod GitHub'da.
5. Eng yomon holatda oxirgi nusxadan keyingi bir kungacha maʼlumot yoʻqolishi mumkin. Telefonda hali yuborilmagan mashgʻulotlar oʻz-oʻzidan yuboriladi, yuborilganlari esa yoʻq.

## Tartib

Siz:

- [ ] Oltala pull request'ni 1-dan 6-gacha tartibda birlashtiring.
- [x] Javobgar shaxs va aloqa emaili yozildi (`src/lib/privacy/policy.ts`).
- [x] Maxfiylik siyosati tasdiqlandi (Soloxiddin, 27-dekabr).
- [x] Yangi tahrir (2-yanvar: Telegram, Google, boshqa ilovalar) tasdiqlandi.
- [ ] Siyosatni va yuqoridagi savollarni yuristga koʻrsating.
- [ ] Domen, Supabase Pro, Vercel Pro va Resend'ni oling.
- [ ] Ikki dars qoralamasini oʻqing.
- [ ] Oʻzingizga autentifikator qoʻshing (`/security`), keyin Sozlamalarda xodimlar kodini yoqing.
- [ ] Ilovani haqiqiy iPhone va Android'da sinang.

Claude, ruxsatingizdan keyin:

- [x] `0012_consent_and_deletion.sql` Supabase'da ishlatildi (27-dekabr).
- [x] `0013_training_link.sql` Supabase'da ishlatildi (2-yanvar). `/connect` sahifasi ilovada hech qayerdan ochilmaydi; uni boshqalarga ochishdan oldin maxfiylik siyosatiga yozing.
- [ ] Domenni ulash, Supabase'da Site URL va redirect manzillarini almashtirish.
- [ ] Resend'ni Supabase'ga ulash; Gmail va Mail.ru'ga sinov xati; roʻyxatdan oʻtish va parolni tiklashni oxirigacha tekshirish.
- [x] Supabase Security Advisor: 0 xato, 10 ogohlantirish (27-dekabr). 9 tasi ataylab shunday: funksiyalar huquqni oʻzi tekshiradi, `tests/db` buni sinaydi. Qolgani pastdagi parol tekshiruvi.
- [ ] Tarqalib ketgan parollarni rad etishni yoqish (Supabase, Authentication; Pro tarifi kerak boʻlishi mumkin).
- [x] Sayt funksiyalari bazaga yaqin hududga koʻchirildi: Irlandiya, `vercel.json`. Keyingi chiqarishda kuchga kiradi.
- [ ] Zaxiradan tiklash sinovi.
- [ ] Saytni chiqarish va jonli tekshiruv.

Siyosat oʻzgarsa, rozilik qayta soʻraladi: `PRIVACY_VERSION` va bazadagi `private.privacy_version()` birga oʻzgartiriladi.

## Kirishni ishga tushirish

Tartib muhim: avval baza, keyin Supabase tugmalari, keyin sayt, oxirida bot tekshiruvi.

1. [x] `0014_sign_in.sql` SQL editor'da (2-yanvar). Shundan to yangi sayt chiqquncha eski sayt yangi maʼlumot saqlay olmaydi; mashgʻulotlar telefonda kutib turadi.
2. Supabase:
   - [x] Manual linking, OAuth Server (`/connect`), kod uzunligi 6, kod muddati 600 soniya (2-yanvar).
   - [x] Telegram (`custom:telegram`, bot `@treyner_login_bot`): Client ID va maxfiy kalit (2-yanvar).
   - [x] Telegram kodi (2-yanvar): `0015_telegram_codes.sql`, `npm run bot:setup -- --window`, saytni chiqarish, `npm run bot:provider`. Eski `custom:telegram` oʻchirib qoʻyildi.
   - [x] Google (2-yanvar): Google Cloud loyihasi `creatify-501913`, mijoz "Treyner web". Admin hisobiga ulandi.
   - [x] Gmail orqali SMTP va parol xati (2-yanvar). Kod keldi, yangi parol bilan kirildi.
3. [x] `npm run app:register -- "Three Stops" https://three-stops.focus-system.workers.dev/api/treyner/callback`
4. [x] Saytni chiqarish (2-yanvar, `npx vercel deploy --prod`). Telegram va Google tugmalari yoqilgan (2-yanvar).
5. [ ] Turnstile: Vercel'da `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, qayta chiqarish, soʻng darhol Supabase'da yoqish.
6. [ ] Haqiqiy telefonda: Telegram, Google, bosh ekrandagi ilova, Telegram va Instagram ichidagi havola.
