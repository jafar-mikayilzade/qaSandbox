import { useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { api } from "../../api";
import { DEMO_ACCOUNTS } from "../../config";
import { useDocumentTitle, useSlowHint } from "../../hooks";
import { session, useSession } from "../../session";
import { Button, Notice, Spinner } from "../../components/ui";

const inputClass =
  "mt-1 w-full rounded-md border border-rule bg-sheet px-3 py-2 text-base outline-none focus:border-cobalt focus:ring-2 focus:ring-cobalt/30";

export default function Login() {
  useDocumentTitle("Giriş");
  const s = useSession();
  const location = useLocation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const slowHint = useSlowHint(busy);

  if (s) return <Navigate to={location.state?.from || "/store/products"} replace />;

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await api.login(username, password);
      session.set({ token: res.access_token, user: res.user });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-10 md:grid-cols-[minmax(0,26rem)_1fr]" data-testid="login-page">
      <section>
        <h1 className="text-[clamp(1.6rem,4.5vw,2.4rem)]">Daxil olun</h1>
        <p className="mt-2 text-ink-soft">Qeydiyyat yoxdur: aşağıdakı demo hesablardan birini istifadə edin.</p>

        {session.wasExpired() && (
          <Notice tone="warn" className="mt-4" testId="login-expired">
            Sessiyanın vaxtı bitib, yenidən daxil olun.
          </Notice>
        )}

        <form onSubmit={onSubmit} className="mt-6 space-y-4" data-testid="login-form" noValidate>
          <div>
            <label htmlFor="username" className="font-semibold">İstifadəçi adı</label>
            <input
              id="username"
              data-testid="login-username"
              className={inputClass}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
            />
          </div>
          <div>
            <label htmlFor="password" className="font-semibold">Parol</label>
            <input
              id="password"
              data-testid="login-password"
              type="password"
              className={inputClass}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </div>

          {error && <Notice tone="error" testId="login-error">{error}</Notice>}

          <Button type="submit" disabled={busy} data-testid="login-submit" className="w-full">
            {busy ? (<><Spinner className="!text-white" /> Daxil olunur…</>) : "Daxil ol"}
          </Button>
          {busy && slowHint && (
            <Notice tone="info" testId="login-slow-hint">
              Server yuxudan oyanır. Pulsuz planda ilk sorğu 30–60 saniyə çəkə bilər.
            </Notice>
          )}
        </form>
      </section>

      <section aria-labelledby="demo-title">
        <h2 id="demo-title" className="text-xl">Demo hesablar</h2>
        <p className="mt-1 text-ink-soft">Seçdiyiniz hesabın məlumatları formaya yazılır. Hamısının balansı 1000.00 AZN-dir.</p>
        <ul className="mt-4 flex flex-wrap gap-2">
          {DEMO_ACCOUNTS.map((a) => (
            <li key={a.username}>
              <button
                type="button"
                data-testid={`demo-login-${a.username}`}
                onClick={() => {
                  setUsername(a.username);
                  setPassword(a.password);
                  setError("");
                }}
                className="rounded-md border border-rule bg-sheet px-3 py-2 text-left hover:border-ink"
              >
                <span className="block font-semibold">{a.username}</span>
                <span className="block font-mono text-sm text-ink-soft">{a.password}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
