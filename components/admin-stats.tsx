"use client";

import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import type { AdminOrder, RestockRequest } from "@/lib/admin-data";
import type { Book } from "@/lib/types";
import { computeStats, LOW_COVER_DAYS, restockReasonLabel, STATS_PERIODS, topSellersCsv, type StatsPeriod } from "@/lib/stats";

const money = (value: number) => value.toLocaleString("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 });
const TOP = 20;

/** Estadísticas: libros más vendidos (tienda + Mercado Libre) y qué resurtir. */
export default function AdminStats({ orders, books, restockRequests }: { orders: AdminOrder[]; books: Book[]; restockRequests: RestockRequest[] }) {
  const [period, setPeriod] = useState<StatsPeriod>(90);
  const [showAll, setShowAll] = useState(false);
  const stats = useMemo(() => computeStats(orders, books, restockRequests, period), [orders, books, restockRequests, period]);
  const top = showAll ? stats.topSellers : stats.topSellers.slice(0, TOP);
  const maxUnits = stats.topSellers[0]?.units || 1;

  function downloadCsv() {
    const url = URL.createObjectURL(new Blob([topSellersCsv(stats.topSellers)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = `mas-vendidos-${period ? `${period}-dias` : "historico"}.csv`;
    document.body.append(link); link.click(); link.remove(); URL.revokeObjectURL(url);
  }

  return <>
    <div className="admin-heading"><div><p className="admin-eyebrow">DESEMPEÑO DE LA TIENDA</p><h1 className="editorial-serif">Estadísticas</h1><p className="admin-muted">Ventas pagadas de la tienda y de Mercado Libre (sin cancelados ni reembolsos).</p></div>
      <div className="admin-tabs" role="tablist" aria-label="Periodo" style={{ margin: 0, border: 0 }}>{STATS_PERIODS.map((option) => <button key={option.value} role="tab" aria-selected={period === option.value} className={period === option.value ? "active" : ""} onClick={() => setPeriod(option.value)}>{option.label}</button>)}</div>
    </div>

    <div className="admin-stat-grid">
      <div className="admin-stat"><span className="admin-stat-label">Ventas</span><b>{money(stats.revenue)}</b><small>{stats.orders} pedidos</small></div>
      <div className="admin-stat"><span className="admin-stat-label">Libros vendidos</span><b>{stats.units}</b><small>piezas</small></div>
      <div className="admin-stat"><span className="admin-stat-label">Ticket promedio</span><b>{money(stats.averageTicket)}</b><small>por pedido</small></div>
      <div className="admin-stat"><span className="admin-stat-label">Tienda / Mercado Libre</span><b>{stats.revenue ? Math.round((stats.webRevenue / stats.revenue) * 100) : 0}% / {stats.revenue ? Math.round((stats.mlRevenue / stats.revenue) * 100) : 0}%</b><small>{money(stats.webRevenue)} · {money(stats.mlRevenue)}</small></div>
    </div>

    <section className="admin-panel admin-table-panel" style={{ marginTop: 18 }}>
      <div className="admin-panel-title"><div><h2>Libros más vendidos</h2><p>{stats.topSellers.length ? `${stats.topSellers.length} títulos con ventas en el periodo` : "Sin ventas en el periodo"}</p></div>{stats.topSellers.length > 0 && <button className="admin-secondary" onClick={downloadCsv}><Download size={15}/> CSV</button>}</div>
      {top.length ? <table className="admin-table"><thead><tr><th>#</th><th>LIBRO</th><th>PIEZAS</th><th>TIENDA / ML</th><th>IMPORTE</th><th>EXISTENCIAS</th></tr></thead><tbody>{top.map((row, index) => <tr key={row.key}>
        <td>{index + 1}</td>
        <td><b>{row.title}</b><small>{row.author || (row.bookId ? "" : "ya no está en el catálogo")}</small><span aria-hidden="true" style={{ display: "block", height: 4, marginTop: 6, borderRadius: 2, background: "#eee8de" }}><i style={{ display: "block", height: "100%", width: `${(row.units / maxUnits) * 100}%`, borderRadius: 2, background: "#1d2e4b" }}/></span></td>
        <td><b>{row.units}</b></td><td>{row.webUnits} / {row.mlUnits}</td><td>{money(row.revenue)}</td>
        <td>{row.stock === null ? "—" : <span className={`admin-pill ${row.stock > 2 ? "green" : row.stock > 0 ? "amber" : "gray"}`}><i/> {row.stock}</span>}</td>
      </tr>)}</tbody></table> : <p className="admin-empty">Cuando haya ventas pagadas en este periodo aparecerán aquí.</p>}
      {stats.topSellers.length > TOP && <div className="admin-modal-actions"><button className="admin-secondary" onClick={() => setShowAll(!showAll)}>{showAll ? "Ver solo los 20 primeros" : `Ver los ${stats.topSellers.length}`}</button></div>}
    </section>

    <section className="admin-panel admin-table-panel" style={{ marginTop: 18 }}>
      <div className="admin-panel-title"><div><h2>Demanda de resurtido</h2><p>Agotados con personas esperando, agotados que se vendían, y libros que se acaban en menos de {LOW_COVER_DAYS} días al ritmo del periodo.</p></div></div>
      {stats.restock.length ? <table className="admin-table"><thead><tr><th>LIBRO</th><th>MOTIVO</th><th>EXISTENCIAS</th><th>AVISOS PENDIENTES</th><th>VENDIDOS</th><th>RITMO</th></tr></thead><tbody>{stats.restock.map((row) => <tr key={row.bookId}>
        <td><b>{row.title}</b><small>{row.author}</small></td><td>{restockReasonLabel[row.reason]}</td><td>{row.stock}</td>
        <td>{row.pendingRequests}{row.totalRequests > row.pendingRequests && <small>{row.totalRequests} en total</small>}</td><td>{row.unitsSold}</td>
        <td>{row.perMonth ? `${row.perMonth.toLocaleString("es-MX")} al mes` : "—"}{row.coverDays !== null && row.stock > 0 && <small>alcanza ~{row.coverDays} días</small>}</td>
      </tr>)}</tbody></table> : <p className="admin-empty">Nada que resurtir por ahora.</p>}
    </section>
  </>;
}
