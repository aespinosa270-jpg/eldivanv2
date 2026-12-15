const currency = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Precio para mostrar en la tienda: `$1,234.00 MXN`. */
export function formatMXN(amount: number) {
  return `${currency.format(amount)} MXN`;
}

/** Fecha corta en español de México: `26 de noviembre de 2026`. */
export function formatDate(isoDate: string) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(isoDate) ? new Date(`${isoDate}T12:00:00`) : new Date(isoDate);
  return Number.isNaN(date.getTime()) ? isoDate : date.toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" });
}

export type StockLevel = "available" | "low" | "out" | "onDemand";
/** A partir de cuántas piezas mostramos "Últimas piezas". */
export const LOW_STOCK_THRESHOLD = 3;
/** Máximo de piezas de un mismo libro por pedido. */
export const MAX_PER_ORDER = 10;

/** «Bajo pedido» (book.onDemand) manda sobre las existencias: no depende del número. */
export function stockLevel(stock: number, onDemand?: boolean): StockLevel {
  if (onDemand) return "onDemand";
  if (stock <= 0) return "out";
  return stock <= LOW_STOCK_THRESHOLD ? "low" : "available";
}

export const stockLabel: Record<StockLevel, string> = { available: "Disponible", low: "Últimas piezas", out: "Agotado", onDemand: "Bajo pedido" };

type Stocked = { stock: number; onDemand?: boolean };
/** Se puede agregar al carrito y pagar: hay existencias o es bajo pedido. */
export const canOrder = (book: Stocked) => Boolean(book.onDemand) || book.stock > 0;
/** Cuántas piezas se pueden pedir de una vez. */
export const maxOrderable = (book: Stocked) => (book.onDemand ? MAX_PER_ORDER : Math.min(MAX_PER_ORDER, Math.max(0, book.stock)));
/** Orden para listados: primero con existencias, luego bajo pedido, al final agotados. */
export const availabilityRank = (book: Stocked) => (book.stock > 0 && !book.onDemand ? 2 : book.onDemand ? 1 : 0);
