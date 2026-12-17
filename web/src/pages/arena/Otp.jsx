import { useCallback, useEffect, useState } from "react";
import { api } from "../../api";
import { useAccount, useDocumentTitle } from "../../hooks";
import { Button, Notice, PageTitle, SqlHint } from "../../components/ui";
import { ChallengeInfo } from "./ArenaLayout";

const inputClass = "mt-1 w-40 rounded-md border border-rule bg-sheet px-3 py-2 text-center font-mono text-xl tracking-widest outline-none focus:border-cobalt focus:ring-2 focus:ring-cobalt/30";

export default function Otp() {
  useDocumentTitle("OTP");
  const { user } = useAccount();
  const userId = user?.id;
  const [status, setStatus] = useState(null);
  const [t, setT] = useState({ expires: 0, resend: 0, locked: 0 });
  const [msg, setMsg] = useState(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const sync = useCallback(async () => {
    const st = await api.otpStatus();
    setStatus(st);
    setT({ expires: st.expires_in, resend: st.resend_after, locked: st.locked_for });
  }, []);
  useEffect(() => { sync().catch(() => {}); }, [sync]);

  // Taymerlər yerli saniyəölçənlə azalır; hər əməliyyatdan sonra server vəziyyəti ilə uyğunlaşdırılır
  useEffect(() => {
    const i = setInterval(() => setT((x) => ({ expires: Math.max(0, x.expires - 1), resend: Math.max(0, x.resend - 1), locked: Math.max(0, x.locked - 1) })), 1000);
    return () => clearInterval(i);
  }, []);

  async function send() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.otpSend();
      setT((x) => ({ ...x, expires: r.expires_in, resend: r.resend_after }));
      setMsg({ tone: "success", text: r.message });
      setCode("");
      sync().catch(() => {});
    } catch (err) {
      const wait = err.body?.retry_after;
      if (wait) setT((x) => (err.status === 423 ? { ...x, locked: wait } : { ...x, resend: wait }));
      setMsg({ tone: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function verify(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.otpVerify(code);
      setMsg({ tone: "success", text: r.message });
    } catch (err) {
      if (err.body?.retry_after && err.status === 423) setT((x) => ({ ...x, locked: err.body.retry_after }));
      setMsg({ tone: "error", text: err.message });
    } finally {
      setBusy(false);
      sync().catch(() => {});
    }
  }

  const sendDisabled = busy || t.resend > 0 || t.locked > 0;

  return (
    <div data-testid="otp-page">
      <PageTitle>OTP və sürət limiti</PageTitle>
      <ChallengeInfo
        level="hard"
        goal="Kod göndərmə və təsdiq qaydalarını vaxt məhdudiyyətləri ilə yoxlayın. Kod ekranda göstərilmir: onu bazadan oxuyun."
        skills={["429 / 423 / 410 / 409", "Retry-After", "taymerlər", "kodu DB-dən oxumaq", "vaxtı DB-də dəyişmək (time travel)", "paralel sorğular"]}
        hint={<>Qaydalar: kod 60 saniyə keçərlidir; yenidən göndərmək üçün 30 saniyə gözləmək lazımdır; saatda ən çox 5 kod; 3 səhv cəhddən sonra hesab 120 saniyə bloklanır; istifadə olunmuş kod təkrar qəbul edilmir. Kodu <code className="code-inline">arena_otps</code> cədvəlindən oxuyun. Gözləməmək üçün SQL ilə <code className="code-inline">created_at</code>, <code className="code-inline">expires_at</code> və <code className="code-inline">locked_until</code> dəyərlərini geri çəkin. API-ni birbaşa çağırıb 429 cavabını və <code className="code-inline">Retry-After</code> başlığını görün: UI düyməni əvvəlcədən söndürür.</>}
      />

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-lg border border-rule bg-sheet p-5">
          <h2 className="text-lg" style={{ fontStretch: "100%" }}>1. Kod göndər</h2>
          <Button className="mt-3" data-testid="otp-send" disabled={sendDisabled} onClick={send}>
            {t.resend > 0 ? `Kod göndər (${t.resend} san.)` : "Kod göndər"}
          </Button>
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5">
            <dt className="text-ink-soft">Kodun qalan ömrü</dt>
            <dd><span data-testid="otp-expires">{t.expires}</span> san.</dd>
            <dt className="text-ink-soft">Yenidən göndərmək üçün</dt>
            <dd><span data-testid="otp-resend-timer">{t.resend}</span> san.</dd>
            <dt className="text-ink-soft">Qalan cəhd</dt>
            <dd data-testid="otp-attempts-left">{status ? status.attempts_left : 3}</dd>
            <dt className="text-ink-soft">Blok</dt>
            <dd><span data-testid="otp-locked">{t.locked}</span> san.</dd>
          </dl>
        </section>

        <form onSubmit={verify} noValidate className="rounded-lg border border-rule bg-sheet p-5" data-testid="otp-form">
          <h2 className="text-lg" style={{ fontStretch: "100%" }}>2. Kodu təsdiqlə</h2>
          <label htmlFor="otp-code" className="mt-3 block font-semibold">6 rəqəmli kod</label>
          <input id="otp-code" data-testid="otp-code" inputMode="numeric" maxLength={6} autoComplete="one-time-code" className={inputClass} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
          <Button type="submit" className="mt-3" data-testid="otp-verify" disabled={busy || code.length !== 6}>Təsdiqlə</Button>
          {status?.used && !msg && <p data-testid="otp-success" className="mt-3 font-semibold text-pine">Son kod artıq təsdiqlənib.</p>}
        </form>
      </div>

      {msg && (
        <div className="mt-4">
          <Notice tone={msg.tone} testId={msg.tone === "error" ? "otp-error" : "otp-message"}>{msg.text}</Notice>
          {msg.tone === "success" && msg.text.includes("təsdiqləndi") && <p data-testid="otp-success" className="mt-2 font-semibold text-pine">Təsdiq uğurludur.</p>}
        </div>
      )}

      {userId && (
        <div className="mt-6">
          <SqlHint
            testId="otp-sql-hint"
            sql={`-- Kodu oxuyun\nSELECT id, code, created_at, expires_at, attempts, used_at, locked_until FROM arena_otps WHERE user_id = ${userId} ORDER BY id DESC LIMIT 3;\n\n-- 30 saniyəlik cooldown-u gözləmədən keçin\nUPDATE arena_otps SET created_at = created_at - interval '31 seconds' WHERE user_id = ${userId};\n\n-- Kodun müddətini bitirin (410 görmək üçün)\nUPDATE arena_otps SET expires_at = (NOW() AT TIME ZONE 'UTC') - interval '1 second' WHERE id = (SELECT max(id) FROM arena_otps WHERE user_id = ${userId});\n\n-- Bloku qaldırın\nUPDATE arena_otps SET locked_until = (NOW() AT TIME ZONE 'UTC') - interval '1 second' WHERE user_id = ${userId};`}
          />
        </div>
      )}
    </div>
  );
}
