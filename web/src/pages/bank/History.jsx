import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { useAccount, useDocumentTitle } from "../../hooks";
import { formatAzn, formatDateTime } from "../../pricing";
import { Button, Notice, PageTitle, Spinner, SqlHint, StatusBadge, buttonClass, cx } from "../../components/ui";

const DIRECTION = {
  OUT: { label: "Göndərilib", style: "bg-signal-tint text-signal" },
  IN: { label: "Alınıb", style: "bg-pine-tint text-pine" },
  OWN: { label: "Öz kartlarım", style: "bg-cobalt-tint text-cobalt" },
};

export default function History() {
  useDocumentTitle("Əməliyyatlar");
  const { user } = useAccount();
  const userId = user?.id;
  const [state, setState] = useState({ status: "loading", items: [], error: "" });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!userId) return undefined;
    const ctrl = new AbortController();
    api
      .transfers(userId, ctrl.signal)
      .then((items) => setState({ status: "ready", items, error: "" }))
      .catch((err) => {
        if (err.name !== "AbortError") setState({ status: "error", items: [], error: err.message });
      });
    return () => ctrl.abort();
  }, [userId, nonce]);

  return (
    <div data-testid="history-page">
      <PageTitle sub="Göndərdiyiniz və aldığınız köçürmələr. Komissiyanı göndərən ödəyir.">Əməliyyatlar</PageTitle>
      <div className="mb-5">
        <Button variant="secondary" size="sm" data-testid="transfers-refresh" onClick={() => setNonce((n) => n + 1)}>Yenilə</Button>
      </div>

      {state.status === "loading" && <div data-testid="transfers-loading" role="status" className="flex items-center gap-3"><Spinner /> Yüklənir…</div>}
      {state.status === "error" && <Notice tone="error" testId="transfers-error">{state.error}</Notice>}
      {state.status === "ready" && state.items.length === 0 && (
        <div data-testid="transfers-empty" className="rounded-lg border border-dashed border-rule bg-sheet p-8">
          <p className="font-semibold">Hələ köçürmə yoxdur.</p>
          <Link to="/bank/transfer" className={buttonClass("primary", "mt-4")}>Köçürmə et</Link>
        </div>
      )}
      {state.status === "ready" && state.items.length > 0 && (
        <ul data-testid="transfers-list" className="space-y-3">
          {state.items.map((t) => {
            const d = DIRECTION[t.direction] || DIRECTION.OUT;
            return (
              <li key={t.id} data-testid={`transfer-row-${t.id}`} className="grid gap-x-6 gap-y-2 rounded-lg border border-rule bg-sheet p-4 md:grid-cols-[9rem_1fr_auto_6rem] md:items-center">
                <div>
                  <span className={cx("inline-block rounded-md px-2 py-0.5 text-sm font-bold", d.style)} data-direction={t.direction} data-testid={`transfer-direction-${t.id}`}>{d.label}</span>
                  <p className="mt-1 text-sm text-ink-soft" data-testid={`transfer-date-${t.id}`}>{formatDateTime(t.created_at)}</p>
                </div>
                <div className="font-mono text-sm">
                  <p>{t.from_card_masked}</p>
                  <p className="text-ink-soft">{t.to_card_masked}</p>
                  <p className="mt-1 font-sans text-ink-soft">Qəbz: <span data-testid={`transfer-ref-${t.id}`}>{t.reference}</span></p>
                </div>
                <div className="md:text-right">
                  <p className="font-display text-lg font-bold" data-testid={`transfer-amount-${t.id}`}>{formatAzn(t.amount)}</p>
                  <p className="text-sm text-ink-soft">Komissiya: <span data-testid={`transfer-fee-${t.id}`}>{formatAzn(t.fee)}</span></p>
                </div>
                <StatusBadge status={t.status} testId={`transfer-status-${t.id}`} />
              </li>
            );
          })}
        </ul>
      )}

      {userId && (
        <div className="mt-8">
          <SqlHint testId="history-sql-hint" sql={`SELECT t.id, t.reference, t.amount, t.fee, t.status, f.card_number AS from_card, c.card_number AS to_card\nFROM bank_transfers t JOIN cards f ON f.id = t.from_card_id JOIN cards c ON c.id = t.to_card_id\nWHERE f.user_id = ${userId} OR c.user_id = ${userId} ORDER BY t.id DESC;\nSELECT * FROM audit_logs WHERE entity_name = 'bank_transfers' ORDER BY id DESC LIMIT 10;`} />
        </div>
      )}
    </div>
  );
}
