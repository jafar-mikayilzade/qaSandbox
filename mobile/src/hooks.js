import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";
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

// Cari istifadəçi + balansı API-dən təzələmək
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

// Tətbiq arxa plandan qayıdanda (məs. DBeaver-də balansı dəyişib) balans yenilənsin
export function useRefreshOnForeground(refresh) {
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh().catch(() => {});
    });
    return () => sub.remove();
  }, [refresh]);
}
