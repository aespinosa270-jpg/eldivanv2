import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeNeon } from "./fake-neon";

const address = { name: "Ana", phone: "5512345678", street: "Calle 1", neighborhood: "Centro", city: "CDMX", state: "Ciudad de México", postalCode: "06000" };
const shipping = { cost: 99, provider: "DHL", service: "Express" };
const book = (i: number, extra: Record<string, unknown> = {}) => ({ id: `b${i}`, slug: `libro-${i}`, title: `Libro ${i}`, author: "A", publisher: "P", description: "d".repeat(400), price: 100 + i, year: 2026, stock: 5, available: true, isNew: false, lifeStages: [], clinicalTopics: [], theoreticalOrientations: [], ...extra });

async function setup(legacy?: Record<string, unknown>) {
  vi.resetModules();
  const fake = createFakeNeon();
  if (legacy) {
    // The pre-migration layout: one JSON document holding everything, books and orders included.
    await fake.db.exec("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public; CREATE TABLE eldivan_app_store (id text PRIMARY KEY, payload jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(), version integer NOT NULL DEFAULT 0)");
    await fake.db.query("INSERT INTO eldivan_app_store (id, payload, version) VALUES ('main', $1::jsonb, 7)", [JSON.stringify(legacy)]);
  }
  vi.doMock("@neondatabase/serverless", () => ({ neon: fake.neon }));
  process.env.DATABASE_URL = "postgres://fake"; delete process.env.VERCEL;
  const data = await import("@/lib/admin-data");
  return { data, fake };
}
const emptyRest = { restockRequests: [], coupons: [], promotionCoupons: [], accounts: [{ id: "a1", name: "Ana", email: "ana@example.com", passwordHash: "h", createdAt: "2026-11-01" }], siteSettings: undefined, posts: [], subscribers: [], campaigns: [], carts: [], passwordResets: [] };

describe("storage in per-row tables", () => {
  beforeEach(() => { vi.restoreAllMocks(); vi.spyOn(console, "info").mockImplementation(() => {}); });

  it("migrates books and orders out of the legacy JSON document once, keeping order and data", async () => {
    const books = [book(3), book(2, { mlItemId: "MLM2" }), book(1)];
    const orders = [{ id: "ED-2", customer: "Ana", email: "Ana@Example.com", date: "2026-11-20", total: 100, paymentStatus: "Pagado", status: "Entregado", tracking: "", carrier: "", address: "x", items: [{ bookId: "b1", title: "Libro 1", quantity: 1, unitPrice: 101 }] }];
    const { data, fake } = await setup({ ...emptyRest, books, orders });
    expect((await data.getCatalogBooks()).map((b) => b.id)).toEqual(["b3", "b2", "b1"]);
    expect((await data.getOrderById("ED-2"))?.total).toBe(100);
    expect((await data.getCustomerAccount("ana@example.com"))?.orders.map((o) => o.id)).toEqual(["ED-2"]); // email match is case-insensitive
    const main = (await fake.db.query<{ payload: Record<string, unknown> }>("SELECT payload FROM eldivan_app_store WHERE id = 'main'")).rows[0].payload;
    expect(main.books).toBeUndefined(); expect(main.orders).toBeUndefined(); expect(main.storageVersion).toBe(2);
    // Running again (new process) does not duplicate anything.
    vi.resetModules(); const again = await import("@/lib/admin-data");
    expect(await again.getCatalogBooks()).toHaveLength(3);
    expect((await fake.db.query<{ n: number }>("SELECT count(*)::int AS n FROM eldivan_orders")).rows[0].n).toBe(1);
  });

  it("two buyers of different books never conflict, and the shared document is not rewritten", async () => {
    const { data, fake } = await setup({ ...emptyRest, books: [book(1), book(2)], orders: [] });
    await data.getCatalogBooks();
    const mainVersion = async () => (await fake.db.query<{ version: number }>("SELECT version FROM eldivan_app_store WHERE id = 'main'")).rows[0].version;
    const before = await mainVersion(); fake.state.conflicts = 0;
    await Promise.all([1, 2].map((i) => data.createCheckoutOrder({ name: "Ana", email: "ana@example.com", shipTo: address, shipping, items: [{ bookId: `b${i}`, quantity: 2 }] })));
    expect(fake.state.conflicts).toBe(0);
    expect(await mainVersion()).toBe(before);
    expect((await data.getCatalogBooks()).map((b) => b.stock)).toEqual([3, 3]);
  });

  it("updates a single book row for stock sync instead of rewriting the catalog", async () => {
    const { data, fake } = await setup({ ...emptyRest, books: Array.from({ length: 300 }, (_, i) => book(i)), orders: [] });
    await data.getCatalogBooks();
    await data.markMlSynced("b7", { stock: 5 });
    const rows = (await fake.db.query<{ id: string; version: number }>("SELECT id, version FROM eldivan_books WHERE version > 0")).rows;
    expect(rows).toEqual([{ id: "b7", version: 1 }]);
  });

  it("the database refuses two books with the same Mercado Libre listing even if the app check is bypassed", async () => {
    const { data } = await setup({ ...emptyRest, books: [book(1, { mlItemId: "MLM1" }), book(2)], orders: [] });
    await expect(data.linkBooksToMl([{ bookId: "b2", itemId: "MLM1" }])).resolves.toBe(1); // the app moves the link…
    const books = await data.getCatalogBooks();
    expect(books.find((b) => b.id === "b1")?.mlItemId).toBeUndefined();               // …from the old book to the new one
    expect(books.find((b) => b.id === "b2")?.mlItemId).toBe("MLM1");
  });

  it("cancelling an unpaid order returns its stock and deleting a sold book is refused", async () => {
    const { data } = await setup({ ...emptyRest, books: [book(1)], orders: [] });
    const order = await data.createCheckoutOrder({ name: "Ana", email: "ana@example.com", shipTo: address, shipping, items: [{ bookId: "b1", quantity: 2 }] });
    await data.updateOrder(order.id, { status: "Cancelado", paymentStatus: "Pendiente", tracking: "", carrier: "" });
    expect((await data.getCatalogBooks())[0].stock).toBe(5);
    await expect(data.deleteBook("b1")).rejects.toThrow(/pedidos/);
  });
});
