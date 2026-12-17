import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";
import { api } from "./api";
import { session, useSession } from "./session";

export function useAccount() {
  const sess = useSession();
  const [profile, setProfile] = useState(null);

  const refreshUser = useCallback(async () => {
    const cur = session.get();
    if (!cur?.userId) {
      setProfile(null);
      return null;
    }
    const data = await api.profile(cur.userId);
    setProfile(data);
    return data;
  }, []);

  useEffect(() => {
    if (!sess?.userId) {
      setProfile(null);
      return;
    }
    refreshUser().catch(() => {});
  }, [sess?.userId, refreshUser]);

  const user = profile || sess?.user || (sess?.userId ? { id: sess.userId, username: sess.username || "user", role: sess.role || "user", balance: 0 } : null);
  return { user, refreshUser };
}

export function useRefreshOnForeground(fn) {
  useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        fn?.().catch(() => {});
      }
    });
    return () => sub.remove();
  }, [fn]);
}
