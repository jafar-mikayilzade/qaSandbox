import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { useAccount, useDocumentTitle } from "../../hooks";
import { formatAzn } from "../../pricing";
import { Button, Notice, PageTitle, Spinner, SqlHint, StatusBadge, buttonClass, cx } from "../../components/ui";

function CardTile({ c, isAdmin, busy, onBlock, onUnblock }) {
  const blocked = c.status === "BLOCKED";
  return (
    <li>
      <article
        data-testid={`card-${c.id}`}
        className={cx("flex h-full flex-col rounded-xl p-5 text-bench", blocked ? "border-2 border-dashed border-rule bg-ink-soft" : "bg-ink")}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-display text-lg font-bold" data-testid={`card-brand-${c.id}`}>{c.brand}</span>
          <span className="flex items-center gap-2">
            {c.expired && (
              <span className="rounded-md bg-amber-tint px-2 py-0.5 text-sm font-bold text-amber-ink" data-testid={`card-expired-${c.id}`}>Müddəti bitib</span>
            )}
            <StatusBadge status={c.status} testId={`card-status-${c.id}`} />
          </span>
        </div>
        <p className="mt-6 font-mono text-lg tracking-wider" data-testid={`card-number-${c.id}`}>{c.card_number_masked}</p>
        <div className="mt-4 flex justify-between gap-4 text-sm">
          <div>
            <p className="opacity-70">Sahibi</p>
            <p data-testid={`card-holder-${c.id}`}>{c.holder_name}</p>
          </div>
          <div className="text-right">
            <p className="opacity-70">Bitmə tarixi</p>
            <p data-testid={`card-expiry-${c.id}`}>{c.expiry}</p>
          </div>
        </div>
        <p className="mt-4 font-display text-2xl font-bold" data-testid={`card-balance-${c.id}`}>{formatAzn(c.balance)}</p>
        <div className="mt-auto pt-4">
          {blocked ? (
            isAdmin ? (
              <Button variant="secondary" size="sm" disabled={busy} data-testid={`unblock-btn-${c.id}`} onClick={() => onUnblock(c)}>Aktiv et</Button>
            ) : (
              <p className="text-sm opacity-80" data-testid={`card-blocked-hint-${c.id}`}>Aktiv etmək üçün admin lazımdır.</p>
            )
          ) : (
            <Button variant="secondary" size="sm" disabled={busy} data-testid={`block-btn-${c.id}`} onClick={() => onBlock(c)}>Blokla</Button>
          )}
        </div>
      </article>
    </li>
  );
}

export default function Cards() {
  useDocumentTitle("Kartlarım");
  const { user } = useAccount();
  const userId = user?.id;
  const [state, setState] = useState({ status: "loading", items: [], error: "" });
  const [nonce, setNonce] = useState(0);
  const [busyId, setBusyId] = useState(null);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    if (!userId) return undefined;
    const ctrl = new AbortController();
    api
      .cards(userId, ctrl.signal)
      .then((items) => setState({ status: "ready", items, error: "" }))
      .catch((err) => {
        if (err.name !== "AbortError") setState({ status: "error", items: [], error: err.message });
      });
    return () => ctrl.abort();
  }, [userId, nonce]);

  async function change(card, action) {
    setBusyId(card.id);
    setMessage(null);
    try {
      await (action === "block" ? api.blockCard(card.id) : api.unblockCard(card.id));
      setMessage({ tone: "success", text: `${card.card_number_masked} kartı ${action === "block" ? "bloklandı" : "aktiv edildi"}.` });
      setNonce((n) => n + 1);
    } catch (err) {
      setMessage({ tone: "error", text: err.message });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div data-testid="cards-page">
      <PageTitle sub="Kart nömrələri maskalanır. Kartı özünüz bloklaya bilərsiniz, aktiv etmək yalnız admin-in əlindədir.">Kartlarım</PageTitle>

      <div className="mb-5 flex flex-wrap gap-3">
        <Link to="/bank/transfer" data-testid="cards-go-transfer" className={buttonClass("primary")}>Köçürmə et</Link>
        <Button variant="secondary" data-testid="cards-refresh" onClick={() => setNonce((n) => n + 1)}>Yenilə</Button>
      </div>

      {message && (
        <Notice tone={message.tone} testId={message.tone === "error" ? "cards-error" : "cards-message"} className="mb-5">{message.text}</Notice>
      )}
      {state.status === "loading" && <div data-testid="cards-loading" role="status" className="flex items-center gap-3"><Spinner /> Kartlar yüklənir…</div>}
      {state.status === "error" && <Notice tone="error" testId="cards-error">{state.error}</Notice>}
      {state.status === "ready" && state.items.length === 0 && (
        <div data-testid="cards-empty" className="rounded-lg border border-dashed border-rule bg-sheet p-8">Bu istifadəçinin kartı yoxdur.</div>
      )}
      {state.status === "ready" && state.items.length > 0 && (
        <ul data-testid="cards-list" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {state.items.map((c) => (
            <CardTile key={c.id} c={c} isAdmin={user.role === "admin"} busy={busyId === c.id} onBlock={(x) => change(x, "block")} onUnblock={(x) => change(x, "unblock")} />
          ))}
        </ul>
      )}

      {userId && (
        <div className="mt-8">
          <SqlHint testId="cards-sql-hint" sql={`SELECT id, card_number, balance, status, failed_cvv_attempts FROM cards WHERE user_id = ${userId} ORDER BY id;\nSELECT * FROM audit_logs WHERE entity_name = 'cards' ORDER BY id DESC LIMIT 10;`} />
        </div>
      )}
    </div>
  );
}
