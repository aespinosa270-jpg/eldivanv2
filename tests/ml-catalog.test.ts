import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeNeon } from "./fake-neon";
import type { Book } from "@/lib/types";

vi.setConfig({ testTimeout: 30000 });

const session = { ok: true };
vi.mock("@/lib/admin-auth", () => ({ hasAdminSession: async () => session.ok }));

type Call = { method: string; path: string; body?: Record<string, unknown> };
let calls: Call[]; let routes: Record<string, (call: Call, url: URL) => { status?: number; json?: unknown }>;
const baseBook = (over: Partial<Book> = {}): Omit<Book, "id"> => ({ slug: "l", title: "Libro", author: "A", publisher: "P", description: "d", price: 100, year: 2026, stock: 5, available: true, isNew: false, lifeStages: [], clinicalTopics: [], theoreticalOrientations: [], ...over });
const mlItem = (id: string, over: Record<string, unknown> = {}) => ({ id, title: `Libro ${id}`, price: 400, available_quantity: 3, status: "active", condition: "new", seller_id: 42, permalink: `https://articulo.mercadolibre.com.mx/${id}`, pictures: [{ secure_url: `https://http2.mlstatic.com/${id}-a.jpg` }, { secure_url: `https://http2.mlstatic.com/${id}-b.jpg` }], attributes: [], ...over });

async function setup(connected = true) {
  vi.resetModules(); calls = []; routes = {};
  const fake = createFakeNeon();
  vi.doMock("@neondatabase/serverless", () => ({ neon: fake.neon }));
  vi.doMock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: (fn: () => unknown) => void fn() }));
  Object.assign(process.env, { DATABASE_URL: "postgres://fake", ML_APP_ID: "555", ML_CLIENT_SECRET: "secret", SITE_URL: "https://tienda.test" });
  delete process.env.VERCEL;
  vi.stubGlobal("fetch", async (input: string | URL, init: RequestInit = {}) => {
    const url = new URL(String(input)); const path = `${url.pathname}${url.search}`;
    const call: Call = { method: init.method || "GET", path, ...(typeof init.body === "string" && init.body.startsWith("{") ? { body: JSON.parse(init.body) } : {}) };
    calls.push(call);
    const handler = Object.entries(routes).sort(([a], [b]) => b.length - a.length).find(([key]) => url.pathname.startsWith(key))?.[1];
    const result = handler ? handler(call, url) : { status: 404, json: { message: "no route" } };
    return new Response(JSON.stringify(result.json ?? {}), { status: result.status ?? 200, headers: { "Content-Type": "application/json" } });
  });
  const data = await import("@/lib/admin-data"); const ml = await import("@/lib/mercadolibre");
  if (connected) await data.saveMlConnection({ userId: 42, nickname: "TIENDA", accessToken: "tok", refreshToken: "ref", expiresAt: Date.now() + 3600_000, connectedAt: new Date().toISOString() });
  return { data, ml };
}
/** Simula una cuenta de ML con estas publicaciones: búsqueda por scroll de 100 en 100, /items por IDs y descripciones. */
function serveCatalog(items: ReturnType<typeof mlItem>[], descriptions: Record<string, string> = {}) {
  routes["/users/42/items/search"] = (_call, url) => {
    const status = url.searchParams.get("status"); const pool = items.filter((item) => item.status === status);
    const offset = Number(url.searchParams.get("scroll_id") || 0);
    if (url.searchParams.get("search_type") !== "scan") return { json: { results: pool.slice(0, 1).map((item) => item.id), paging: { total: pool.length } } };
    const page = pool.slice(offset, offset + 100);
    return { json: { results: page.map((item) => item.id), ...(page.length ? { scroll_id: String(offset + 100) } : {}) } };
  };
  routes["/items"] = (_call, url) => {
    const description = /^\/items\/([^/]+)\/description$/.exec(url.pathname);
    if (description) return descriptions[description[1]] !== undefined ? { json: { plain_text: descriptions[description[1]] } } : { status: 404, json: {} };
    const ids = (url.searchParams.get("ids") || "").split(",");
    return { json: ids.map((id) => { const item = items.find((entry) => entry.id === id); return item ? { code: 200, body: item } : { code: 404, body: null }; }) };
  };
}

beforeEach(() => { session.ok = true; vi.spyOn(console, "error").mockImplementation(() => {}); vi.spyOn(console, "info").mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("price rule (store price from the Mercado Libre price)", () => {
  it("is off by default and respects per-book rules", async () => {
    const { sitePriceFromMl, defaultMlPricing } = await import("@/lib/ml-pricing");
    expect(sitePriceFromMl(400, defaultMlPricing, undefined)).toBeUndefined();
    const on = { enabled: true, discountPct: 10 };
    expect(sitePriceFromMl(399, on, undefined)).toBe(359);  // 359.1 → al peso
    expect(sitePriceFromMl(400, on, null)).toBeUndefined(); // manual
    expect(sitePriceFromMl(400, on, 0)).toBe(400);          // igual que ML
    expect(sitePriceFromMl(400, on, 25)).toBe(300);
    expect(sitePriceFromMl(400, on, 80)).toBeUndefined();   // fuera de rango
    expect(sitePriceFromMl(undefined, on, undefined)).toBeUndefined();
  });
});

describe("reading the Mercado Libre catalog", () => {
  it("lists more than 1,000 listings (active and paused) with the scroll search", async () => {
    const { ml } = await setup();
    const items = [...Array.from({ length: 1150 }, (_, i) => mlItem(`MLM${100000 + i}`)), ...Array.from({ length: 30 }, (_, i) => mlItem(`MLM${900000 + i}`, { status: "paused" }))];
    serveCatalog(items);
    const found = await ml.fetchSellerItems();
    expect(found).toHaveLength(1180);
    expect(new Set(found.map((item) => item.id)).size).toBe(1180);
    expect(calls.filter((c) => c.path.includes("/items/search")).every((c) => c.path.includes("search_type=scan"))).toBe(true);
  });

  it("splits listings into link / import / ML-only, and finds store books that are not on ML", async () => {
    const { ml } = await setup();
    const books = [
      { id: "b1", ...baseBook({ slug: "b1", title: "Con ISBN", isbn: "9780306406157" }) },
      { id: "b2", ...baseBook({ slug: "b2", title: "Vinculado" }), mlItemId: "MLM20000" },
      { id: "b3", ...baseBook({ slug: "b3", title: "Producto de prueba" }) },
    ] as Book[];
    const items = [
      mlItem("MLM10000", { attributes: [{ id: "GTIN", value_name: "9780306406157" }] }), // coincide por ISBN
      mlItem("MLM20000", { condition: "used" }),   // ya vinculado: se respeta aunque sea usado
      mlItem("MLM30000"),                           // nuevo → importar
      mlItem("MLM40000", { condition: "used" }),   // usado → solo ML
      mlItem("MLM50000", { condition: "used" }),   // usado pero la dueña lo incluyó
      mlItem("MLM60000"),                           // nuevo pero marcado solo ML
    ];
    const report = ml.buildCatalogReport(items as never, books, { itemOverrides: { MLM50000: "incluir", MLM60000: "excluir" } });
    expect(report.proposals.map((p) => [p.bookId, p.itemId, p.alreadyLinked])).toEqual([["b2", "MLM20000", true], ["b1", "MLM10000", false]]);
    expect(report.importable.map((i) => i.id).sort()).toEqual(["MLM30000", "MLM50000"]);
    expect(report.excluded.map((i) => [i.id, i.override ?? "auto"])).toEqual([["MLM40000", "auto"], ["MLM60000", "excluir"]]);
    expect(report.siteOnly.map((b) => b.id)).toEqual(["b3"]);
  });

  it("turns a listing into a book: book attributes, ML photos only, nothing invented", async () => {
    const { ml } = await setup(false);
    const draft = ml.itemToBookDraft(mlItem("MLM1", {
      title: "Libro Nacemos Para Siempre Nuevo",
      attributes: [{ id: "AUTHOR", value_name: "Silvia Bleichmar" }, { id: "BOOK_PUBLISHER", value_name: "Paidós" }, { id: "GTIN", value_name: "978-0-306-40615-7" }, { id: "X", name: "Año de publicación", value_name: "2019" }, { id: "LANGUAGE", value_name: "Español" }],
      pictures: [{ secure_url: "https://http2.mlstatic.com/a.jpg" }, { url: "http://http2.mlstatic.com/b.jpg" }, { secure_url: "https://otro.example.com/c.jpg" }],
    }) as never, "  Descripción  ");
    expect(draft).toMatchObject({ mlItemId: "MLM1", mlPrice: 400, title: "Nacemos Para Siempre", author: "Silvia Bleichmar", publisher: "Paidós", isbn: "9780306406157", year: 2019, language: "Español", description: "Descripción", stock: 3, coverImage: "https://http2.mlstatic.com/a.jpg", productImages: ["https://http2.mlstatic.com/b.jpg"] });
    const bare = ml.itemToBookDraft(mlItem("MLM2", { pictures: [] }) as never, "");
    expect(bare).toMatchObject({ author: "", publisher: "", year: 0 });
    expect(bare.coverImage).toBeUndefined();
    expect(bare.weightKg).toBeUndefined();
    expect(ml.needsWordingReview({ title: "Psicología de las masas", description: "" })).toBe(true);
  });

  it("reads the package weight and size the seller set in ML, ignoring values without a unit", async () => {
    const { ml } = await setup(false);
    const draft = ml.itemToBookDraft(mlItem("MLM3", { attributes: [{ id: "SELLER_PACKAGE_WEIGHT", value_name: "450 g" }, { id: "SELLER_PACKAGE_LENGTH", value_name: "23 cm" }, { id: "SELLER_PACKAGE_WIDTH", value_name: "150 mm" }, { id: "SELLER_PACKAGE_HEIGHT", value_name: "3" }] }) as never, "");
    expect(draft).toMatchObject({ weightKg: 0.45, lengthCm: 23, widthCm: 15 });
    expect(draft.heightCm).toBeUndefined();
    expect(ml.itemToBookDraft(mlItem("MLM4", { attributes: [{ id: "SELLER_PACKAGE_WEIGHT", value_name: "0,6 kg" }] }) as never, "").weightKg).toBe(0.6);
  });
});

describe("importing listings as books", () => {
  it("creates books once: replays, ML-only listings and duplicate ISBNs are skipped; slugs stay unique", async () => {
    const { data, ml } = await setup();
    await data.saveBook({ ...baseBook({ slug: "repetido", title: "Repetido", isbn: "9780306406157" }) });
    await data.setMlItemOverride("MLM3", "excluir");
    const drafts = [
      ml.itemToBookDraft(mlItem("MLM1", { title: "Repetido" }) as never, "a"),
      ml.itemToBookDraft(mlItem("MLM2", { attributes: [{ id: "GTIN", value_name: "0306406152" }] }) as never, "b"),
      ml.itemToBookDraft(mlItem("MLM3") as never, "c"),
    ];
    const first = await data.importMlBooks(drafts);
    expect(first.created.map((b) => b.itemId)).toEqual(["MLM1"]);
    expect(first.skipped.map((s) => s.itemId)).toEqual(["MLM2", "MLM3"]);
    const books = await data.getCatalogBooks();
    const imported = books.find((b) => b.mlItemId === "MLM1")!;
    expect(imported).toMatchObject({ slug: "repetido-2", price: 400, mlPrice: 400, stock: 3, available: true, mlSynced: { stock: 3 } });
    const again = await data.importMlBooks(drafts);
    expect(again.created).toHaveLength(0);
    expect((await data.getCatalogBooks()).filter((b) => b.mlItemId === "MLM1")).toHaveLength(1);
  });

  it("applies the price rule on import only when it is on", async () => {
    const { data, ml } = await setup();
    await data.saveMlPricing({ enabled: true, discountPct: 10 });
    await data.importMlBooks([ml.itemToBookDraft(mlItem("MLM7", { price: 500 }) as never, "")]);
    expect((await data.getCatalogBooks())[0]).toMatchObject({ price: 450, mlPrice: 500 });
    await expect(data.saveMlPricing({ enabled: true, discountPct: 70 })).rejects.toThrow(/entre 0 y 50/);
  });

  it("refreshes ML prices; the rule reprices only books that follow it; editing the price by hand makes it manual", async () => {
    const { data } = await setup();
    const a = await data.saveBook({ ...baseBook({ slug: "a", price: 300 }), mlItemId: "MLM1" });
    const b = await data.saveBook({ ...baseBook({ slug: "b", price: 300 }), mlItemId: "MLM2" });
    const c = await data.saveBook({ ...baseBook({ slug: "c", price: 300 }), mlItemId: "MLM3" });
    expect(await data.refreshMlPrices([{ itemId: "MLM1", price: 400 }, { itemId: "MLM2", price: 400 }, { itemId: "MLM3", price: 400 }])).toEqual({ seen: 3, repriced: 0 }); // regla apagada
    await data.saveMlPricing({ enabled: true, discountPct: 10 });
    await data.setBookMlOptions(b.id, { discountPct: 20 });
    await data.saveBook({ ...baseBook({ slug: "c", price: 333 }), id: c.id }); // precio editado a mano
    expect(await data.refreshMlPrices([{ itemId: "MLM1", price: 400 }, { itemId: "MLM2", price: 400 }, { itemId: "MLM3", price: 400 }])).toEqual({ seen: 3, repriced: 2 });
    const byId = new Map((await data.getCatalogBooks()).map((book) => [book.id, book]));
    expect(byId.get(a.id)).toMatchObject({ price: 360, mlPrice: 400 });
    expect(byId.get(b.id)).toMatchObject({ price: 320, mlDiscountPct: 20 });
    expect(byId.get(c.id)).toMatchObject({ price: 333, mlDiscountPct: null, mlItemId: "MLM3" });
  });
});

describe("books that do not sync with Mercado Libre", () => {
  it("an ML sale of a not-synced book is recorded without touching the store stock", async () => {
    const { data, ml } = await setup();
    const book = await data.saveBook({ ...baseBook({ stock: 4 }), mlItemId: "MLM1" });
    await data.setBookMlOptions(book.id, { noSync: true });
    await ml.recordMlOrder({ id: 1, status: "paid", date_created: "2026-12-01T10:00:00Z", total_amount: 200, seller: { id: 42 }, order_items: [{ item: { id: "MLM1", title: "x" }, quantity: 2, unit_price: 100 }] }, 42);
    const after = (await data.getCatalogBooks())[0];
    expect(after.stock).toBe(4);
    const order = (await data.getAdminSnapshot()).orders.find((o) => o.id === "ML-1")!;
    expect(order.note).toBeUndefined();
  });
});

describe("catalog API", () => {
  const post = (handler: (request: Request) => Promise<Response>, body: unknown) => handler(new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body) }));

  it("requires an admin session", async () => {
    await setup();
    session.ok = false;
    for (const path of ["catalog", "settings", "test", "link"]) {
      const route = await import(`@/app/api/admin/mercadolibre/${path}/route`);
      expect((await post(route.POST, {})).status).toBe(401);
    }
    expect((await post((await import("@/app/api/admin/books/bulk-delete/route")).POST, {})).status).toBe(401);
  });

  it("imports in batches with descriptions, skips used and foreign listings, and reports what needs review", async () => {
    const { data } = await setup();
    serveCatalog([
      mlItem("MLM11111", { attributes: [{ id: "AUTHOR", value_name: "Freud" }, { id: "BOOK_PUBLISHER", value_name: "Amorrortu" }, { id: "PUBLICATION_YEAR", value_name: "1921" }], title: "Psicología de las masas" }),
      mlItem("MLM22222", { condition: "used" }),
      mlItem("MLM33333", { seller_id: 99 }),
    ], { MLM11111: "Texto de la contratapa." });
    const catalog = await import("@/app/api/admin/mercadolibre/catalog/route");
    const response = await post(catalog.POST, { action: "import", itemIds: ["MLM11111", "mlm22222", "MLM33333", "MLM44444", "no-es-id"] });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.created.map((b: { itemId: string }) => b.itemId)).toEqual(["MLM11111"]);
    expect(body.skipped.map((s: { itemId: string }) => s.itemId).sort()).toEqual(["MLM22222", "MLM33333", "MLM44444"]);
    expect(body.review).toEqual([{ itemId: "MLM11111", title: "Psicología de las masas" }]);
    expect(body.incomplete).toEqual([]);
    expect((await data.getCatalogBooks())[0]).toMatchObject({ title: "Psicología de las masas", author: "Freud", year: 1921, description: "Texto de la contratapa." });
    expect((await post(catalog.POST, { action: "import", itemIds: Array.from({ length: 41 }, (_, i) => `MLM${10000 + i}`) })).status).toBe(400);
  });

  it("saves the price rule and per-book options with validation", async () => {
    const { data } = await setup();
    const book = await data.saveBook({ ...baseBook(), mlItemId: "MLM1" });
    const settings = await import("@/app/api/admin/mercadolibre/settings/route");
    expect((await post(settings.POST, { pricing: { enabled: true, discountPct: 60 } })).status).toBe(400);
    expect(await (await post(settings.POST, { pricing: { enabled: true, discountPct: 12.5 } })).json()).toMatchObject({ pricing: { enabled: true, discountPct: 12.5 } });
    expect(await (await post(settings.POST, { bookId: book.id, discountPct: null, noSync: true })).json()).toMatchObject({ book: { noSync: true, priceRule: null } });
    expect(await (await post(settings.POST, { bookId: book.id, discountPct: "general" })).json()).toMatchObject({ book: { noSync: true } });
    expect((await data.getCatalogBooks())[0].mlDiscountPct).toBeUndefined();
  });

  it("tests the connection and counts active and paused listings", async () => {
    await setup();
    routes["/users/me"] = () => ({ json: { id: 42, nickname: "TIENDA" } });
    serveCatalog([mlItem("MLM1", { status: "paused" }), mlItem("MLM2", { status: "paused" })]);
    routes["/users/42/items/search"] = (_c, url) => ({ json: { results: [], paging: { total: url.searchParams.get("status") === "paused" ? 2 : 0 } } });
    const test = await import("@/app/api/admin/mercadolibre/test/route");
    expect(await (await test.POST()).json()).toMatchObject({ ok: true, nickname: "TIENDA", active: 0, paused: 2 });
  });

  it("bulk-deletes test products only after typing BORRAR, and keeps books that have orders", async () => {
    const { data } = await setup();
    const keep = await data.saveBook({ ...baseBook({ slug: "con-pedido" }), mlItemId: "MLM1" });
    const gone = await data.saveBook({ ...baseBook({ slug: "prueba" }) });
    const { recordMlOrder } = await import("@/lib/mercadolibre");
    await recordMlOrder({ id: 5, status: "paid", date_created: "2026-12-01T10:00:00Z", total_amount: 100, seller: { id: 42 }, order_items: [{ item: { id: "MLM1", title: "x" }, quantity: 1, unit_price: 100 }] }, 42);
    const bulk = await import("@/app/api/admin/books/bulk-delete/route");
    expect((await post(bulk.POST, { ids: [gone.id] })).status).toBe(400);
    const body = await (await post(bulk.POST, { ids: [gone.id, keep.id], confirm: "BORRAR" })).json();
    expect(body.deleted).toEqual([gone.id]);
    expect(body.kept.map((k: { id: string }) => k.id)).toEqual([keep.id]);
    expect((await data.getCatalogBooks()).map((b) => b.id)).toEqual([keep.id]);
  });
});
