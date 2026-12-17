import { BrowserRouter, Link, Navigate, Route, Routes } from "react-router-dom";
import { HealthProvider } from "./health";
import Shell from "./components/Shell";
import { buttonClass } from "./components/ui";
import Guide from "./pages/Guide";
import StoreLayout from "./pages/store/StoreLayout";
import RequireAuth from "./pages/store/RequireAuth";
import Login from "./pages/store/Login";
import Products from "./pages/store/Products";
import NewOrder from "./pages/store/NewOrder";
import Orders from "./pages/store/Orders";
import Profile from "./pages/store/Profile";
import AppHome from "./pages/AppHome";
import ArenaLayout from "./pages/arena/ArenaLayout";
import ArenaHome from "./pages/arena/ArenaHome";
import Dynamic, { Popup } from "./pages/arena/Dynamic";
import Grid from "./pages/arena/Grid";
import Jobs from "./pages/arena/Jobs";
import Otp from "./pages/arena/Otp";
import BankLayout from "./pages/bank/BankLayout";
import Cards from "./pages/bank/Cards";
import Transfer from "./pages/bank/Transfer";
import History from "./pages/bank/History";

function NotFound() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-16" data-testid="not-found">
      <h1 className="text-3xl">Belə səhifə yoxdur</h1>
      <p className="mt-3 text-ink-soft">Ünvanı yoxlayın və ya əsas səhifəyə qayıdın.</p>
      <Link to="/" className={buttonClass("primary", "mt-6")}>
        Bələdçiyə qayıt
      </Link>
    </div>
  );
}

export default function App() {
  return (
    <HealthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Shell />}>
            <Route index element={<Guide />} />
            <Route path="app" element={<AppHome />} />
            <Route path="arena" element={<ArenaLayout />}>
              <Route index element={<ArenaHome />} />
              <Route path="dynamic" element={<Dynamic />} />
              <Route path="popup" element={<Popup />} />
              <Route path="grid" element={<Grid />} />
              <Route element={<RequireAuth />}>
                <Route path="jobs" element={<Jobs />} />
                <Route path="otp" element={<Otp />} />
              </Route>
            </Route>
            <Route path="bank" element={<BankLayout />}>
              <Route index element={<Navigate to="cards" replace />} />
              <Route element={<RequireAuth />}>
                <Route path="cards" element={<Cards />} />
                <Route path="transfer" element={<Transfer />} />
                <Route path="history" element={<History />} />
              </Route>
            </Route>
            <Route path="store" element={<StoreLayout />}>
              <Route index element={<Navigate to="products" replace />} />
              <Route path="login" element={<Login />} />
              <Route element={<RequireAuth />}>
                <Route path="products" element={<Products />} />
                <Route path="order/:productId" element={<NewOrder />} />
                <Route path="orders" element={<Orders />} />
                <Route path="profile" element={<Profile />} />
              </Route>
            </Route>
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </HealthProvider>
  );
}
