import { useEffect } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { useAccount, useRefreshOnFocus } from "../../hooks";
import { session } from "../../session";
import { formatAzn } from "../../pricing";
import { Button, cx } from "../../components/ui";

function StoreLink({ to, testId, children }) {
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

function StoreBar({ user, refreshUser }) {
  useEffect(() => {
    refreshUser().catch(() => {});
  }, [refreshUser]);
  useRefreshOnFocus(refreshUser);

  return (
    <div className="border-b border-rule bg-sheet">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-1 px-4">
        <nav aria-label="Mağaza" className="flex">
          <StoreLink to="/store/products" testId="nav-products">Məhsullar</StoreLink>
          <StoreLink to="/store/orders" testId="nav-orders">Sifarişlərim</StoreLink>
          <StoreLink to="/store/profile" testId="nav-profile">Profil</StoreLink>
        </nav>
        <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1 py-1.5">
          <Link to="/app" data-testid="switch-module-link" className="text-sm font-semibold text-cobalt underline underline-offset-2">
            Modul seç
          </Link>
          <span className="text-sm text-ink-soft">
            Daxil olub: <strong data-testid="user-name" className="text-ink">{user.username}</strong>
          </span>
          <span className="text-sm text-ink-soft">
            Balans:{" "}
            <strong data-testid="user-balance" className="font-display text-base text-ink">
              {formatAzn(user.balance)}
            </strong>
          </span>
          <Button variant="secondary" size="sm" data-testid="refresh-balance-btn" onClick={() => refreshUser().catch(() => {})}>
            Yenilə
          </Button>
          <Button variant="secondary" size="sm" data-testid="logout-btn" onClick={() => session.set(null)}>
            Çıxış
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function StoreLayout() {
  const { user, refreshUser } = useAccount();
  return (
    <div>
      {user && <StoreBar user={user} refreshUser={refreshUser} />}
      <div className="mx-auto max-w-6xl px-4 py-8">
        <Outlet />
      </div>
    </div>
  );
}
