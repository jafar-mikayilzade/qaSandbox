import { useEffect, useState } from "react";
import { api } from "../../api";
import { useAccount, useDocumentTitle } from "../../hooks";
import { formatAzn, formatDateTime } from "../../pricing";
import { Button, Notice, PageTitle, Spinner, SqlHint } from "../../components/ui";

function Row({ label, value, testId }) {
  return (
    <>
      <dt className="text-ink-soft">{label}</dt>
      <dd className="font-semibold" data-testid={testId}>{value}</dd>
    </>
  );
}

export default function Profile() {
  useDocumentTitle("Profil");
  const { user } = useAccount();
  const userId = user?.id;
  const [state, setState] = useState({ status: "loading", profile: null, error: "" });
  const [nonce, setNonce] = useState(0);

  // Profil sessiyadan deyil, API-dən oxunur: DBeaver-dən balansı dəyişib yenilədikdə fərq dərhal görünür
  useEffect(() => {
    if (!userId) return undefined;
    const ctrl = new AbortController();
    api
      .profile(userId, ctrl.signal)
      .then((profile) => setState({ status: "ready", profile, error: "" }))
      .catch((err) => {
        if (err.name !== "AbortError") setState({ status: "error", profile: null, error: err.message });
      });
    return () => ctrl.abort();
  }, [userId, nonce]);

  const p = state.profile;

  return (
    <div data-testid="profile-page">
      <PageTitle sub="Bu məlumat GET /api/users/{id}/profile cavabından gəlir.">Profil və balans</PageTitle>

      {state.status === "loading" && (
        <div data-testid="profile-loading" role="status" className="flex items-center gap-3"><Spinner /> Yüklənir…</div>
      )}
      {state.status === "error" && <Notice tone="error" testId="profile-error">{state.error}</Notice>}

      {p && (
        <section className="max-w-xl rounded-lg border border-rule bg-sheet p-5">
          <p className="text-sm text-ink-soft">Cari balans</p>
          <p className="font-display text-4xl font-extrabold" style={{ fontStretch: "112%" }} data-testid="profile-balance">
            {formatAzn(p.balance)}
          </p>
          <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-8 gap-y-2 border-t border-rule pt-4">
            <Row label="ID" value={p.id} testId="profile-id" />
            <Row label="İstifadəçi adı" value={p.username} testId="profile-username" />
            <Row label="E-poçt" value={p.email} testId="profile-email" />
            <Row label="Rol" value={p.role} testId="profile-role" />
            <Row label="Yaradılıb" value={formatDateTime(p.created_at)} testId="profile-created" />
          </dl>
          <Button variant="secondary" size="sm" className="mt-5" data-testid="profile-refresh" onClick={() => setNonce((n) => n + 1)}>
            Yenilə
          </Button>
        </section>
      )}

      {userId && (
        <div className="mt-8 max-w-xl">
          <SqlHint testId="profile-sql-hint" sql={`SELECT id, username, email, role, balance, created_at FROM users WHERE id = ${userId};`} />
        </div>
      )}
    </div>
  );
}
