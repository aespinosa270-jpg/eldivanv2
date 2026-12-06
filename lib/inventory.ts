/**
 * Tipos y funciones puras del inventario por escáner (se usan en el servidor y en la app del teléfono).
 *
 * - entrada: llegan libros al almacén (suma existencias).
 * - salida_congreso: libros que se llevan a un congreso (resta del inventario principal en ese momento).
 * - regreso_congreso: lo que vuelve del congreso (suma de nuevo). Lo que no regresa se cuenta como vendido allá.
 */
export type InventoryKind = "entrada" | "salida_congreso" | "regreso_congreso";
export const INVENTORY_KINDS: InventoryKind[] = ["entrada", "salida_congreso", "regreso_congreso"];
export const kindLabel: Record<InventoryKind, string> = { entrada: "Entrada", salida_congreso: "Salida a congreso", regreso_congreso: "Regreso de congreso" };

export const MAX_BATCH_LINES = 200;
export const MAX_LINE_QUANTITY = 5000;

export type InventoryLineInput = { bookId: string; quantity: number };
export type InventoryBatchInput = { key: string; kind: InventoryKind; congressId?: string; note?: string; actor?: string; lines: InventoryLineInput[] };
export type InventoryBatchLine = { bookId: string; title: string; quantity: number; stockAfter: number };
export type InventoryBatchResult = { key: string; kind: InventoryKind; congressId?: string; at: string; lines: InventoryBatchLine[]; replayed?: boolean };
export type InventoryLineError = { bookId: string; title?: string; message: string };

export type InventoryBook = {
  id: string; title: string; author: string; publisher: string; isbn?: string; price: number; stock: number; coverImage?: string;
  /** Ejemplares que siguen en congresos abiertos. */
  inCongresses: { id: string; name: string; outstanding: number }[];
};

export type CongressStatus = "abierto" | "cerrado";
export type Congress = { id: string; name: string; startsOn?: string; endsOn?: string; status: CongressStatus; createdAt: string; closedAt?: string; note?: string };
export type CongressLine = { bookId: string; title: string; taken: number; returned: number; outstanding: number; unitPrice: number };
export type CongressSummary = Congress & { taken: number; returned: number; outstanding: number; outstandingValue: number };
export type CongressDetail = CongressSummary & { lines: CongressLine[] };

export type InventoryMove = { id: string; at: string; kind: InventoryKind; bookId: string; title: string; quantity: number; stockAfter: number; unitPrice?: number; congressId?: string; congressName?: string; actor?: string; note?: string; batchKey: string };

/** Valida y junta las líneas de un lote (mismo libro escaneado varias veces = una línea). Devuelve un mensaje de error o las líneas limpias. */
export function cleanBatchLines(lines: unknown): InventoryLineInput[] | string {
  if (!Array.isArray(lines) || lines.length === 0) return "El lote no tiene libros.";
  if (lines.length > MAX_BATCH_LINES) return `Un lote admite hasta ${MAX_BATCH_LINES} líneas; divídelo en varios.`;
  const merged = new Map<string, number>();
  for (const line of lines) {
    const bookId = typeof line?.bookId === "string" ? line.bookId.trim() : "";
    const quantity = Number(line?.quantity);
    if (!bookId || bookId.length > 100) return "Hay una línea sin libro.";
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_LINE_QUANTITY) return `Cada cantidad debe ser un entero entre 1 y ${MAX_LINE_QUANTITY}.`;
    merged.set(bookId, (merged.get(bookId) || 0) + quantity);
  }
  for (const quantity of merged.values()) if (quantity > MAX_LINE_QUANTITY) return `Cada cantidad debe ser un entero entre 1 y ${MAX_LINE_QUANTITY}.`;
  return [...merged].map(([bookId, quantity]) => ({ bookId, quantity }));
}

/** Clave de idempotencia de un lote, generada en el teléfono: reenviar el mismo lote nunca lo aplica dos veces. */
export const isValidBatchKey = (key: unknown): key is string => typeof key === "string" && /^[A-Za-z0-9_-]{8,80}$/.test(key);

const csvCell = (value: unknown) => {
  const text = value === undefined || value === null ? "" : String(value);
  // Evita que Excel interprete celdas como fórmulas (inyección CSV).
  const safe = typeof value === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\n\r;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
export function movesToCsv(moves: InventoryMove[]) {
  const header = ["Fecha", "Movimiento", "Libro", "ID libro", "Cantidad", "Existencias después", "Precio unitario", "Congreso", "Quién", "Nota", "Lote"];
  const rows = moves.map((move) => [move.at, kindLabel[move.kind], move.title, move.bookId, move.kind === "salida_congreso" ? -move.quantity : move.quantity, move.stockAfter, move.unitPrice ?? "", move.congressName || "", move.actor || "", move.note || "", move.batchKey]);
  // BOM para que Excel abra los acentos correctamente.
  return "﻿" + [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
