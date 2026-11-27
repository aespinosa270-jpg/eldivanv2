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

export type StockLevel = "available" | "low" | "out";
/** A partir de cuántas piezas mostramos "Últimas piezas". */
export const LOW_STOCK_THRESHOLD = 3;

export function stockLevel(stock: number): StockLevel {
  if (stock <= 0) return "out";
  return stock <= LOW_STOCK_THRESHOLD ? "low" : "available";
}

export const stockLabel: Record<StockLevel, string> = { available: "Disponible", low: "Últimas piezas", out: "Agotado" };
