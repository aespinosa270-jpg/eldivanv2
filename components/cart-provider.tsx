"use client";

import { createContext, useCallback, useContext, useMemo, useState, useSyncExternalStore } from "react";

export type CartLine = { bookId: string; quantity: number };
type CartApi = { lines: CartLine[]; count: number; drawerOpen: boolean; openDrawer: () => void; closeDrawer: () => void; add: (bookId: string, quantity?: number) => void; setQuantity: (bookId: string, quantity: number) => void; remove: (bookId: string) => void; clear: () => void };
const CartContext = createContext<CartApi | null>(null);

// The cart lives in localStorage and is exposed as an external store, so it hydrates cleanly,
// stays in sync across tabs and needs no setState-inside-effect.
const KEY = "eldivan-cart";
const EMPTY: CartLine[] = [];
const listeners = new Set<() => void>();
let cache: { raw: string | null; lines: CartLine[] } = { raw: null, lines: EMPTY };

function snapshot(): CartLine[] {
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY); } catch { return EMPTY; }
  if (raw === cache.raw) return cache.lines;
  let lines = EMPTY;
  try {
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) lines = parsed.filter((line): line is CartLine => typeof line?.bookId === "string" && Number.isInteger(line?.quantity) && line.quantity > 0).map((line) => ({ bookId: line.bookId, quantity: Math.min(line.quantity, 10) }));
  } catch { try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ } }
  cache = { raw, lines };
  return lines;
}
function write(update: (current: CartLine[]) => CartLine[]) {
  const next = update(snapshot());
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage unavailable: cart is not persisted */ }
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => { if (event.key === KEY || event.key === null) listener(); };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(listener); window.removeEventListener("storage", onStorage); };
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const lines = useSyncExternalStore(subscribe, snapshot, () => EMPTY);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const add = useCallback((bookId: string, quantity = 1) => write((current) => { const amount = Math.max(1, Math.floor(quantity)); const line = current.find((item) => item.bookId === bookId); return line ? current.map((item) => item.bookId === bookId ? { ...item, quantity: Math.min(item.quantity + amount, 10) } : item) : [...current, { bookId, quantity: Math.min(amount, 10) }]; }), []);
  const setQuantity = useCallback((bookId: string, quantity: number) => write((current) => quantity < 1 ? current.filter((item) => item.bookId !== bookId) : current.map((item) => item.bookId === bookId ? { ...item, quantity: Math.min(quantity, 10) } : item)), []);
  const remove = useCallback((bookId: string) => write((current) => current.filter((item) => item.bookId !== bookId)), []);
  const clear = useCallback(() => write(() => []), []);
  const value = useMemo(() => ({ lines, count: lines.reduce((sum, line) => sum + line.quantity, 0), drawerOpen, openDrawer, closeDrawer, add, setQuantity, remove, clear }), [lines, drawerOpen, openDrawer, closeDrawer, add, setQuantity, remove, clear]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
export function useCart() { const value = useContext(CartContext); if (!value) throw new Error("CartProvider is missing."); return value; }
