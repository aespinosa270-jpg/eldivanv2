import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeNeon } from "./fake-neon";
import type { AdminOrder } from "@/lib/admin-data";

const address = { name: "Ana", phone: "5512345678", street: "C 1", neighborhood: "Centro", city: "CDMX", state: "CDMX", postalCode: "06000" };
const fiscal = { rfc: "LOPA800101AB1", legalName: "ANA LOPEZ", taxSystem: "612", postalCode: "03100", cfdiUse: "G03" };

type Call = { url: string; method: string; body?: Record<string, unknown> };
let calls: Call[] = [];
let invoiceResponder: (body: Record<string, unknown>) => { status: number; json: unknown } = () => ({ status: 200, json: { id: "inv_1", uuid: "UUID-1", status: "valid", total: 0 } });
const org = { legal: { legal_name: "LIBRERIA EL DIVAN", tax_id: "DIV010101AAA", tax_system: "612", address: { zip: "06700" } }, certificate: { has_certificate: true, expires_at: "2029-10-29T00:00:00Z" }, is_production_ready: true, pending_steps: [] };

function mockFetch() {
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url); const method = init?.method || "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ url: u, method, body });
    if (u.includes("facturapi.io")) {
      if (u.endsWith("/organizations/me")) return new Response(JSON.stringify(org), { status: 200 });
      if (u.endsWith("/invoices") && method === "POST") { const out = invoiceResponder(body); return new Response(JSON.stringify(out.json), { status: out.status }); }
      if (u.includes("/invoices?")) return new Response(JSON.stringify({ data: [{ id: "inv_prev", uuid: "UUID-PREV", status: "valid" }] }), { status: 200 });
      if (u.endsWith("/email")) return new Response("{}", { status: 200 });
    }
    if (u.includes("api.resend.com")) return new Response("{}", { status: 200 });
    return new Response("not mocked", { status: 599 });
  }));
}
async function setup(withFiscal = true) {
  vi.resetModules(); calls = [];
  invoiceResponder = () => ({ status: 200, json: { id: "inv_1", uuid: "UUID-1", status: "valid", total: 0 } });
  const fake = createFakeNeon();
  vi.doMock("@neondatabase/serverless", () => ({ neon: fake.neon }));
  vi.doMock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: (fn: () => unknown) => { void fn(); } }));
  process.env.DATABASE_URL = "postgres://fake"; delete process.env.VERCEL; delete process.env.FACTURAPI_EXPEDITION_ZIP; delete process.env.FACTURAPI_BOOK_IVA;
  process.env.FACTURAPI_KEY = "sk_test_x"; process.env.RESEND_API_KEY = "re_x"; process.env.EMAIL_FROM = "El Diván <p@d.mx>"; process.env.ADMIN_NOTIFY_EMAIL = "tienda@gmail.test";
  mockFetch();
  const data = await import("@/lib/admin-data");
  const flow = await import("@/lib/invoice-flow");
  const book = await data.saveBook({ slug: "l", title: "Más allá del principio del placer", author: "A", publisher: "P", description: "d", price: 300, year: 2026, stock: 5, available: true, isNew: false, lifeStages: [], clinicalTopics: [], theoreticalOrientations: [] });
  const order = await data.createCheckoutOrder({ name: "Ana", email: "ana@example.com", shipTo: address, shipping: { cost: 99, provider: "DHL", service: "X" }, items: [{ bookId: book.id, quantity: 1 }], ...(withFiscal ? { fiscal } : {}) });
  await data.markOrderPaid(order.id, { paymentId: "PAY1", form: "04" });
  return { data, flow, fake, order: (await data.getOrderById(order.id))! };
}
const invoicePosts = () => calls.filter((c) => c.url.endsWith("/invoices") && c.method === "POST");
const resendSubjects = () => calls.filter((c) => c.url.includes("resend")).map((c) => String(c.body?.subject));

describe("CFDI payload", () => {
  beforeEach(() => { vi.restoreAllMocks(); for (const k of ["error", "warn", "info"] as const) vi.spyOn(console, k).mockImplementation(() => {}); });

  it("invoices the customer's RFC with their regime and use, exempt books and 16% shipping", async () => {
    const { order } = await setup();
    const { buildInvoicePayload } = await import("@/lib/invoicing");
    const payload = buildInvoicePayload(order, "");
    expect(payload).toMatchObject({ customer: { tax_id: "LOPA800101AB1", tax_system: "612", legal_name: "ANA LOPEZ", address: { zip: "03100" } }, use: "G03", payment_form: "04", payment_method: "PUE", external_id: order.id, idempotency_key: `cfdi-${order.id}` });
    expect(payload.items[0].product).toMatchObject({ product_key: "60102300", taxes: [{ type: "IVA", factor: "Exento" }] });
    expect(payload.items[1].product).toMatchObject({ product_key: "78102200", taxes: [{ type: "IVA", rate: 0.16 }] });
    expect("global" in payload).toBe(false);
  });
  it("invoices PUBLICO EN GENERAL with the daily global node in Mexico City's month", async () => {
    const { order } = await setup(false);
    const { buildInvoicePayload } = await import("@/lib/invoicing");
    // Paid on Jan 1st 01:00 UTC = Dec 31st in Mexico City → the global period is December of the previous year.
    const payload = buildInvoicePayload({ ...order, payment: { ...order.payment!, paidAt: "2027-01-01T01:00:00Z" } }, "06700");
    expect(payload).toMatchObject({ customer: { legal_name: "PUBLICO EN GENERAL", tax_id: "XAXX010101000", tax_system: "616", address: { zip: "06700" } }, use: "S01", global: { periodicity: "day", months: "12", year: 2026 } });
    expect(() => buildInvoicePayload(order, "")).toThrow(/código postal/);
  });
  it("can switch books to 0% rate if the accountant says so", async () => {
    const { order } = await setup();
    process.env.FACTURAPI_BOOK_IVA = "tasa0";
    const { buildInvoiceItems } = await import("@/lib/invoicing");
    expect(buildInvoiceItems(order)[0].product.taxes).toEqual([{ type: "IVA", rate: 0, factor: "Tasa" }]);
    delete process.env.FACTURAPI_BOOK_IVA;
  });
});

describe("automatic invoicing", () => {
  beforeEach(() => { vi.restoreAllMocks(); for (const k of ["error", "warn", "info"] as const) vi.spyOn(console, k).mockImplementation(() => {}); });

  it("issues once, stores it in the order and emails PDF/XML through Facturapi — even with concurrent triggers", async () => {
    const { flow, data, order } = await setup();
    const results = await Promise.all([flow.invoiceOrder(order.id), flow.invoiceOrder(order.id), flow.invoiceOrder(order.id)]);
    expect(results.filter((r) => r.status === "emitida")).toHaveLength(1);
    expect(invoicePosts()).toHaveLength(1);
    expect(calls.filter((c) => c.url.endsWith("/invoices/inv_1/email"))[0].body).toEqual({ email: "ana@example.com" });
    expect((await data.getOrderById(order.id))?.invoice).toMatchObject({ invoiceId: "inv_1", uuid: "UUID-1", kind: "cliente", emailedAt: expect.any(String) });
    expect((await flow.invoiceOrder(order.id)).status).toBe("omitida"); // already invoiced
  });
  it("public invoices take the issuer zip from the Facturapi organization", async () => {
    const { flow, data, order } = await setup(false);
    expect((await flow.invoiceOrder(order.id)).status).toBe("emitida");
    expect(invoicePosts()[0].body).toMatchObject({ customer: { tax_id: "XAXX010101000", address: { zip: "06700" } } });
    expect((await data.getOrderById(order.id))?.invoice?.kind).toBe("publico");
  });
  it("a temporary Facturapi failure is retried later with backoff, not immediately", async () => {
    const { flow, data, order } = await setup();
    invoiceResponder = () => ({ status: 503, json: { message: "Servicio no disponible" } });
    expect((await flow.invoiceOrder(order.id)).status).toBe("error");
    const job = (await data.getOrderById(order.id))?.invoiceJob;
    expect(job).toMatchObject({ status: "error", attempts: 1, lastError: expect.stringContaining("503") });
    expect(Date.parse(job!.nextAttemptAt!)).toBeGreaterThan(Date.now() + 4 * 60_000);
    expect(await flow.retryPendingInvoices()).toEqual({ attempted: 0, issued: 0 }); // not due yet
    invoiceResponder = () => ({ status: 200, json: { id: "inv_2", uuid: "UUID-2", status: "valid" } });
    expect((await flow.invoiceOrder(order.id, { force: true })).status).toBe("emitida"); // admin "Reintentar"
    expect((await data.getOrderById(order.id))?.invoiceJob).toBeUndefined();
  });
  it("data the SAT rejects stops retrying and alerts the shop by email", async () => {
    const { flow, data, order } = await setup();
    invoiceResponder = () => ({ status: 400, json: { message: "El RFC del receptor no está en la lista de RFC inscritos no cancelados del SAT" } });
    expect((await flow.invoiceOrder(order.id)).status).toBe("requiere_atencion");
    expect((await data.getOrderById(order.id))?.invoiceJob?.status).toBe("requiere_atencion");
    expect(resendSubjects()).toContain(`Factura pendiente del pedido ${order.id}`);
    expect((await flow.invoiceOrder(order.id)).status).toBe("omitida"); // no automatic retries
  });
  it("recovers an invoice already stamped when the idempotency key is in use (no duplicate CFDI)", async () => {
    const { flow, data, order } = await setup();
    invoiceResponder = () => ({ status: 409, json: { code: "idempotency_key_in_use", message: "in use" } });
    expect((await flow.invoiceOrder(order.id)).status).toBe("emitida");
    expect((await data.getOrderById(order.id))?.invoice).toMatchObject({ invoiceId: "inv_prev", uuid: "UUID-PREV" });
    expect(calls.some((c) => c.url.includes(`external_id=${encodeURIComponent(order.id)}`))).toBe(true);
  });
  it("a Mercado Pago approval triggers the invoice automatically", async () => {
    vi.resetModules(); calls = [];
    invoiceResponder = () => ({ status: 200, json: { id: "inv_1", uuid: "UUID-1", status: "valid" } });
    const fake = createFakeNeon();
    vi.doMock("@neondatabase/serverless", () => ({ neon: fake.neon }));
    vi.doMock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: (fn: () => unknown) => { void fn(); } }));
    mockFetch();
    const data = await import("@/lib/admin-data");
    const book = await data.saveBook({ slug: "x", title: "X", author: "A", publisher: "P", description: "d", price: 100, year: 2026, stock: 5, available: true, isNew: false, lifeStages: [], clinicalTopics: [], theoreticalOrientations: [] });
    const order = await data.createCheckoutOrder({ name: "Ana", email: "ana@example.com", shipTo: address, shipping: { cost: 0, provider: "x", service: "x" }, items: [{ bookId: book.id, quantity: 1 }], fiscal });
    vi.doMock("@/lib/mercadopago", async (original) => ({ ...(await original<typeof import("@/lib/mercadopago")>()), getMpOrder: async () => ({ id: "ORD1", status: "processed", status_detail: "accredited", external_reference: order.id, total_amount: "100.00", transactions: { payments: [{ id: "P1", status: "processed", paid_amount: "100.00", payment_method: { id: "visa", type: "credit_card" } }] } }) }));
    const flow = await import("@/lib/order-flow");
    await flow.settleMercadoPagoOrder("ORD1");
    await vi.waitFor(async () => expect((await data.getOrderById(order.id))?.invoice?.invoiceId).toBe("inv_1"));
  });
});

describe("Facturapi readiness in Diagnóstico", () => {
  beforeEach(() => { vi.restoreAllMocks(); for (const k of ["error", "warn", "info"] as const) vi.spyOn(console, k).mockImplementation(() => {}); });
  it("shows RFC, CSD and expiry from /organizations/me, and flags a missing CSD", async () => {
    await setup();
    const { integrationStatus, withLiveChecks } = await import("@/lib/diagnostics");
    let fapi = (await withLiveChecks(integrationStatus())).find((i) => i.id === "facturapi")!;
    expect(fapi.ok).toBe(true);
    expect(fapi.notes.join(" ")).toMatch(/RFC DIV010101AAA/);
    expect(fapi.notes.join(" ")).toMatch(/CSD cargado/);
    org.certificate.has_certificate = false;
    fapi = (await withLiveChecks(integrationStatus())).find((i) => i.id === "facturapi")!;
    expect(fapi.ok).toBe(false);
    expect(fapi.notes.join(" ")).toMatch(/FALTA el CSD/);
    org.certificate.has_certificate = true;
  });
});

void ({} as AdminOrder);
