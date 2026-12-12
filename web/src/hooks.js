import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import { session, useSession } from "./session";

// Yükləmə `delayMs`-dən uzun çəkirsə true olur (məs. Render API-ni oyadır)
export function useSlowHint(active, delayMs = 3000) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!active) {
      setSlow(false);
      return undefined;
    }
    const t = setTimeout(() => setSlow(true), delayMs);
    return () => clearTimeout(t);
  }, [active, delayMs]);
  return slow;
}

// Yükləmə başlayandan keçən saniyələr
export function useElapsed(active) {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    if (!active) {
      setSec(0);
      return undefined;
    }
    const started = Date.now();
    const t = setInterval(() => setSec(Math.floor((Date.now() - started) / 1000)), 500);
    return () => clearInterval(t);
  }, [active]);
  return sec;
}

export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} | QA Sandbox` : "QA Sandbox";
  }, [title]);
}

// Cari istifadəçi + balansı API-dən təzələmək (UI -> API sinxronluğunu göstərmək üçün)
export function useAccount() {
  const s = useSession();
  const userId = s?.user?.id;
  const refreshUser = useCallback(async () => {
    if (!userId) return null;
    const user = await api.profile(userId);
    const cur = session.get();
    if (cur) session.set({ ...cur, user });
    return user;
  }, [userId]);
  return { user: s?.user ?? null, refreshUser };
}

// Başqa proqramdan (DBeaver, Postman) qayıdanda balans avtomatik yenilənsin
export function useRefreshOnFocus(refresh) {
  useEffect(() => {
    const run = () => {
      if (document.visibilityState === "visible") refresh().catch(() => {});
    };
    window.addEventListener("focus", run);
    document.addEventListener("visibilitychange", run);
    return () => {
      window.removeEventListener("focus", run);
      document.removeEventListener("visibilitychange", run);
    };
  }, [refresh]);
}
