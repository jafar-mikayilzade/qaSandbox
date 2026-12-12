import { useSyncExternalStore } from "react";

// Sessiya yalnız yaddaşda saxlanılır: tətbiq hər açılanda yenidən login tələb olunur.
// Bu, Appium testlərini deterministik edir (hər testin təmiz başlanğıcı olur).
let state = null; // { token, user } | null
let expired = false;
const listeners = new Set();

export const session = {
  get: () => state,
  set(next) {
    state = next;
    if (next) expired = false;
    listeners.forEach((l) => l());
  },
  expire() {
    expired = true;
    session.set(null);
  },
  wasExpired: () => expired,
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

export const useSession = () => useSyncExternalStore(session.subscribe, session.get);
