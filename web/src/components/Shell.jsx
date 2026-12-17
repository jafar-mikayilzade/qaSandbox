import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useHealth } from "../health";
import { cx } from "./ui";

export function BrandMark({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#17243B" />
      <path d="M14 32h36" stroke="#EDF1F0" strokeWidth="3" />
      <circle cx="14" cy="32" r="7.5" fill="#2B59D6" />
      <circle cx="32" cy="32" r="7.5" fill="#D9480F" />
      <circle cx="50" cy="32" r="7.5" fill="#1B7F5C" />
    </svg>
  );
}

function ApiStatus() {
  const h = useHealth();
  const view = {
    checking: { dot: "bg-rule", text: "API yoxlanılır" },
    waking: { dot: "bg-ember animate-pulse", text: "API oyanır…" },
    online: { dot: h.db ? "bg-pine" : "bg-ember", text: h.db ? `API hazırdır, ${h.latency} ms` : "API var, baza əlçatan deyil" },
    offline: { dot: "bg-signal", text: "API cavab vermir" },
  }[h.state];

  return (
    <div data-testid="api-status" data-state={h.state} role="status" className="flex items-center gap-2 text-sm text-ink-soft">
      <span className={cx("h-2.5 w-2.5 rounded-full", view.dot)} />
      <span>{view.text}</span>
      {h.state === "offline" && (
        <button type="button" onClick={h.retry} className="font-semibold text-cobalt underline underline-offset-2">
          Yenidən yoxla
        </button>
      )}
    </div>
  );
}

function TabLink({ to, end, testId, children }) {
  return (
    <NavLink
      to={to}
      end={end}
      data-testid={testId}
      className={({ isActive }) =>
        cx(
          "border-b-[3px] px-3 py-2 font-semibold transition-colors",
          isActive ? "border-cobalt text-ink" : "border-transparent text-ink-soft hover:text-ink",
        )
      }
    >
      {children}
    </NavLink>
  );
}

function AppTab() {
  const { pathname } = useLocation();
  const active = ["/app", "/store", "/bank", "/arena"].some((p) => pathname === p || pathname.startsWith(`${p}/`));
  return (
    <Link
      to="/app"
      data-testid="tab-app"
      aria-current={active ? "page" : undefined}
      className={cx(
        "border-b-[3px] px-3 py-2 font-semibold transition-colors",
        active ? "border-cobalt text-ink" : "border-transparent text-ink-soft hover:text-ink",
      )}
    >
      Test App
    </Link>
  );
}

export default function Shell() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-rule bg-bench">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-1 px-4 pt-2">
          <Link to="/" data-testid="brand-link" className="flex items-center gap-2.5 py-1.5">
            <BrandMark />
            <span className="font-display text-lg font-extrabold tracking-tight" style={{ fontStretch: "125%" }}>
              QA Sandbox
            </span>
          </Link>
          <nav aria-label="Əsas bölmələr" className="flex">
            <TabLink to="/" end testId="tab-guide">
              QA Lab Guide
            </TabLink>
            <AppTab />
          </nav>
          <div className="ml-auto pb-1.5">
            <ApiStatus />
          </div>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-rule">
        <p className="mx-auto max-w-6xl px-4 py-5 text-sm text-ink-soft">
          QA Sandbox təlim üçün açıq laboratoriyadır. Real məlumat və parol daxil etməyin. Verilənlər hər 6 saatdan bir ilkin vəziyyətə qaytarılır.
        </p>
      </footer>
    </div>
  );
}
