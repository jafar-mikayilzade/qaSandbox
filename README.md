# QA Sandbox v2

Web, Android, REST API və PostgreSQL üzərində bir-biri ilə sinxron işləyən ictimai End-to-End test laboratoriyası.
**v2-də v1-dəki bütün qəsdən bug-lar və əlavə müşahidələr düzəldilib** (siyahı: [`CHANGES.md`](CHANGES.md)).
Bu versiya düzəlişləri təkrar yoxlamaq (regression / confirmation testing) və stabil istinad mühiti kimi nəzərdə tutulub.
Bug axtarışı üçün v1 paketini ayrıca saxlaya bilərsiniz.

```
qa-sandbox-v2/
├── database/01_qa_sandbox.sql     Addım 1  Supabase: cədvəllər, CHECK-lər, trigger, qa_guest rolu, hash-li seed, pg_cron
├── backend/                       Addım 2  FastAPI (Render): API + Swagger
│   ├── app/                       main.py, routes.py, pricing.py, schemas.py, security.py, db.py, config.py
│   ├── smoke_test.py              deploy-dan sonra yoxlama (düzəlişlərin geri qayıtmadığını da təsdiqləyir)
│   └── requirements.txt
├── web/                           Addım 3  React + Vite + Tailwind (Vercel): "QA Lab Guide" + "Test App"
├── mobile/                        Addım 4  Expo (React Native): Android .apk üçün eas.json daxil
├── .github/workflows/keepalive.yml  Render serverini oyaq saxlayır (istəyə bağlı)
├── render.yaml                    Render blueprint
└── CHANGES.md                     v1 -> v2 dəyişikliklər
```

## Deploy ardıcıllığı

Bütün hesablar pulsuzdur: GitHub, Supabase, Render, Vercel, Expo. Kodu bir GitHub repozitoriyasına yükləyin.

> **v1 ilə yanaşı işlətmək istəyirsinizsə:** v2 ayrı Supabase layihəsi tələb edir. v2 skripti parolları hash-ləyir və CHECK-lər əlavə edir,
> ona görə v1 backend-i v2 bazası ilə işləməz. Pulsuz planda adətən bir neçə layihə yaratmaq olur. APK-lar (`com.qasandbox.v2`) fərqli paketdir, eyni telefonda yanaşı qurula bilir.

### 1. Supabase (baza)
1. Yeni layihə yaradın. **Region: Frankfurt (eu-central-1)** (Render ilə eyni region).
2. **SQL Editor → New query**, `database/01_qa_sandbox.sql` faylının məzmununu yapışdırıb **Run** edin.
   * `pgcrypto` "extensions" sxemində tapılmasa, skript aydın xəta verir: Dashboard-da Database → Extensions-dan `pgcrypto`-nu həmin sxemlə aktiv edib təkrar işlədin.
   * `CREATE EXTENSION pg_cron` xəta versə: Cron/Extensions bölməsindən `pg_cron`-u aktiv edib təkrar işlədin (skript təkrar işlədilə bilər).
3. **Connect** düyməsindən **Session pooler** sətrini kopyalayın. Bu hissə vacibdir:
   * Render-in pulsuz planı yalnız IPv4 işlədir, Supabase-in "Direct connection" ünvanı isə pulsuz planda IPv6-dır, ona görə **Session pooler** (port 5432) lazımdır.
   * Pooler-də istifadəçi adı `rol.PROJECT_REF` formatındadır: backend üçün `postgres.PROJECT_REF`, tələbələr üçün **`qa_guest.PROJECT_REF`**.
4. Yoxlama: `select jobname, schedule from cron.job;` iki sətir qaytarmalıdır; `select username, left(password, 7) from users;` hash göstərməlidir (`$2a$08$`).
   DBeaver ilə `qa_guest.PROJECT_REF` / `PublicQaPassword2026!` qoşulub `select * from users;` yoxlayın.

Avtomatik təmizlik hər 6 saatdan bir (UTC 00/06/12/18) işləyir. Hər gecə 03:00 üçün cron ifadəsini `0 3 * * *` edin.

### 2. Render (API)
1. **New → Blueprint** → repozitoriyanı seçin (`render.yaml` avtomatik tapılır, servis adı `qa-sandbox-v2-api`).
2. `DATABASE_URL` soruşulanda 1-ci addımdakı **Session pooler** sətrini yapışdırın (parolda `@ : / # ? %` varsa URL-kodlaşdırın, ya da sadə hərf-rəqəm parol seçin).
3. Deploy bitəndə `https://<ad>.onrender.com/docs` və `/health` açılmalıdır.
4. İşlədiyini yoxlayın: `BASE_URL=https://<ad>.onrender.com python backend/smoke_test.py`

Pulsuz plan 15 dəqiqə boş qalanda yatır, ilk sorğu 30–60 saniyə çəkir (Web tətbiq bunu istifadəçiyə göstərir). Azaltmaq üçün:
* **GitHub Actions:** repo → Settings → Secrets and variables → Actions → **Variables** → `API_URL` = Render ünvanı. `.github/workflows/keepalive.yml` hər 10 dəqiqədən bir `/health`-ə sorğu göndərir (GitHub işləri bir qədər gecikdirə bilər).
* və ya UptimeRobot kimi xidmətlə 5 dəqiqədən bir `/health`.

Sorğular bazaya da getdiyi üçün Supabase-in pulsuz layihəni uzun müddət aktivlik olmadıqda pauza etməsinin qarşısını almağa kömək edir.

### 3. Vercel (Web)
1. **Add New → Project** → repozitoriya → **Root Directory: `web`** (Framework avtomatik Vite seçilir).
2. **Environment Variables** (nümunə `web/.env.example` faylındadır):

| Dəyişən | Dəyər |
|---|---|
| `VITE_API_BASE_URL` | Render ünvanı (sonunda `/` olmadan) |
| `VITE_DB_HOST`, `VITE_DB_PORT` | Supabase Session pooler host və port (5432) |
| `VITE_DB_USER` | `qa_guest.PROJECT_REF` |
| `VITE_DB_PASSWORD` | `PublicQaPassword2026!` (SQL-də dəyişsəniz, burada da dəyişin) |
| `VITE_APK_URL` | 4-cü addımdan sonra APK linki |

3. Deploy edin. Dəyişənləri sonradan dəyişəndə **Redeploy** lazımdır (`VITE_` dəyərləri build zamanı yazılır).

### 4. Android APK (Expo EAS)
```bash
cd mobile
npm install
npx expo install --fix        # asılılıqları quraşdırılmış Expo SDK-ya uyğunlaşdırır
# eas.json -> build.preview.env.EXPO_PUBLIC_API_BASE_URL dəyərini Render ünvanı ilə əvəz edin
npm i -g eas-cli
eas login
eas init                      # layihəni Expo hesabına bağlayır (app.json-a projectId yazır)
eas build -p android --profile preview
```
Build bitəndə `.apk` faylını yükləyin və **GitHub → Releases** bölməsinə əlavə edin. Birbaşa link
`https://github.com/<istifadəçi>/<repo>/releases/download/v2.0.0/qa-sandbox-v2.apk` formatındadır, bunu `VITE_APK_URL` kimi Vercel-ə yazıb redeploy edin.
Lokal sınaq: `npx expo start` və telefonda Expo Go. Emulyatorda `EXPO_PUBLIC_API_BASE_URL=http://10.0.2.2:8000` (`mobile/.env.example`).

Appium üçün: paket `com.qasandbox.v2`; `testID` Android-də `resource-id`, `accessibilityLabel` isə `accessibility id` (content-desc) kimi görünür. Label-lər sabit olsun deyə ingilis dilindədir.

## Qeydlər və qərarlar

* **Auth:** `GET /api/products` açıqdır, qalanı Bearer token tələb edir (401). İstifadəçi yalnız öz məlumatına baxa bilir (403), `admin` hamısına.
* **Qiymət:** 100 AZN-dən baha məhsullara 10% endirim; endirimi yalnız API hesablayır (`final_price`). Dəqiq 100.00 AZN endirimsizdir (Smart Watch sərhəd nümunəsidir).
* **Miqdar:** 1–1000 (422). Stok çatmasa 409, balans çatmasa 400.
* **Sifariş statusu:** yeni sifariş `PENDING` olur, yalnız `PENDING` ləğv edilir. `COMPLETED`-i tələbələr SQL ilə verir (bu da bir test ssenaridir).
* **Səbət əvəzinə "Sifariş yarat" səhifəsi:** API bir sifarişdə tək məhsulu dəstəkləyir (`POST /api/orders`: `user_id`, `product_id`, `quantity`).
* **Test istifadəçisi yaratmaq (DBeaver-də):** `SELECT public.create_test_user('test1', 'test123');` (parolu özü hash-ləyir, başlanğıc balans 1000.00)
* **Tarixlər** UI-da UTC göstərilir (bazadakı `created_at` ilə eyni), dil və saat qurşağından asılı deyil.

## Təhlükəsizlik

* `qa_guest` `users / products / orders` üzərində `SELECT/INSERT/UPDATE` edə bilir, `audit_logs` üzərində yalnız `SELECT`. DELETE, TRUNCATE, DROP, CREATE yoxdur. Sorğu müddəti 15 san., boş sessiya 20 dəq., bağlantı sayı 25 ilə məhdudlaşdırılıb.
* Cədvəllərdə RLS aktivdir və `anon`/`authenticated` rollarının icazəsi alınıb: Supabase-in avtomatik REST API-si bu cədvəlləri açmır.
* Parollar bcrypt hash kimi saxlanılır. Yenə də real parol yazmayın: `qa_guest` ilə hamı bazanı oxuya bilir.
* Çox tələbə eyni anda qoşularsa Supabase pooler-in "max clients" limitinə çata bilərsiniz. Bu halda Database → Settings bölməsindən pool ölçüsünü artırın.
* `JWT_SECRET` Render tərəfindən avtomatik yaradılır. Lokal işlədəndə `.env`-də dəyişin.

## Lokal inkişaf (qısa)

```bash
# backend
cd backend && python -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt
cp .env.example .env            # DATABASE_URL və JWT_SECRET doldurun
uvicorn app.main:app --reload --env-file .env

# web
cd web && npm install && cp .env.example .env.local && npm run dev
```
