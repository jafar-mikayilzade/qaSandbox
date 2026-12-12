-- =============================================================================
--  QA SANDBOX v2  -  Addim 1  -  Supabase (PostgreSQL) quraşdırma skripti
--
--  Harada işlədilir : Supabase Dashboard -> SQL Editor -> New query -> Run
--  Təkrar işlətmək  : olar. Cədvəllər qorunur; funksiya, trigger, rol və policy-lər
--                     yenilənir; sonda demo data sıfırlanır (reset_demo_data()).
--
--  V2: bütün qəsdən bug-lar və əlavə müşahidələr düzəldilib
--    * orders.quantity > 0 və total_price >= 0 bazanın özündə də məcburidir (CHECK)
--    * parollar bcrypt hash kimi saxlanılır, açıq mətn yoxdur (test istifadəçisi: SELECT public.create_test_user('ad', 'parol');)
--    * qa_guest audit_logs cədvəlini yalnız oxuya bilir, saxtalaşdıra bilməz
--    * v1 bazasının üzərində də işlədilə bilər: data sıfırlanır, çatışmayan məhdudiyyətlər əlavə olunur
--
--  Mündəricat
--    0. pgcrypto (parol hash-i)
--    1. Cədvəllər
--    2. audit_logs trigger-i (orders üzərində INSERT / UPDATE)
--    3. reset_demo_data()  -  ilkin 5 istifadəçi + 10 məhsul + təmizlik
--    4. qa_guest rolu (ictimai DBeaver girişi) və təhlükəsizlik
--    5. pg_cron  -  avtomatik təmizləmə (hər 6 saatdan bir)
--    6. Yoxlama sorğuları
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 0. pgcrypto  -  parolları bcrypt ilə hash-ləmək üçün (Supabase-də "extensions" sxemində olur)
-- -----------------------------------------------------------------------------

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'extensions') THEN
        CREATE SCHEMA extensions;
    END IF;
END
$$;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

DO $$
BEGIN
    IF to_regprocedure('extensions.crypt(text,text)') IS NULL THEN
        RAISE EXCEPTION 'pgcrypto "extensions" sxemində tapılmadı. Dashboard -> Database -> Extensions bölməsindən pgcrypto-nu "extensions" sxemi ilə aktiv edib skripti təkrar işlədin.';
    END IF;
END
$$;


-- -----------------------------------------------------------------------------
-- 1. CƏDVƏLLƏR
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS users (
    id          SERIAL        PRIMARY KEY,
    username    VARCHAR(50)   NOT NULL UNIQUE,
    email       VARCHAR(120)  NOT NULL UNIQUE,
    -- bcrypt hash ($2a$...), açıq mətn saxlanılmır. SQL ilə istifadəçi yaratmaq üçün:
    --   extensions.crypt('parolunuz', extensions.gen_salt('bf'))
    password    VARCHAR(100)  NOT NULL,
    balance     DECIMAL(12,2) NOT NULL DEFAULT 1000.00,
    role        VARCHAR(20)   NOT NULL DEFAULT 'user',
    created_at  TIMESTAMP     NOT NULL DEFAULT (NOW() AT TIME ZONE 'UTC'),
    CONSTRAINT users_role_chk       CHECK (role IN ('user', 'admin')),
    CONSTRAINT users_balance_nonneg CHECK (balance >= 0)
);

CREATE TABLE IF NOT EXISTS products (
    id           SERIAL        PRIMARY KEY,
    name         VARCHAR(120)  NOT NULL,
    category     VARCHAR(50)   NOT NULL,
    price        DECIMAL(12,2) NOT NULL,
    stock_count  INT           NOT NULL DEFAULT 0,
    image_url    TEXT,
    CONSTRAINT products_price_nonneg CHECK (price >= 0),
    CONSTRAINT products_stock_nonneg CHECK (stock_count >= 0)
);

CREATE TABLE IF NOT EXISTS orders (
    id           SERIAL        PRIMARY KEY,
    user_id      INT           NOT NULL REFERENCES users(id),
    product_id   INT           NOT NULL REFERENCES products(id),
    quantity     INT           NOT NULL,
    total_price  DECIMAL(12,2) NOT NULL,
    status       VARCHAR(20)   NOT NULL DEFAULT 'PENDING',
    created_at   TIMESTAMP     NOT NULL DEFAULT (NOW() AT TIME ZONE 'UTC'),
    CONSTRAINT orders_status_chk   CHECK (status IN ('PENDING', 'COMPLETED', 'CANCELLED')),
    CONSTRAINT orders_quantity_pos CHECK (quantity > 0),
    CONSTRAINT orders_total_nonneg CHECK (total_price >= 0)
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id           SERIAL       PRIMARY KEY,
    entity_name  VARCHAR(50)  NOT NULL,
    entity_id    INT          NOT NULL,
    action       VARCHAR(30)  NOT NULL,
    details      TEXT,
    created_at   TIMESTAMP    NOT NULL DEFAULT (NOW() AT TIME ZONE 'UTC')
);

CREATE INDEX IF NOT EXISTS idx_orders_user_id      ON orders (user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity   ON audit_logs (entity_name, entity_id);


-- -----------------------------------------------------------------------------
-- 2. AUDIT TRIGGER  -  orders-da hər INSERT və UPDATE avtomatik audit_logs-a yazılır
--    (API, DBeaver, Postman - kim dəyişirsə dəyişsin, qeyd düşür)
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_orders_audit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO audit_logs (entity_name, entity_id, action, details)
        VALUES (
            'orders', NEW.id, 'INSERT',
            format('user_id=%s, product_id=%s, quantity=%s, total_price=%s, status=%s',
                   NEW.user_id, NEW.product_id, NEW.quantity, NEW.total_price, NEW.status)
        );
    ELSIF TG_OP = 'UPDATE' THEN
        INSERT INTO audit_logs (entity_name, entity_id, action, details)
        VALUES (
            'orders', NEW.id, 'UPDATE',
            format('status: %s -> %s; quantity: %s -> %s; total_price: %s -> %s',
                   OLD.status, NEW.status, OLD.quantity, NEW.quantity,
                   OLD.total_price, NEW.total_price)
        );
    END IF;
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.fn_orders_audit() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_orders_audit ON orders;
CREATE TRIGGER trg_orders_audit
    AFTER INSERT OR UPDATE ON orders
    FOR EACH ROW EXECUTE FUNCTION public.fn_orders_audit();


-- -----------------------------------------------------------------------------
-- 3. reset_demo_data()  -  bazanı ilkin vəziyyətə qaytarır
--    * orders, audit_logs, users, products təmizlənir, ID sayğacları 1-dən başlayır
--      (tələbələrin əlavə etdiyi istifadəçi/məhsullar da silinir)
--    * 5 demo istifadəçi (balans 1000.00, parollar bcrypt hash-li) və 10 məhsul yenidən yüklənir
--    * Yalnız postgres / pg_cron çağıra bilər (qa_guest edə bilməz)
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.reset_demo_data()
RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    -- Kimsə açıq transaksiya saxlayıbsa, təmizlik sonsuza qədər gözləməsin
    PERFORM set_config('lock_timeout', '20s', true);

    -- Hamısı bir əmrdə: FK-lar səbəbindən ayrı-ayrı TRUNCATE işləməzdi
    TRUNCATE TABLE orders, audit_logs, users, products RESTART IDENTITY;

    -- Demo parollar bələdçidə yazılıb (ali123, leyla123, ...), bazada isə yalnız hash saxlanılır
    INSERT INTO users (username, email, password, balance, role) VALUES
        ('ali',   'ali@qalab.test',   extensions.crypt('ali123',   extensions.gen_salt('bf', 8)), 1000.00, 'user'),
        ('leyla', 'leyla@qalab.test', extensions.crypt('leyla123', extensions.gen_salt('bf', 8)), 1000.00, 'user'),
        ('murad', 'murad@qalab.test', extensions.crypt('murad123', extensions.gen_salt('bf', 8)), 1000.00, 'user'),
        ('nigar', 'nigar@qalab.test', extensions.crypt('nigar123', extensions.gen_salt('bf', 8)), 1000.00, 'user'),
        ('admin', 'admin@qalab.test', extensions.crypt('admin123', extensions.gen_salt('bf', 8)), 1000.00, 'admin');

    -- Qeyd: id=6 məhsulun qiyməti dəqiq 100.00-dır: "100 AZN-dən yuxarı" endirimi üçün sərhəd dəyəri
    INSERT INTO products (name, category, price, stock_count, image_url) VALUES
        ('Wireless Mouse',              'Electronics',  25.00,  50, 'https://placehold.co/600x400/E7ECF3/17243B/png?text=Wireless+Mouse'),
        ('USB-C Cable 1m',              'Accessories',   9.90, 200, 'https://placehold.co/600x400/E7ECF3/17243B/png?text=USB-C+Cable'),
        ('Laptop Stand',                'Accessories',  45.00,  40, 'https://placehold.co/600x400/E7ECF3/17243B/png?text=Laptop+Stand'),
        ('Webcam HD 1080p',             'Electronics',  60.00,  20, 'https://placehold.co/600x400/E7ECF3/17243B/png?text=Webcam+HD'),
        ('Mechanical Keyboard',         'Electronics',  85.00,  30, 'https://placehold.co/600x400/E7ECF3/17243B/png?text=Keyboard'),
        ('Smart Watch',                 'Electronics', 100.00,  15, 'https://placehold.co/600x400/E7ECF3/17243B/png?text=Smart+Watch'),
        ('Bluetooth Speaker',           'Audio',       120.00,  25, 'https://placehold.co/600x400/E7ECF3/17243B/png?text=Speaker'),
        ('Gaming Chair',                'Furniture',   180.00,   8, 'https://placehold.co/600x400/E7ECF3/17243B/png?text=Gaming+Chair'),
        ('Noise-Cancelling Headphones', 'Audio',       250.00,  12, 'https://placehold.co/600x400/E7ECF3/17243B/png?text=Headphones'),
        ('Monitor 27 inch 4K',          'Electronics', 399.00,  10, 'https://placehold.co/600x400/E7ECF3/17243B/png?text=Monitor+4K');
END;
$$;

-- Funksiyanı yalnız sahibi (postgres) və pg_cron çağıra bilsin
REVOKE ALL ON FUNCTION public.reset_demo_data() FROM PUBLIC;

-- İlkin data (skript təkrar işlədilsə də təmiz vəziyyət alınır)
SELECT public.reset_demo_data();

-- v1 bazasından yeniləmə: cədvəllər əvvəlcədən varsa, çatışmayan CHECK-lər burada əlavə olunur.
-- (orders yuxarıda boşaldılıb, ona görə köhnə mənfi miqdarlı sətirlər yeni qaydanı pozmur)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_quantity_pos' AND conrelid = 'public.orders'::regclass) THEN
        ALTER TABLE orders ADD CONSTRAINT orders_quantity_pos CHECK (quantity > 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_total_nonneg' AND conrelid = 'public.orders'::regclass) THEN
        ALTER TABLE orders ADD CONSTRAINT orders_total_nonneg CHECK (total_price >= 0);
    END IF;
END
$$;


-- -----------------------------------------------------------------------------
-- 4. qa_guest ROLU  -  ictimai DBeaver / DataGrip girişi
--    users / products / orders: SELECT, INSERT, UPDATE.  audit_logs: yalnız SELECT.
--    DELETE, TRUNCATE, DROP, CREATE yoxdur.
-- -----------------------------------------------------------------------------

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'qa_guest') THEN
        CREATE ROLE qa_guest WITH LOGIN PASSWORD 'PublicQaPassword2026!';
    END IF;
END
$$;

-- Parol və limitlər hər dəfə eyniləşdirilir. Limitlər ictimai bazanı qoruyur:
--   statement_timeout                    - ağır / sonsuz sorğular 15 san.-dən sonra dayandırılır
--   idle_in_transaction_session_timeout  - açıq qalmış transaksiya reset-i blokladığı üçün 60 san.
--   idle_session_timeout                 - unudulmuş DBeaver bağlantıları 20 dəq.-dən sonra bağlanır
-- DİQQƏT: burada NOSUPERUSER / NOREPLICATION / NOBYPASSRLS yazmayın. Supabase-də postgres rolu superuser deyil
-- və bu bayraqlar "permission denied to alter role" xətası verir. CREATE ROLE onsuz da bu hüquqları vermir.
ALTER ROLE qa_guest WITH LOGIN PASSWORD 'PublicQaPassword2026!' CONNECTION LIMIT 25;
ALTER ROLE qa_guest SET statement_timeout                   = '15s';
ALTER ROLE qa_guest SET idle_in_transaction_session_timeout = '60s';
ALTER ROLE qa_guest SET idle_session_timeout                = '20min';

DO $$
BEGIN
    EXECUTE format('GRANT CONNECT ON DATABASE %I TO qa_guest', current_database());
EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'GRANT CONNECT atlandı (PUBLIC-in CONNECT hüququ onsuz da var).';
END
$$;

GRANT USAGE ON SCHEMA public TO qa_guest;
DO $$
BEGIN
    GRANT USAGE ON SCHEMA extensions TO qa_guest;   -- extensions.crypt() ilə hash-lənmiş parollu test istifadəçisi yaratmaq üçün
EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'extensions sxeminə USAGE verilə bilmədi: qa_guest əl ilə extensions.crypt() çağıra bilməz (API login-i bundan təsirlənmir).';
END
$$;
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO qa_guest;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO qa_guest;

-- audit_logs yalnız oxunur: qeydləri trigger (SECURITY DEFINER) yazır, tələbə saxtalaşdıra bilməz
REVOKE INSERT, UPDATE ON audit_logs FROM qa_guest;

-- Test istifadəçisi yaratmaq üçün köməkçi: parolu özü bcrypt ilə hash-ləyir.
--   SELECT public.create_test_user('test1', 'test123');
-- qa_guest-in extensions sxeminə çıxışı olmasa da işləyir.
CREATE OR REPLACE FUNCTION public.create_test_user(p_username text, p_password text, p_email text DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    new_id integer;
BEGIN
    IF coalesce(p_username, '') = '' OR coalesce(p_password, '') = '' THEN
        RAISE EXCEPTION 'username və password boş ola bilməz';
    END IF;
    INSERT INTO users (username, email, password)
    VALUES (p_username,
            coalesce(p_email, p_username || '@qalab.test'),
            extensions.crypt(p_password, extensions.gen_salt('bf', 8)))
    RETURNING id INTO new_id;
    RETURN new_id;
END;
$$;
REVOKE ALL ON FUNCTION public.create_test_user(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_test_user(text, text, text) TO qa_guest;

-- Row Level Security: Supabase-in avtomatik REST API-si (anon / authenticated) bu cədvəlləri
-- görməsin. qa_guest üçün: users/products/orders-a tam, audit_logs-a yalnız oxu policy-si.
ALTER TABLE users      ENABLE ROW LEVEL SECURITY;
ALTER TABLE products   ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders     ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS qa_guest_all  ON users;
DROP POLICY IF EXISTS qa_guest_all  ON products;
DROP POLICY IF EXISTS qa_guest_all  ON orders;
DROP POLICY IF EXISTS qa_guest_all  ON audit_logs;   -- v1-dən qala bilər
DROP POLICY IF EXISTS qa_guest_read ON audit_logs;
CREATE POLICY qa_guest_all  ON users      FOR ALL    TO qa_guest USING (true) WITH CHECK (true);
CREATE POLICY qa_guest_all  ON products   FOR ALL    TO qa_guest USING (true) WITH CHECK (true);
CREATE POLICY qa_guest_all  ON orders     FOR ALL    TO qa_guest USING (true) WITH CHECK (true);
CREATE POLICY qa_guest_read ON audit_logs FOR SELECT TO qa_guest USING (true);

-- Supabase-də anon / authenticated rollarının bu cədvəllərə və funksiyalara toxunmasını bağla
-- (adi PostgreSQL-də bu rollar olmadığı üçün şərtlidir)
DO $$
DECLARE r text;
BEGIN
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
            EXECUTE format('REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM %I', r);
            EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I', r);
            EXECUTE format('REVOKE ALL ON FUNCTION public.reset_demo_data()   FROM %I', r);
            EXECUTE format('REVOKE ALL ON FUNCTION public.fn_orders_audit()   FROM %I', r);
            EXECUTE format('REVOKE ALL ON FUNCTION public.create_test_user(text, text, text) FROM %I', r);
        END IF;
    END LOOP;
END
$$;


-- -----------------------------------------------------------------------------
-- 5. pg_cron  -  hər 6 saatdan bir (00:00, 06:00, 12:00, 18:00 UTC) avtomatik təmizlik
--    Hər gecə 03:00 üçün cədvəli '0 3 * * *' edin.
--    Əgər CREATE EXTENSION xəta verərsə: Dashboard -> Integrations -> Cron -> Enable.
-- -----------------------------------------------------------------------------

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
GRANT USAGE ON SCHEMA cron TO postgres;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA cron TO postgres;

-- Eyni adlı job varsa, üzərinə yazılır (təkrar işlətmək təhlükəsizdir)
SELECT cron.schedule(
    'qa-sandbox-reset',
    '0 */6 * * *',
    $job$ SELECT public.reset_demo_data(); $job$
);

-- cron.job_run_details özü təmizlənmir - həftədən köhnə qeydləri gündəlik silirik
SELECT cron.schedule(
    'qa-sandbox-cron-history-cleanup',
    '30 0 * * *',
    $job$ DELETE FROM cron.job_run_details WHERE end_time < now() - interval '7 days'; $job$
);


-- -----------------------------------------------------------------------------
-- 6. YOXLAMA SORĞULARI  (nəticəni Results panelində görəcəksiniz)
-- -----------------------------------------------------------------------------

-- qa_guest_oxuya_bilir sütununda hamısı true olmalıdır
SELECT 'users'      AS cedvel, count(*) AS setir, has_schema_privilege('qa_guest', 'public', 'USAGE') AND has_table_privilege('qa_guest', 'public.users', 'SELECT') AS qa_guest_oxuya_bilir FROM users
UNION ALL SELECT 'products',   count(*), has_schema_privilege('qa_guest', 'public', 'USAGE') AND has_table_privilege('qa_guest', 'public.products',   'SELECT') FROM products
UNION ALL SELECT 'orders',     count(*), has_schema_privilege('qa_guest', 'public', 'USAGE') AND has_table_privilege('qa_guest', 'public.orders',     'SELECT') FROM orders
UNION ALL SELECT 'audit_logs', count(*), has_schema_privilege('qa_guest', 'public', 'USAGE') AND has_table_privilege('qa_guest', 'public.audit_logs', 'SELECT') FROM audit_logs;

-- Parollar hash-dir? (bcrypt: $2a$08$...)
-- SELECT username, left(password, 7) AS hash_prefix FROM users;

-- Cron job-ları qurulubmu?
-- SELECT jobid, jobname, schedule, active FROM cron.job;
-- Son işləmələr:
-- SELECT jobid, status, return_message, start_time FROM cron.job_run_details ORDER BY start_time DESC LIMIT 5;
