import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeNeon } from "./fake-neon";
import type { Book } from "@/lib/types";

type Call = { method: string; path: string; body?: Record<string, unknown> };
let calls: Call[]; let routes: Record<string, (call: Call) => { status?: number; json?: unknown } | Promise<{ status?: number; json?: unknown }>>;
const baseBook = (over: Partial<Book> = {}): Omit<Book, "id"> => ({ slug: "l", title: "Libro", author: "A", publisher: "P", description: "d", price: 100, year: 2026, stock: 5, available: true, isNew: false, lifeStages: [], clinicalTopics: [], theoreticalOrientations: [], ...over });

async function setup(connected = true) {
  vi.resetModules(); calls = []; routes = {};
  const fake = createFakeNeon();
  vi.doMock("@neondatabase/serverless", () => ({ neon: fake.neon }));
  vi.doMock("next/server", () => ({ after: (fn: () => unknown) => void fn() }));
  Object.assign(process.env, { DATABASE_URL: "postgres://fake", ML_APP_ID: "555", ML_CLIENT_SECRET: "secret", ADMIN_SESSION_SECRET: "x".repeat(40), SITE_URL: "https://tienda.test" });
  delete process.env.VERCEL;
  vi.stubGlobal("fetch", async (input: string | URL, init: RequestInit = {}) => {
    const url = new URL(String(input)); const path = `${url.pathname}${url.search}`;
    const call: Call = { method: init.method || "GET", path, ...(init.body && typeof init.body === "string" && init.body.startsWith("{") ? { body: JSON.parse(init.body) } : {}) };
    calls.push(call);
    const handler = Object.entries(routes).find(([key]) => path.startsWith(key))?.[1];
    const result = handler ? await handler(call) : { status: 404, json: { message: "no route" } };
    return new Response(JSON.stringify(result.json ?? {}), { status: result.status ?? 200, headers: { "Content-Type": "application/json" } });
  });
  const data = await import("@/lib/admin-data"); const ml = await import("@/lib/mercadolibre");
  if (connected) await data.saveMlConnection({ userId: 42, nickname: "TIENDA", accessToken: "tok", refreshToken: "ref", expiresAt: Date.now() + 3600_000, connectedAt: new Date().toISOString() });
  return { data, ml };
}
const order = (over: Record<string, unknown> = {}) => ({ id: 9001, status: "paid", date_created: "2026-11-26T15:00:00.000-06:00", total_amount: 450, seller: { id: 42 }, buyer: { id: 1, nickname: "COMPRADOR", first_name: "Luz", last_name: "Pérez" }, shipping: { id: 777 }, order_items: [{ item: { id: "MLM1", title: "Libro ML" }, quantity: 2, unit_price: 225 }], ...over });

beforeEach(() => { vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("matching Mercado Libre listings to books", () => {
  const item = (over: Record<string, unknown>) => ({ id: "MLM1", title: "Otro", price: 1, available_quantity: 3, status: "active", ...over });
  const book = (id: string, over: Partial<Book> = {}) => ({ id, ...baseBook({ slug: id, title: `Libro ${id}`, ...over }) }) as Book;
  it("normalizes ISBN-10 and hyphenated ISBN-13 to the same value", async () => {
    const { ml } = await setup(false);
    expect(ml.normalizeIsbn("0-306-40615-2")).toBe("9780306406157"); expect(ml.normalizeIsbn("978-0-306-40615-7")).toBe("9780306406157"); expect(ml.normalizeIsbn("abc")).toBe("");
  });
  it("matches by ISBN, then SKU, then identical title; one listing per book; ambiguity is left alone", async () => {
    const { ml } = await setup(false);
    const books = [book("a", { isbn: "9780306406157" }), book("b"), book("c", { title: "Título Único" }), book("d", { title: "Repetido" }), book("e", { title: "Repetido" })];
    const items = [
      item({ id: "I1", attributes: [{ id: "ISBN", value_name: "0306406152" }] }), item({ id: "I2", seller_custom_field: "b" }), item({ id: "I3", title: "titulo unico" }),
      item({ id: "I4", title: "Repetido" }), item({ id: "I5", title: "Sin pareja" }),
    ];
    const report = ml.matchItemsToBooks(items as never, books);
    expect(report.proposals.map((p) => [p.bookId, p.itemId, p.matchedBy])).toEqual([["a", "I1", "isbn"], ["b", "I2", "sku"], ["c", "I3", "titulo"]]);
    expect(report.unmatchedItems.map((i) => i.id).sort()).toEqual(["I4", "I5"]);
    expect(report.unmatchedBooks.map((b) => b.id).sort()).toEqual(["d", "e"]);
  });
});

describe("stock sync", () => {
  it("pushes only what changed, and nothing on a second run", async () => {
    const { data, ml } = await setup();
    const a = await data.saveBook({ ...baseBook({ slug: "a", stock: 5 }), mlItemId: "mlm1" }); await data.saveBook({ ...baseBook({ slug: "b", stock: 2 }) });
    routes["/items/MLM1"] = () => ({ json: {} });
    expect(await ml.reconcileMl()).toMatchObject({ pushed: 1, failed: 0 });
    expect(calls.filter((c) => c.method === "PUT")).toEqual([{ method: "PUT", path: "/items/MLM1", body: { available_quantity: 5 } }]);
    calls.length = 0; expect(await ml.reconcileMl()).toMatchObject({ pushed: 0 }); expect(calls).toHaveLength(0);
    await data.updateBookStock(a.id, 0);
    await ml.reconcileMl();
    expect(calls.at(-1)?.body).toEqual({ available_quantity: 0 });
  });
  it("keeps a failed push pending so the next run retries it", async () => {
    const { data, ml } = await setup();
    await data.saveBook({ ...baseBook({ stock: 4 }), mlItemId: "MLM1" });
    routes["/items/MLM1"] = () => ({ status: 500, json: { message: "boom" } });
    expect(await ml.reconcileMl()).toMatchObject({ pushed: 0, failed: 1 });
    routes["/items/MLM1"] = () => ({ json: {} });
    expect(await ml.reconcileMl()).toMatchObject({ pushed: 1, failed: 0 });
  });
  it("never sends a price to Mercado Libre, only stock; books marked as not synced are left alone", async () => {
    const { data, ml } = await setup();
    await data.saveBook({ ...baseBook({ slug: "a", price: 200, stock: 1 }), mlItemId: "MLM1" });
    const b = await data.saveBook({ ...baseBook({ slug: "b", stock: 3 }), mlItemId: "MLM2" });
    await data.setBookMlOptions(b.id, { noSync: true });
    routes["/items/"] = () => ({ json: {} });
    expect(await ml.reconcileMl()).toMatchObject({ pushed: 1 });
    expect(calls.filter((c) => c.method === "PUT")).toEqual([{ method: "PUT", path: "/items/MLM1", body: { available_quantity: 1 } }]);
  });
  it("does nothing when not connected", async () => {
    const { ml } = await setup(false); expect(await ml.reconcileMl()).toEqual({ skipped: true, pushed: 0, failed: 0 }); expect(calls).toHaveLength(0);
  });
  it("saving a book from the editor keeps its Mercado Libre link, and one listing cannot belong to two books", async () => {
    const { data } = await setup();
    const a = await data.saveBook({ ...baseBook({ slug: "a" }), mlItemId: "MLM1", isbn: "978" });
    const edited = await data.saveBook({ ...baseBook({ slug: "a", price: 150 }), id: a.id });
    expect(edited).toMatchObject({ mlItemId: "MLM1", isbn: "978" });
    await expect(data.saveBook({ ...baseBook({ slug: "b" }), mlItemId: "mlm1" })).rejects.toThrow(/ya está vinculada/);
    expect((await data.saveBook({ ...baseBook({ slug: "a" }), id: a.id, mlItemId: "" })).mlItemId).toBeUndefined();
  });
});

describe("Mercado Libre orders", () => {
  it("records a sale once, takes the copies out of stock, ignores replays", async () => {
    const { data, ml } = await setup();
    const book = await data.saveBook({ ...baseBook({ stock: 5 }), mlItemId: "MLM1" });
    expect((await ml.recordMlOrder(order() as never, 42)).created).toBe(true);
    expect((await ml.recordMlOrder(order() as never, 42)).changed).toBe(false);
    expect((await data.getCatalogBooks()).find((b) => b.id === book.id)?.stock).toBe(3);
    expect(await data.getOrderById("ML-9001")).toMatchObject({ channel: "mercadolibre", paymentStatus: "Pagado", status: "Procesando", customer: "Luz Pérez", total: 450, items: [{ bookId: book.id, quantity: 2 }] });
  });
  it("puts the copies back when the sale is cancelled on Mercado Libre, only once", async () => {
    const { data, ml } = await setup();
    const book = await data.saveBook({ ...baseBook({ stock: 5 }), mlItemId: "MLM1" });
    await ml.recordMlOrder(order() as never, 42);
    expect((await ml.recordMlOrder(order({ status: "cancelled" }) as never, 42)).changed).toBe(true);
    expect((await ml.recordMlOrder(order({ status: "cancelled" }) as never, 42)).changed).toBe(false);
    expect((await data.getCatalogBooks()).find((b) => b.id === book.id)?.stock).toBe(5);
  });
  it("ignores unpaid orders, never goes below zero, flags unlinked items, and rejects another seller's order", async () => {
    const { data, ml } = await setup();
    const book = await data.saveBook({ ...baseBook({ stock: 1 }), mlItemId: "MLM1" });
    expect((await ml.recordMlOrder(order({ id: 1, status: "payment_required" }) as never, 42)).order).toBeNull();
    await ml.recordMlOrder(order({ id: 2, order_items: [{ item: { id: "MLM1", title: "x" }, quantity: 4, unit_price: 1 }, { item: { id: "MLM99", title: "Suelto" }, quantity: 1, unit_price: 1 }] }) as never, 42);
    expect((await data.getCatalogBooks()).find((b) => b.id === book.id)?.stock).toBe(0);
    expect((await data.getOrderById("ML-2"))?.note).toMatch(/no está vinculado/);
    await expect(ml.recordMlOrder(order({ id: 3, seller: { id: 7 } }) as never, 42)).rejects.toThrow(/no pertenece/);
  });
  it("keeps Mercado Libre buyers out of the customer list and the loyalty program", async () => {
    const { data, ml } = await setup();
    await data.saveBook({ ...baseBook({ stock: 9 }), mlItemId: "MLM1" });
    for (let i = 0; i < 3; i++) { const result = await ml.recordMlOrder(order({ id: 100 + i, order_items: [{ item: { id: "MLM1", title: "x" }, quantity: 2, unit_price: 1 }] }) as never, 42); await data.updateOrder(result.order!.id, { paymentStatus: "Pagado", status: "Entregado", tracking: "", carrier: "" }); }
    const snapshot = await data.getAdminSnapshot();
    expect(snapshot.customers).toHaveLength(0); expect(snapshot.coupons).toHaveLength(0); expect(JSON.stringify(snapshot)).not.toContain("refreshToken");
  });
  it("polls recent orders and is safe to repeat", async () => {
    const { data, ml } = await setup();
    await data.saveBook({ ...baseBook({ stock: 5 }), mlItemId: "MLM1" });
    routes["/orders/search"] = () => ({ json: { results: [order()], paging: { total: 1 } } });
    expect(await ml.pollRecentMlOrders()).toMatchObject({ imported: 1 }); expect(await ml.pollRecentMlOrders()).toMatchObject({ imported: 0 });
    expect((await data.getMlConnection())?.lastOrderPollAt).toBeTruthy();
  });
});

describe("notifications and tokens", () => {
  const note = (over: Record<string, unknown> = {}) => ({ topic: "orders_v2", resource: "/orders/123", user_id: 42, application_id: 555, ...over });
  it("accepts only our app, our seller and order resources", async () => {
    const { ml } = await setup();
    expect(await ml.orderIdFromNotification(note())).toBe("123");
    for (const bad of [note({ user_id: 43 }), note({ application_id: 1 }), note({ topic: "items" }), note({ resource: "/orders/1/../x" }), note({ resource: "/orders/abc" })]) expect(await ml.orderIdFromNotification(bad)).toBeNull();
  });
  it("ignores notifications when disconnected", async () => { const { ml } = await setup(false); expect(await ml.orderIdFromNotification(note())).toBeNull(); });
  it("refreshes an expired token and stores the rotated pair", async () => {
    const { data, ml } = await setup();
    await data.saveMlConnection({ userId: 42, nickname: "T", accessToken: "old", refreshToken: "r1", expiresAt: Date.now() - 1000, connectedAt: "x" });
    routes["/oauth/token"] = () => ({ json: { access_token: "new", refresh_token: "r2", expires_in: 21600, user_id: 42 } });
    expect(await ml.getAccessToken()).toBe("new");
    expect(await data.getMlConnection()).toMatchObject({ accessToken: "new", refreshToken: "r2" });
  });
  it("uses the tokens another request already rotated when its own refresh is rejected", async () => {
    const { data, ml } = await setup();
    await data.saveMlConnection({ userId: 42, nickname: "T", accessToken: "old", refreshToken: "r1", expiresAt: Date.now() - 1000, connectedAt: "x" });
    routes["/oauth/token"] = async () => { await data.saveMlConnection({ userId: 42, nickname: "T", accessToken: "winner", refreshToken: "r2", expiresAt: Date.now() + 3600_000, connectedAt: "x" }); return { status: 400, json: { error: "invalid_grant" } }; };
    expect(await ml.getAccessToken()).toBe("winner");
  });
  it("retries once with a fresh token after a 401", async () => {
    const { ml } = await setup(); let first = true;
    routes["/oauth/token"] = () => ({ json: { access_token: "fresh", refresh_token: "r9", expires_in: 21600, user_id: 42 } });
    routes["/users/me"] = (call) => { void call; if (first) { first = false; return { status: 401, json: {} }; } return { json: { ok: true } }; };
    expect(await ml.mlFetch("/users/me")).toEqual({ ok: true });
  });
});

describe("books that are not on Mercado Libre", () => {
  it("can be added and restocked without ever calling Mercado Libre; restocking is atomic", async () => {
    const { data, ml } = await setup();
    const local = await data.saveBook(baseBook({ slug: "solo-sitio", stock: 2 }));
    await Promise.all([data.adjustBookStock(local.id, 3), data.adjustBookStock(local.id, 4)]);
    expect((await data.getCatalogBooks()).find((b) => b.id === local.id)).toMatchObject({ stock: 9, available: true });
    expect(await ml.reconcileMl()).toMatchObject({ pushed: 0 }); expect(calls).toHaveLength(0);
    await data.adjustBookStock(local.id, -50); expect((await data.getCatalogBooks()).find((b) => b.id === local.id)?.stock).toBe(0);
  });
});
