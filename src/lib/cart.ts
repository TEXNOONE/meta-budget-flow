import { useSyncExternalStore } from "react";

export type CartLine = { id: string; qty: number };
const KEY = "zinnur-cart-v1";
let lines: CartLine[] = [];
let loaded = false;
const subs = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    if (Array.isArray(raw)) lines = raw.filter((l) => l && typeof l.id === "string" && Number(l.qty) > 0).map((l) => ({ id: l.id, qty: Number(l.qty) }));
  } catch { lines = []; }
}
function commit(next: CartLine[]) {
  lines = next;
  try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode */ }
  subs.forEach((f) => f());
}
const subscribe = (f: () => void) => { load(); subs.add(f); return () => { subs.delete(f); }; };
const EMPTY: CartLine[] = [];

export function useCart() {
  const snap = useSyncExternalStore(subscribe, () => { load(); return lines; }, () => EMPTY);
  return {
    lines: snap,
    count: snap.reduce((s, l) => s + l.qty, 0),
    qtyOf: (id: string) => snap.find((l) => l.id === id)?.qty ?? 0,
    /** Sets the quantity (clamped to `max`); 0 removes the line. */
    set: (id: string, qty: number, max = 1000) => {
      const q = Math.min(Math.max(0, Math.floor(qty)), max);
      commit(q === 0 ? lines.filter((l) => l.id !== id) : lines.some((l) => l.id === id) ? lines.map((l) => (l.id === id ? { ...l, qty: q } : l)) : [...lines, { id, qty: q }]);
    },
    clear: () => commit([]),
  };
}
