import { Link, NavLink, Outlet } from "react-router-dom";
import { session, useSession } from "../../session";
import { Button, cx } from "../../components/ui";

function BankLink({ to, testId, children }) {
  return (
    <NavLink
      to={to}
      data-testid={testId}
      className={({ isActive }) =>
        cx(
          "border-b-[3px] px-3 py-2.5 font-semibold transition-colors",
          isActive ? "border-cobalt text-cobalt" : "border-transparent text-ink-soft hover:text-ink",
        )
      }
    >
      {children}
    </NavLink>
  );
}

export default function BankLayout() {
  const s = useSession();
  return (
    <div>
      {s && (
        <div className="border-b border-rule bg-sheet">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-1 px-4">
            <nav aria-label="Bank" className="flex">
              <BankLink to="/bank/cards" testId="bank-nav-cards">Kartlarım</BankLink>
              <BankLink to="/bank/transfer" testId="bank-nav-transfer">Köçürmə</BankLink>
              <BankLink to="/bank/history" testId="bank-nav-history">Əməliyyatlar</BankLink>
            </nav>
            <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1 py-1.5">
              <Link to="/app" data-testid="switch-module-link" className="text-sm font-semibold text-cobalt underline underline-offset-2">
                Modul seç
              </Link>
              <span className="text-sm text-ink-soft">
                Daxil olub: <strong data-testid="user-name" className="text-ink">{s.user.username}</strong>
              </span>
              <Button variant="secondary" size="sm" data-testid="logout-btn" onClick={() => session.set(null)}>
                Çıxış
              </Button>
            </div>
          </div>
        </div>
      )}
      <div className="mx-auto max-w-6xl px-4 py-8">
        <Outlet />
      </div>
    </div>
  );
}
