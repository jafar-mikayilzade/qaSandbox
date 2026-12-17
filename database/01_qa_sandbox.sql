-- =============================================================================
--  QA SANDBOX v2  -  Addim 1  -  Supabase (PostgreSQL) quraşdırma skripti
--
--  Harada işlədilir : Supabase Dashboard -> SQL Editor -> New query -> Run
--  Təkrar işlətmək  : olar. Cədvəllər qorunur; funksiya, trigger, rol və policy-lər
--                     yenilənir; sonda demo data sıfırlanır (reset_demo_data()).
--
--  V2.2: Çağırışlar (Arena): arena_employees (cədvəl), arena_jobs + arena_jobs_v (asinxron iş), arena_otps (OTP / sürət limiti)
--  V2.1: Bank modulu (kartdan karta köçürmə): cards, bank_transfers cədvəlləri, audit trigger-ləri, 7 demo kart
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

-- Bank modulu ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS cards (
    id                   SERIAL        PRIMARY KEY,
    user_id              INT           NOT NULL REFERENCES users(id),
    card_number          VARCHAR(16)   NOT NULL UNIQUE,
    holder_name          VARCHAR(60)   NOT NULL,
    expiry_month         INT           NOT NULL,
    expiry_year          INT           NOT NULL,
    cvv_hash             VARCHAR(100)  NOT NULL,   -- CVV açıq saxlanılmır (bcrypt)
    balance              DECIMAL(12,2) NOT NULL DEFAULT 0,
    status               VARCHAR(10)   NOT NULL DEFAULT 'ACTIVE',
    failed_cvv_attempts  INT           NOT NULL DEFAULT 0,   -- 3 ardıcıl səhv CVV kartı bloklayır
    created_at           TIMESTAMP     NOT NULL DEFAULT (NOW() AT TIME ZONE 'UTC'),
    CONSTRAINT cards_number_fmt    CHECK (card_number ~ '^[0-9]{16}$'),
    CONSTRAINT cards_expiry_month  CHECK (expiry_month BETWEEN 1 AND 12),
    CONSTRAINT cards_expiry_year   CHECK (expiry_year BETWEEN 2000 AND 2100),
    CONSTRAINT cards_balance_nonneg CHECK (balance >= 0),
    CONSTRAINT cards_status_chk    CHECK (status IN ('ACTIVE', 'BLOCKED'))
);

CREATE TABLE IF NOT EXISTS bank_transfers (
    id            SERIAL        PRIMARY KEY,
    reference     VARCHAR(16)   NOT NULL UNIQUE,
    from_card_id  INT           NOT NULL REFERENCES cards(id),
    to_card_id    INT           NOT NULL REFERENCES cards(id),
    amount        DECIMAL(12,2) NOT NULL,
    fee           DECIMAL(12,2) NOT NULL DEFAULT 0,
    status        VARCHAR(12)   NOT NULL DEFAULT 'COMPLETED',
    created_at    TIMESTAMP     NOT NULL DEFAULT (NOW() AT TIME ZONE 'UTC'),
    CONSTRAINT bank_transfers_amount_pos CHECK (amount > 0),
    CONSTRAINT bank_transfers_fee_nonneg CHECK (fee >= 0),
    CONSTRAINT bank_transfers_diff_cards CHECK (from_card_id <> to_card_id),
    CONSTRAINT bank_transfers_status_chk CHECK (status IN ('COMPLETED', 'REVERSED'))
);

CREATE INDEX IF NOT EXISTS idx_cards_user_id            ON cards (user_id);
CREATE INDEX IF NOT EXISTS idx_bank_transfers_from_card ON bank_transfers (from_card_id, created_at);
CREATE INDEX IF NOT EXISTS idx_bank_transfers_to_card   ON bank_transfers (to_card_id);

-- Çağırışlar (Arena) ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS arena_employees (
    id          SERIAL        PRIMARY KEY,
    full_name   VARCHAR(80)   NOT NULL,
    department  VARCHAR(30)   NOT NULL,
    job_title   VARCHAR(50)   NOT NULL,
    salary      DECIMAL(10,2) NOT NULL,
    hire_date   DATE          NOT NULL,
    active      BOOLEAN       NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS arena_jobs (
    id                SERIAL       PRIMARY KEY,
    user_id           INT          NOT NULL REFERENCES users(id),
    name              VARCHAR(60)  NOT NULL,
    duration_seconds  INT          NOT NULL,
    fail_at_percent   INT,                       -- NULL: uğurla bitir; 1..99: bu faizdə xəta ilə dayan
    started_at        TIMESTAMP    NOT NULL DEFAULT (NOW() AT TIME ZONE 'UTC'),
    cancelled_at      TIMESTAMP,
    CONSTRAINT arena_jobs_duration CHECK (duration_seconds BETWEEN 3 AND 60),
    CONSTRAINT arena_jobs_fail_at  CHECK (fail_at_percent IS NULL OR fail_at_percent BETWEEN 1 AND 99)
);

-- İşin vəziyyəti heç yerdə "saxlanmır", vaxtdan hesablanır: progress/status həmişə cari anı göstərir.
-- QUEUED (ilk saniyə) -> RUNNING -> DONE | FAILED (fail_at_percent) | CANCELLED
CREATE OR REPLACE VIEW public.arena_jobs_v AS
SELECT j.id, j.user_id, j.name, j.duration_seconds, j.fail_at_percent, j.started_at, j.cancelled_at,
       CASE WHEN j.fail_at_percent IS NOT NULL AND e.raw >= j.fail_at_percent THEN j.fail_at_percent ELSE e.raw END AS progress,
       CASE WHEN j.cancelled_at IS NOT NULL THEN 'CANCELLED'
            WHEN j.fail_at_percent IS NOT NULL AND e.raw >= j.fail_at_percent THEN 'FAILED'
            WHEN e.raw >= 100 THEN 'DONE'
            WHEN e.secs < 1 THEN 'QUEUED'
            ELSE 'RUNNING' END AS status
FROM arena_jobs j
CROSS JOIN LATERAL (
    SELECT GREATEST(0, EXTRACT(EPOCH FROM (COALESCE(j.cancelled_at, NOW() AT TIME ZONE 'UTC') - j.started_at))) AS secs,
           LEAST(100, FLOOR(GREATEST(0, EXTRACT(EPOCH FROM (COALESCE(j.cancelled_at, NOW() AT TIME ZONE 'UTC') - j.started_at))) * 100.0 / j.duration_seconds))::int AS raw
) e;

CREATE TABLE IF NOT EXISTS arena_otps (
    id            SERIAL      PRIMARY KEY,
    user_id       INT         NOT NULL REFERENCES users(id),
    code          VARCHAR(6)  NOT NULL,   -- TEST MÜHİTİ: kod açıq saxlanılır ki, DBeaver ilə oxuyub UI/API-də istifadə edəsiniz
    created_at    TIMESTAMP   NOT NULL DEFAULT (NOW() AT TIME ZONE 'UTC'),
    expires_at    TIMESTAMP   NOT NULL,
    attempts      INT         NOT NULL DEFAULT 0,
    used_at       TIMESTAMP,
    locked_until  TIMESTAMP,
    CONSTRAINT arena_otps_code_fmt CHECK (code ~ '^[0-9]{6}$')
);

CREATE INDEX IF NOT EXISTS idx_arena_otps_user ON arena_otps (user_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_arena_jobs_user ON arena_jobs (user_id, id DESC);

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

-- Bank: köçürmə yaranan, kartın balansı və ya statusu dəyişən an audit_logs-a yazılır
CREATE OR REPLACE FUNCTION public.fn_bank_audit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    IF TG_TABLE_NAME = 'bank_transfers' THEN
        IF TG_OP = 'INSERT' THEN
            INSERT INTO audit_logs (entity_name, entity_id, action, details)
            VALUES ('bank_transfers', NEW.id, 'INSERT',
                    format('reference=%s, from_card_id=%s, to_card_id=%s, amount=%s, fee=%s, status=%s',
                           NEW.reference, NEW.from_card_id, NEW.to_card_id, NEW.amount, NEW.fee, NEW.status));
        ELSE
            INSERT INTO audit_logs (entity_name, entity_id, action, details)
            VALUES ('bank_transfers', NEW.id, 'UPDATE', format('status: %s -> %s', OLD.status, NEW.status));
        END IF;
    ELSE
        INSERT INTO audit_logs (entity_name, entity_id, action, details)
        VALUES ('cards', NEW.id, 'UPDATE',
                format('balance: %s -> %s; status: %s -> %s', OLD.balance, NEW.balance, OLD.status, NEW.status));
    END IF;
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.fn_bank_audit() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_bank_transfers_audit ON bank_transfers;
CREATE TRIGGER trg_bank_transfers_audit
    AFTER INSERT OR UPDATE ON bank_transfers
    FOR EACH ROW EXECUTE FUNCTION public.fn_bank_audit();

DROP TRIGGER IF EXISTS trg_cards_audit ON cards;
CREATE TRIGGER trg_cards_audit
    AFTER UPDATE ON cards
    FOR EACH ROW
    WHEN (OLD.balance IS DISTINCT FROM NEW.balance OR OLD.status IS DISTINCT FROM NEW.status)
    EXECUTE FUNCTION public.fn_bank_audit();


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
    TRUNCATE TABLE arena_otps, arena_jobs, arena_employees, bank_transfers, cards, orders, audit_logs, users, products RESTART IDENTITY;

    -- Demo parollar bələdçidə yazılıb (ali123, leyla123, ...), bazada isə yalnız hash saxlanılır
    INSERT INTO users (username, email, password, balance, role) VALUES
        ('ali',   'ali@qalab.test',   extensions.crypt('ali123',   extensions.gen_salt('bf', 8)), 1000.00, 'user'),
        ('leyla', 'leyla@qalab.test', extensions.crypt('leyla123', extensions.gen_salt('bf', 8)), 1000.00, 'user'),
        ('murad', 'murad@qalab.test', extensions.crypt('murad123', extensions.gen_salt('bf', 8)), 1000.00, 'user'),
        ('nigar', 'nigar@qalab.test', extensions.crypt('nigar123', extensions.gen_salt('bf', 8)), 1000.00, 'user'),
        ('admin', 'admin@qalab.test', extensions.crypt('admin123', extensions.gen_salt('bf', 8)), 1000.00, 'admin');

    -- Demo kartlar (məşhur test nömrələri). CVV bazada hash-lidir; bələdçidə yazılıb.
    --   id=4 müddəti bitmiş kartdır (01/2024), id=6 bloklanmış kartdır.
    INSERT INTO cards (user_id, card_number, holder_name, expiry_month, expiry_year, cvv_hash, balance, status) VALUES
        (1, '4242424242424242', 'ALI MAMMADOV',    12, 2030, extensions.crypt('123', extensions.gen_salt('bf', 8)), 2500.00, 'ACTIVE'),
        (1, '5555555555554444', 'ALI MAMMADOV',    11, 2029, extensions.crypt('456', extensions.gen_salt('bf', 8)), 1000.00, 'ACTIVE'),
        (2, '4111111111111111', 'LEYLA HASANOVA',  10, 2030, extensions.crypt('321', extensions.gen_salt('bf', 8)), 1500.00, 'ACTIVE'),
        (2, '4012888888881881', 'LEYLA HASANOVA',   1, 2024, extensions.crypt('111', extensions.gen_salt('bf', 8)),  300.00, 'ACTIVE'),
        (3, '5105105105105100', 'MURAD ALIYEV',     9, 2029, extensions.crypt('789', extensions.gen_salt('bf', 8)),  800.00, 'ACTIVE'),
        (4, '4000056655665556', 'NIGAR HUSEYNOVA',  8, 2030, extensions.crypt('654', extensions.gen_salt('bf', 8)),  600.00, 'BLOCKED'),
        (5, '5200828282828210', 'ADMIN USER',       7, 2031, extensions.crypt('987', extensions.gen_salt('bf', 8)), 5000.00, 'ACTIVE');

    -- Arena: 60 işçi (cədvəl çağırışı). Maaşlar qəsdən təkrarlanır: eyni maaşlı sətirlərdə sıralama sabit qalmalıdır.
    -- Adlarda Azərbaycan hərfləri var (Əli, İlkin, Şəfa ...), 6 işçi qeyri-aktivdir (id 9, 18, 27, 36, 45, 54).
    INSERT INTO arena_employees (full_name, department, job_title, salary, hire_date, active)
    SELECT (ARRAY['Əli','Leyla','Murad','Nigar','İlkin','Şəfa','Gülşən','Rəşad','Aysel','Tural','Günay','Elçin','Səbinə','Orxan','Ülviyyə'])[1 + (g % 15)]
           || ' ' || (ARRAY['Məmmədov','Həsənova','Əliyev','Hüseynova','Qasımov','Cəfərova','Babayev','İsmayılova','Şirinov','Nəsibova','Kərimov','Abbasova'])[1 + ((g * 7) % 12)],
           (ARRAY['Engineering','QA','Product','Design','Support','Finance'])[1 + (g % 6)],
           (ARRAY['Junior','Middle','Senior','Lead'])[1 + (g % 4)] || ' ' || (ARRAY['Developer','Analyst','Specialist','Manager'])[1 + ((g * 3) % 4)],
           (1200 + ((g * 37) % 40) * 100 + (g % 5) * 25.5)::numeric(10,2),
           DATE '2018-01-01' + ((g * 53) % 2400),
           (g % 9) <> 0
    FROM generate_series(1, 60) AS g;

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

-- Test kartı yaratmaq üçün köməkçi (CVV-ni özü hash-ləyir):
--   SELECT public.create_test_card(1, '4000000000000002', '123', 500);
CREATE OR REPLACE FUNCTION public.create_test_card(
    p_user_id integer, p_card_number text, p_cvv text, p_balance numeric DEFAULT 1000,
    p_expiry_month integer DEFAULT 12, p_expiry_year integer DEFAULT 2030, p_holder text DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    new_id integer;
    holder text;
BEGIN
    SELECT coalesce(p_holder, upper(username)) INTO holder FROM users WHERE id = p_user_id;
    IF holder IS NULL THEN
        RAISE EXCEPTION 'istifadəçi tapılmadı: %', p_user_id;
    END IF;
    INSERT INTO cards (user_id, card_number, holder_name, expiry_month, expiry_year, cvv_hash, balance)
    VALUES (p_user_id, p_card_number, holder, p_expiry_month, p_expiry_year,
            extensions.crypt(p_cvv, extensions.gen_salt('bf', 8)), p_balance)
    RETURNING id INTO new_id;
    RETURN new_id;
END;
$$;
REVOKE ALL ON FUNCTION public.create_test_card(integer, text, text, numeric, integer, integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_test_card(integer, text, text, numeric, integer, integer, text) TO qa_guest;

-- Row Level Security: Supabase-in avtomatik REST API-si (anon / authenticated) bu cədvəlləri
-- görməsin. qa_guest üçün: users/products/orders-a tam, audit_logs-a yalnız oxu policy-si.
ALTER TABLE users      ENABLE ROW LEVEL SECURITY;
ALTER TABLE products   ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders     ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE cards          ENABLE ROW LEVEL SECURITY;
ALTER TABLE bank_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE arena_employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE arena_jobs      ENABLE ROW LEVEL SECURITY;
ALTER TABLE arena_otps      ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS qa_guest_all  ON users;
DROP POLICY IF EXISTS qa_guest_all  ON products;
DROP POLICY IF EXISTS qa_guest_all  ON orders;
DROP POLICY IF EXISTS qa_guest_all  ON audit_logs;   -- v1-dən qala bilər
DROP POLICY IF EXISTS qa_guest_read ON audit_logs;
DROP POLICY IF EXISTS qa_guest_all  ON cards;
DROP POLICY IF EXISTS qa_guest_all  ON bank_transfers;
DROP POLICY IF EXISTS qa_guest_all  ON arena_employees;
DROP POLICY IF EXISTS qa_guest_all  ON arena_jobs;
DROP POLICY IF EXISTS qa_guest_all  ON arena_otps;
CREATE POLICY qa_guest_all  ON users      FOR ALL    TO qa_guest USING (true) WITH CHECK (true);
CREATE POLICY qa_guest_all  ON products   FOR ALL    TO qa_guest USING (true) WITH CHECK (true);
CREATE POLICY qa_guest_all  ON orders     FOR ALL    TO qa_guest USING (true) WITH CHECK (true);
CREATE POLICY qa_guest_read ON audit_logs FOR SELECT TO qa_guest USING (true);
CREATE POLICY qa_guest_all  ON cards          FOR ALL    TO qa_guest USING (true) WITH CHECK (true);
CREATE POLICY qa_guest_all  ON bank_transfers FOR ALL    TO qa_guest USING (true) WITH CHECK (true);
CREATE POLICY qa_guest_all  ON arena_employees FOR ALL    TO qa_guest USING (true) WITH CHECK (true);
CREATE POLICY qa_guest_all  ON arena_jobs      FOR ALL    TO qa_guest USING (true) WITH CHECK (true);
CREATE POLICY qa_guest_all  ON arena_otps      FOR ALL    TO qa_guest USING (true) WITH CHECK (true);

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
            EXECUTE format('REVOKE ALL ON FUNCTION public.create_test_card(integer, text, text, numeric, integer, integer, text) FROM %I', r);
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
UNION ALL SELECT 'audit_logs', count(*), has_schema_privilege('qa_guest', 'public', 'USAGE') AND has_table_privilege('qa_guest', 'public.audit_logs', 'SELECT') FROM audit_logs
UNION ALL SELECT 'cards',          count(*), has_schema_privilege('qa_guest', 'public', 'USAGE') AND has_table_privilege('qa_guest', 'public.cards', 'SELECT') FROM cards
UNION ALL SELECT 'bank_transfers', count(*), has_schema_privilege('qa_guest', 'public', 'USAGE') AND has_table_privilege('qa_guest', 'public.bank_transfers', 'SELECT') FROM bank_transfers
UNION ALL SELECT 'arena_employees', count(*), has_schema_privilege('qa_guest', 'public', 'USAGE') AND has_table_privilege('qa_guest', 'public.arena_employees', 'SELECT') FROM arena_employees
UNION ALL SELECT 'arena_jobs_v',    count(*), has_schema_privilege('qa_guest', 'public', 'USAGE') AND has_table_privilege('qa_guest', 'public.arena_jobs_v', 'SELECT') FROM arena_jobs_v
UNION ALL SELECT 'arena_otps',      count(*), has_schema_privilege('qa_guest', 'public', 'USAGE') AND has_table_privilege('qa_guest', 'public.arena_otps', 'SELECT') FROM arena_otps;

-- Parollar hash-dir? (bcrypt: $2a$08$...)
-- SELECT username, left(password, 7) AS hash_prefix FROM users;

-- Cron job-ları qurulubmu?
-- SELECT jobid, jobname, schedule, active FROM cron.job;
-- Son işləmələr:
-- SELECT jobid, status, return_message, start_time FROM cron.job_run_details ORDER BY start_time DESC LIMIT 5;
