import { describe, expect, it } from "vitest";
import { computeStats, topSellersCsv } from "@/lib/stats";

const NOW = new Date("2026-12-06T18:00:00Z").getTime();
const daysAgo = (n: number) => new Date(NOW - n * 86_400_000).toISOString();
const order = (id: string, at: string, items: [string, number, number][], over: Record<string, unknown> = {}) => ({
  id, date: at.slice(0, 10), createdAt: at, paymentStatus: "Pagado", status: "Entregado", total: items.reduce((sum, [, q, p]) => sum + q * p, 0),
  items: items.map(([bookId, quantity, unitPrice]) => ({ bookId, title: `T-${bookId}`, quantity, unitPrice })), ...over,
});
const books = [
  { id: "a", title: "Libro A", author: "Autora A", stock: 1 },
  { id: "b", title: "Libro B", author: "Autor B", stock: 0 },
  { id: "c", title: "Libro C", author: "Autor C", stock: 40 },
  { id: "d", title: "Libro D", author: "Autor D", stock: 0 },
  { id: "e", title: "Libro E", author: "Autor E", stock: 10 },
];

describe("sales statistics", () => {
  const orders = [
    order("1", daysAgo(5), [["a", 2, 300], ["c", 1, 200]]),
    order("2", daysAgo(10), [["a", 4, 300]], { channel: "mercadolibre" }),
    order("3", daysAgo(20), [["b", 1, 250]]),
    order("4", daysAgo(200), [["c", 9, 200]]),                                   // fuera de 90 días
    order("5", daysAgo(3), [["e", 5, 100]], { paymentStatus: "Pendiente", status: "Pendiente" }), // sin pagar
    order("6", daysAgo(3), [["e", 5, 100]], { status: "Cancelado" }),           // cancelado
    order("7", daysAgo(3), [["e", 5, 100]], { paymentStatus: "Reembolsado" }),  // reembolsado
    order("8", daysAgo(2), [["", 1, 180]], { channel: "mercadolibre" }),       // venta de ML sin vincular
  ];
  const requests = [{ bookId: "b", createdAt: daysAgo(4) }, { bookId: "b", createdAt: daysAgo(6) }, { bookId: "d", createdAt: daysAgo(8), notifiedAt: daysAgo(1) }, { bookId: "e", createdAt: daysAgo(1) }];

  it("counts only paid, not cancelled or refunded sales inside the period, from both channels", () => {
    const stats = computeStats(orders, books, requests, 90, NOW);
    expect(stats).toMatchObject({ orders: 4, units: 9, revenue: 2430, webRevenue: 1050, mlRevenue: 1380, averageTicket: 607.5 });
    expect(stats.topSellers.map((row) => [row.title, row.units, row.webUnits, row.mlUnits])).toEqual([["Libro A", 6, 2, 4], ["Libro B", 1, 1, 0], ["Libro C", 1, 1, 0], ["T-", 1, 0, 1]]);
    expect(stats.topSellers[0]).toMatchObject({ revenue: 1800, stock: 1 });
    expect(stats.topSellers.at(-1)).toMatchObject({ bookId: "", stock: null });
    expect(computeStats(orders, books, requests, 0, NOW).topSellers[0]).toMatchObject({ title: "Libro C", units: 10 });
  });

  it("ranks what to restock: out of stock with people waiting, out of stock that sold, running out, then pending requests", () => {
    const stats = computeStats(orders, books, requests, 90, NOW);
    expect(stats.restock.map((row) => [row.bookId, row.reason])).toEqual([["b", "agotado-con-avisos"], ["a", "se-acaba"], ["e", "avisos"]]);
    expect(stats.restock[0]).toMatchObject({ pendingRequests: 2, totalRequests: 2, unitsSold: 1 });
    expect(stats.restock[1]).toMatchObject({ unitsSold: 6, perMonth: 2, coverDays: 15 }); // 1 pieza a 2 por mes
  });

  it("exports a CSV that Excel opens and that cannot run formulas", () => {
    const csv = topSellersCsv([{ key: "x", bookId: "x", title: "=HYPERLINK(\"x\")", author: "A, B", units: 2, revenue: 10.5, webUnits: 2, mlUnits: 0, stock: null }]);
    expect(csv.startsWith("﻿Título,Autor")).toBe(true);
    expect(csv).toContain(`"'=HYPERLINK(""x"")","A, B",2,2,0,10.5,`);
  });
});
