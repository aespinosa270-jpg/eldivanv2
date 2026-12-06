import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeNeon } from "./fake-neon";

vi.setConfig({ testTimeout: 30000 });

const session = { ok: true };
const scheduleMlSync = vi.fn();
const notifyRestocks = vi.fn(async () => undefined);
vi.mock("@/lib/admin-auth", () => ({ hasAdminSession: async () => session.ok }));
vi.mock("@/lib/mercadolibre", () => ({ scheduleMlSync: () => scheduleMlSync() }));
vi.mock("@/lib/order-flow", () => ({ notifyRestocks: () => notifyRestocks() }));
vi.mock("@/lib/events", () => ({ logEvent: vi.fn(async () => undefined) }));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), after: (task: () => unknown) => { void task(); } }));

const book = { id: "b1", slug: "libro-1", title: "Libro 1", author: "A", publisher: "P", description: "d".repeat(400), price: 250, year: 2026, stock: 2, available: true, isNew: false, isbn: "9789505181230", lifeStages: [], clinicalTopics: [], theoreticalOrientations: [] };

async function setup() {
  vi.resetModules();
  const fake = createFakeNeon();
  vi.doMock("@neondatabase/serverless", () => ({ neon: fake.neon }));
  process.env.DATABASE_URL = "postgres://fake"; delete process.env.VERCEL;
  const data = await import("@/lib/admin-data");
  await data.saveBook(book);
  const batch = await import("@/app/api/admin/inventory/batch/route");
  const lookup = await import("@/app/api/admin/inventory/lookup/route");
  const congresses = await import("@/app/api/admin/inventory/congresses/route");
  const moves = await import("@/app/api/admin/inventory/moves/route");
  const post = (handler: (request: Request) => Promise<Response>, body: unknown) => handler(new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body) }));
  return { data, batch, lookup, congresses, moves, post };
}

describe("inventory API", () => {
  beforeEach(() => { session.ok = true; scheduleMlSync.mockClear(); notifyRestocks.mockClear(); vi.spyOn(console, "info").mockImplementation(() => {}); });

  it("requires an admin session on every route", async () => {
    const { batch, lookup, congresses, moves, post } = await setup();
    session.ok = false;
    expect((await post(batch.POST, {})).status).toBe(401);
    expect((await lookup.GET(new Request("http://localhost/api?code=9789505181230"))).status).toBe(401);
    expect((await congresses.GET(new Request("http://localhost/api"))).status).toBe(401);
    expect((await moves.GET(new Request("http://localhost/api?format=csv"))).status).toBe(401);
  });

  it("looks a book up by barcode", async () => {
    const { lookup } = await setup();
    const response = await lookup.GET(new Request("http://localhost/api?code=950518123X"));
    expect((await response.json()).books.map((b: { id: string }) => b.id)).toEqual(["b1"]);
    expect((await lookup.GET(new Request("http://localhost/api?q=a"))).status).toBe(400);
  });

  it("validates batches, applies them once and syncs Mercado Libre", async () => {
    const { batch, post, data } = await setup();
    expect((await post(batch.POST, { key: "short", kind: "entrada", lines: [{ bookId: "b1", quantity: 1 }] })).status).toBe(400);
    expect((await post(batch.POST, { key: "lote-000001", kind: "robo", lines: [{ bookId: "b1", quantity: 1 }] })).status).toBe(400);
    expect((await post(batch.POST, { key: "lote-000001", kind: "entrada", lines: [{ bookId: "b1", quantity: -2 }] })).status).toBe(400);

    const first = await post(batch.POST, { key: "lote-000001", kind: "entrada", actor: "  Teléfono  ", lines: [{ bookId: "b1", quantity: 3 }] });
    expect(first.status).toBe(200);
    expect(scheduleMlSync).toHaveBeenCalledTimes(1);
    expect(notifyRestocks).toHaveBeenCalledTimes(1);
    const again = await post(batch.POST, { key: "lote-000001", kind: "entrada", lines: [{ bookId: "b1", quantity: 3 }] });
    expect((await again.json()).result.replayed).toBe(true);
    expect(scheduleMlSync).toHaveBeenCalledTimes(1); // a replay changes nothing and syncs nothing
    expect((await data.getBooksByIds(["b1"]))[0].stock).toBe(5);
  });

  it("congress flow over HTTP, with line errors as 409 and a CSV export", async () => {
    const { batch, congresses, moves, post } = await setup();
    expect((await post(congresses.POST, { action: "create", name: "X" })).status).toBe(400);
    expect((await post(congresses.POST, { action: "create", name: "Jornadas", startsOn: "2026-12-10", endsOn: "2026-12-01" })).status).toBe(400);
    const created = await (await post(congresses.POST, { action: "create", name: "Jornadas de invierno", startsOn: "2026-12-10" })).json();
    const id = created.congress.id as string;

    const tooMany = await post(batch.POST, { key: "lote-000002", kind: "salida_congreso", congressId: id, lines: [{ bookId: "b1", quantity: 9 }] });
    expect(tooMany.status).toBe(409);
    expect((await tooMany.json()).lineErrors[0]).toMatchObject({ bookId: "b1", message: "Solo hay 2 en el inventario principal." });
    expect((await post(batch.POST, { key: "lote-000003", kind: "salida_congreso", lines: [{ bookId: "b1", quantity: 1 }] })).status).toBe(409); // no congress chosen

    expect((await post(batch.POST, { key: "lote-000004", kind: "salida_congreso", congressId: id, lines: [{ bookId: "b1", quantity: 2 }] })).status).toBe(200);
    expect(notifyRestocks).not.toHaveBeenCalled(); // taking books out never triggers "back in stock" emails
    const detail = await (await congresses.GET(new Request(`http://localhost/api?id=${id}`))).json();
    expect(detail.congress).toMatchObject({ taken: 2, outstanding: 2, outstandingValue: 500 });
    expect((await post(congresses.POST, { action: "close", id })).status).toBe(200);
    expect((await post(batch.POST, { key: "lote-000005", kind: "regreso_congreso", congressId: id, lines: [{ bookId: "b1", quantity: 1 }] })).status).toBe(409);

    const csv = await moves.GET(new Request(`http://localhost/api?format=csv&congressId=${id}`));
    expect(csv.headers.get("content-type")).toMatch(/text\/csv/);
    expect(csv.headers.get("content-disposition")).toMatch(/attachment; filename="movimientos-inventario-/);
    const text = await csv.text();
    expect(text).toContain("Salida a congreso,Libro 1,b1,-2,0,250,Jornadas de invierno");
  });
});

describe("admin login return path", () => {
  it("returns to the inventory app but never to another site", async () => {
    vi.resetModules();
    vi.doMock("@/lib/security", () => ({ isRateLimited: async () => false }));
    vi.doMock("@/lib/admin-auth", () => ({ verifyAdminCredentials: () => true, createAdminSession: () => "t", adminCookieName: "c", adminSessionMaxAge: 1 }));
    const { POST } = await import("@/app/api/admin/login/route");
    const login = (next: string) => { const form = new FormData(); form.set("username", "u"); form.set("password", "p"); form.set("next", next); return POST(new Request("http://localhost/api/admin/login", { method: "POST", body: form })); };
    expect((await login("/administracion/inventario")).headers.get("location")).toBe("http://localhost/administracion/inventario");
    expect((await login("https://evil.example/administracion")).headers.get("location")).toBe("http://localhost/administracion");
    expect((await login("//evil.example")).headers.get("location")).toBe("http://localhost/administracion");
  });
});
