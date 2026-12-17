import { useEffect, useMemo, useRef, useState } from "react";
import { useDocumentTitle } from "../../hooks";
import { Button, PageTitle, Spinner, buttonClass } from "../../components/ui";
import { ChallengeInfo } from "./ArenaLayout";

function Block({ id, title, hint, children }) {
  return (
    <section data-testid={`dyn-${id}`} className="rounded-lg border border-rule bg-sheet p-5">
      <h2 className="text-lg" style={{ fontStretch: "100%" }}>{title}</h2>
      <div className="mt-3">{children}</div>
      <details className="mt-3 text-sm text-ink-soft">
        <summary className="cursor-pointer font-semibold">İpucu</summary>
        <p className="mt-1 max-w-[65ch]">{hint}</p>
      </details>
    </section>
  );
}

function Delayed() {
  const [phase, setPhase] = useState("idle");
  const timer = useRef();
  useEffect(() => () => clearTimeout(timer.current), []);
  const start = () => {
    setPhase("loading");
    timer.current = setTimeout(() => setPhase("ready"), 2000 + Math.random() * 3000); // 2-5 san., hər dəfə fərqli
  };
  return (
    <div className="flex flex-wrap items-center gap-3">
      {phase === "idle" && <Button data-testid="delay-start" onClick={start}>Başlat</Button>}
      {phase === "loading" && <span data-testid="delay-loading" role="status" className="flex items-center gap-2"><Spinner /> Hazırlanır…</span>}
      {phase === "ready" && <Button data-testid="delay-ready" onClick={() => setPhase("done")}>Hazırdır, bas</Button>}
      {phase === "done" && (
        <>
          <p data-testid="delay-done" className="font-semibold text-pine">Əla! Düymə göründü və basıldı.</p>
          <Button variant="secondary" size="sm" data-testid="delay-reset" onClick={() => setPhase("idle")}>Sıfırla</Button>
        </>
      )}
    </div>
  );
}

function ToastDemo() {
  const [show, setShow] = useState(false);
  const timer = useRef();
  useEffect(() => () => clearTimeout(timer.current), []);
  const trigger = () => {
    setShow(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setShow(false), 2500);
  };
  return (
    <div>
      <Button data-testid="toast-trigger" onClick={trigger}>Bildiriş göstər</Button>
      {show && <div data-testid="toast-message" role="status" className="mt-3 rounded-md bg-ink px-4 py-2 text-bench">Məlumat saxlanıldı (2.5 saniyədən sonra yox olacaq)</div>}
    </div>
  );
}

function DynamicId() {
  const [n, setN] = useState(0);
  const rid = useMemo(() => `btn-${Math.random().toString(36).slice(2, 8)}`, [n]);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button id={rid} data-testid="dynamic-id-btn" className={buttonClass("primary")} onClick={() => setN(n + 1)}>Mənim id-m hər kliklə dəyişir</button>
      <span>Kliklər: <strong data-testid="dynamic-id-count">{n}</strong></span>
      <span>Cari id: <code className="code-inline" data-testid="dynamic-id-current">{rid}</code></span>
    </div>
  );
}

function StaleList() {
  const [tick, setTick] = useState(0);
  const [selected, setSelected] = useState("");
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 2000);
    return () => clearInterval(t);
  }, []);
  return (
    <div>
      <p className="text-sm text-ink-soft">Siyahı hər 2 saniyədə yenidən qurulur (DOM elementləri əvəz olunur). Yenilənmə sayı: <span data-testid="stale-tick">{tick}</span></p>
      <ul className="mt-2 space-y-2">
        {["Alma", "Armud", "Heyva", "Nar"].map((f) => (
          <li key={`${tick}-${f}`} data-testid={`stale-item-${f}`} className="flex items-center gap-3">
            <span className="w-20">{f}</span>
            <Button size="sm" variant="secondary" data-testid={`stale-select-${f}`} onClick={() => setSelected(f)}>Seç</Button>
          </li>
        ))}
      </ul>
      <p className="mt-2">Seçilən: <strong data-testid="stale-selected">{selected || "-"}</strong></p>
    </div>
  );
}

function Dialogs() {
  const [result, setResult] = useState("-");
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="secondary" data-testid="dialog-alert" onClick={() => { window.alert("Salam, bu alert-dir"); setResult("alert bağlandı"); }}>Alert</Button>
      <Button variant="secondary" data-testid="dialog-confirm" onClick={() => setResult(window.confirm("Əminsiniz?") ? "confirm: OK" : "confirm: Cancel")}>Confirm</Button>
      <Button variant="secondary" data-testid="dialog-prompt" onClick={() => { const v = window.prompt("Adınızı yazın", "QA"); setResult(v === null ? "prompt: ləğv edildi" : `prompt: ${v}`); }}>Prompt</Button>
      <span>Nəticə: <strong data-testid="dialog-result">{result}</strong></span>
    </div>
  );
}

const IFRAME_DOC = `<!doctype html><html><body style="font-family:sans-serif;padding:12px">
<button id="inner-btn" data-testid="inner-btn" onclick="document.getElementById('inner-result').textContent='İçəridəki düymə basıldı'">İçəridəki düymə</button>
<p id="inner-result" data-testid="inner-result">-</p></body></html>`;

function HoverMenu() {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState("-");
  return (
    <div onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} className="relative inline-block" data-testid="hover-area">
      <Button variant="secondary" data-testid="hover-trigger">Menyu (üzərinə gətirin)</Button>
      {open && (
        <ul data-testid="hover-menu" className="absolute left-0 top-full z-10 w-56 rounded-md border border-rule bg-sheet py-1">
          {["Profil", "Parametrlər", "Çıxış"].map((x, i) => (
            <li key={x}><button type="button" data-testid={`hover-item-${i}`} className="w-full px-3 py-1.5 text-left hover:bg-cobalt-tint" onClick={() => { setPicked(x); setOpen(false); }}>{x}</button></li>
          ))}
        </ul>
      )}
      <p className="mt-2">Seçilən: <strong data-testid="hover-picked">{picked}</strong></p>
    </div>
  );
}

function DragDrop() {
  const items = ["A kartı", "B kartı", "C kartı"];
  const [dropped, setDropped] = useState([]);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <p className="font-semibold">Mənbə</p>
        <ul className="mt-2 space-y-2">
          {items.map((x, i) => !dropped.includes(x) && (
            <li key={x} draggable data-testid={`dnd-item-${i}`} onDragStart={(e) => e.dataTransfer.setData("text/plain", x)} className="cursor-grab rounded-md border border-rule bg-bench px-3 py-2">{x}</li>
          ))}
        </ul>
      </div>
      <div data-testid="dnd-zone" onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); const v = e.dataTransfer.getData("text/plain"); if (v) setDropped((d) => (d.includes(v) ? d : [...d, v])); }}
        className="min-h-24 rounded-md border-2 border-dashed border-rule p-3">
        <p className="font-semibold">Buraya buraxın</p>
        <ul className="mt-2 space-y-1" data-testid="dnd-dropped">
          {dropped.map((d) => <li key={d} data-testid="dnd-dropped-item">{d}</li>)}
        </ul>
        {dropped.length > 0 && <Button variant="secondary" size="sm" className="mt-2" data-testid="dnd-reset" onClick={() => setDropped([])}>Sıfırla</Button>}
      </div>
    </div>
  );
}

function FileCheck() {
  const [info, setInfo] = useState(null);
  const [error, setError] = useState("");
  function onChange(e) {
    const f = e.target.files?.[0];
    setInfo(null);
    setError("");
    if (!f) return;
    const ext = f.name.split(".").pop()?.toLowerCase();
    if (!["png", "jpg", "jpeg", "pdf"].includes(ext)) return setError("Yalnız PNG, JPG və PDF qəbul edilir");
    if (f.size > 100 * 1024) return setError("Fayl 100 KB-dan böyük ola bilməz");
    setInfo({ name: f.name, size: f.size, type: f.type || "naməlum" });
  }
  return (
    <div>
      <label htmlFor="file-input" className="font-semibold">Fayl seçin (PNG, JPG, PDF, maksimum 100 KB)</label>
      <input id="file-input" type="file" accept=".png,.jpg,.jpeg,.pdf" data-testid="file-input" onChange={onChange} className="mt-2 block" />
      {error && <p role="alert" data-testid="file-error" className="mt-2 font-semibold text-signal">{error}</p>}
      {info && <p data-testid="file-info" className="mt-2 text-pine">Qəbul edildi: <span data-testid="file-name">{info.name}</span>, <span data-testid="file-size">{info.size}</span> bayt, {info.type}</p>}
    </div>
  );
}

export default function Dynamic() {
  useDocumentTitle("Dinamik elementlər");
  return (
    <div data-testid="dynamic-page">
      <PageTitle>Dinamik elementlər</PageTitle>
      <ChallengeInfo
        level="easy"
        goal="Gec görünən, yox olan, id-si dəyişən və yenilənən elementlərlə sabit işləyən test yazın."
        skills={["explicit wait", "locator seçimi", "stale element", "iframe", "alert / confirm / prompt", "hover", "drag-and-drop", "yeni tab", "fayl seçimi"]}
        hint={<>Sleep yazmayın: elementin görünməsini gözləyin (məs. Playwright <code className="code-inline">expect(locator).toBeVisible()</code>, Selenium <code className="code-inline">WebDriverWait</code>). Hər blokun öz ipucu var. Bütün elementlərdə <code className="code-inline">data-testid</code> var, amma id və class-lara etibar etmək olmaz.</>}
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <Block id="delay" title="1. Gecikməli düymə" hint="Düymə 2-5 saniyə arasında təsadüfi gecikmə ilə görünür. Sabit sleep ya çox gözləyir, ya da düymə hələ gəlməmiş basır."><Delayed /></Block>
        <Block id="toast" title="2. Yox olan bildiriş" hint="Bildiriş 2.5 saniyəyə yox olur. Mətni yoxlamaq üçün elementin görünməsini gözləyin və dərhal oxuyun."><ToastDemo /></Block>
        <Block id="dynid" title="3. Dəyişən id" hint="id hər kliklə dəyişir. Sabit locator seçin (data-testid, rol, mətn)."><DynamicId /></Block>
        <Block id="stale" title="4. Yenilənən siyahı (stale element)" hint="Elementi tapıb bir az sonra basanda onun yerinə yenisi qoyula bilər. Locator-u hər dəfə təzədən həll edin."><StaleList /></Block>
        <Block id="dialogs" title="5. Brauzer dialoqları" hint="Dialoq açılanda sınaq gözləyir: Playwright-də page.on('dialog'), Selenium-da switchTo().alert()."><Dialogs /></Block>
        <Block id="iframe" title="6. iframe" hint="Düymə iframe-in içindədir: əvvəl çərçivəyə keçin (Playwright frameLocator, Selenium switchTo().frame).">
          <iframe title="Daxili çərçivə" data-testid="demo-iframe" srcDoc={IFRAME_DOC} className="h-28 w-full rounded-md border border-rule bg-sheet" />
        </Block>
        <Block id="hover" title="7. Hover menyu" hint="Menyu yalnız üzərinə gətirəndə görünür: əvvəl hover edin, sonra elementi basın."><HoverMenu /></Block>
        <Block id="dnd" title="8. Drag and drop" hint="Kartı zonaya sürüşdürün. Playwright-də locator.dragTo(), Selenium-da Actions.dragAndDrop()."><DragDrop /></Block>
        <Block id="popup" title="9. Yeni tab" hint="Link yeni tabda açılır: yeni səhifəyə (window / page) keçməyi öyrənin.">
          <a href="/arena/popup" target="_blank" rel="noreferrer" data-testid="open-popup" className={buttonClass("secondary")}>Yeni tabda aç</a>
        </Block>
        <Block id="file" title="10. Fayl seçimi" hint="Playwright-də setInputFiles, Selenium-da input-a fayl yolunu göndərin. Yanlış tip və böyük fayl da yoxlayın."><FileCheck /></Block>
      </div>
    </div>
  );
}

export function Popup() {
  useDocumentTitle("Yeni tab");
  return (
    <div data-testid="popup-page">
      <h1 data-testid="popup-title" className="text-3xl">Yeni tab açıldı</h1>
      <p className="mt-3 text-ink-soft">Bu səhifə ayrı tabda açılıb. Əvvəlki tabın testinə qayıdın.</p>
    </div>
  );
}
