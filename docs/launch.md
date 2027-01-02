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
- **Email shart.** Supabase'ning oʻz pochtasi soatiga 2 ta xat yuboradi, u ham faqat jamoa aʼzolariga. Email ulanmasa, begona odam roʻyxatdan oʻta olmaydi. Resend uchun avval domen kerak.
- `treyner.com` va `treyner.net` band. `treyner.fit` birinchi yil 2,99, keyin 28,13 dollar. `treyner.uz` boʻsh yoki bandligi tekshirilmagan.

## Qonun

Manba: "Shaxsga doir maʼlumotlar toʻgʻrisida"gi OʻRQ-547-son qonun, lex.uz, 2026-yil 26-mart tahriri. Bu yuridik maslahat emas; ishga tushirishdan oldin yuristga koʻrsating.

| Modda | Nima deydi | Ilovada |
|---|---|---|
| 21, 25 | Sogʻliq maʼlumoti uchun yozma yoki elektron rozilik | Roʻyxatdan oʻtishda belgi; baza vaqtini va matn sanasini yozib qoʻyadi |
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

Hozircha yoqilmasin: **Google orqali kirish**. U hisobni rozilik belgisisiz ochadi, avval shunga joy qilish kerak. Shu bosqichgacha ochilgan hisoblarda ham rozilik yozuvi yoʻq; agar ular ichida begona odamlar boʻlsa, ulardan alohida soʻrash kerak.

Siyosat muhim oʻzgarsa rozilikni qayta soʻrashni vaʼda qiladi. Bu hali qurilmagan; matnni birinchi marta oʻzgartirishdan oldin qurilishi kerak.
