import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { useAccount, useDocumentTitle } from "../../hooks";
import { formatAzn, formatDateTime } from "../../pricing";
import { Button, Notice, PageTitle, Spinner, SqlHint, StatusBadge, buttonClass } from "../../components/ui";

export default function Orders() {
  useDocumentTitle("Sifarişlərim");
  const { user, refreshUser } = useAccount();
  const userId = user?.id;
  const [state, setState] = useState({ status: "loading", items: [], error: "" });
  const [nonce, setNonce] = useState(0);
  const [busyId, setBusyId] = useState(null);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    if (!userId) return undefined;
    const ctrl = new AbortController();
    api
      .orders(userId, ctrl.signal)
      .then((items) => setState({ status: "ready", items, error: "" }))
      .catch((err) => {
        if (err.name !== "AbortError") setState({ status: "error", items: [], error: err.message });
      });
    return () => ctrl.abort();
  }, [userId, nonce]);

  async function cancel(order) {
    setBusyId(order.id);
    setMessage(null);
    try {
      await api.cancelOrder(order.id);
      setMessage({ tone: "success", text: `Sifariş #${order.id} ləğv edildi. Balans yeniləndi.` });
      await refreshUser().catch(() => {});
      setNonce((n) => n + 1);
    } catch (err) {
      setMessage({ tone: "error", text: err.message });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div data-testid="orders-page">
      <PageTitle sub="Yalnız PENDING statuslu sifarişi ləğv etmək olar. Ləğvdən sonra balansı və stoku yoxlayın.">Sifarişlərim</PageTitle>

      <div className="mb-5">
        <Button variant="secondary" size="sm" data-testid="orders-refresh" onClick={() => setNonce((n) => n + 1)}>Yenilə</Button>
      </div>

      {message && (
        <Notice tone={message.tone} testId={message.tone === "error" ? "orders-error" : "orders-message"} className="mb-5">
          {message.text}
        </Notice>
      )}

      {state.status === "loading" && (
        <div data-testid="orders-loading" role="status" className="flex items-center gap-3"><Spinner /> Sifarişlər yüklənir…</div>
      )}
      {state.status === "error" && <Notice tone="error" testId="orders-error">{state.error}</Notice>}

      {state.status === "ready" && state.items.length === 0 && (
        <div data-testid="orders-empty" className="rounded-lg border border-dashed border-rule bg-sheet p-8">
          <p className="font-semibold">Hələ sifarişiniz yoxdur.</p>
          <p className="mt-1 text-ink-soft">Məhsullar bölməsindən ilk sifarişi verin, sonra burada, API-də və bazada izləyin.</p>
          <Link to="/store/products" className={buttonClass("primary", "mt-4")}>Məhsullara bax</Link>
        </div>
      )}

      {state.status === "ready" && state.items.length > 0 && (
        <ul data-testid="orders-list" className="space-y-3">
          {state.items.map((o) => (
            <li
              key={o.id}
              data-testid={`order-row-${o.id}`}
              className="grid gap-x-6 gap-y-2 rounded-lg border border-rule bg-sheet p-4 sm:grid-cols-[4rem_1fr_auto_8rem] sm:items-center"
            >
              <p className="font-display text-lg font-extrabold">#{o.id}</p>
              <div>
                <p className="font-semibold" data-testid={`order-product-${o.id}`}>{o.product_name}</p>
                <p className="text-sm text-ink-soft">
                  <span data-testid={`order-quantity-${o.id}`}>{o.quantity}</span> ədəd, <span data-testid={`order-date-${o.id}`}>{formatDateTime(o.created_at)}</span>
                </p>
              </div>
              <div className="flex items-center gap-3 sm:flex-col sm:items-end sm:gap-1">
                <p className="font-display font-bold" data-testid={`order-total-${o.id}`}>{formatAzn(o.total_price)}</p>
                <StatusBadge status={o.status} testId={`order-status-${o.id}`} />
              </div>
              <div>
                {o.status === "PENDING" && (
                  <Button variant="danger" size="sm" className="w-full" data-testid={`cancel-btn-${o.id}`} disabled={busyId === o.id} onClick={() => cancel(o)}>
                    {busyId === o.id ? "Ləğv edilir…" : "Ləğv et"}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {userId && (
        <div className="mt-8">
          <SqlHint
            testId="orders-sql-hint"
            sql={`SELECT * FROM orders WHERE user_id = ${userId} ORDER BY id DESC;\nSELECT * FROM audit_logs WHERE entity_name = 'orders' ORDER BY id DESC LIMIT 10;`}
          />
        </div>
      )}
    </div>
  );
}
