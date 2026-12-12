# QA Sandbox v2: nələr düzəldilib

v1-dəki 4 qəsdən bug və 3 əlavə müşahidə düzəldilib. Aşağıda hər düzəlişin harada olduğu və API-də nəyin dəyişdiyi göstərilib.

## Düzəlişlər

| # | v1-də problem | v2-də düzəliş | Harada |
|---|---|---|---|
| 1 | `quantity: -3` ilə sifariş yaranır, balans və stok artırdı (`0` bloklanırdı) | `quantity` 1–1000 arası məcburidir (422). Bazada `orders_quantity_pos` və `orders_total_nonneg` CHECK-ləri də var | `backend/app/schemas.py`, `database/01_qa_sandbox.sql` |
| 2 | Ləğvdə pul qayıdırdı, stok qayıtmırdı | Status, balans və stok eyni transaksiyada dəyişir | `backend/app/routes.py` → `cancel_order` |
| 3 | UI 100 AZN-dən baha məhsulda 10% endirim göstərirdi, API tam qiyməti yazırdı | Endirimi yalnız backend hesablayır; UI və mobil `final_price` göstərir, `total_price` eyni qaydadan çıxır | `backend/app/pricing.py`, `web/src/pricing.js`, `mobile/src/pricing.js` |
| 4 | `GET /api/products?slow=true` 5 saniyə gözləyirdi | Süni gecikmə silinib, `slow` parametri nəzərə alınmır | `backend/app/routes.py` → `list_products` |
| 5 | Parollar `users` cədvəlində açıq mətn idi | bcrypt hash (pgcrypto). Login bazada `extensions.crypt` ilə yoxlanılır, hash formatında olmayan dəyər həmişə 401 verir | `database/01_qa_sandbox.sql`, `routes.py` → `login` |
| 6 | `qa_guest` `audit_logs`-a yaza bilirdi (audit saxtalaşdırıla bilirdi) | `qa_guest` bu cədvəli yalnız oxuya bilir; qeydləri `SECURITY DEFINER` trigger yazır | `database/01_qa_sandbox.sql` |
| 7 | Pulsuz Render serveri yatırdı, ilk sorğu 30–60 san. çəkirdi | Hər 10 dəqiqədən bir `/health`-ə sorğu göndərən GitHub Actions workflow-u (tam aradan qaldırmır, azaldır) | `.github/workflows/keepalive.yml` |

## API-də dəyişikliklər (v1 ilə uyğun deyil)

* `GET /api/products`: hər məhsulda yeni `discount_percent` və `final_price` sahələri var. `price` hələ də endirimsiz siyahı qiymətidir.
* `POST /api/orders`: yanlış `quantity` üçün **422** (əvvəl mənfi dəyər 201, `0` isə 400 qaytarırdı). `total_price` indi endirimli qiymətdən hesablanır.
* `PUT /api/orders/{id}/cancel`: `products.stock_count` da geri artırılır.
* `GET /api/products?slow=true`: gecikmə yoxdur.

## Bazada dəyişikliklər

* `users.password` indi bcrypt hash-dir. SQL ilə istifadəçi yaratmaq üçün: `SELECT public.create_test_user('ad', 'parol');` (hash-ləməni funksiya edir).
* `orders`-da yeni CHECK-lər, `qa_guest` üçün `extensions` sxeminə USAGE və `audit_logs` üzərində yalnız SELECT.
* Skript v1 bazasının üstündə işlədilə bilər (data sıfırlanır, CHECK-lər əlavə olunur). Amma **v1 backend-i v2 bazası ilə işləməz** (parollar hash-dir), ona görə v1 və v2 üçün ayrı Supabase layihəsi istifadə edin.

## Tətbiqlərdə dəyişikliklər

* Veb: "Yavaş rejim" seçimi (`slow-mode-toggle`) silinib; bələdçidəki "bug-lar" bölməsi "Düzəldilmiş bug-lar (təkrar test)" olub; Postman kolleksiyası yenilənib (`quantity = -3` indi 422 gözləyir).
* Mobil: eyni dəyişikliklər. Paket adı `com.qasandbox.v2`, ona görə v1 və v2 APK-ları eyni telefonda yanaşı qurula bilir.
