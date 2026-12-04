import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeNeon } from "./fake-neon";

const secret = "whsec_test";
const sign = (dataId: string, requestId: string, ts = "1700000000") => `ts=${ts},v1=${createHmac("sha256", secret).update(`id:${dataId};request-id:${requestId};ts:${ts};`).digest("hex")}`;

async function setupWebhook(getPayment: (id: string) => Promise<unknown>) {
  vi.resetModules();
  const fake = createFakeNeon();
  vi.doMock("@neondatabase/serverless", () => ({ neon: fake.neon }));
  vi.doMock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: () => {} }));
  vi.doMock("@/lib/mercadopago", async (original) => ({ ...(await original<typeof import("@/lib/mercadopago")>()), getPayment }));
  process.env.DATABASE_URL = "postgres://fake";
  const route = await import("@/app/api/webhooks/mercadopago/route");
  return { route, fake };
}
const call = (route: { POST: (r: Request) => Promise<Response> }, query: string, headers: Record<string, string> = {}) =>
  route.POST(new Request(`https://tienda.test/api/webhooks/mercadopago?${query}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: "{}" }));

describe("Mercado Pago webhook hardening", () => {
  beforeEach(() => { vi.restoreAllMocks(); for (const k of ["error", "warn", "info"] as const) vi.spyOn(console, k).mockImplementation(() => {}); delete process.env.MP_WEBHOOK_SECRET; vi.unstubAllEnvs(); });

  it("rejects notifications in production when MP_WEBHOOK_SECRET is missing, and logs why", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const { route, fake } = await setupWebhook(async () => { throw new Error("should not be called"); });
    const response = await call(route, "type=payment&data.id=123");
    expect(response.status).toBe(503);
    expect(String(fake.state.events.at(-1)?.message)).toMatch(/MP_WEBHOOK_SECRET/);
  });
  it("quietly ignores the unsigned IPN duplicate of a payment", async () => {
    process.env.MP_WEBHOOK_SECRET = secret;
    const { route } = await setupWebhook(async () => { throw new Error("should not be called"); });
    const response = await call(route, "topic=payment&id=123");
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ignored: "ipn" });
  });
  it("401s a bad signature and explains the test/production secret mismatch", async () => {
    process.env.MP_WEBHOOK_SECRET = secret;
    const { route, fake } = await setupWebhook(async () => { throw new Error("should not be called"); });
    const response = await call(route, "type=payment&data.id=123", { "x-signature": "ts=1,v1=deadbeef", "x-request-id": "r1" });
    expect(response.status).toBe(401);
    expect(String(fake.state.events.at(-1)?.message)).toMatch(/modo prueba y modo productivo/);
  });
  it("acknowledges (200) a payment Mercado Pago says does not exist, so it is not retried forever", async () => {
    process.env.MP_WEBHOOK_SECRET = secret;
    const { MpApiError } = await import("@/lib/mercadopago");
    const { route } = await setupWebhook(async () => { throw new MpApiError(404, "El pago 123 no existe"); });
    const response = await call(route, "type=payment&data.id=123", { "x-signature": sign("123", "r1"), "x-request-id": "r1" });
    expect(response.status).toBe(200);
  });
  it("500s (so Mercado Pago retries) on a temporary failure", async () => {
    process.env.MP_WEBHOOK_SECRET = secret;
    const { route } = await setupWebhook(async () => { throw new Error("timeout"); });
    const response = await call(route, "type=payment&data.id=123", { "x-signature": sign("123", "r1"), "x-request-id": "r1" });
    expect(response.status).toBe(500);
  });
});

describe("email diagnostics", () => {
  beforeEach(() => { vi.restoreAllMocks(); for (const k of ["error", "warn", "info"] as const) vi.spyOn(console, k).mockImplementation(() => {}); });

  it("translates Resend's common failures into what to fix", async () => {
    const { explainResendError } = await import("@/lib/email");
    expect(explainResendError(403, '{"message":"You can only send testing emails to your own email address"}')).toMatch(/modo prueba/);
    expect(explainResendError(403, '{"message":"The eldivan.com domain is not verified."}')).toMatch(/no está verificado/);
    expect(explainResendError(401, '{"message":"API key is invalid"}')).toMatch(/RESEND_API_KEY/);
  });
  it("reports missing configuration instead of failing silently", async () => {
    vi.resetModules();
    delete process.env.DATABASE_URL; delete process.env.RESEND_API_KEY; process.env.EMAIL_FROM = "El Diván <a@b.mx>";
    const { sendMailDetailed } = await import("@/lib/email");
    const result = await sendMailDetailed({ to: "x@y.mx", subject: "S", html: "<p>h</p>" });
    expect(result).toMatchObject({ ok: false });
    expect(!result.ok && result.error).toMatch(/RESEND_API_KEY/);
    const { recentEvents } = await import("@/lib/events");
    expect((await recentEvents())[0]).toMatchObject({ source: "correo", level: "error" });
  });
  it("never lists secret values in the integration status", async () => {
    vi.resetModules();
    process.env.MP_ACCESS_TOKEN = "TEST-supersecret-123"; process.env.RESEND_API_KEY = "re_supersecret";
    const { integrationStatus } = await import("@/lib/diagnostics");
    const json = JSON.stringify(integrationStatus());
    expect(json).not.toMatch(/supersecret/);
    expect(json).toMatch(/"mode":"prueba"/);
    delete process.env.MP_ACCESS_TOKEN; delete process.env.RESEND_API_KEY;
  });
});
