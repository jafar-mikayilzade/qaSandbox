import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "./api";

// API vəziyyəti: checking -> waking (Render yuxudan oyanır) -> online | offline
const HealthContext = createContext({ state: "checking", latency: null, db: null, retry: () => {} });
export const useHealth = () => useContext(HealthContext);

const MAX_ATTEMPTS = 15;
const RETRY_MS = 4000;

export function HealthProvider({ children }) {
  const [health, setHealth] = useState({ state: "checking", latency: null, db: null, version: null });
  const [nonce, setNonce] = useState(0);
  const retry = useCallback(() => {
    setHealth({ state: "checking", latency: null, db: null, version: null });
    setNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let timer;
    let attempts = 0;
    const wakeHint = setTimeout(() => {
      if (!cancelled) setHealth((h) => (h.state === "checking" ? { ...h, state: "waking" } : h));
    }, 2500);

    async function tick() {
      const t0 = performance.now();
      try {
        const data = await api.health();
        if (cancelled) return;
        clearTimeout(wakeHint);
        setHealth({ state: "online", latency: Math.round(performance.now() - t0), db: data.db === true, version: data.version });
      } catch {
        if (cancelled) return;
        attempts += 1;
        if (attempts >= MAX_ATTEMPTS) {
          clearTimeout(wakeHint);
          setHealth({ state: "offline", latency: null, db: null, version: null });
        } else {
          setHealth((h) => ({ ...h, state: "waking" }));
          timer = setTimeout(tick, RETRY_MS);
        }
      }
    }
    tick();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      clearTimeout(wakeHint);
    };
  }, [nonce]);

  return <HealthContext.Provider value={{ ...health, retry }}>{children}</HealthContext.Provider>;
}
