import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { useAccount, useDocumentTitle } from "../../hooks";
import { formatAzn, formatDateTime } from "../../pricing";
import { Button, Notice, PageTitle, Spinner, SqlHint, StatusBadge, buttonClass } from "../../components/ui";

const digits = (s) => s.replace(/\D/g, "");
const group4 = (s) => digits(s).slice(0, 16).replace(/(\d{4})(?=\d)/g, "$1 ");
const inputClass =
  "mt-1 w-full rounded-md border border-rule bg-sheet px-3 py-2 text-base outline-none focus:border-cobalt focus:ring-2 focus:ring-cobalt/30";

function FieldError({ id, children }) {
  if (!children) return null;
  return (
    <p data-testid={id} role="alert" className="mt-1 text-sm font-semibold text-signal">
      {children}
    </p>
  );
}

export default function Transfer() {
  useDocumentTitle("Köçürmə");
  const { user } = useAccount();
  const userId = user?.id;
  const [cards, setCards] = useState({ status: "loading", items: [], error: "" });
  const [fromId, setFromId] = useState("");
  const [toText, setToText] = useState("");
  const [amountText, setAmountText] = useState("");
  const [cvv, setCvv] = useState("");
  const [step, setStep] = useState("form"); // form -> confirm -> done
  const [quote, setQuote] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [recipient, setRecipient] = useState({ state: "idle" });
  const toDigits = digits(toText);

  const loadCards = (signal) =>
    api
      .cards(userId, signal)
      .then((items) => {
        setCards({ status: "ready", items, error: "" });
        setFromId((cur) => cur || (items[0] ? String(items[0].id) : ""));
      })
      .catch((err) => {
        if (err.name !== "AbortError") setCards({ status: "error", items: [], error: err.message });
      });

  useEffect(() => {
    if (!userId) return undefined;
    const ctrl = new AbortController();
    loadCards(ctrl.signal);
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Alıcı nömrəsi 16 rəqəm olanda API-dən alıcının (maskalanmış) adı yoxlanılır
  useEffect(() => {
    if (toDigits.length !== 16) {
      setRecipient({ state: "idle" });
      return undefined;
    }
    const ctrl = new AbortController();
    setRecipient({ state: "loading" });
    api
      .lookupCard(toDigits, ctrl.signal)
      .then((r) => setRecipient({ state: "ok", name: r.holder_name_masked, brand: r.brand, status: r.status }))
      .catch((err) => {
        if (err.name !== "AbortError") setRecipient({ state: "error", error: err.message });
      });
    return () => ctrl.abort();
  }, [toDigits]);

  const selected = cards.items.find((c) => String(c.id) === fromId);

  async function onContinue(e) {
    e.preventDefault();
    setError("");
    const errs = {};
    const amount = Number(amountText.replace(",", "."));
    if (!fromId) errs.from = "Göndərən kartı seçin";
    if (toDigits.length !== 16) errs.to = "Kart nömrəsi 16 rəqəm olmalıdır";
    if (!amountText.trim() || Number.isNaN(amount) || amount <= 0) errs.amount = "Məbləği düzgün daxil edin";
    setFieldErrors(errs);
    if (Object.keys(errs).length) return;

    setBusy(true);
    try {
      const q = await api.quote({ from_card_id: Number(fromId), to_card_number: toDigits, amount });
      setQuote(q);
      setCvv("");
      setStep("confirm");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function onConfirm(e) {
    e.preventDefault();
    setError("");
    if (!/^\d{3}$/.test(cvv)) {
      setFieldErrors({ cvv: "CVV 3 rəqəm olmalıdır" });
      return;
    }
    setFieldErrors({});
    setBusy(true);
    try {
      const r = await api.transfer({ from_card_id: Number(fromId), to_card_number: toDigits, amount: quote.amount, cvv });
      setReceipt(r);
      setStep("done");
      loadCards();
    } catch (err) {
      setError(err.message);
      loadCards(); // səhv CVV kartı blokladıqda status dərhal yenilənsin
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setStep("form");
    setToText("");
    setAmountText("");
    setCvv("");
    setQuote(null);
    setReceipt(null);
    setError("");
    setFieldErrors({});
  }

  if (cards.status === "loading") return <div data-testid="transfer-loading" role="status" className="flex items-center gap-3"><Spinner /> Yüklənir…</div>;
  if (cards.status === "error") return <Notice tone="error" testId="transfer-load-error">{cards.error}</Notice>;
  if (cards.items.length === 0) {
    return (
      <div data-testid="transfer-no-cards" className="rounded-lg border border-dashed border-rule bg-sheet p-8">
        Köçürmə üçün kartınız yoxdur.
      </div>
    );
  }

  return (
    <div data-testid="transfer-page">
      <PageTitle sub="Əvvəl məlumatları daxil edib ön hesablamanı görürsünüz, sonra CVV ilə təsdiq edirsiniz.">Kartdan karta köçürmə</PageTitle>

      {step === "form" && (
        <form onSubmit={onContinue} noValidate data-testid="transfer-form" className="max-w-xl space-y-5 rounded-lg border border-rule bg-sheet p-5">
          <div>
            <label htmlFor="from-card" className="font-semibold">Göndərən kart</label>
            <select id="from-card" data-testid="transfer-from-card" className={inputClass} value={fromId} onChange={(e) => setFromId(e.target.value)}>
              {cards.items.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.card_number_masked} ({c.brand}){c.status === "BLOCKED" ? ", bloklanıb" : ""}{c.expired ? ", müddəti bitib" : ""}
                </option>
              ))}
            </select>
            {selected && (
              <p className="mt-1 text-sm text-ink-soft">Balans: <span data-testid="transfer-from-balance">{formatAzn(selected.balance)}</span></p>
            )}
            <FieldError id="transfer-from-error">{fieldErrors.from}</FieldError>
          </div>

          <div>
            <label htmlFor="to-card" className="font-semibold">Alıcı kartı</label>
            <input
              id="to-card"
              data-testid="transfer-to-card"
              inputMode="numeric"
              autoComplete="off"
              placeholder="0000 0000 0000 0000"
              className={`${inputClass} font-mono`}
              value={toText}
              onChange={(e) => setToText(group4(e.target.value))}
            />
            {recipient.state === "loading" && <p data-testid="recipient-loading" className="mt-1 text-sm text-ink-soft">Yoxlanılır…</p>}
            {recipient.state === "ok" && (
              <p className="mt-1 text-sm">
                Alıcı: <strong data-testid="recipient-name">{recipient.name}</strong>{" "}
                <span className="text-ink-soft">({recipient.brand}{recipient.status === "BLOCKED" ? ", bloklanıb" : ""})</span>
              </p>
            )}
            {recipient.state === "error" && (
              <p data-testid="recipient-error" role="alert" className="mt-1 text-sm font-semibold text-signal">{recipient.error}</p>
            )}
            <FieldError id="transfer-to-error">{fieldErrors.to}</FieldError>
          </div>

          <div>
            <label htmlFor="amount" className="font-semibold">Məbləğ (AZN)</label>
            <input
              id="amount"
              data-testid="transfer-amount"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              className={inputClass}
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
            />
            <FieldError id="transfer-amount-error">{fieldErrors.amount}</FieldError>
          </div>

          {error && <Notice tone="error" testId="transfer-error">{error}</Notice>}
          <Button type="submit" disabled={busy} data-testid="transfer-continue">
            {busy ? (<><Spinner className="!text-white" /> Hesablanır…</>) : "Davam et"}
          </Button>
        </form>
      )}

      {step === "confirm" && quote && (
        <form onSubmit={onConfirm} noValidate data-testid="transfer-confirm-form" className="max-w-xl space-y-5 rounded-lg border border-rule bg-sheet p-5">
          <h2 className="text-xl">Təsdiq</h2>
          <dl className="grid grid-cols-[1fr_auto] items-baseline gap-x-6 gap-y-2">
            <dt className="text-ink-soft">Göndərən kart</dt>
            <dd className="font-mono" data-testid="confirm-from">{selected?.card_number_masked}</dd>
            <dt className="text-ink-soft">Alıcı kart</dt>
            <dd className="font-mono" data-testid="confirm-to">{quote.to_card_masked}</dd>
            <dt className="text-ink-soft">Alıcı</dt>
            <dd data-testid="confirm-recipient">{quote.recipient_name_masked}</dd>
            <dt className="text-ink-soft">Məbləğ</dt>
            <dd data-testid="transfer-amount-summary">{formatAzn(quote.amount)}</dd>
            <dt className="text-ink-soft">Komissiya</dt>
            <dd data-testid="transfer-fee">{formatAzn(quote.fee)}</dd>
            <dt className="font-semibold">Cəmi çıxılacaq</dt>
            <dd className="font-display text-xl font-bold" data-testid="transfer-total">{formatAzn(quote.total_debit)}</dd>
            <dt className="text-ink-soft">Əməliyyatdan sonra balans</dt>
            <dd data-testid="transfer-balance-after">{formatAzn(quote.balance_after)}</dd>
          </dl>

          <div>
            <label htmlFor="cvv" className="font-semibold">Göndərən kartın CVV-si</label>
            <input
              id="cvv"
              data-testid="transfer-cvv"
              type="password"
              inputMode="numeric"
              maxLength={3}
              autoComplete="off"
              className={`${inputClass} w-28`}
              value={cvv}
              onChange={(e) => setCvv(digits(e.target.value))}
            />
            <FieldError id="transfer-cvv-error">{fieldErrors.cvv}</FieldError>
          </div>

          {error && <Notice tone="error" testId="transfer-error">{error}</Notice>}
          <div className="flex flex-wrap gap-3">
            <Button type="button" variant="secondary" data-testid="transfer-back" onClick={() => { setStep("form"); setError(""); setFieldErrors({}); }}>Geri</Button>
            <Button type="submit" disabled={busy} data-testid="transfer-confirm">
              {busy ? (<><Spinner className="!text-white" /> Göndərilir…</>) : "Təsdiqlə"}
            </Button>
          </div>
        </form>
      )}

      {step === "done" && receipt && (
        <section data-testid="transfer-success" className="max-w-xl rounded-lg border border-pine bg-pine-tint p-5">
          <h2 className="text-xl text-pine">Köçürmə tamamlandı</h2>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5">
            <dt className="text-ink-soft">Qəbz nömrəsi</dt>
            <dd className="font-mono font-semibold" data-testid="transfer-reference">{receipt.reference}</dd>
            <dt className="text-ink-soft">Status</dt>
            <dd><StatusBadge status={receipt.status} testId="transfer-receipt-status" /></dd>
            <dt className="text-ink-soft">Məbləğ</dt>
            <dd data-testid="transfer-receipt-amount">{formatAzn(receipt.amount)}</dd>
            <dt className="text-ink-soft">Komissiya</dt>
            <dd data-testid="transfer-receipt-fee">{formatAzn(receipt.fee)}</dd>
            <dt className="text-ink-soft">Tarix</dt>
            <dd>{formatDateTime(receipt.created_at)}</dd>
          </dl>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link to="/bank/history" data-testid="transfer-view-history" className={buttonClass("primary")}>Əməliyyatlara bax</Link>
            <Button variant="secondary" data-testid="transfer-new" onClick={reset}>Yeni köçürmə</Button>
          </div>
          <div className="mt-5">
            <SqlHint
              testId="transfer-sql-hint"
              sql={`SELECT * FROM bank_transfers WHERE reference = '${receipt.reference}';\nSELECT id, card_number, balance FROM cards WHERE user_id = ${userId} ORDER BY id;\nSELECT * FROM audit_logs WHERE entity_name IN ('bank_transfers', 'cards') ORDER BY id DESC LIMIT 5;`}
            />
          </div>
        </section>
      )}
    </div>
  );
}
