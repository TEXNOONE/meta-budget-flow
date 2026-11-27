# MTG — savdo ERP tizimi (dizayn saqlanadi)

Ranglar, shriftlar, kartalar, menyu ko'rinishi o'zgarmaydi. Targetolog/Meta/CRM qismlari butunlay olib tashlanadi. Nom: **MTG**.

## Rollar (har kim faqat o'z bo'limini ko'radi)
- **Tashkilot egasi** — umarovabdulatif@icloud.com. Hamma narsani ko'radi, qo'shadi, tahrirlaydi, o'chiradi. Xodim qo'shadi va rol beradi.
- **SEO (bosh menejer)** — egasi tayinlaydi. Egasi ko'radigan hamma narsani ko'radi va qo'sha oladi. Istisno: ta'minotchilarning faqat nomini ko'radi; hech narsani o'chira/tahrirlay olmaydi.
- **Omborchi** — markaziy ombor: kirim, filialga jo'natish, inventarizatsiya.
- **Kassir (filial)** — o'z filiali POS kassasi, filial qoldig'i, kun yakuni.
- **Filial menejeri** — o'z filiali sotuvlari, qoldig'i, hisobotlari, markaziy omborda nima nechta borligini ko'radi.
- **Hisobchi** — pul oqimi, kirim/chiqim hujjatlari, ish haqi tabeli.
- Egasi va SEO'dan boshqa hech bir rol ta'minotchilarni va tovar tannarxini ko'rmaydi (bazada ham yopiladi, faqat ekranda emas).

## Bo'limlar
1. **Bosh panel** — umumiy kassa balansi, bugungi sotuv, ombor qiymati, oy foydasi (rolga qarab).
2. **Ta'minotchilar** — ro'yxat, qarzdorlik.
3. **Xarid** — ta'minotchidan xarid hujjati ($ yoki so'mda), tasdiqlanganda markaziy omborga tushadi.
4. **Markaziy ombor** — tovarlar, qoldiqlar, filialga jo'natish hujjati.
5. **Filiallar** — filial qoldiqlari, markaziy omborni ko'rish.
6. **POS kassa** — filialda chakana sotuv (so'mda), chek, naqd/karta.
7. **Kun yakuni** — kassa yopiladi: kunlik sotuv hisoboti, kassa qoldig'i.
8. **Inventarizatsiya** — haqiqiy sanoq va tizim qoldig'i farqi, tasdiqlash.
9. **Pul oqimi** — kassalar ($ va so'm), kirim/chiqim hujjatlari, valyuta kursi.
10. **Ish haqi tabeli** — xodimlar, ishlagan kunlar, oylik hisob.
11. **Investitsiya** — kiritilgan sarmoya, jihozlarga sarf (peshtaxta, jihoz...).
12. **Oylik hisobot** — sof foyda va korxona umumiy holati.
13. **Xodimlar va rollar** — faqat egasi uchun.

## Valyuta
- Har bir hujjat $ yoki so'mda. Xarid $ da bo'lsa ham sotuv so'mda.
- Kurs sozlamada kiritiladi (kunlik); tannarx so'mga shu kurs bo'yicha o'giriladi. Hisobotlar $ va so'mda ko'rsatiladi.

## Foyda qoidasi (sizning misolingiz)
- Oy sof foydasi = sotuv − sotilgan tovar tannarxi − xarajatlar − ish haqi.
- Korxona umumiy foydasi = (qolgan investitsiya + jami sof foyda) − kiritilgan investitsiya.
- Misol: investitsiya 20 000$, jihozga 1 000$ → 19 000$ qoldi; oy foydasi 1 500$ → 20 500$; **korxona foydasi = 500$**. Shu qoida test bilan tekshiriladi.

## Texnik qism
- Eski jadvallar (leads, deals, tasks, clients, meta_*) ishlatilmaydi, DEPRECATED deb belgilanadi; Meta sahifalari, server funksiyalari va callback o'chiriladi.
- Yangi jadvallar: branches, warehouses (markaziy + filial), products, suppliers, purchases(+items), transfers(+items), stock (qoldiq), sales(+items), cash_registers, cash_shifts (kun yakuni), cash_docs (kirim/chiqim), exchange_rates, inventories(+items), employees, timesheets, payroll, investments, investment_spends, user_roles (owner, seo, warehouse, cashier, branch_manager, accountant) + user_branches.
- Tannarx alohida jadvalda (product_costs), ta'minotchi ma'lumoti faqat egasi/SEO'ga; SEO uchun ta'minotchilar nomi alohida ko'rinish orqali.
- Qoldiq o'zgarishlari bazadagi funksiyalar orqali (xarid tasdiqlash, jo'natish, sotuv, inventarizatsiya) — atomar.
- RLS: has_role() va filialga bog'lanish bo'yicha; o'chirish/tahrirlash faqat egasi.
- Ish katta — bir necha bosqichda quriladi: 1) rollar, ombor, xarid, jo'natish; 2) POS, kun yakuni, pul oqimi; 3) tabel, investitsiya, hisobotlar.
