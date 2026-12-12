import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useSession } from "../../session";

export default function RequireAuth() {
  const s = useSession();
  const location = useLocation();
  if (!s) return <Navigate to="/store/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}
