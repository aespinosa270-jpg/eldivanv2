import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminOrder } from "@/lib/admin-data";

const baseOrder = (over: Partial<AdminOrder> = {}): AdminOrder => ({
  id: "ED-1", customer: "Ana", email: "ana@example.com", date: "2026-11-26", total: 0, paymentStatus: "Pagado", status: "Procesando", tracking: "", carrier: "", address: "x",
  items: [{ bookId: "a", title: "A", quantity: 1, unitPrice: 333.33 }, { bookId: "b", title: "B", quantity: 2, unitPrice: 450 }, { bookId: "c", title: "C", quantity: 1, unitPrice: 120.5 }], ...over,
});

describe("Mercado Pago webhook signature", () => {
  const secret = "whsec_test";
  const sign = (dataId: string, requestId: string, ts: string, key = secret) => `ts=${ts},v1=${createHmac("sha256", key).update(`id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`).digest("hex")}`;
  it("accepts a correctly signed notification (data.id is lowercased)", async () => {
    const { verifyWebhookSignature } = await import("@/lib/mercadopago");
    expect(verifyWebhookSignature({ signature: sign("ABC123", "req-1", "1700000000"), requestId: "req-1", dataId: "ABC123", secret })).toBe(true);
  });
  it("rejects wrong secret, tampered id, missing header and malformed header", async () => {
    const { verifyWebhookSignature } = await import("@/lib/mercadopago");
    const good = sign("999", "req-1", "1700000000");
    expect(verifyWebhookSignature({ signature: sign("999", "req-1", "1700000000", "other"), requestId: "req-1", dataId: "999", secret })).toBe(false);
    expect(verifyWebhookSignature({ signature: good, requestId: "req-1", dataId: "1000", secret })).toBe(false);
    expect(verifyWebhookSignature({ signature: good, requestId: "req-2", dataId: "999", secret })).toBe(false);
    expect(verifyWebhookSignature({ signature: null, requestId: "req-1", dataId: "999", secret })).toBe(false);
    expect(verifyWebhookSignature({ signature: "garbage", requestId: "req-1", dataId: "999", secret })).toBe(false);
  });
  it("maps payment types to SAT forms", async () => {
    const { satPaymentForm } = await import("@/lib/mercadopago");
    expect([satPaymentForm("credit_card"), satPaymentForm("debit_card"), satPaymentForm("ticket"), satPaymentForm("account_money"), satPaymentForm()]).toEqual(["04", "28", "01", "03", "03"]);
  });
});

describe("CFDI line items", () => {
  const sum = (items: ReturnType<typeof import("@/lib/invoicing").buildInvoiceItems>) => Math.round(items.reduce((t, i) => t + i.product.price * i.quantity - (i.discount || 0), 0) * 100) / 100;
  it("adds up exactly to the order total with a discount and shipping", async () => {
    const { buildInvoiceItems } = await import("@/lib/invoicing");
    const subtotal = 333.33 + 900 + 120.5; const discount = Math.round(subtotal * 10) / 100; const shippingCost = 149;
    const order = baseOrder({ subtotal, discount, shippingCost, total: Math.round((subtotal - discount + shippingCost) * 100) / 100 });
    const items = buildInvoiceItems(order);
    expect(sum(items)).toBe(order.total);
    expect(items.at(-1)?.product.taxes[0].rate).toBe(0.16);          // shipping is a taxed service
    expect(items[0].product.taxes).toEqual([{ type: "IVA", factor: "Exento" }]); // books are VAT-exempt
    expect(items[0].product.product_key).toBe("60102300");
  });
  it("works without discount or shipping", async () => {
    const { buildInvoiceItems } = await import("@/lib/invoicing");
    const order = baseOrder({ total: 1353.83 });
    expect(sum(buildInvoiceItems(order))).toBe(1353.83);
  });
  it("refuses to invoice unpaid, already invoiced, or fiscal-less orders", async () => {
    process.env.FACTURAPI_KEY = "sk_test";
    const { issueInvoice } = await import("@/lib/invoicing");
    const fiscal = { rfc: "XAXX010101000", legalName: "X", taxSystem: "616", postalCode: "06000", cfdiUse: "S01" };
    await expect(issueInvoice(baseOrder({ fiscal, paymentStatus: "Pendiente" }))).rejects.toThrow(/pagado/);
    await expect(issueInvoice(baseOrder({ fiscal, invoice: { provider: "facturapi", invoiceId: "i", createdAt: "" } }))).rejects.toThrow(/ya tiene/);
    process.env.FACTURAPI_PUBLIC_INVOICE = "off";
    await expect(issueInvoice(baseOrder())).rejects.toThrow(/público en general está desactivada/);
    delete process.env.FACTURAPI_PUBLIC_INVOICE; delete process.env.FACTURAPI_KEY;
  });
});

describe("fiscal validation", () => {
  const ok = { rfc: " xaxx010101000 ", legalName: "  juan  pérez ", taxSystem: "612", postalCode: "06000", cfdiUse: "G03" };
  it("normalizes valid data", async () => {
    const { validateFiscal } = await import("@/lib/fiscal");
    const result = validateFiscal(ok);
    expect(result.ok && result.value).toMatchObject({ rfc: "XAXX010101000", legalName: "JUAN PÉREZ" });
  });
  it.each([["rfc", "BAD"], ["taxSystem", "999"], ["postalCode", "123"], ["cfdiUse", "ZZ"], ["legalName", "a"]])("rejects invalid %s", async (key, value) => {
    const { validateFiscal } = await import("@/lib/fiscal");
    expect(validateFiscal({ ...ok, [key]: value }).ok).toBe(false);
  });
});

describe("Skydropx", () => {
  const env = { ...process.env };
  beforeEach(() => { vi.resetModules(); Object.assign(process.env, { SKYDROPX_CLIENT_ID: "id", SKYDROPX_CLIENT_SECRET: "secret", SHIPPING_ORIGIN_ZIP: "06600", SHIPPING_ORIGIN_STATE: "Ciudad de México", SHIPPING_ORIGIN_CITY: "CDMX" }); });
  afterEach(() => { process.env = { ...env }; vi.unstubAllGlobals(); });
  const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });

  it("falls back to the flat rate when Skydropx is not configured", async () => {
    delete process.env.SKYDROPX_CLIENT_ID; process.env.SHIPPING_FLAT_RATE = "120";
    const { quoteShipping } = await import("@/lib/shipping");
    expect(await quoteShipping({ postalCode: "44100", state: "Jalisco", city: "GDL", neighborhood: "Centro" }, [{ quantity: 1 }])).toMatchObject([{ rateId: "flat", price: 120 }]);
  });
  it("authenticates, polls the quotation and returns rates sorted by price, dropping failures", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method || "GET"} ${url.replace("https://pro.skydropx.com/api/v1", "")}`);
      if (url.endsWith("/oauth/token")) return json({ access_token: "tok", expires_in: 7200 });
      if (url.endsWith("/quotations")) { expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer tok"); return json({ id: "q1", is_completed: false, rates: [] }); }
      return json({ id: "q1", is_completed: true, rates: [
        { id: "r2", success: true, total: "250.5", days: 3, provider_name: "fedex", provider_service_name: "Terrestre" },
        { id: "r1", success: true, total: 180, days: 2, provider_name: "estafeta", provider_service_name: "Estándar" },
        { id: "r3", success: false, total: null, provider_name: "dhl", provider_service_name: "Express" },
      ] });
    }));
    const { quoteShipping, verifyRate } = await import("@/lib/shipping");
    const rates = await quoteShipping({ postalCode: "44100", state: "Jalisco", city: "GDL", neighborhood: "Centro" }, [{ quantity: 2 }]);
    expect(rates.map((r) => [r.rateId, r.price])).toEqual([["r1", 180], ["r2", 250.5]]);
    expect(await verifyRate("q1", "r2")).toMatchObject({ price: 250.5 });
    expect(await verifyRate("q1", "forged")).toBeNull();
    expect(calls.filter((c) => c.endsWith("/oauth/token"))).toHaveLength(1); // token is cached
  });
  it("only accepts the flat rate when it is really the fallback", async () => {
    const { verifyRate } = await import("@/lib/shipping");
    expect(await verifyRate("flat", "flat")).toMatchObject({ rateId: "flat" });
    delete process.env.SKYDROPX_CLIENT_ID;
    vi.resetModules();
    const again = await import("@/lib/shipping");
    expect(await again.verifyRate("q1", "r1")).toBeNull();
  });
  it("estimates parcels that grow with the number of books", async () => {
    const { estimateParcel } = await import("@/lib/shipping");
    expect(estimateParcel([{ quantity: 1 }]).weight).toBeLessThan(estimateParcel([{ quantity: 4 }]).weight);
    expect(estimateParcel([{ quantity: 10 }]).height).toBeLessThanOrEqual(40);
  });
});

describe("email templates", () => {
  it("escapes customer-controlled text and signs unsubscribe links", async () => {
    process.env.ADMIN_SESSION_SECRET = "x".repeat(40);
    const { templates, campaignMail, unsubscribeUrl, esc } = await import("@/lib/email");
    const { verifyToken } = await import("@/lib/security");
    const mail = templates.orderCreated(baseOrder({ customer: "<script>alert(1)</script> Ana", items: [{ bookId: "a", title: "<img src=x onerror=1>", quantity: 1, unitPrice: 10 }] }));
    expect(mail.html).not.toContain("<script>"); expect(mail.html).not.toContain("<img src=x");
    const url = new URL(unsubscribeUrl("ana@example.com"));
    expect(verifyToken("unsubscribe", url.searchParams.get("e")!, url.searchParams.get("t")!)).toBe(true);
    expect(verifyToken("unsubscribe", "other@example.com", url.searchParams.get("t")!)).toBe(false);
    const campaign = campaignMail("ana@example.com", { subject: "S", preheader: "", body: "Hola <b>x</b>\n\nSegundo" });
    expect(campaign.html).toContain("&lt;b&gt;"); expect(campaign.html).toContain("Cancelar suscripción"); expect(campaign.unsubscribeUrl).toBeTruthy();
    expect(esc(`"'&<>`)).toBe("&quot;&#39;&amp;&lt;&gt;");
  });
});
