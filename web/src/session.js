import { useSyncExternalStore } from "react";

// Sessiya React-dan kənarda saxlanılır ki, api.js komponentlərdən əvvəl də tokeni görsün.
const KEY = "qa-sandbox-session";

function read() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || null;
  } catch {
    return null;
  }
}

let state = read(); // { token, user } | null
let expired = false;
const listeners = new Set();

export const session = {
  get: () => state,
  set(next) {
    state = next;
    if (next) expired = false;
    try {
      if (next) localStorage.setItem(KEY, JSON.stringify(next));
      else localStorage.removeItem(KEY);
    } catch {
      /* brauzer yaddaşı bağlıdır - sessiya yalnız bu tab üçün qalır */
    }
    listeners.forEach((l) => l());
  },
  // Token vaxtı bitəndə (401) çağırılır; Login səhifəsi bildiriş göstərir, uğurlu girişdə bayraq silinir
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
