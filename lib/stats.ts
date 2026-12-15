// Estadísticas del panel: libros más vendidos y demanda de resurtido.
// Funciones puras sobre los pedidos, libros y avisos que el panel ya carga (sin consultas extra).
// Solo cuentan ventas reales: pedidos pagados que no se cancelaron ni reembolsaron, de la tienda y de Mercado Libre.

type StatsOrder = {
  id: string; date: string; createdAt?: string; paymentStatus: string; status: string; channel?: "web" | "mercadolibre";
  total: number; items: { bookId: string; title: string; quantity: number; unitPrice: number }[];
};
type StatsBook = { id: string; title: string; author: string; stock: number; mlItemId?: string; onDemand?: boolean };
type StatsRestock = { bookId: string; createdAt: string; notifiedAt?: string };

export type StatsPeriod = 30 | 90 | 365 | 0; // 0 = todo el historial
export const STATS_PERIODS: { value: StatsPeriod; label: string }[] = [{ value: 30, label: "30 días" }, { value: 90, label: "90 días" }, { value: 365, label: "12 meses" }, { value: 0, label: "Todo" }];

export type TopSeller = { key: string; bookId: string; title: string; author: string; units: number; revenue: number; webUnits: number; mlUnits: number; stock: number | null };
export type RestockRow = { bookId: string; title: string; author: string; stock: number; pendingRequests: number; totalRequests: number; unitsSold: number; perMonth: number; coverDays: number | null; reason: "agotado-con-avisos" | "agotado-se-vende" | "se-acaba" | "avisos" };
export type SalesStats = {
  orders: number; units: number; revenue: number; averageTicket: number; webRevenue: number; mlRevenue: number;
  topSellers: TopSeller[]; restock: RestockRow[]; from: string | null;
};

const DAY = 86_400_000;
const orderTime = (order: StatsOrder) => new Date(order.createdAt || `${order.date}T12:00:00`).getTime();
export const isRealSale = (order: Pick<StatsOrder, "paymentStatus" | "status">) => order.paymentStatus === "Pagado" && order.status !== "Cancelado";
const round2 = (value: number) => Math.round(value * 100) / 100;

/** Días de inventario que quedan al ritmo de venta del periodo; menos de este umbral se sugiere resurtir. */
export const LOW_COVER_DAYS = 30;

export function computeStats(orders: StatsOrder[], books: StatsBook[], restockRequests: StatsRestock[], period: StatsPeriod, now = Date.now()): SalesStats {
  const since = period ? now - period * DAY : -Infinity;
  const sold = orders.filter((order) => isRealSale(order) && orderTime(order) >= since && orderTime(order) <= now + DAY);
  const bookById = new Map(books.map((book) => [book.id, book]));
  // Para el ritmo de venta se usa el periodo elegido; con «todo» se mide desde la primera venta.
  const firstSale = sold.reduce((min, order) => Math.min(min, orderTime(order)), now);
  const spanDays = Math.max(1, period || Math.ceil((now - firstSale) / DAY));

  const sellers = new Map<string, TopSeller>();
  let units = 0; let webRevenue = 0; let mlRevenue = 0;
  for (const order of sold) {
    if (order.channel === "mercadolibre") mlRevenue += order.total; else webRevenue += order.total;
    for (const line of order.items) {
      const quantity = Math.max(0, Math.floor(line.quantity));
      const book = line.bookId ? bookById.get(line.bookId) : undefined;
      // Libros borrados o ventas de ML sin vincular se agrupan por título.
      const key = book ? book.id : `titulo:${line.title.trim().toLowerCase()}`;
      const row = sellers.get(key) || { key, bookId: book?.id || "", title: book?.title || line.title, author: book?.author || "", units: 0, revenue: 0, webUnits: 0, mlUnits: 0, stock: book ? book.stock : null };
      row.units += quantity; row.revenue = round2(row.revenue + quantity * line.unitPrice);
      if (order.channel === "mercadolibre") row.mlUnits += quantity; else row.webUnits += quantity;
      sellers.set(key, row); units += quantity;
    }
  }
  const topSellers = [...sellers.values()].sort((a, b) => b.units - a.units || b.revenue - a.revenue || a.title.localeCompare(b.title, "es"));

  const requests = new Map<string, { pending: number; total: number }>();
  for (const request of restockRequests) {
    const entry = requests.get(request.bookId) || { pending: 0, total: 0 };
    entry.total += 1; if (!request.notifiedAt) entry.pending += 1;
    requests.set(request.bookId, entry);
  }
  const restock: RestockRow[] = [];
  for (const book of books) {
    const demand = requests.get(book.id) || { pending: 0, total: 0 };
    const unitsSold = sellers.get(book.id)?.units || 0;
    const perDay = unitsSold / spanDays;
    const coverDays = perDay > 0 ? Math.floor(book.stock / perDay) : null;
    let reason: RestockRow["reason"] | null = null;
    if (book.onDemand) continue; // bajo pedido: no se resurte, se pide al venderse
    if (book.stock <= 0 && demand.pending > 0) reason = "agotado-con-avisos";
    else if (book.stock <= 0 && unitsSold > 0) reason = "agotado-se-vende";
    else if (coverDays !== null && coverDays < LOW_COVER_DAYS) reason = "se-acaba";
    else if (demand.pending > 0) reason = "avisos";
    if (reason) restock.push({ bookId: book.id, title: book.title, author: book.author, stock: book.stock, pendingRequests: demand.pending, totalRequests: demand.total, unitsSold, perMonth: round2(perDay * 30), coverDays, reason });
  }
  const priority: Record<RestockRow["reason"], number> = { "agotado-con-avisos": 0, "agotado-se-vende": 1, "se-acaba": 2, avisos: 3 };
  restock.sort((a, b) => priority[a.reason] - priority[b.reason] || b.pendingRequests - a.pendingRequests || b.unitsSold - a.unitsSold || a.title.localeCompare(b.title, "es"));

  const revenue = round2(webRevenue + mlRevenue);
  return {
    orders: sold.length, units, revenue, averageTicket: sold.length ? round2(revenue / sold.length) : 0, webRevenue: round2(webRevenue), mlRevenue: round2(mlRevenue),
    topSellers, restock, from: period ? new Date(since).toISOString() : null,
  };
}

export const restockReasonLabel: Record<RestockRow["reason"], string> = {
  "agotado-con-avisos": "Agotado y con avisos pendientes",
  "agotado-se-vende": "Agotado, se vendía en el periodo",
  "se-acaba": `Se acaba en menos de ${LOW_COVER_DAYS} días`,
  avisos: "Hay personas esperando aviso",
};

/** CSV para Excel: BOM, separador coma, celdas de texto protegidas contra fórmulas. */
export function topSellersCsv(rows: TopSeller[]) {
  const cell = (value: string | number | null) => {
    if (typeof value === "number") return String(value);
    const text = String(value ?? ""); const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const header = ["Título", "Autor", "Piezas", "Tienda", "Mercado Libre", "Importe", "Existencias"];
  return `﻿${[header, ...rows.map((row) => [row.title, row.author, row.units, row.webUnits, row.mlUnits, row.revenue, row.stock])].map((line) => line.map(cell).join(",")).join("\n")}\n`;
}
