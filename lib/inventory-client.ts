/**
 * Estado local de la app de inventario (solo en el navegador del teléfono).
 * Todo acceso a localStorage va en try/catch: en modo privado o con almacenamiento lleno la app sigue funcionando,
 * solo que sin recordar el borrador ni la cola entre recargas.
 */
import type { InventoryBook, InventoryKind, InventoryLineError } from "@/lib/inventory";

export type DraftLine = { book: InventoryBook; quantity: number };
export type QueuedBatch = {
  key: string; kind: InventoryKind; congressId?: string; congressName?: string; note?: string; actor?: string;
  lines: DraftLine[]; createdAt: string;
  /** pendiente = se reintenta solo; rechazado = el servidor lo rechazó (hay que corregir). */
  status: "pendiente" | "enviando" | "rechazado";
  error?: string; lineErrors?: InventoryLineError[];
};

const KEYS = { draft: "eldivan-inventario-borrador", queue: "eldivan-inventario-cola", device: "eldivan-inventario-dispositivo", books: "eldivan-inventario-libros" } as const;

function read<T>(key: string, fallback: T): T {
  try { const raw = window.localStorage.getItem(key); return raw ? JSON.parse(raw) as T : fallback; } catch { return fallback; }
}
function write(key: string, value: unknown) {
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* sin almacenamiento: solo en memoria */ }
}

export type DraftState = { kind: InventoryKind; congressId: string; lines: DraftLine[] };
export const loadDraft = () => read<DraftState | null>(KEYS.draft, null);
export const saveDraft = (draft: DraftState) => write(KEYS.draft, draft);

export const loadQueue = () => read<QueuedBatch[]>(KEYS.queue, []).map((batch) => (batch.status === "enviando" ? { ...batch, status: "pendiente" as const } : batch));
export const saveQueue = (queue: QueuedBatch[]) => write(KEYS.queue, queue);

export const loadDevice = () => read<string>(KEYS.device, "");
export const saveDevice = (name: string) => write(KEYS.device, name.trim().slice(0, 60));

/** Libros ya identificados por código, para reconocerlos aunque se caiga la señal. Máximo 1,500 entradas. */
type BookCache = Record<string, InventoryBook>;
export function cachedBook(code: string): InventoryBook | null { return read<BookCache>(KEYS.books, {})[code] || null; }
export function cacheBook(code: string, book: InventoryBook) {
  const cache = read<BookCache>(KEYS.books, {});
  cache[code] = book;
  const entries = Object.entries(cache);
  write(KEYS.books, Object.fromEntries(entries.slice(Math.max(0, entries.length - 1500))));
}

export function newBatchKey() {
  const random = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `inv-${random}`.replace(/[^A-Za-z0-9_-]/g, "");
}

/** Códigos que son ISBN o EAN (dígitos y X); lo demás se trata como búsqueda por texto. */
export const looksLikeCode = (value: string) => /^[0-9Xx-]{8,17}$/.test(value.replace(/\s/g, ""));
