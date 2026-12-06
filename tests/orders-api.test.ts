import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeNeon } from "./fake-neon";
import type { AdminOrder } from "@/lib/admin-data";

const address = { name: "Ana", phone: "5512345678", street: "C 1", neighborhood: "Centro", city: "CDMX", state: "CDMX", postalCode: "06000" };
const mpOrders = new Map<string, Record<string, unknown>>();
const created: { body: Record<string, unknown>; key: string }[] = [];
let nextCreate: (body: Record<string, unknown>) => { status: number; json: unknown } = () => ({ status: 500, json: {} });

function mockFetch() {
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.endsWith("/v1/orders") && init?.method === "POST") {
      const body = JSON.parse(String(init.body)); created.push({ body, key: (init.headers as Record<string, string>)["X-Idempotency-Key"] });
      const out = nextCreate(body);
      return new Response(JSON.stringify(out.json), { status: out.status });
    }
    const match = /\/v1\/orders\/([^/?]+)$/.exec(u);
    if (match) { const o = mpOrders.get(match[1]); return new Response(JSON.stringify(o || {}), { status: o ? 200 : 404 }); }
    if (u.includes("api.resend.com")) return new Response("{}", { status: 200 });
    return new Response("not mocked", { status: 599 });
  }));
}
async function setup() {
  vi.resetModules(); mpOrders.clear(); created.length = 0;
  const fake = createFakeNeon();
  vi.doMock("@neondatabase/serverless", () => ({ neon: fake.neon }));
  vi.doMock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: () => {} }));
  process.env.DATABASE_URL = "postgres://fake"; delete process.env.VERCEL;
  process.env.MP_ACCESS_TOKEN = "TEST-token"; process.env.MP_PUBLIC_KEY = "TEST-public";
  process.env.RESEND_API_KEY = "re_test"; process.env.EMAIL_FROM = "El Diván <p@d.mx>"; process.env.ADMIN_NOTIFY_EMAIL = "tienda@gmail.test";
  mockFetch();
  const data = await import("@/lib/admin-data");
  const flow = await import("@/lib/order-flow");
  const mp = await import("@/lib/mercadopago");
  const book = await data.saveBook({ slug: "l", title: "L", author: "A", publisher: "P", description: "d", price: 200.5, year: 2026, stock: 5, available: true, isNew: false, lifeStages: [], clinicalTopics: [], theoreticalOrientations: [] });
  const order = await data.createCheckoutOrder({ name: "Ana María López", email: "ana@example.com", shipTo: address, shipping: { cost: 99, provider: "DHL", service: "X" }, items: [{ bookId: book.id, quantity: 2 }] });
  return { data, flow, mp, fake, order, book };
}
const mpOrder = (order: AdminOrder, over: Record<string, unknown> = {}, payment: Record<string, unknown> = {}) => ({
  id: "ORD01TEST", status: "processed", status_detail: "accredited", external_reference: order.id, total_amount: order.total.toFixed(2),
  transactions: { payments: [{ id: "PAY01", status: "processed", status_detail: "accredited", amount: order.total.toFixed(2), paid_amount: order.total.toFixed(2), payment_method: { id: "master", type: "credit_card" }, ...payment }] }, ...over,
});
const emailsSent = () => (vi.mocked(fetch).mock.calls as [string, RequestInit][]).filter(([u]) => String(u).includes("resend")).map(([, i]) => JSON.parse(String(i.body)).subject as string);

describe("Orders API request body", () => {
  beforeEach(() => { vi.restoreAllMocks(); for (const k of ["error", "warn", "info"] as const) vi.spyOn(console, k).mockImplementation(() => {}); });

  it("charges the server total, never an amount sent by the browser", async () => {
    const { mp, order } = await setup();
    const body = mp.buildMpOrderBody(order, "credit_card", { token: "tok_12345678", payment_method_id: "visa", installments: 3, transaction_amount: 1 } as never);
    expect(order.total).toBe(500); // 2 × 200.50 + 99 de envío (401 < 500: sin envío gratis)
    expect(body).toMatchObject({ type: "online", processing_mode: "automatic", total_amount: "500.00", external_reference: order.id, payer: { email: "ana@example.com", first_name: "Ana", last_name: "María López" } });
    expect(body.transactions.payments[0]).toEqual({ amount: "500.00", payment_method: { id: "visa", type: "credit_card", token: "tok_12345678", installments: 3 } });
  });
  it("builds OXXO, bank counter and SPEI payments with a 1-day expiration", async () => {
    const { mp, order } = await setup();
    expect(mp.buildMpOrderBody(order, "ticket", { payment_method_id: "oxxo" }).transactions.payments[0]).toMatchObject({ expiration_time: "P1D", payment_method: { id: "oxxo", type: "ticket" } });
    expect(mp.buildMpOrderBody(order, "atm", { payment_method_id: "bancomer" }).transactions.payments[0]).toMatchObject({ payment_method: { id: "bancomer", type: "atm" } });
    expect(mp.buildMpOrderBody(order, "bank_transfer").transactions.payments[0]).toMatchObject({ payment_method: { id: "clabe", type: "bank_transfer" } });
  });
  it("rejects malformed card input before calling Mercado Pago", async () => {
    const { mp, order } = await setup();
    expect(() => mp.buildMpOrderBody(order, "credit_card", { payment_method_id: "visa" })).toThrow(mp.MpPaymentInputError);
    expect(() => mp.buildMpOrderBody(order, "credit_card", { token: "tok_12345678", payment_method_id: "visa", installments: 99 })).toThrow(/meses/);
    expect(() => mp.buildMpOrderBody(order, "ticket", { payment_method_id: "../x" })).toThrow();
  });
});

describe("paying an order (Mastercard / Visa / Amex, rejected, pending, cancelled)", () => {
  beforeEach(() => { vi.restoreAllMocks(); for (const k of ["error", "warn", "info"] as const) vi.spyOn(console, k).mockImplementation(() => {}); });

  for (const brand of ["master", "visa", "amex"]) {
    it(`approved ${brand}: marks paid once, SAT form 04, emails customer and shop`, async () => {
      const { flow, data, order } = await setup();
      nextCreate = () => ({ status: 201, json: mpOrder(order, {}, { payment_method: { id: brand, type: "credit_card" } }) });
      const result = await flow.payOrderWithMercadoPago(order, "credit_card", { token: "tok_12345678", payment_method_id: brand, installments: 1 }, "k1");
      expect(result.outcome).toBe("paid");
      expect(created[0].key).toBe(`${order.id}:k1`);
      expect(await data.getOrderById(order.id)).toMatchObject({ paymentStatus: "Pagado", status: "Procesando", payment: { paymentId: "PAY01", form: "04" } });
      expect(emailsSent()).toEqual([`Pago confirmado · pedido ${order.id}`, expect.stringContaining("Nuevo pedido pagado")]);
      // The webhook for the same order arriving later changes nothing and sends nothing.
      mpOrders.set("ORD01TEST", mpOrder(order, {}, { payment_method: { id: brand, type: "credit_card" } }));
      expect((await flow.settleMercadoPagoOrder("ORD01TEST")).changed).toBe(false);
      expect(emailsSent()).toHaveLength(2);
    });
  }
  it("debit card maps to SAT form 28", async () => {
    const { flow, data, order } = await setup();
    nextCreate = () => ({ status: 201, json: mpOrder(order, {}, { payment_method: { id: "debvisa", type: "debit_card" } }) });
    await flow.payOrderWithMercadoPago(order, "debit_card", { token: "tok_12345678", payment_method_id: "debvisa" }, "k");
    expect((await data.getOrderById(order.id))?.payment?.form).toBe("28");
  });
  it("declined card (answered as a failed order with HTTP 402): explains why and leaves the order pending", async () => {
    const { flow, data, order } = await setup();
    nextCreate = () => ({ status: 402, json: { data: mpOrder(order, { status: "failed", status_detail: "failed" }, { status: "failed", status_detail: "insufficient_amount" }) } });
    const result = await flow.payOrderWithMercadoPago(order, "credit_card", { token: "tok_12345678", payment_method_id: "master" }, "k");
    expect(result).toMatchObject({ outcome: "rejected", message: expect.stringMatching(/fondos/) });
    const saved = await data.getOrderById(order.id);
    expect(saved?.paymentStatus).toBe("Pendiente");
    expect(saved?.payment?.attempt).toMatchObject({ status: "failed", statusDetail: "insufficient_amount" });
  });
  it("OXXO: stays pending with the ticket, is not auto-cancelled while the ticket is valid, and settles when paid", async () => {
    const { flow, data, order } = await setup();
    const waiting = mpOrder(order, { status: "action_required", status_detail: "waiting_payment" }, { status: "action_required", status_detail: "waiting_payment", payment_method: { id: "oxxo", type: "ticket", ticket_url: "https://mp.test/ticket", reference: "9988" } });
    nextCreate = () => ({ status: 201, json: waiting });
    const result = await flow.payOrderWithMercadoPago(order, "ticket", { payment_method_id: "oxxo" }, "k");
    expect(result).toMatchObject({ outcome: "pending", attempt: { ticketUrl: "https://mp.test/ticket", reference: "9988" } });
    expect(await data.expireStaleOrders(0)).toEqual([]); // ticket still valid → not cancelled
    mpOrders.set("ORD01TEST", mpOrder(order, {}, { payment_method: { id: "oxxo", type: "ticket" } }));
    expect((await flow.settleMercadoPagoOrder("ORD01TEST")).changed).toBe(true);
    expect((await data.getOrderById(order.id))?.payment?.form).toBe("01");
  });
  it("SPEI: returns the CLABE reference; cancelled/expired orders are recorded without marking paid", async () => {
    const { flow, data, order } = await setup();
    nextCreate = () => ({ status: 201, json: mpOrder(order, { status: "action_required" }, { status: "action_required", payment_method: { id: "clabe", type: "bank_transfer", reference: "646180000000000000", ticket_url: "https://mp.test/spei" } }) });
    expect(await flow.payOrderWithMercadoPago(order, "bank_transfer", {}, "k")).toMatchObject({ outcome: "pending", attempt: { reference: "646180000000000000" } });
    mpOrders.set("ORD01TEST", mpOrder(order, { status: "expired", status_detail: "expired" }, { status: "expired" }));
    expect((await flow.settleMercadoPagoOrder("ORD01TEST")).changed).toBe(false);
    expect((await data.getOrderById(order.id))).toMatchObject({ paymentStatus: "Pendiente", payment: { attempt: { status: "expired" } } });
  });
  it("refuses an approved order whose amount does not match, and flags a second payment on a paid order", async () => {
    const { flow, data, order, fake } = await setup();
    mpOrders.set("ORDX", { ...mpOrder(order, { id: "ORDX" }, { paid_amount: "1.00" }) });
    expect((await flow.settleMercadoPagoOrder("ORDX")).reason).toMatch(/monto/);
    expect((await data.getOrderById(order.id))?.paymentStatus).toBe("Pendiente");
    mpOrders.set("ORDA", mpOrder(order, { id: "ORDA" }, { id: "PAYA" }));
    mpOrders.set("ORDB", mpOrder(order, { id: "ORDB" }, { id: "PAYB" }));
    await flow.settleMercadoPagoOrder("ORDA");
    await flow.settleMercadoPagoOrder("ORDB");
    expect(fake.state.events.some((e) => String(e.message).includes("PAGO DUPLICADO"))).toBe(true);
    expect(emailsSent().some((s) => s.includes("Pago duplicado"))).toBe(true);
  });
  it("concurrent webhook + browser confirmation for the same payment only pays (and emails) once", async () => {
    const { flow, order } = await setup();
    mpOrders.set("ORD01TEST", mpOrder(order));
    const results = await Promise.all([flow.settleMercadoPagoOrder("ORD01TEST"), flow.settleMercadoPagoOrder("ORD01TEST"), flow.settleMercadoPagoOrder("ORD01TEST")]);
    expect(results.filter((r) => r.changed)).toHaveLength(1);
    expect(emailsSent().filter((s) => s.startsWith("Pago confirmado"))).toHaveLength(1);
  });
});

describe("pay endpoint", () => {
  beforeEach(() => { vi.restoreAllMocks(); for (const k of ["error", "warn", "info"] as const) vi.spyOn(console, k).mockImplementation(() => {}); });
  async function route(customer: { email: string } | null) {
    const ctx = await setup();
    vi.doMock("@/lib/customer-auth", () => ({ getSignedInCustomer: async () => customer }));
    const mod = await import("@/app/api/account/orders/pay/route");
    const call = (body: unknown) => mod.POST(new Request("https://t.test/api/account/orders/pay", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": String(Math.random()) }, body: JSON.stringify(body) }));
    return { ...ctx, call };
  }
  it("requires the signed-in owner and a pending order", async () => {
    const anon = await route(null);
    expect((await anon.call({ orderId: anon.order.id, kind: "bank_transfer" })).status).toBe(401);
    const other = await route({ email: "otra@example.com" });
    expect((await other.call({ orderId: other.order.id, kind: "bank_transfer" })).status).toBe(404);
  });
  it("returns 402 with the reason on a declined card and 400 on bad input", async () => {
    const { call, order } = await route({ email: "ana@example.com" });
    expect((await call({ orderId: order.id, kind: "credit_card", formData: {} })).status).toBe(400);
    expect((await call({ orderId: order.id, kind: "bitcoin" })).status).toBe(400);
    nextCreate = () => ({ status: 402, json: mpOrder(order, { status: "failed" }, { status: "failed", status_detail: "rejected_call_for_authorize" }) });
    const response = await call({ orderId: order.id, kind: "credit_card", formData: { token: "tok_12345678", payment_method_id: "visa" } });
    expect(response.status).toBe(402);
    expect((await response.json()).error).toMatch(/banco/);
  });
});

describe("webhook topic order", () => {
  beforeEach(() => { vi.restoreAllMocks(); for (const k of ["error", "warn", "info"] as const) vi.spyOn(console, k).mockImplementation(() => {}); });
  it("verifies the signature over the lowercased order id and settles the order", async () => {
    const { createHmac } = await import("node:crypto");
    const ctx = await setup();
    process.env.MP_WEBHOOK_SECRET = "whsec";
    mpOrders.set("ORD01TEST", mpOrder(ctx.order));
    const { POST } = await import("@/app/api/webhooks/mercadopago/route");
    const ts = "1742505638683";
    const v1 = createHmac("sha256", "whsec").update(`id:ord01test;request-id:req-9;ts:${ts};`).digest("hex");
    const response = await POST(new Request("https://t.test/api/webhooks/mercadopago?data.id=ORD01TEST&type=order", { method: "POST", headers: { "x-signature": `ts=${ts},v1=${v1}`, "x-request-id": "req-9", "content-type": "application/json" }, body: JSON.stringify({ type: "order", action: "order.processed", data: { id: "ORD01TEST" } }) }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ changed: true });
    expect((await ctx.data.getOrderById(ctx.order.id))?.paymentStatus).toBe("Pagado");
    delete process.env.MP_WEBHOOK_SECRET;
  });
});
