import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeNeon } from "./fake-neon";

const address = { name: "Ana", phone: "5512345678", street: "Calle 1", neighborhood: "Centro", city: "CDMX", state: "Ciudad de México", postalCode: "06000" };
const shipping = { cost: 99, provider: "DHL", service: "Express" };

async function setup() {
  vi.resetModules();
  const fake = createFakeNeon();
  vi.doMock("@neondatabase/serverless", () => ({ neon: fake.neon }));
  process.env.DATABASE_URL = "postgres://fake"; delete process.env.VERCEL;
  const data = await import("@/lib/admin-data");
  const book = await data.saveBook({ slug: "libro", title: "Libro", author: "A", publisher: "P", description: "d", price: 100, year: 2026, stock: 3, available: true, isNew: false, lifeStages: [], clinicalTopics: [], theoreticalOrientations: [] });
  return { data, fake, book };
}
const order = (data: Awaited<ReturnType<typeof setup>>["data"], bookId: string, quantity = 1) => data.createCheckoutOrder({ name: "Ana", email: "ana@example.com", shipTo: address, shipping, items: [{ bookId, quantity }] });

describe("store concurrency", () => {
  beforeEach(() => { vi.restoreAllMocks(); });

  it("never oversells: 6 simultaneous buyers, 3 copies", async () => {
    const { data, fake, book } = await setup();
    const results = await Promise.allSettled(Array.from({ length: 6 }, () => order(data, book.id)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(3);
    const books = await data.getCatalogBooks();
    expect(books[0].stock).toBe(0);
    expect((await data.getAdminSnapshot()).orders).toHaveLength(3);
    expect(fake.state.conflicts).toBeGreaterThan(0); // the retry path was actually exercised
  });

  it("does not lose concurrent unrelated writes", async () => {
    const { data } = await setup();
    await Promise.all(Array.from({ length: 8 }, (_, i) => data.subscribeNewsletter(`user${i}@example.com`, `U${i}`)));
    expect((await data.getAdminSnapshot()).subscribers).toHaveLength(8);
  });

  it("totals include shipping and the discount comes from the server", async () => {
    const { data, book } = await setup();
    const placed = await order(data, book.id, 2);
    expect(placed.subtotal).toBe(200);
    expect(placed.total).toBe(299);
    expect(placed.address).toContain("06000");
  });

  it("markOrderPaid is idempotent and survives a duplicate webhook race", async () => {
    const { data, book } = await setup();
    const placed = await order(data, book.id);
    const results = await Promise.all([data.markOrderPaid(placed.id, { paymentId: "1" }), data.markOrderPaid(placed.id, { paymentId: "1" })]);
    expect(results.filter((r) => r.changed)).toHaveLength(1);
    const saved = await data.getOrderById(placed.id);
    expect(saved?.paymentStatus).toBe("Pagado"); expect(saved?.status).toBe("Procesando");
  });

  it("expires unpaid orders and returns their stock", async () => {
    const { data, book } = await setup();
    const placed = await order(data, book.id, 2);
    expect((await data.getCatalogBooks())[0].stock).toBe(1);
    expect(await data.expireStaleOrders(24)).toEqual([]);           // too recent
    vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(Date.now() + 25 * 3600_000);
    expect(await data.expireStaleOrders(24)).toEqual([placed.id]);
    vi.useRealTimers();
    expect((await data.getCatalogBooks())[0].stock).toBe(3);
  });

  it("a payment that arrives after auto-cancellation re-reserves stock when available", async () => {
    const { data, book } = await setup();
    const placed = await order(data, book.id);
    vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(Date.now() + 25 * 3600_000);
    await data.expireStaleOrders(24); vi.useRealTimers();
    const result = await data.markOrderPaid(placed.id, { paymentId: "9" });
    expect(result.order.status).toBe("Procesando");
    expect((await data.getCatalogBooks())[0].stock).toBe(2);
  });

  it("password reset tokens work once and invalidate the old password", async () => {
    const { data } = await setup();
    await data.createCustomerAccount({ name: "Ana", email: "ana@example.com", passwordHash: "old" });
    expect(await data.createPasswordReset("nobody@example.com", "tok-x")).toBe(false);
    expect(await data.createPasswordReset("ana@example.com", "tok-1")).toBe(true);
    expect(await data.peekPasswordReset("tok-1")).toBe(true);
    expect(await data.consumePasswordReset("wrong", "new")).toBeNull();
    expect(await data.consumePasswordReset("tok-1", "new")).toBe("ana@example.com");
    expect(await data.consumePasswordReset("tok-1", "again")).toBeNull();
    expect((await data.getCustomerAuth("ana@example.com"))?.passwordHash).toBe("new");
  });

  it("abandoned-cart reminders and restock notices are claimed exactly once", async () => {
    const { data, book } = await setup();
    await data.recordCustomerCart([{ bookId: book.id, quantity: 1 }], "ana@example.com", "Ana");
    expect(await data.claimAbandonedCartReminders(24)).toHaveLength(0);
    vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(Date.now() + 30 * 3600_000);
    const [a, b] = await Promise.all([data.claimAbandonedCartReminders(24), data.claimAbandonedCartReminders(24)]);
    vi.useRealTimers();
    expect(a.length + b.length).toBe(1);

    await data.updateBookStock(book.id, 0);
    await data.addRestockRequest({ bookId: book.id, name: "Ana", email: "ana@example.com" });
    expect(await data.claimRestockNotifications()).toHaveLength(0);
    await data.updateBookStock(book.id, 4);
    const [c, d] = await Promise.all([data.claimRestockNotifications(), data.claimRestockNotifications()]);
    expect(c.length + d.length).toBe(1);
  });

  it("a campaign can only be claimed (sent) once", async () => {
    const { data } = await setup();
    const campaign = await data.saveCampaign({ name: "n", kind: "novedades", subject: "s", preheader: "", body: "b" });
    const results = await Promise.allSettled([data.claimCampaign(campaign.id), data.claimCampaign(campaign.id)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("rejects duplicate slugs", async () => {
    const { data, book } = await setup();
    await expect(data.saveBook({ ...book, id: undefined, title: "Otro" })).rejects.toThrow(/slug/);
  });
});
