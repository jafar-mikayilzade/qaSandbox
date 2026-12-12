import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../api";
import { useAccount, useDocumentTitle } from "../../hooks";
import { formatAzn, lineTotal } from "../../pricing";
import { Button, Notice, PageTitle, Spinner, SqlHint, StatusBadge, buttonClass } from "../../components/ui";
import { PriceBlock, ProductImage } from "./Products";

const stepperBtn =
  "grid h-10 w-10 place-items-center rounded-md border border-rule bg-sheet text-xl font-bold hover:border-ink disabled:cursor-not-allowed disabled:text-rule disabled:hover:border-rule";

export default function NewOrder() {
  useDocumentTitle("Sifariş yarat");
  const { productId } = useParams();
  const { user, refreshUser } = useAccount();
  const [load, setLoad] = useState({ status: "loading", product: null, error: "" });
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState(null);

  const loadProduct = useCallback(
    async (signal) => {
      try {
        const items = await api.products({ signal });
        const product = items.find((p) => String(p.id) === String(productId));
        setLoad(product ? { status: "ready", product, error: "" } : { status: "missing", product: null, error: "" });
      } catch (err) {
        if (err.name !== "AbortError") setLoad({ status: "error", product: null, error: err.message });
      }
    },
    [productId],
  );

  useEffect(() => {
    const ctrl = new AbortController();
    setLoad({ status: "loading", product: null, error: "" });
    setCreated(null);
    setError("");
    setQty(1);
    loadProduct(ctrl.signal);
    return () => ctrl.abort();
  }, [loadProduct]);

  if (load.status === "loading") {
    return (
      <div data-testid="order-loading" role="status" className="flex items-center gap-3">
        <Spinner /> Məhsul yüklənir…
      </div>
    );
  }
  if (load.status === "error") return <Notice tone="error" testId="order-error">{load.error}</Notice>;
  if (load.status === "missing") {
    return (
      <div data-testid="order-missing">
        <PageTitle>Məhsul tapılmadı</PageTitle>
        <Link to="/store/products" className={buttonClass("secondary")}>Məhsullara qayıt</Link>
      </div>
    );
  }

  const product = load.product;
  const maxQty = Math.max(1, product.stock_count);
  const clamp = (n) => Math.min(maxQty, Math.max(1, n));
  const unit = product.final_price; // qiyməti API hesablayır, sifarişin total_price-ı da eyni dəyərdən çıxır
  const total = lineTotal(unit, qty);
  const outOfStock = product.stock_count <= 0;

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const order = await api.createOrder({ user_id: user.id, product_id: product.id, quantity: qty });
      setCreated(order);
      await Promise.allSettled([refreshUser(), loadProduct()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div data-testid="order-page">
      <Link to="/store/products" data-testid="order-back" className="mb-4 inline-block font-semibold text-cobalt underline underline-offset-2">
        Məhsullara qayıt
      </Link>
      <PageTitle>Sifariş yarat</PageTitle>

      <div className="grid gap-8 md:grid-cols-[minmax(0,22rem)_1fr]">
        <div className="overflow-hidden rounded-lg border border-rule bg-sheet">
          <ProductImage product={product} testId="order-product-image" className="aspect-[3/2] w-full" />
          <div className="space-y-2 p-4">
            <p className="text-sm text-ink-soft">{product.category}</p>
            <h2 className="text-lg" style={{ fontStretch: "100%" }} data-testid="order-product-name">{product.name}</h2>
            <PriceBlock product={product} />
            <p className="text-sm text-ink-soft">Stokda: <span data-testid="order-stock">{product.stock_count}</span></p>
          </div>
        </div>

        <div>
          {created ? (
            <section data-testid="order-success" className="rounded-lg border border-pine bg-pine-tint p-5">
              <h2 className="text-xl text-pine">Sifariş qəbul edildi</h2>
              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5">
                <dt className="text-ink-soft">Sifariş nömrəsi</dt>
                <dd className="font-semibold">#<span data-testid="order-id">{created.id}</span></dd>
                <dt className="text-ink-soft">Status</dt>
                <dd><StatusBadge status={created.status} testId="order-status" /></dd>
                <dt className="text-ink-soft">Miqdar</dt>
                <dd data-testid="order-created-quantity">{created.quantity}</dd>
                <dt className="text-ink-soft">Hesabdan çıxıldı</dt>
                <dd className="font-semibold" data-testid="order-charged">{formatAzn(created.total_price)}</dd>
              </dl>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link to="/store/orders" data-testid="order-view-orders" className={buttonClass("primary")}>Sifarişlərimə bax</Link>
                <Link to="/store/products" data-testid="order-continue" className={buttonClass("secondary")}>Alışa davam et</Link>
              </div>
              <div className="mt-5">
                <SqlHint
                  testId="order-sql-hint"
                  sql={`SELECT * FROM orders WHERE id = ${created.id};\nSELECT * FROM audit_logs WHERE entity_name = 'orders' AND entity_id = ${created.id} ORDER BY id;\nSELECT id, name, stock_count FROM products WHERE id = ${product.id};\nSELECT id, username, balance FROM users WHERE id = ${user.id};`}
                />
              </div>
            </section>
          ) : (
            <section className="rounded-lg border border-rule bg-sheet p-5">
              <h2 className="text-xl">Miqdar</h2>
              <div className="mt-3 flex items-center gap-2">
                <button type="button" className={stepperBtn} aria-label="Miqdarı azalt" data-testid="order-quantity-decrease" disabled={qty <= 1 || busy} onClick={() => setQty(clamp(qty - 1))}>−</button>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={maxQty}
                  value={qty}
                  aria-label="Miqdar"
                  data-testid="order-quantity-input"
                  onChange={(e) => {
                    const n = Number.parseInt(e.target.value, 10);
                    setQty(Number.isNaN(n) ? 1 : clamp(n));
                  }}
                  className="h-10 w-20 rounded-md border border-rule bg-sheet text-center text-base outline-none focus:border-cobalt focus:ring-2 focus:ring-cobalt/30"
                />
                <button type="button" className={stepperBtn} aria-label="Miqdarı artır" data-testid="order-quantity-increase" disabled={qty >= maxQty || busy} onClick={() => setQty(clamp(qty + 1))}>+</button>
              </div>

              <dl className="mt-6 grid grid-cols-[1fr_auto] items-baseline gap-y-2 border-t border-rule pt-4">
                <dt className="text-ink-soft">Vahid qiymət</dt>
                <dd data-testid="order-unit-price">{formatAzn(unit)}</dd>
                <dt className="text-ink-soft">Miqdar</dt>
                <dd>{qty}</dd>
                <dt className="font-semibold">Cəmi</dt>
                <dd className="font-display text-xl font-bold" data-testid="order-total">{formatAzn(total)}</dd>
                <dt className="text-ink-soft">Balansınız</dt>
                <dd data-testid="order-balance">{formatAzn(user.balance)}</dd>
              </dl>

              {error && <Notice tone="error" testId="order-error" className="mt-4">{error}</Notice>}

              <Button className="mt-5 w-full" data-testid="order-submit" disabled={busy || outOfStock} onClick={submit}>
                {busy ? (<><Spinner className="!text-white" /> Göndərilir…</>) : outOfStock ? "Stokda yoxdur" : "Sifarişi təsdiqlə"}
              </Button>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
