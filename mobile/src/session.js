import { useEffect, useState } from "react";

let current = null;
const listeners = new Set();

export const session = {
  get: () => current,
  set: (next) => {
    current = next;
    listeners.forEach((fn) => fn(current));
  },
  expire: () => {
    current = null;
    listeners.forEach((fn) => fn(current));
  },
  subscribe: (fn) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};

export function useSession() {
  const [val, setVal] = useState(current);
  useEffect(() => session.subscribe(setVal), []);
  return val;
}
