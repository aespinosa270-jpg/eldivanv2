import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeNeon } from "./fake-neon";

const payments = new Map<string, Record<string, unknown>>();
async function setup() {
  vi.resetModules(); payments.clear();
  const fake = createFakeNeon();
  vi.doMock("@neondatabase/serverless", () => ({ neon: fake.neon }));
  vi.doMock("@/lib/mercadopago", async (original) => ({ ...(await original<typeof import("@/lib/mercadopago")>()), getPayment: async (id: string) => { const p = payments.get(id); if (!p) throw new Error("404"); return p; } }));
  process.env.DATABASE_URL = "postgres://fake"; delete process.env.VERCEL; delete process.env.RESEND_API_KEY;
  const data = await import("@/lib/admin-data");
  const flow = await import("@/lib/order-flow");
  const book = await data.saveBook({ slug: "l", title: "L", author: "A", publisher: "P", description: "d", price: 100, year: 2026, stock: 5, available: true, isNew: false, lifeStages: [], clinicalTopics: [], theoreticalOrientations: [] });
  const order = await data.createCheckoutOrder({ name: "Ana", email: "ana@example.com", shipTo: { name: "Ana", phone: "5512345678", street: "C 1", neighborhood: "Centro", city: "CDMX", state: "CDMX", postalCode: "06000" }, shipping: { cost: 50, provider: "DHL", service: "X" }, items: [{ bookId: book.id, quantity: 1 }] });
  return { data, flow, order };
}
const approved = (orderId: string, amount: number, extra: Record<string, unknown> = {}) => ({ id: 77, status: "approved", external_reference: orderId, transaction_amount: amount, currency_id: "MXN", payment_type_id: "credit_card", ...extra });

describe("settling Mercado Pago payments", () => {
  beforeEach(() => { vi.restoreAllMocks(); vi.spyOn(console, "error").mockImplementation(() => {}); vi.spyOn(console, "warn").mockImplementation(() => {}); });

  it("marks the order paid once, keeps the SAT payment form, ignores replays", async () => {
    const { data, flow, order } = await setup();
    payments.set("77", approved(order.id, order.total));
    expect((await flow.settleMercadoPagoPayment("77")).changed).toBe(true);
    expect((await flow.settleMercadoPagoPayment("77")).changed).toBe(false);
    const saved = await data.getOrderById(order.id);
    expect(saved).toMatchObject({ paymentStatus: "Pagado", status: "Procesando", payment: { paymentId: "77", form: "04" } });
  });
  it("refuses a payment whose amount or currency does not match the order", async () => {
    const { data, flow, order } = await setup();
    payments.set("1", approved(order.id, order.total - 1)); payments.set("2", approved(order.id, order.total, { currency_id: "USD" }));
    expect((await flow.settleMercadoPagoPayment("1")).reason).toMatch(/monto/);
    expect((await flow.settleMercadoPagoPayment("2")).reason).toMatch(/monto/);
    expect((await data.getOrderById(order.id))?.paymentStatus).toBe("Pendiente");
  });
  it("does nothing for pending/rejected payments or unknown orders", async () => {
    const { data, flow, order } = await setup();
    payments.set("3", approved(order.id, order.total, { status: "pending" })); payments.set("4", approved("ED-NOPE", 10));
    expect((await flow.settleMercadoPagoPayment("3")).changed).toBe(false);
    expect((await flow.settleMercadoPagoPayment("4")).order).toBeNull();
    expect((await data.getOrderById(order.id))?.paymentStatus).toBe("Pendiente");
  });
  it("a refund restores stock and marks the order as refunded", async () => {
    const { data, flow, order } = await setup();
    payments.set("77", approved(order.id, order.total)); await flow.settleMercadoPagoPayment("77");
    payments.set("77", approved(order.id, order.total, { status: "refunded" }));
    expect((await flow.settleMercadoPagoPayment("77")).changed).toBe(true);
    expect((await data.getOrderById(order.id))?.paymentStatus).toBe("Reembolsado");
    expect((await data.getCatalogBooks())[0].stock).toBe(5);
  });
});
