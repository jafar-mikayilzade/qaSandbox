import { useEffect, useRef, useState } from "react";

export const cx = (...parts) => parts.filter(Boolean).join(" ");

const BUTTON_BASE = "inline-flex items-center justify-center gap-2 rounded-md font-semibold transition-colors";
const BUTTON_SIZES = { md: "px-4 py-2 text-[0.95rem]", sm: "px-2.5 py-1 text-sm" };
const BUTTON_VARIANTS = {
  primary: "bg-cobalt text-white hover:bg-cobalt-deep disabled:bg-rule disabled:text-ink-soft",
  secondary: "border border-rule bg-sheet text-ink hover:border-ink disabled:text-ink-soft disabled:hover:border-rule",
  danger: "border border-signal bg-sheet text-signal hover:bg-signal-tint disabled:opacity-50 disabled:hover:bg-sheet",
};

// <Link> və <a> üçün də eyni görünüş: className={buttonClass("primary")}
export const buttonClass = (variant = "primary", extra = "", size = "md") =>
  cx(BUTTON_BASE, BUTTON_SIZES[size], BUTTON_VARIANTS[variant], extra);

export function Button({ variant = "primary", size = "md", className, type = "button", ...props }) {
  return <button type={type} className={buttonClass(variant, className, size)} {...props} />;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    /* http və ya köhnə brauzer: aşağıdakı ehtiyat üsul */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function CopyButton({ value, label = "Kopyala", testId, className }) {
  const [state, setState] = useState("idle");
  const timer = useRef();
  useEffect(() => () => clearTimeout(timer.current), []);

  async function onClick() {
    const ok = await copyText(value);
    setState(ok ? "done" : "fail");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 1600);
  }

  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      aria-live="polite"
      className={cx(
        "rounded-md border px-2.5 py-1 text-sm font-semibold transition-colors",
        state === "done" ? "border-pine bg-pine-tint text-pine" : "border-rule bg-sheet text-ink hover:border-ink",
        state === "fail" && "border-signal text-signal",
        className,
      )}
    >
      {state === "done" ? "Kopyalandı" : state === "fail" ? "Alınmadı" : label}
    </button>
  );
}

const STATUS_STYLES = {
  PENDING: "bg-amber-tint text-amber-ink",
  COMPLETED: "bg-pine-tint text-pine",
  CANCELLED: "bg-rule/60 text-ink-soft",
  ACTIVE: "bg-pine-tint text-pine",
  BLOCKED: "bg-signal-tint text-signal",
  QUEUED: "bg-rule/60 text-ink-soft",
  RUNNING: "bg-cobalt-tint text-cobalt",
  DONE: "bg-pine-tint text-pine",
  FAILED: "bg-signal-tint text-signal",
};

export function StatusBadge({ status, testId }) {
  return (
    <span
      data-testid={testId}
      className={cx("inline-block rounded-md px-2 py-0.5 text-sm font-bold", STATUS_STYLES[status] || "bg-rule text-ink")}
    >
      {status}
    </span>
  );
}

const NOTICE_STYLES = {
  error: "border-signal bg-signal-tint text-signal",
  success: "border-pine bg-pine-tint text-pine",
  info: "border-cobalt bg-cobalt-tint text-ink",
  warn: "border-amber-ink bg-amber-tint text-amber-ink",
};

export function Notice({ tone = "info", children, testId, className }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      data-testid={testId}
      className={cx("rounded-md border-l-4 px-4 py-3 text-[0.95rem]", NOTICE_STYLES[tone], className)}
    >
      {children}
    </div>
  );
}

export function Spinner({ className }) {
  return (
    <svg className={cx("h-5 w-5 animate-spin text-cobalt", className)} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

// Qatın rəngi: UI = cobalt, API = ember, DB = pine
const LAYER_STYLES = { UI: "bg-cobalt", API: "bg-ember", DB: "bg-pine" };
export function LayerTag({ layer }) {
  return (
    <span className={cx("inline-block rounded px-1.5 py-0.5 text-xs font-bold text-white", LAYER_STYLES[layer])}>{layer}</span>
  );
}

export function SqlHint({ title = "SQL ilə yoxlayın", sql, testId }) {
  return (
    <details data-testid={testId} className="rounded-md border border-rule bg-sheet px-4 py-3">
      <summary className="cursor-pointer font-semibold">
        <LayerTag layer="DB" /> <span className="ml-1">{title}</span>
      </summary>
      <pre className="mt-3 overflow-x-auto rounded-md bg-ink p-3 font-mono text-sm leading-relaxed text-bench">{sql}</pre>
      <CopyButton value={sql} label="SQL-i kopyala" className="mt-2" />
    </details>
  );
}

export function PageTitle({ children, sub }) {
  return (
    <div className="mb-6">
      <h1 className="text-[clamp(1.6rem,4.5vw,2.4rem)]">{children}</h1>
      {sub && <p className="mt-2 max-w-[62ch] text-ink-soft">{sub}</p>}
    </div>
  );
}
