import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { useDocumentTitle, useElapsed, useSlowHint } from "../../hooks";
import { formatAzn } from "../../pricing";
import { Button, Notice, PageTitle, Spinner, buttonClass, cx } from "../../components/ui";

export function ProductImage({ product, testId, className }) {
  const [failed, setFailed] = useState(false);
  if (!product.image_url || failed) {
    return (
      <div
        data-testid={testId}
        className={cx("grid place-items-center bg-cobalt-tint font-display text-4xl font-extrabold text-cobalt", className)}
        aria-hidden="true"
      >
        {product.name.charAt(0)}
      </div>
    );
  }
  return (
    <img
      data-testid={testId}
      src={product.image_url}
      alt={product.name}
      loading="lazy"
      onError={() => setFailed(true)}
      className={cx("object-cover", className)}
    />
  );
}

export function PriceBlock({ product }) {
  const { id, price, final_price: finalPrice, discount_percent: pct } = product;
  if (!pct) {
    return (
      <p className="font-display text-xl font-bold" data-testid={`product-price-${id}`}>
        {formatAzn(finalPrice ?? price)}
      </p>
    );
  }
  return (
    <p className="flex flex-wrap items-baseline gap-x-2">
      <span className="font-display text-xl font-bold text-signal" data-testid={`product-price-${id}`}>
        {formatAzn(finalPrice)}
      </span>
      <s className="text-sm text-ink-soft" data-testid={`product-old-price-${id}`}>
        {formatAzn(price)}
      </s>
      <span className="rounded bg-signal-tint px-1.5 py-0.5 text-xs font-bold text-signal" data-testid={`product-discount-badge-${id}`}>
        -{pct}%
      </span>
    </p>
  );
}

function ProductCard({ p }) {
  const out = p.stock_count <= 0;
  return (
    <li>
      <article data-testid={`product-card-${p.id}`} className="flex h-full flex-col overflow-hidden rounded-lg border border-rule bg-sheet">
        <ProductImage product={p} testId={`product-image-${p.id}`} className="aspect-[3/2] w-full" />
        <div className="flex flex-1 flex-col gap-2 p-4">
          <p className="text-sm text-ink-soft" data-testid={`product-category-${p.id}`}>{p.category}</p>
          <h2 className="text-lg" style={{ fontStretch: "100%" }} data-testid={`product-name-${p.id}`}>{p.name}</h2>
          <PriceBlock product={p} />
          <p className={cx("text-sm", out ? "font-semibold text-signal" : "text-ink-soft")}>
            Stokda: <span data-testid={`product-stock-${p.id}`}>{p.stock_count}</span>
          </p>
          <div className="mt-auto pt-2">
            {out ? (
              <Button disabled className="w-full" data-testid={`buy-btn-${p.id}`}>Stokda yoxdur</Button>
            ) : (
              <Link to={`/store/order/${p.id}`} data-testid={`buy-btn-${p.id}`} className={buttonClass("primary", "w-full")}>
                Sifariş et
              </Link>
            )}
          </div>
        </div>
      </article>
    </li>
  );
}

export default function Products() {
  useDocumentTitle("Məhsullar");
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState({ status: "loading", items: [], error: "" });
  const loading = state.status === "loading";
  const slowHint = useSlowHint(loading);
  const elapsed = useElapsed(loading);

  useEffect(() => {
    const ctrl = new AbortController();
    setState((s) => ({ ...s, status: "loading", error: "" }));
    api
      .products({ signal: ctrl.signal })
      .then((items) => setState({ status: "ready", items, error: "" }))
      .catch((err) => {
        if (err.name !== "AbortError") setState({ status: "error", items: [], error: err.message });
      });
    return () => ctrl.abort();
  }, [nonce]);

  return (
    <div data-testid="products-page">
      <PageTitle sub="Sifariş etmək üçün məhsulu seçin. Stok və qiymətlər birbaşa bazadan gəlir, 100 AZN-dən baha məhsullara 10% endirim tətbiq olunur.">
        Məhsullar
      </PageTitle>

      <div className="mb-6">
        <Button variant="secondary" size="sm" onClick={() => setNonce((n) => n + 1)} data-testid="products-refresh">
          Yenilə
        </Button>
      </div>

      {loading && (
        <div data-testid="products-loading" role="status" className="flex flex-wrap items-center gap-3 rounded-md border border-rule bg-sheet p-4">
          <Spinner />
          <span>Məhsullar yüklənir… {elapsed > 0 && `${elapsed} san.`}</span>
          {slowHint && <span className="text-ink-soft">Server yuxudan oyanır, bir az çəkə bilər.</span>}
        </div>
      )}

      {state.status === "error" && (
        <Notice tone="error" testId="products-error">
          {state.error}{" "}
          <button type="button" className="font-semibold underline" onClick={() => setNonce((n) => n + 1)}>Yenidən cəhd et</button>
        </Notice>
      )}

      {state.status === "ready" && (
        <ul data-testid="products-list" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {state.items.map((p) => (
            <ProductCard key={p.id} p={p} />
          ))}
        </ul>
      )}
    </div>
  );
}
