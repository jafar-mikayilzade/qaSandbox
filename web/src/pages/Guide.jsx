import { Link } from "react-router-dom";
import postmanTemplate from "../postman_collection.json";
import { API_BASE_URL, APK_URL, DB, DEMO_ACCOUNTS, DEMO_CARDS, SWAGGER_URL } from "../config";
import { useHealth } from "../health";
import { useDocumentTitle } from "../hooks";
import { Button, CopyButton, LayerTag, buttonClass, cx } from "../components/ui";

/* ------------------------------------------------------------------ köməkçilər */

function downloadPostman() {
  const collection = structuredClone(postmanTemplate);
  const baseUrl = collection.variable.find((v) => v.key === "baseUrl");
  if (baseUrl) baseUrl.value = API_BASE_URL; // kolleksiya birbaşa bu API-yə baxsın
  const blob = new Blob([JSON.stringify(collection, null, 2)], { type: "application/json" });
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = "QA-Sandbox-v2.postman_collection.json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

const Code = ({ children }) => <code className="code-inline">{children}</code>;

function CodeBlock({ code, testId }) {
  return (
    <div data-testid={testId}>
      <pre className="overflow-x-auto rounded-md bg-ink p-4 font-mono text-sm leading-relaxed text-bench">{code}</pre>
      <CopyButton value={code} label="Kopyala" className="mt-2" />
    </div>
  );
}

function Section({ id, title, intro, children }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="text-[clamp(1.4rem,3.4vw,1.9rem)]">{title}</h2>
      {intro && <p className="mt-2 max-w-[65ch] text-ink-soft">{intro}</p>}
      <div className="mt-6">{children}</div>
    </section>
  );
}

/* ------------------------------------------------------------------ canlı zəncir */

function ChainNode({ label, title, note, on, tone, testId }) {
  const fill = { cobalt: "bg-cobalt", ember: "bg-ember", pine: "bg-pine" }[tone];
  return (
    <div className="flex w-24 shrink-0 flex-col items-start gap-2 sm:w-36" data-testid={testId} data-on={on ? "true" : "false"}>
      <div
        className={cx(
          "grid h-14 w-14 place-items-center rounded-xl font-display text-lg font-extrabold transition-colors duration-500",
          on ? cx(fill, "text-white") : "border-2 border-dashed border-rule bg-sheet text-ink-soft",
        )}
        style={{ fontStretch: "112%" }}
      >
        {label}
      </div>
      <div>
        <p className="font-semibold leading-tight">{title}</p>
        <p className="text-sm text-ink-soft">{note}</p>
      </div>
    </div>
  );
}

function ChainLink({ on, waiting, tone, delay }) {
  const fill = { ember: "bg-ember", pine: "bg-pine" }[tone];
  return (
    <div className="mt-[26px] h-[3px] min-w-3 flex-1 bg-rule" aria-hidden="true">
      <div
        className={cx(
          "h-full origin-left transition-transform duration-700 ease-out",
          fill,
          on || waiting ? "scale-x-100" : "scale-x-0",
          delay,
        )}
        style={waiting ? { animation: "link-wait 1.2s ease-in-out infinite" } : undefined}
      />
    </div>
  );
}

// Bu zəncir həqiqi /health cavabına görə yanır: API cavab verirsə ikinci, baza qoşuludursa üçüncü qat işıqlanır.
function LayerChain() {
  const h = useHealth();
  const apiOn = h.state === "online";
  const dbOn = apiOn && h.db === true;
  const waiting = h.state === "checking" || h.state === "waking";
  const apiNote = apiOn ? `${h.latency} ms` : waiting ? "oyanır…" : "cavab vermir";
  const dbNote = dbOn ? "qoşulub" : apiOn ? "əlçatan deyil" : "gözləyir";

  return (
    <div data-testid="layer-chain" className="mt-8 flex max-w-2xl items-start">
      <ChainNode testId="chain-ui" label="UI" title="Veb və mobil" note="bu səhifə açıqdır" on tone="cobalt" />
      <ChainLink on={apiOn} waiting={waiting} tone="ember" />
      <ChainNode testId="chain-api" label="API" title="REST və Swagger" note={apiNote} on={apiOn} tone="ember" />
      <ChainLink on={dbOn} waiting={false} tone="pine" delay="delay-500" />
      <ChainNode testId="chain-db" label="DB" title="PostgreSQL" note={dbNote} on={dbOn} tone="pine" />
    </div>
  );
}

function Hero() {
  const h = useHealth();
  return (
    <section className="mx-auto max-w-6xl px-4 pb-12 pt-12 sm:pt-16">
      <h1 className="max-w-[18ch] text-[clamp(2rem,6.2vw,3.6rem)]">Bir sifariş, üç yoxlama</h1>
      <p className="mt-5 max-w-[60ch] text-lg text-ink-soft">
        Veb və ya mobil tətbiqdən sifariş verin, API ilə cavabı oxuyun, SQL ilə bazada təsdiqləyin. Üçü də eyni canlı sistemdir,
        bir yerdə etdiyiniz dəyişiklik digərlərində dərhal görünür.
      </p>
      <div className="mt-7 flex flex-wrap gap-3">
        <Link to="/app" data-testid="hero-open-store" className={buttonClass("primary")}>Test tətbiqini aç</Link>
        <a href={SWAGGER_URL} target="_blank" rel="noreferrer" data-testid="hero-swagger" className={buttonClass("secondary")}>Swagger UI</a>
      </div>
      <LayerChain />
      {(h.state === "waking" || h.state === "checking") && (
        <p className="mt-4 max-w-[60ch] text-sm text-ink-soft" data-testid="cold-start-note">
          Pulsuz serverdə API boş qalanda yatır. İlk sorğu 30–60 saniyə çəkə bilər, səhifə hazır olanda zəncir özü yanacaq.
        </p>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ qoşulma */

function Panel({ layer, tone, title, children, testId }) {
  const rail = { cobalt: "border-l-cobalt", ember: "border-l-ember", pine: "border-l-pine" }[tone];
  return (
    <div data-testid={testId} className={cx("rounded-lg border border-l-4 border-rule bg-sheet p-5", rail)}>
      <div className="flex items-center gap-2">
        <LayerTag layer={layer} />
        <h3 className="text-lg">{title}</h3>
      </div>
      <div className="mt-4">{children}</div>
    </div>
  );
}

function ValueRow({ label, value, id }) {
  return (
    <div className="grid grid-cols-[5.5rem_minmax(0,1fr)_auto] items-center gap-x-3 border-b border-rule py-2 last:border-b-0 sm:grid-cols-[7rem_minmax(0,1fr)_auto]">
      <dt className="text-ink-soft">{label}</dt>
      <dd className="break-all font-mono text-sm" data-testid={`value-${id}`}>{value}</dd>
      <CopyButton value={value} testId={`copy-${id}`} />
    </div>
  );
}

function Connect() {
  const jdbc = `jdbc:postgresql://${DB.host}:${DB.port}/${DB.database}?sslmode=${DB.sslmode}`;
  return (
    <Section id="qosulma" title="Qoşulma məlumatları" intro="Dörd mühitin hamısı bir-biri ilə sinxrondur. Hansından başlamağınız fərq etmir.">
      <div className="space-y-5">
        <Panel layer="UI" tone="cobalt" title="Veb və Android tətbiqi" testId="panel-ui">
          <p className="max-w-[62ch]">
            Hər iki tətbiq eyni API-yə qoşulur və bütün elementlərdə sabit locator-lar var (Selenium, Playwright, Cypress, Appium). Veb tətbiqdə üç modul var: Bank, Mağaza və Çağırışlar. Android tətbiqində hələlik yalnız Mağaza var.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link to="/app" data-testid="open-store-btn" className={buttonClass("primary")}>Test tətbiqini aç</Link>
            {APK_URL ? (
              <a href={APK_URL} download data-testid="download-apk-btn" className={buttonClass("secondary")}>Android APK yüklə</a>
            ) : (
              <span data-testid="download-apk-btn" aria-disabled="true" className={buttonClass("secondary", "cursor-not-allowed opacity-50")}>
                Android APK (hələ əlavə edilməyib)
              </span>
            )}
          </div>
          <p className="mt-3 text-sm text-ink-soft">APK-nı quraşdırmaq üçün telefonda “naməlum mənbələrdən quraşdırma” icazəsi lazımdır.</p>
        </Panel>

        <Panel layer="API" tone="ember" title="REST API, Swagger və Postman" testId="panel-api">
          <dl>
            <ValueRow label="Base URL" value={API_BASE_URL} id="api-base" />
          </dl>
          <div className="mt-4 flex flex-wrap gap-3">
            <a href={SWAGGER_URL} target="_blank" rel="noreferrer" data-testid="swagger-link" className={buttonClass("primary")}>Swagger UI-ı aç</a>
            <Button variant="secondary" data-testid="download-postman-btn" onClick={downloadPostman}>Postman kolleksiyasını yüklə (.json)</Button>
          </div>
          <p className="mt-3 max-w-[62ch] text-sm text-ink-soft">
            Əvvəl <Code>POST /api/auth/login</Code> ilə token alın, sonra Swagger-də <strong>Authorize</strong> düyməsinə yapışdırın.
            Postman kolleksiyasında login sorğusu tokeni özü saxlayır.
          </p>
        </Panel>

        <Panel layer="DB" tone="pine" title="PostgreSQL (DBeaver, DataGrip)" testId="panel-db">
          <dl>
            <ValueRow label="Host" value={DB.host} id="db-host" />
            <ValueRow label="Port" value={DB.port} id="db-port" />
            <ValueRow label="Database" value={DB.database} id="db-name" />
            <ValueRow label="User" value={DB.user} id="db-user" />
            <ValueRow label="Password" value={DB.password} id="db-password" />
            <ValueRow label="SSL mode" value={DB.sslmode} id="db-sslmode" />
            <ValueRow label="JDBC URL" value={jdbc} id="db-jdbc" />
          </dl>
          <ol className="mt-4 list-decimal space-y-1 pl-5">
            <li>DBeaver-də <strong>Database → New Database Connection → PostgreSQL</strong> seçin.</li>
            <li>Yuxarıdakı dəyərləri olduğu kimi kopyalayın (User sahəsindəki nöqtədən sonrakı hissə də daxil).</li>
            <li><strong>Test Connection</strong> edin. SSL xətası çıxsa, Driver properties-də <Code>sslmode=require</Code> yazın.</li>
          </ol>
          <p className="mt-3 max-w-[62ch] text-sm text-ink-soft">
            Bu rol users, products və orders cədvəllərini oxuya, əlavə edə və yeniləyə bilir. audit_logs yalnız oxunur. Cədvəlləri silmək, boşaltmaq və yaratmaq olmur. 15 saniyədən uzun sorğular dayandırılır.
          </p>
        </Panel>
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ demo hesablar */

function Accounts() {
  return (
    <Section id="hesablar" title="Demo hesablar" intro="Hər birinin başlanğıc balansı 1000.00 AZN-dir. SQL ilə öz istifadəçinizi də əlavə edib API-dən daxil ola bilərsiniz.">
      <div className="overflow-x-auto rounded-lg border border-rule bg-sheet" data-testid="demo-accounts-table">
        <table className="w-full min-w-[34rem] text-left">
          <thead>
            <tr className="border-b border-rule text-ink-soft">
              <th className="px-4 py-2 font-semibold">ID</th>
              <th className="px-4 py-2 font-semibold">İstifadəçi adı</th>
              <th className="px-4 py-2 font-semibold">Parol</th>
              <th className="px-4 py-2 font-semibold">Rol</th>
            </tr>
          </thead>
          <tbody>
            {DEMO_ACCOUNTS.map((a) => (
              <tr key={a.username} className="border-b border-rule last:border-b-0" data-testid={`demo-row-${a.username}`}>
                <td className="px-4 py-2.5">{a.id}</td>
                <td className="px-4 py-2.5">
                  <span className="mr-2 font-mono">{a.username}</span>
                  <CopyButton value={a.username} testId={`copy-username-${a.username}`} />
                </td>
                <td className="px-4 py-2.5">
                  <span className="mr-2 font-mono">{a.password}</span>
                  <CopyButton value={a.password} testId={`copy-password-${a.username}`} />
                </td>
                <td className="px-4 py-2.5">{a.role}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ E2E ssenari */

const SQL_E2E = `-- Balans
SELECT id, username, balance FROM users WHERE id = 1;

-- Stok (7 = Bluetooth Speaker)
SELECT id, name, price, stock_count FROM products WHERE id = 7;

-- Sifarişlər
SELECT * FROM orders WHERE user_id = 1 ORDER BY id DESC;

-- Audit: trigger özü yazır
SELECT * FROM audit_logs ORDER BY id DESC LIMIT 10;`;

const SQL_NEW_USER = `-- Köməkçi funksiya parolu özü bcrypt ilə hash-ləyir və yeni istifadəçinin id-sini qaytarır
SELECT public.create_test_user('test1', 'test123');

-- Parolu əl ilə INSERT etsəniz hash lazımdır: açıq mətnlə yazılmış parolla login həmişə rədd edilir`;

const SQL_COMPLETED = `-- Sifarişin statusunu əl ilə dəyişin, sonra API-dən ləğv etməyə çalışın
UPDATE orders SET status = 'COMPLETED' WHERE id = 1;`;

function Scenario() {
  const steps = [
    {
      layer: "UI",
      title: "Sifariş verin",
      body: (
        <>Test tətbiqində <Code>ali</Code> ilə daxil olun və Bluetooth Speaker-dən 2 ədəd sifariş edin. Eyni addımları Android tətbiqində də edə bilərsiniz.</>
      ),
    },
    {
      layer: "API",
      title: "API cavabını oxuyun",
      body: (
        <>Swagger və ya Postman ilə daxil olub <Code>GET /api/orders?user_id=1</Code> göndərin: yeni sifariş <Code>PENDING</Code> görünür və <Code>total_price</Code> 216.00 olur (2 × 108.00, UI-da gördüyünüz məbləğ). <Code>GET /api/products</Code> cavabında stok 2 azalıb.</>
      ),
    },
    {
      layer: "DB",
      title: "Bazada təsdiqləyin",
      body: <>DBeaver ilə qoşulub aşağıdakı sorğuları işlədin. Balans, stok, sifariş və audit qeydi API cavabları ilə üst-üstə düşməlidir.</>,
      code: SQL_E2E,
      testId: "sql-e2e",
    },
    {
      layer: "API",
      title: "İstiqaməti çevirin",
      body: <><Code>POST /api/orders</Code> ilə yeni sifariş göndərin, sonra Test tətbiqində Sifarişlərim səhifəsinə baxın. Başlıqdakı balans dəyişməlidir.</>,
    },
    {
      layer: "DB",
      title: "Ləğv edin və qatları müqayisə edin",
      body: (
        <>Sifarişi ləğv edin (tətbiqdə və ya <Code>PUT /api/orders/{"{id}"}/cancel</Code> ilə). Balans və stok ilkin dəyərə qayıtmalı, audit_logs-da isə INSERT və sonra UPDATE (PENDING → CANCELLED) qeydləri görünməlidir.</>
      ),
    },
  ];

  return (
    <Section id="ssenari" title="End-to-End ssenari" intro="UI-dan API-yə, oradan bazaya. Eyni sifarişi üç qatda izləyin.">
      <ol className="space-y-6">
        {steps.map((s, i) => (
          <li key={s.title} className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-4">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-ink font-display font-bold text-bench">{i + 1}</span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg">{s.title}</h3>
                <LayerTag layer={s.layer} />
              </div>
              <p className="mt-1 max-w-[65ch]">{s.body}</p>
              {s.code && <div className="mt-3"><CodeBlock code={s.code} testId={s.testId} /></div>}
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-8 rounded-lg border border-rule bg-sheet p-5">
        <h3 className="text-lg">Status keçidini özünüz qurun</h3>
        <p className="mt-1 max-w-[65ch] text-ink-soft">
          Yeni sifariş həmişə <Code>PENDING</Code> olur və yalnız belə sifariş ləğv edilə bilər. <Code>COMPLETED</Code> statusunu sistem özü vermir,
          bazada siz verin və API-nin cavabını yoxlayın.
        </p>
        <div className="mt-3"><CodeBlock code={SQL_COMPLETED} testId="sql-completed" /></div>
      </div>
      <div className="mt-5 rounded-lg border border-rule bg-sheet p-5">
        <h3 className="text-lg">Öz test istifadəçinizi yaradın</h3>
        <p className="mt-1 max-w-[65ch] text-ink-soft">
          Yeni istifadəçini SQL ilə əlavə edib dərhal API və tətbiqlərdən daxil ola bilərsiniz. Başlanğıc balans 1000.00 AZN olur.
        </p>
        <div className="mt-3"><CodeBlock code={SQL_NEW_USER} testId="sql-new-user" /></div>
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ bank modulu */

const BANK_API = [
  ["GET", "/api/bank/cards?user_id={id}", "Kartlar (nömrə maskalanır)"],
  ["GET", "/api/bank/cards/lookup?card_number=...", "Alıcı kartını yoxla (ad maskalanır)"],
  ["POST", "/api/bank/transfers/quote", "Ön hesablama: komissiya, cəmi, əməliyyatdan sonra balans (pul çıxmır, CVV lazım deyil)"],
  ["POST", "/api/bank/transfers", "Köçürmə (CVV ilə)"],
  ["GET", "/api/bank/transfers?user_id={id}", "Tarixçə: OUT, IN, OWN"],
  ["GET", "/api/bank/transfers/{id}", "Qəbz (iştirakçı və ya admin)"],
  ["PUT", "/api/bank/cards/{id}/block", "Kartı blokla (sahibi və ya admin)"],
  ["PUT", "/api/bank/cards/{id}/unblock", "Kartı aktiv et (yalnız admin)"],
];

const SQL_BANK = `-- Kart balansları
SELECT id, user_id, card_number, balance, status, failed_cvv_attempts FROM cards ORDER BY id;

-- Köçürmələr
SELECT * FROM bank_transfers ORDER BY id DESC LIMIT 10;

-- Audit: köçürmə və hər kartın balans / status dəyişikliyi trigger ilə yazılır
SELECT * FROM audit_logs WHERE entity_name IN ('bank_transfers', 'cards') ORDER BY id DESC LIMIT 10;`;

const SQL_BANK_PREP = `-- Test datası hazırlayın
UPDATE cards SET status = 'BLOCKED' WHERE id = 3;          -- kartı blokla
UPDATE cards SET balance = 5 WHERE id = 1;                 -- vəsaiti azalt
UPDATE cards SET expiry_year = 2020 WHERE id = 2;          -- müddəti bitir
SELECT public.create_test_card(1, '4000000000000002', '555', 250);   -- yeni kart (CVV-ni özü hash-ləyir)`;

function Bank() {
  return (
    <Section
      id="bank"
      title="Bank modulu"
      intro={<>Kartdan karta köçürmə. Test App-da <strong>Bank</strong>-ı seçin. Eyni token və demo hesablarla işləyir, öz API-si (<Code>/api/bank/*</Code>) və öz cədvəlləri (<Code>cards</Code>, <Code>bank_transfers</Code>) var.</>}
    >
      <h3 className="text-lg">Demo kartlar</h3>
      <div className="mt-3 overflow-x-auto rounded-lg border border-rule bg-sheet" data-testid="demo-cards-table">
        <table className="w-full min-w-[44rem] text-left">
          <thead>
            <tr className="border-b border-rule text-ink-soft">
              <th className="px-4 py-2 font-semibold">ID</th>
              <th className="px-4 py-2 font-semibold">Sahibi</th>
              <th className="px-4 py-2 font-semibold">Kart nömrəsi</th>
              <th className="px-4 py-2 font-semibold">Bitmə</th>
              <th className="px-4 py-2 font-semibold">CVV</th>
              <th className="px-4 py-2 font-semibold">Balans</th>
              <th className="px-4 py-2 font-semibold">Vəziyyət</th>
            </tr>
          </thead>
          <tbody>
            {DEMO_CARDS.map((c) => (
              <tr key={c.id} className="border-b border-rule last:border-b-0" data-testid={`demo-card-${c.id}`}>
                <td className="px-4 py-2.5">{c.id}</td>
                <td className="px-4 py-2.5">{c.owner}</td>
                <td className="px-4 py-2.5">
                  <span className="mr-2 font-mono">{c.number}</span>
                  <CopyButton value={c.number.replace(/\s/g, "")} testId={`copy-card-${c.id}`} />
                </td>
                <td className="px-4 py-2.5 font-mono">{c.expiry}</td>
                <td className="px-4 py-2.5 font-mono">{c.cvv}</td>
                <td className="px-4 py-2.5">{c.balance}</td>
                <td className="px-4 py-2.5">{c.status}{c.note ? `, ${c.note}` : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 className="mt-8 text-lg">Qaydalar</h3>
      <ul className="mt-2 max-w-[70ch] list-disc space-y-2 pl-5" data-testid="bank-rules">
        <li>Məbləğ 1.00–1000.00 AZN. Bir kartdan gündə (UTC) ən çox 3000.00 AZN göndərmək olar.</li>
        <li>Komissiya: öz kartlarınız arasında 0.00, başqasının kartına məbləğin 1%-i (minimum 0.10, maksimum 5.00). Göndərən ödəyir: kartdan məbləğ və komissiya çıxılır, alıcıya yalnız məbləğ yazılır.</li>
        <li>Bloklanmış və ya müddəti bitmiş kart həm göndərə, həm də ala bilmir (<Code>409</Code>). Kart bitmə ayının sonuna qədər keçərlidir.</li>
        <li>3 ardıcıl səhv CVV kartı bloklayır, uğurlu köçürmə sayğacı sıfırlayır. Kartı sahibi bloklaya bilər, aktiv etmək yalnız admin-dir.</li>
        <li>Xəta ardıcıllığı: schema <Code>422</Code>, məbləğ aralığı <Code>400</Code>, alıcı nömrəsi Luhn <Code>400</Code>, göndərən kart <Code>404/403</Code>, bloklu və ya bitmiş <Code>409</Code>, CVV <Code>400</Code>, alıcı kart <Code>404</Code>, eyni kart <Code>400</Code>, alıcı bloklu və ya bitmiş <Code>409</Code>, vəsait <Code>400</Code>, gündəlik limit <Code>409</Code>.</li>
        <li>Kart nömrələri API cavablarında maskalanır, CVV bazada hash-dir. Hər köçürmə və hər kartın balans/status dəyişikliyi <Code>audit_logs</Code>-a düşür.</li>
      </ul>

      <h3 className="mt-8 text-lg">API</h3>
      <div className="mt-3 overflow-x-auto rounded-lg border border-rule bg-sheet" data-testid="bank-api-table">
        <table className="w-full min-w-[40rem] text-left align-top">
          <tbody>
            {BANK_API.map(([method, path, desc]) => (
              <tr key={method + path} className="border-b border-rule last:border-b-0">
                <td className="w-20 px-4 py-2.5 font-mono text-sm font-bold">{method}</td>
                <td className="px-4 py-2.5 font-mono text-sm">{path}</td>
                <td className="px-4 py-2.5">{desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 className="mt-8 text-lg">Ssenari: UI, API, DB</h3>
      <ol className="mt-3 max-w-[70ch] list-decimal space-y-2 pl-5">
        <li><LayerTag layer="UI" /> Bank → Köçürmə: <Code>ali</Code> ilə daxil olub 4242 kartından leyla-nın <Code>4111 1111 1111 1111</Code> kartına 100 AZN göndərin. Alıcının adı (<Code>LEYLA H***</Code>), komissiya 1.00 və cəmi 101.00 göstərilir, CVV <Code>123</Code> ilə təsdiq edin.</li>
        <li><LayerTag layer="API" /> <Code>POST /api/bank/transfers/quote</Code> eyni rəqəmləri verməlidir. <Code>GET /api/bank/transfers?user_id=1</Code> köçürməni <Code>OUT</Code>, <Code>user_id=2</Code> isə <Code>IN</Code> göstərir.</li>
        <li><LayerTag layer="DB" /> Aşağıdakı sorğularla yoxlayın: göndərən kart 101.00 azalıb, alıcı 100.00 artıb, <Code>bank_transfers</Code>-da sətir və <Code>audit_logs</Code>-da qeydlər var.</li>
      </ol>
      <div className="mt-3"><CodeBlock code={SQL_BANK} testId="sql-bank" /></div>
      <h3 className="mt-6 text-lg">Test datası hazırlamaq</h3>
      <p className="mt-1 max-w-[65ch] text-ink-soft">Bloklanmış, vəsaitsiz və ya müddəti bitmiş kart ssenarilərini bazada qurub UI və API cavabını yoxlayın.</p>
      <div className="mt-3"><CodeBlock code={SQL_BANK_PREP} testId="sql-bank-prep" /></div>
    </Section>
  );
}

/* ------------------------------------------------------------------ çağırışlar (arena) */

const ARENA_API = [
  ["GET", "/api/arena/employees?page=&size=&sort=&dir=&q=&department=", "Cədvəl: səhifələmə, sıralama, axtarış (auth lazım deyil)"],
  ["POST", "/api/arena/jobs", "Uzun iş başlat"],
  ["GET", "/api/arena/jobs/{id}", "İşin vəziyyəti (polling üçün)"],
  ["POST", "/api/arena/jobs/{id}/cancel", "İşi ləğv et"],
  ["POST", "/api/arena/otp/send", "OTP göndər (cooldown, saatlıq limit); 429 cavabında Retry-After başlığı"],
  ["GET", "/api/arena/otp/status", "OTP vəziyyəti (taymerlər üçün)"],
  ["POST", "/api/arena/otp/verify", "OTP təsdiqi (400, 404, 409, 410, 423)"],
];

const ARENA_CHALLENGES = [
  { id: "dynamic", title: "Dinamik elementlər", level: "Asan", layers: ["UI"],
    what: "10 kiçik tapşırıq: gecikməli düymə, yox olan bildiriş, dəyişən id, stale element, alert/confirm/prompt, iframe, hover, drag-and-drop, yeni tab, fayl seçimi.",
    check: "Sleep olmadan, yalnız düzgün gözləmə ilə keçin. Hər blokun öz ipucu var." },
  { id: "grid", title: "Cədvəl", level: "Orta", layers: ["UI", "API", "DB"],
    what: "60 işçi: səhifələmə, 5 sütuna görə sıralama, axtarış, departament filtri. Vəziyyət URL-dədir (?page=2&sort=salary&dir=desc&q=əli).",
    check: "Son səhifə, səhifədən kənar, bərabər maaşlı sətirlərin sırası, q=% və q=_, Əli kimi hərflər. UI-ın sorğusunu Postman-da təkrarlayıb SQL ilə müqayisə edin." },
  { id: "jobs", title: "Asinxron iş", level: "Orta", layers: ["UI", "API", "DB"],
    what: "QUEUED, RUNNING, DONE, FAILED, CANCELLED. Vəziyyəti arena_jobs_v görünüşü vaxtdan hesablayır, ayrıca worker yoxdur. Eyni anda ən çox 3 aktiv iş.",
    check: "Polling ilə gözləyin; ləğv; xəta ilə bitən iş (fail_at_percent); 4-cü iş (409); başqasının işi (403); eyni anda paralel başlatma." },
  { id: "otp", title: "OTP və sürət limiti", level: "Çətin", layers: ["UI", "API", "DB"],
    what: "Kod 60 san. keçərlidir, cooldown 30 san., saatda 5 kod, 3 səhv cəhddən sonra 120 san. blok. Kod cavabda gəlmir, arena_otps cədvəlindən oxunur.",
    check: "429 / 423 və Retry-After; 410 (vaxt keçib); 409 (istifadə olunub); kodu DB-dən oxuyub UI-da təsdiq edin; vaxtı SQL ilə geri çəkin; paralel göndərmə." },
];

const SQL_ARENA = `-- Cədvəl: UI-dakı nəticə ilə müqayisə (ikinci açar id bərabər maaşlarda sıranı sabit saxlayır)
SELECT id, full_name, salary FROM arena_employees ORDER BY salary DESC, id ASC LIMIT 10;

-- Asinxron iş: hesablanmış vəziyyət və ilkin parametrlər
SELECT id, name, status, progress FROM arena_jobs_v ORDER BY id DESC LIMIT 5;
SELECT * FROM arena_jobs ORDER BY id DESC LIMIT 5;

-- OTP: kodu oxuyun, vaxtı geri çəkin (gözləməmək üçün)
SELECT code, created_at, expires_at, attempts, used_at, locked_until FROM arena_otps WHERE user_id = 1 ORDER BY id DESC LIMIT 3;
UPDATE arena_otps SET created_at = created_at - interval '31 seconds' WHERE user_id = 1;`;

function Arena() {
  return (
    <Section id="arena" title="Çağırışlar" intro={<>Test App-da <strong>Çağırışlar</strong>-ı seçin. Hər çağırış bir QA bacarığını məşq etdirir və səhifəsində məqsəd, texnikalar və ipucu var. Cədvəl, asinxron iş və OTP çağırışlarının öz API-si (<Code>/api/arena/*</Code>) və cədvəlləri var.</>}>
      <div className="space-y-4" data-testid="arena-challenges">
        {ARENA_CHALLENGES.map((c) => (
          <article key={c.id} data-testid={`guide-arena-${c.id}`} className="rounded-lg border border-rule bg-sheet p-5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg">{c.title}</h3>
              <span className="rounded-md bg-cobalt-tint px-2 py-0.5 text-sm font-bold text-cobalt">{c.level}</span>
              {c.layers.map((l) => <LayerTag key={l} layer={l} />)}
            </div>
            <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-[6.5rem_minmax(0,1fr)]">
              <dt className="font-semibold">Nədir</dt>
              <dd>{c.what}</dd>
              <dt className="font-semibold">Yoxlayın</dt>
              <dd>{c.check}</dd>
            </dl>
          </article>
        ))}
      </div>
      <h3 className="mt-8 text-lg">API</h3>
      <div className="mt-3 overflow-x-auto rounded-lg border border-rule bg-sheet" data-testid="arena-api-table">
        <table className="w-full min-w-[40rem] text-left align-top">
          <tbody>
            {ARENA_API.map(([method, path, desc]) => (
              <tr key={method + path} className="border-b border-rule last:border-b-0">
                <td className="w-20 px-4 py-2.5 font-mono text-sm font-bold">{method}</td>
                <td className="px-4 py-2.5 font-mono text-sm">{path}</td>
                <td className="px-4 py-2.5">{desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3 className="mt-8 text-lg">DB sorğuları</h3>
      <div className="mt-3"><CodeBlock code={SQL_ARENA} testId="sql-arena" /></div>
    </Section>
  );
}

/* ------------------------------------------------------------------ locator-lar */

const LOCATORS = [
  ["Giriş", "login-username, login-password, login-submit, login-error, demo-login-ali"],
  ["Başlıq", "user-name, user-balance, refresh-balance-btn, logout-btn, nav-products, nav-orders, nav-profile"],
  ["Məhsullar", "product-card-{id}, product-name-{id}, product-price-{id}, product-old-price-{id}, product-stock-{id}, buy-btn-{id}, product-discount-badge-{id}"],
  ["Sifariş yarat", "order-quantity-input, order-quantity-increase, order-quantity-decrease, order-total, order-submit, order-success, order-id, order-charged, order-error"],
  ["Sifarişlərim", "order-row-{id}, order-product-{id}, order-quantity-{id}, order-total-{id}, order-status-{id}, cancel-btn-{id}, orders-empty, orders-message"],
  ["Profil", "profile-balance, profile-username, profile-email, profile-role, profile-id"],
  ["Modul seçimi", "choose-bank, choose-shop, choose-arena, switch-module-link, tab-app"],
  ["Çağırışlar", "arena-card-dynamic, arena-card-grid, arena-card-jobs, arena-card-otp, challenge-info, challenge-hint"],
  ["Dinamik elementlər", "delay-start, delay-ready, toast-trigger, toast-message, dynamic-id-btn, stale-select-{ad}, dialog-alert, dialog-confirm, dialog-prompt, dialog-result, demo-iframe, hover-trigger, hover-item-{n}, dnd-item-{n}, dnd-zone, open-popup, file-input, file-error"],
  ["Cədvəl", "grid-search, grid-department, grid-size, sort-{sütun}, grid-row-{id}, cell-name-{id}, cell-salary-{id}, page-first, page-prev, page-next, page-last, grid-page-info, grid-empty, grid-request-url"],
  ["Asinxron iş", "job-name, job-duration, job-fail-toggle, job-fail-at, job-start, job-status, job-percent, job-progress-bar, job-result, job-failed-message, job-cancel, job-error, job-row-{id}"],
  ["OTP", "otp-send, otp-code, otp-verify, otp-expires, otp-resend-timer, otp-attempts-left, otp-locked, otp-message, otp-error, otp-success"],
  ["Bank: kartlar", "card-{id}, card-number-{id}, card-balance-{id}, card-status-{id}, card-expiry-{id}, card-expired-{id}, block-btn-{id}, unblock-btn-{id}, cards-message"],
  ["Bank: köçürmə", "transfer-from-card, transfer-to-card, recipient-name, recipient-error, transfer-amount, transfer-continue, transfer-fee, transfer-total, transfer-cvv, transfer-confirm, transfer-back, transfer-success, transfer-reference, transfer-error"],
  ["Bank: əməliyyatlar", "transfer-row-{id}, transfer-direction-{id}, transfer-amount-{id}, transfer-fee-{id}, transfer-ref-{id}, transfer-status-{id}, transfers-empty"],
];

function Locators() {
  return (
    <Section id="locator" title="Locator-lar" intro={<>Veb-də <Code>data-testid</Code>, Android-də <Code>testID</Code> eyni adlarla işləyir. Android-də əlavə olaraq <Code>accessibilityLabel</Code> var (Appium üçün <Code>accessibility id</Code>). <Code>{"{id}"}</Code> bazadakı sətir nömrəsidir.</>}>
      <div className="overflow-x-auto rounded-lg border border-rule bg-sheet" data-testid="locators-table">
        <table className="w-full min-w-[40rem] text-left align-top">
          <tbody>
            {LOCATORS.map(([page, ids]) => (
              <tr key={page} className="border-b border-rule last:border-b-0">
                <th scope="row" className="w-36 px-4 py-3 font-semibold">{page}</th>
                <td className="px-4 py-3 font-mono text-sm leading-relaxed">{ids}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ düzəlişlər */

const FIXES = [
  {
    id: 1,
    title: "Mənfi miqdar artıq qəbul edilmir",
    layers: ["API", "DB"],
    before: <><Code>POST /api/orders</Code> ilə <Code>quantity: -3</Code> göndərəndə sifariş yaranırdı, balans və stok artırdı.</>,
    now: <><Code>quantity</Code> 1 ilə 1000 arasında olmalıdır: 0, mənfi və 1000-dən böyük dəyərlər <Code>422</Code> qaytarır. Bazada da <Code>orders_quantity_pos</Code> CHECK-i var.</>,
    verify: <>Postman-da <Code>quantity: -3</Code> göndərin: 422 gəlməli, balans və stok dəyişməməlidir. DBeaver-də <Code>quantity = -1</Code> ilə sətir əlavə etməyə çalışın: CHECK pozulur.</>,
  },
  {
    id: 2,
    title: "Ləğvdə stok da geri qayıdır",
    layers: ["API", "DB"],
    before: <>Ləğvdə pul qayıdırdı, amma <Code>products.stock_count</Code> artmırdı: stok həmişəlik itirdi.</>,
    now: <>Status, balans və stok eyni transaksiyada dəyişir. Ləğvdən sonra üçü də ilkin vəziyyətə qayıdır.</>,
    verify: <>Stoku qeyd edin, sifariş verin, ləğv edin: stok ilkin dəyərə, balans 1000.00 AZN-ə qayıtmalıdır. Təkrar ləğv 409 qaytarır və heç nə dəyişmir.</>,
  },
  {
    id: 3,
    title: "Qiyməti yalnız backend hesablayır",
    layers: ["UI", "API", "DB"],
    before: <>UI 100 AZN-dən baha məhsulda 10% endirimli qiymət göstərirdi, API və baza isə tam qiyməti yazırdı.</>,
    now: <>Endirimi API hesablayır (<Code>discount_percent</Code>, <Code>final_price</Code>). UI və mobil bu dəyəri göstərir, sifarişin <Code>total_price</Code>-ı da eyni dəyərdən çıxır. Dəqiq 100.00 AZN-lik məhsulda endirim yoxdur.</>,
    verify: <>Bluetooth Speaker-dən (120 AZN) 2 ədəd sifariş edin: UI 216.00 AZN göstərir, API və <Code>orders.total_price</Code> da 216.00 olmalıdır. Smart Watch-da (100.00) endirim yoxdur.</>,
  },
  {
    id: 4,
    title: "Süni gecikmə silinib",
    layers: ["API"],
    before: <><Code>GET /api/products?slow=true</Code> qəsdən 5 saniyə gözləyirdi.</>,
    now: <>Endpoint həmişə dərhal cavab verir, <Code>slow</Code> parametri nəzərə alınmır.</>,
    verify: <><Code>GET /api/products?slow=true</Code> sorğusunun cavab müddətini ölçün: saniyənin bir hissəsi olmalıdır.</>,
  },
  {
    id: 5,
    title: "Parollar hash kimi saxlanılır",
    layers: ["DB"],
    before: <>Parollar <Code>users</Code> cədvəlində açıq mətnlə idi.</>,
    now: <>Bazada bcrypt hash var (<Code>$2a$08$...</Code>), yoxlama bazada <Code>extensions.crypt</Code> ilə aparılır. Hash formatında olmayan dəyərlə login həmişə 401 verir.</>,
    verify: <><Code>SELECT username, left(password, 7) FROM users;</Code> sorğusunu işlədin. <Code>SELECT public.create_test_user('test1', 'test123');</Code> ilə hash-li test istifadəçisi yaradıb login olun.</>,
  },
  {
    id: 6,
    title: "audit_logs saxtalaşdırıla bilmir",
    layers: ["DB"],
    before: <><Code>qa_guest</Code> audit_logs cədvəlinə yaza bilirdi.</>,
    now: <><Code>qa_guest</Code> bu cədvəli yalnız oxuya bilir. Qeydləri trigger yazır və bu, orders-ı kim dəyişirsə dəyişsin (API, DBeaver) işləyir.</>,
    verify: <>DBeaver-də <Code>INSERT INTO audit_logs ...</Code> edin: permission denied. <Code>UPDATE orders ...</Code> edin: audit_logs-da yeni UPDATE qeydi görünür.</>,
  },
];

function Fixes() {
  return (
    <Section
      id="duzelisler"
      title="Düzəldilmiş bug-lar (təkrar test)"
      intro="Əvvəlki versiyadakı 4 qəsdən bug və 2 əlavə problem bu versiyada düzəldilib. Hər birini əvvəlki ssenari ilə təkrar yoxlayın: bu, confirmation / regression testinin özüdür."
    >
      <div data-testid="fixes-panel" className="space-y-4">
        {FIXES.map((f) => (
          <article key={f.id} data-testid={`fix-${f.id}`} className="rounded-lg border border-rule bg-sheet p-5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg">{f.title}</h3>
              {f.layers.map((l) => <LayerTag key={l} layer={l} />)}
            </div>
            <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-[8.5rem_minmax(0,1fr)]">
              <dt className="font-semibold">Əvvəl</dt>
              <dd>{f.before}</dd>
              <dt className="font-semibold">İndi</dt>
              <dd>{f.now}</dd>
              <dt className="font-semibold">Necə yoxlamaq olar</dt>
              <dd>{f.verify}</dd>
            </dl>
          </article>
        ))}
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ qaydalar */

function Rules() {
  return (
    <Section id="qaydalar" title="Qaydalar və xüsusiyyətlər">
      <ul className="max-w-[68ch] list-disc space-y-2 pl-5">
        <li>Verilənlər hər 6 saatdan bir (UTC 00:00, 06:00, 12:00, 18:00) ilkin vəziyyətə qaytarılır. Əlavə etdiyiniz istifadəçilər, sifarişlər və dəyişikliklər silinir.</li>
        <li><Code>GET /api/products</Code> tokensiz işləyir. Qalan sorğular tokensiz <Code>401</Code> qaytarır. Token 12 saat keçərlidir.</li>
        <li>İstifadəçi yalnız öz profilinə və sifarişlərinə baxa bilər (başqası üçün <Code>403</Code>). <Code>admin</Code> hamısına baxa bilər.</li>
        <li>Qiymət qaydası: 100 AZN-dən baha məhsullara 10% endirim tətbiq olunur (dəqiq 100.00 endirimsizdir). Endirimi API hesablayır, tətbiqlər cavabı göstərir.</li>
        <li><Code>quantity</Code> 1 ilə 1000 arasında olmalıdır (<Code>422</Code>). Stok çatmayanda <Code>409</Code>, balans çatmayanda <Code>400</Code> qaytarılır.</li>
        <li>Parollar bcrypt hash kimi saxlanılır, <Code>audit_logs</Code> cədvəlini <Code>qa_guest</Code> yalnız oxuya bilir.</li>
        <li>Real məlumat və real parol daxil etməyin. Hər kəs bazaya qoşula bilir.</li>
      </ul>
    </Section>
  );
}

/* ------------------------------------------------------------------ səhifə */

const SECTIONS = [
  ["qosulma", "Qoşulma"],
  ["hesablar", "Demo hesablar"],
  ["ssenari", "Ssenari"],
  ["bank", "Bank modulu"],
  ["arena", "Çağırışlar"],
  ["locator", "Locator-lar"],
  ["duzelisler", "Düzəlişlər"],
  ["qaydalar", "Qaydalar"],
];

function SectionNav() {
  return (
    <nav aria-label="Bələdçi bölmələri" className="hidden lg:block">
      <ul className="sticky top-24 border-l border-rule">
        {SECTIONS.map(([id, label]) => (
          <li key={id}>
            <a href={`#${id}`} className="-ml-px block border-l-2 border-transparent py-1.5 pl-4 text-ink-soft hover:border-ink hover:text-ink">
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export default function Guide() {
  useDocumentTitle("QA Lab Guide");
  return (
    <div data-testid="guide-page">
      <Hero />
      <div className="mx-auto max-w-6xl gap-12 px-4 pb-24 lg:grid lg:grid-cols-[11rem_minmax(0,1fr)]">
        <SectionNav />
        <div className="space-y-16">
          <Connect />
          <Accounts />
          <Scenario />
          <Bank />
          <Arena />
          <Locators />
          <Fixes />
          <Rules />
        </div>
      </div>
    </div>
  );
}
