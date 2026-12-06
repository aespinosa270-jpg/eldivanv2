import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeNeon } from "./fake-neon";

vi.setConfig({ testTimeout: 30000 });

let sent: { to: string; subject: string; html: string }[];

async function setup() {
  vi.resetModules(); sent = [];
  const fake = createFakeNeon();
  vi.doMock("@neondatabase/serverless", () => ({ neon: fake.neon }));
  Object.assign(process.env, { DATABASE_URL: "postgres://fake", ADMIN_SESSION_SECRET: "s".repeat(40), SITE_URL: "https://tienda.test", RESEND_API_KEY: "re_test", EMAIL_FROM: "El Diván <hola@tienda.test>" });
  delete process.env.VERCEL;
  vi.stubGlobal("fetch", async (input: string | URL, init: RequestInit = {}) => {
    if (String(input).includes("api.resend.com")) { const body = JSON.parse(String(init.body)); sent.push({ to: body.to[0], subject: body.subject, html: body.html }); return new Response("{}", { status: 200 }); }
    return new Response("no", { status: 599 });
  });
  const data = await import("@/lib/admin-data");
  const subscribe = await import("@/app/api/newsletter/route");
  const confirm = await import("@/app/api/newsletter/confirm/route");
  const unsubscribe = await import("@/app/api/newsletter/unsubscribe/route");
  const email = await import("@/lib/email");
  let ip = 0;
  const join = (body: Record<string, unknown>) => subscribe.POST(new Request("https://tienda.test/api/newsletter", { method: "POST", headers: { "x-forwarded-for": `10.0.0.${++ip}` }, body: JSON.stringify(body) }));
  const linkIn = (html: string) => html.match(/href="([^"]+\/api\/newsletter\/confirm[^"]+)"/)![1].replace(/&amp;/g, "&");
  return { data, join, confirm, unsubscribe, email, linkIn };
}
const subscriber = async (data: typeof import("@/lib/admin-data"), email: string) => (await data.getAdminSnapshot()).subscribers.find((s) => s.email === email);

beforeEach(() => { vi.spyOn(console, "info").mockImplementation(() => {}); vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("newsletter double opt-in", () => {
  it("stays pending until the link is confirmed with a POST; opening the link alone confirms nothing", async () => {
    const { data, join, confirm, linkIn } = await setup();
    const response = await join({ email: "Ana@Example.com", name: "Ana López", consent: true });
    expect(await response.json()).toEqual({ ok: true, pending: true });
    expect(await subscriber(data, "ana@example.com")).toMatchObject({ active: false, pendingSince: expect.any(String) });
    expect(await data.listActiveSubscribers()).toHaveLength(0);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: "ana@example.com", subject: "Confirma tu suscripción a El Diván" });

    const link = linkIn(sent[0].html);
    const opened = await confirm.GET(new Request(link));
    expect(opened.status).toBe(200);
    expect(await opened.text()).toContain("Confirmar suscripción");
    expect((await subscriber(data, "ana@example.com"))?.active).toBe(false); // un filtro de correo que abre el enlace no confirma

    const confirmed = await confirm.POST(new Request(link, { method: "POST" }));
    expect(confirmed.status).toBe(200);
    expect(await subscriber(data, "ana@example.com")).toMatchObject({ active: true, confirmedAt: expect.any(String) });
    expect((await subscriber(data, "ana@example.com"))?.pendingSince).toBeUndefined();
    expect(await data.listActiveSubscribers()).toHaveLength(1);
  });

  it("rejects tampered and expired links", async () => {
    const { data, join, confirm, email, linkIn } = await setup();
    await join({ email: "luz@example.com", consent: true });
    const link = new URL(linkIn(sent[0].html));
    const tampered = new URL(link); tampered.searchParams.set("e", "otra@example.com");
    expect((await confirm.POST(new Request(tampered, { method: "POST" }))).status).toBe(400);
    const expired = email.newsletterConfirmUrl("luz@example.com", Date.now() - 8 * 86_400_000);
    expect((await confirm.POST(new Request(expired, { method: "POST" }))).status).toBe(410);
    expect((await subscriber(data, "luz@example.com"))?.active).toBe(false);
  });

  it("does not write again to someone already subscribed, and answers the same either way", async () => {
    const { join, confirm, linkIn } = await setup();
    await join({ email: "eva@example.com", consent: true });
    await confirm.POST(new Request(linkIn(sent[0].html), { method: "POST" }));
    const again = await join({ email: "eva@example.com", consent: true });
    expect(await again.json()).toEqual({ ok: true, pending: true });
    expect(sent).toHaveLength(1);
  });

  it("requires consent, and limits confirmation emails per address", async () => {
    const { join } = await setup();
    expect((await join({ email: "x@example.com", consent: false })).status).toBe(400);
    for (let i = 0; i < 6; i += 1) await join({ email: "spam@example.com", consent: true });
    expect(sent.filter((mail) => mail.to === "spam@example.com")).toHaveLength(3);
  });

  it("after unsubscribing, an old confirmation link no longer reactivates; the admin cannot activate a pending person", async () => {
    const { data, join, confirm, unsubscribe, email, linkIn } = await setup();
    await join({ email: "mar@example.com", consent: true });
    const link = linkIn(sent[0].html);
    await confirm.POST(new Request(link, { method: "POST" }));
    await unsubscribe.GET(new Request(email.unsubscribeUrl("mar@example.com")));
    expect((await subscriber(data, "mar@example.com"))?.active).toBe(false);
    expect((await confirm.POST(new Request(link, { method: "POST" }))).status).toBe(404);
    expect((await subscriber(data, "mar@example.com"))?.active).toBe(false);

    await join({ email: "pen@example.com", consent: true });
    const pending = await subscriber(data, "pen@example.com");
    await expect(data.setSubscriberActive(pending!.id, true)).rejects.toThrow(/no confirma/);
  });
});
