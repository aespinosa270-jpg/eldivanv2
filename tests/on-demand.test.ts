import { describe, expect, it, vi } from "vitest";
import { createFakeNeon } from "./fake-neon";
import { availabilityRank, canOrder, maxOrderable, stockLabel, stockLevel } from "@/lib/format";
import { queryCatalog, readCatalogParams } from "@/lib/catalog";

const address = { name: "Ana", phone: "5512345678", street: "Calle 1", neighborhood: "Centro", city: "CDMX", state: "Ciudad de México", postalCode: "06000" };
const shipping = { cost: 99, provider: "DHL", service: "Express" };
const base = { author: "A", publisher: "P", description: "d", price: 100, year: 2026, available: false, isNew: false, lifeStages: [], clinicalTopics: [], theoreticalOrientations: [] };

async function setup() {
  vi.resetModules();
  const fake = createFakeNeon();
  vi.doMock("@neondatabase/serverless", () => ({ neon: fake.neon }));
  process.env.DATABASE_URL = "postgres://fake"; delete process.env.VERCEL;
  const data = await import("@/lib/admin-data");
  const onDemand = await data.saveBook({ ...base, slug: "bajo-pedido", title: "Bajo pedido", stock: 0, onDemand: true });
  const stocked = await data.saveBook({ ...base, slug: "con-stock", title: "Con stock", stock: 2, available: true });
  const out = await data.saveBook({ ...base, slug: "agotado", title: "Agotado", stock: 0 });
  return { data, onDemand, stocked, out };
}
const stockOf = async (data: Awaited<ReturnType<typeof setup>>["data"], id: string) => (await data.getCatalogBooks()).find((b) => b.id === id)!.stock;

describe("«Bajo pedido»", () => {
  it("label, orderability and sort order do not depend on the stock number", () => {
    expect(stockLabel[stockLevel(0, true)]).toBe("Bajo pedido");
    expect(stockLabel[stockLevel(5, true)]).toBe("Bajo pedido");
    expect(stockLabel[stockLevel(0)]).toBe("Agotado");
    expect(canOrder({ stock: 0, onDemand: true })).toBe(true);
    expect(canOrder({ stock: 0 })).toBe(false);
    expect(maxOrderable({ stock: 0, onDemand: true })).toBe(10);
    expect(maxOrderable({ stock: 2 })).toBe(2);
    expect(availabilityRank({ stock: 3 })).toBeGreaterThan(availabilityRank({ stock: 0, onDemand: true }));
    expect(availabilityRank({ stock: 0, onDemand: true })).toBeGreaterThan(availabilityRank({ stock: 0 }));
  });

  it("checkout accepts on-demand lines without touching stock, and marks them on the order", async () => {
    const { data, onDemand, stocked } = await setup();
    const placed = await data.createCheckoutOrder({ name: "Ana", email: "ana@example.com", shipTo: address, shipping, items: [{ bookId: onDemand.id, quantity: 4 }, { bookId: stocked.id, quantity: 1 }] });
    expect(placed.items.find((i) => i.bookId === onDemand.id)?.onDemand).toBe(true);
    expect(placed.items.find((i) => i.bookId === stocked.id)?.onDemand).toBeUndefined();
    expect(await stockOf(data, onDemand.id)).toBe(0);  // no negativo
    expect(await stockOf(data, stocked.id)).toBe(1);   // el libro con stock sí se aparta
    expect(placed.subtotal).toBe(500);
  });

  it("still refuses a sold-out book that is not on demand", async () => {
    const { data, out } = await setup();
    await expect(data.createCheckoutOrder({ name: "Ana", email: "ana@example.com", shipTo: address, shipping, items: [{ bookId: out.id, quantity: 1 }] })).rejects.toThrow(/existencias/);
  });

  it("cancelling or expiring an order does not invent stock for on-demand lines", async () => {
    const { data, onDemand, stocked } = await setup();
    const placed = await data.createCheckoutOrder({ name: "Ana", email: "ana@example.com", shipTo: address, shipping, items: [{ bookId: onDemand.id, quantity: 3 }, { bookId: stocked.id, quantity: 2 }] });
    vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(Date.now() + 25 * 3600_000);
    try { expect(await data.expireStaleOrders(24)).toHaveLength(1); } finally { vi.useRealTimers(); }
    expect(await stockOf(data, onDemand.id)).toBe(0);
    expect(await stockOf(data, stocked.id)).toBe(2);
    // Pago tardío tras la cancelación: vuelve a apartar solo lo que tiene stock.
    await data.markOrderPaid(placed.id, { paymentId: "9" });
    expect((await data.getOrderById(placed.id))?.status).toBe("Procesando");
    expect(await stockOf(data, onDemand.id)).toBe(0);
    expect(await stockOf(data, stocked.id)).toBe(0);
  });

  it("the editor keeps «bajo pedido» when it does not send the field, and clears it when unchecked", async () => {
    const { data, onDemand } = await setup();
    const { onDemand: _drop, ...withoutFlag } = (await data.getCatalogBooks()).find((b) => b.id === onDemand.id)!; void _drop;
    expect((await data.saveBook(withoutFlag)).onDemand).toBe(true);
    expect((await data.saveBook({ ...withoutFlag, onDemand: false })).onDemand).toBeUndefined();
  });

  it("the «disponible» filter includes on-demand books and excludes sold-out ones", async () => {
    const { data } = await setup();
    const books = await data.getCatalogBooks();
    const titles = queryCatalog(books, readCatalogParams({ disponible: "1" })).items.map((b) => b.title).sort();
    expect(titles).toEqual(["Bajo pedido", "Con stock"]);
  });
});
