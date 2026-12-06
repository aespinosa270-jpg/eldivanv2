import { beforeEach, describe, expect, it, vi } from "vitest";

vi.setConfig({ testTimeout: 30000 });
import { createFakeNeon } from "./fake-neon";

const address = { name: "Ana", phone: "5512345678", street: "C 1", neighborhood: "Centro", city: "CDMX", state: "CDMX", postalCode: "06000" };
type Call = { url: string; method: string; body?: Record<string, unknown> };
let calls: Call[] = [];
let quotation: Record<string, unknown> = {};
let shipmentCreate: () => { status: number; json: unknown } = () => ({ status: 202, json: { data: { id: "shp_1", attributes: { workflow_status: "pending" } } } });
let shipmentDetail: Record<string, unknown> = {};
const okRates = { id: "q1", is_completed: true, rates: [{ id: "r_cheap", success: true, status: "price_found_internal", total: "120.50", provider_display_name: "Estafeta", provider_service_name: "Terrestre", days: 3 }, { id: "r_fast", success: true, status: "price_found_external", total: "250", provider_display_name: "DHL", provider_service_name: "Express", days: 1 }] };

function mockFetch() {
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url); const method = init?.method || "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : undefined; calls.push({ url: u, method, body });
    if (u.endsWith("/oauth/token")) return new Response(JSON.stringify({ access_token: "tok", expires_in: 7200 }), { status: 200 });
    if (u.endsWith("/quotations") && method === "POST") return new Response(JSON.stringify(quotation), { status: 201 });
    if (/\/quotations\/[^/]+$/.test(u)) return new Response(JSON.stringify(quotation), { status: 200 });
    if (u.endsWith("/shipments") && method === "POST") { const out = shipmentCreate(); return new Response(JSON.stringify(out.json), { status: out.status }); }
    if (/\/shipments\/[^/]+$/.test(u)) return new Response(JSON.stringify(shipmentDetail), { status: 200 });
    if (u.includes("api.resend.com")) return new Response("{}", { status: 200 });
    return new Response("not mocked", { status: 599 });
  }));
}
async function setup(options: { free?: { freeEnabled: boolean; freeThreshold: number } } = {}) {
  vi.resetModules(); calls = [];
  quotation = okRates;
  shipmentCreate = () => ({ status: 202, json: { data: { id: "shp_1", attributes: { workflow_status: "pending" } } } });
  shipmentDetail = { data: { id: "shp_1", attributes: { workflow_status: "success", master_tracking_number: "EST123", tracking_url_provider: "https://estafeta.test/EST123" } }, included: [{ type: "package", attributes: { label_url: "https://sky.test/label.pdf", tracking_number: "EST123", status: "created" } }] };
  const fake = createFakeNeon();
  vi.doMock("@neondatabase/serverless", () => ({ neon: fake.neon }));
  vi.doMock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: (fn: () => unknown) => { void fn(); } }));
  process.env.DATABASE_URL = "postgres://fake"; delete process.env.VERCEL; delete process.env.FACTURAPI_KEY; delete process.env.SKYDROPX_AUTO_LABEL;
  Object.assign(process.env, { SKYDROPX_CLIENT_ID: "id", SKYDROPX_CLIENT_SECRET: "secret", SHIPPING_ORIGIN_ZIP: "06700", SHIPPING_ORIGIN_STREET: "Origen 1", RESEND_API_KEY: "re_x", EMAIL_FROM: "El Diván <p@d.mx>", ADMIN_NOTIFY_EMAIL: "tienda@gmail.test" });
  mockFetch();
  const data = await import("@/lib/admin-data");
  if (options.free) await data.saveSiteSettings({ ...(await data.getSiteSettings()), shipping: options.free });
  const book = await data.saveBook({ slug: "l", title: "L", author: "A", publisher: "P", description: "d", price: 300, year: 2026, stock: 9, available: true, isNew: false, lifeStages: [], clinicalTopics: [], theoreticalOrientations: [], weightKg: 0.8, lengthCm: 24, widthCm: 17, heightCm: 4 });
  const order = (quantity = 1, couponCode?: string) => data.createCheckoutOrder({ name: "Ana", email: "ana@example.com", shipTo: address, shipping: { cost: 120.5, provider: "Estafeta", service: "Terrestre" }, items: [{ bookId: book.id, quantity }], couponCode });
  return { data, fake, book, order };
}
const resendSubjects = () => calls.filter((c) => c.url.includes("resend")).map((c) => String(c.body?.subject));

describe("parcels and quotes", () => {
  beforeEach(() => { vi.restoreAllMocks(); for (const k of ["error", "warn", "info"] as const) vi.spyOn(console, k).mockImplementation(() => {}); });

  it("uses each book's real weight and size, and estimates the rest", async () => {
    await setup();
    const { estimateParcel } = await import("@/lib/shipping");
    expect(estimateParcel([{ quantity: 2, weightKg: 0.8, lengthCm: 24, widthCm: 17, heightCm: 4 }])).toEqual({ length: 30, width: 22, height: 10, weight: 1.75 });
    expect(estimateParcel([{ quantity: 1, lengthCm: 31 }, { quantity: 3 }])).toEqual({ length: 35, width: 22, height: 14, weight: 2.15 });
  });
  it("quotes with the catalog's sizes (the browser only sends ids) and sorts by price", async () => {
    const { book } = await setup();
    const { POST } = await import("@/app/api/shipping/quote/route");
    const response = await POST(new Request("https://t.test/api/shipping/quote", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "1.1.1.1" }, body: JSON.stringify({ postalCode: "44100", state: "Jalisco", city: "Guadalajara", items: [{ bookId: book.id, quantity: 2 }] }) }));
    expect((await response.json()).rates.map((r: { rateId: string }) => r.rateId)).toEqual(["r_cheap", "r_fast"]);
    const sent = calls.find((c) => c.url.endsWith("/quotations") && c.method === "POST")!.body as { quotation: { parcels: unknown[] } };
    expect(sent.quotation.parcels[0]).toEqual({ length: 30, width: 22, height: 10, weight: 1.75 });
  });
  it("tells the customer when no carrier covers the postal code, instead of charging a flat rate", async () => {
    const { book } = await setup();
    quotation = { id: "q2", is_completed: true, rates: [{ id: "x", success: false, status: "no_coverage" }, { id: "y", success: false, status: "not_applicable" }] };
    const { POST } = await import("@/app/api/shipping/quote/route");
    const response = await POST(new Request("https://t.test/api/shipping/quote", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "1.1.1.2" }, body: JSON.stringify({ postalCode: "99999", state: "X", city: "Y", items: [{ bookId: book.id, quantity: 1 }] }) }));
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ noCoverage: true, error: expect.stringMatching(/cobertura/) });
  });
});

describe("free shipping from a threshold", () => {
  beforeEach(() => { vi.restoreAllMocks(); for (const k of ["error", "warn", "info"] as const) vi.spyOn(console, k).mockImplementation(() => {}); });

  it("is on by default from $500, and the owner can turn it off", async () => {
    const { order, data } = await setup();
    expect((await order(1)).shippingCost).toBe(120.5); // $300 < $500
    expect((await order(2)).shippingCost).toBe(0);     // $600 ≥ $500
    await data.saveSiteSettings({ ...(await data.getSiteSettings()), shipping: { freeEnabled: false, freeThreshold: 500 } });
    expect((await order(2)).shippingCost).toBe(120.5);
  });
  it("charges $0 shipping at or above the threshold, counted after coupon discounts", async () => {
    const { order, data } = await setup({ free: { freeEnabled: true, freeThreshold: 500 } });
    const below = await order(1);                       // $300 < $500
    expect(below).toMatchObject({ shippingCost: 120.5, total: 420.5 });
    const above = await order(2);                       // $600 ≥ $500
    expect(above).toMatchObject({ shippingCost: 0, total: 600, shippingService: { free: true } });
    await data.createPromotionCoupon({ code: "MITAD", percent: 20, startsAt: "2000-01-01", expiresAt: "2999-01-01", usageLimit: 10, active: true });
    const withCoupon = await order(2, "MITAD");         // $600 − 20 % = $480 < $500
    expect(withCoupon.shippingCost).toBe(120.5);
  });
  it("shares the same rule with the progress bar", async () => {
    const { freeShippingStatus } = await import("@/lib/free-shipping");
    expect(freeShippingStatus({ freeEnabled: true, freeThreshold: 500 }, 350)).toMatchObject({ applies: false, remaining: 150, progress: 0.7 });
    expect(freeShippingStatus({ freeEnabled: true, freeThreshold: 500 }, 500)).toMatchObject({ applies: true, remaining: 0 });
    expect(freeShippingStatus({ freeEnabled: false, freeThreshold: 500 }, 900).enabled).toBe(false);
  });
});

describe("labels and tracking", () => {
  beforeEach(() => { vi.restoreAllMocks(); for (const k of ["error", "warn", "info"] as const) vi.spyOn(console, k).mockImplementation(() => {}); });

  it("buys the label once (even with concurrent triggers), on the carrier the customer chose, and stores it", async () => {
    const { data, order } = await setup();
    const created = await order(1); await data.markOrderPaid(created.id, { paymentId: "P1" });
    const { shipOrder } = await import("@/lib/shipment-flow");
    const results = await Promise.all([shipOrder(created.id), shipOrder(created.id)]);
    expect(results.filter((r) => r.status === "generada")).toHaveLength(1);
    const posts = calls.filter((c) => c.url.endsWith("/shipments") && c.method === "POST");
    expect(posts).toHaveLength(1);
    expect(posts[0].body).toMatchObject({ shipment: { rate_id: "r_cheap", consignment_note: expect.any(String), package_type: expect.any(String) } });
    expect(await data.getOrderById(created.id)).toMatchObject({ tracking: "EST123", shipment: { shipmentId: "shp_1", labelUrl: "https://sky.test/label.pdf", trackingStatus: "creada" } });
    expect(resendSubjects()).toContain(`Guía lista · ${created.id}`);
  });
  it("retries a temporary failure later; data Skydropx rejects stops and alerts the shop", async () => {
    const { data, order } = await setup();
    const a = await order(1); await data.markOrderPaid(a.id, { paymentId: "P1" });
    shipmentCreate = () => ({ status: 503, json: { message: "down" } });
    const { shipOrder, retryPendingShipments } = await import("@/lib/shipment-flow");
    expect((await shipOrder(a.id)).status).toBe("error");
    expect((await data.getOrderById(a.id))?.shipmentJob).toMatchObject({ status: "error", attempts: 1 });
    expect((await retryPendingShipments()).attempted).toBe(0); // not due yet
    const b = await order(1); await data.markOrderPaid(b.id, { paymentId: "P2" });
    shipmentCreate = () => ({ status: 422, json: { errors: { address_to: ["street1 invalid"] } } });
    expect((await shipOrder(b.id)).status).toBe("requiere_atencion");
    expect(resendSubjects()).toContain(`Guía pendiente del pedido ${b.id}`);
    shipmentCreate = () => ({ status: 202, json: { data: { id: "shp_1" } } });
    expect((await shipOrder(b.id, { force: true })).status).toBe("generada"); // admin "Reintentar"
  });
  it("tracking moves the order to «Enviado» (customer email) and then «Entregado» (loyalty counts)", async () => {
    const { data, order } = await setup();
    const created = await order(5); await data.markOrderPaid(created.id, { paymentId: "P1" });
    const flow = await import("@/lib/shipment-flow");
    await flow.shipOrder(created.id);
    shipmentDetail = { data: { attributes: { workflow_status: "success" } }, included: [{ attributes: { status: "in_transit", tracking_number: "EST123" } }] };
    expect((await flow.refreshTracking(created.id))?.status).toBe("Enviado");
    expect(resendSubjects()).toContain(`Tu pedido ${created.id} va en camino`);
    shipmentDetail = { included: [{ attributes: { status: "delivered" } }] };
    expect((await flow.refreshTracking(created.id))?.status).toBe("Entregado");
    expect((await data.getCustomerAccount("ana@example.com"))).toBeNull(); // no account in this test…
    const snapshot = await data.getAdminSnapshot();
    expect(snapshot.coupons.filter((c) => c.email === "ana@example.com")).toHaveLength(1); // …but 5 delivered books unlock the 10 % coupon
  });
  it("maps carrier statuses to the four states the shop shows", async () => {
    const { interpretTracking } = await import("@/lib/shipping");
    expect(interpretTracking({ included: [{ attributes: { status: "picked_up" } }] }).status).toBe("en_camino");
    expect(interpretTracking({ included: [{ attributes: { status: "out_for_delivery" } }] }).status).toBe("en_camino");
    expect(interpretTracking({ events: [{ status: "in_transit" }, { status: "delivered" }] }).status).toBe("entregado");
    expect(interpretTracking({ included: [{ attributes: { status: "exception" } }] }).status).toBe("incidencia");
    expect(interpretTracking({ data: { attributes: { workflow_status: "pending" } } }).status).toBe("creada");
  });
  it("a paid order gets its label automatically (unless SKYDROPX_AUTO_LABEL=off)", async () => {
    const { data, order } = await setup();
    const created = await order(1);
    vi.doMock("@/lib/mercadopago", async (original) => ({ ...(await original<typeof import("@/lib/mercadopago")>()), getMpOrder: async () => ({ id: "ORD1", status: "processed", status_detail: "accredited", external_reference: created.id, total_amount: String(created.total), transactions: { payments: [{ id: "P1", status: "processed", paid_amount: String(created.total), payment_method: { id: "visa", type: "credit_card" } }] } }) }));
    const { settleMercadoPagoOrder } = await import("@/lib/order-flow");
    await settleMercadoPagoOrder("ORD1");
    await vi.waitFor(async () => expect((await data.getOrderById(created.id))?.shipment?.shipmentId).toBe("shp_1"), { timeout: 8000 });
  });
});
