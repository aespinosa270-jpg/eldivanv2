import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeNeon } from "./fake-neon";

let sent: { to: string[]; subject: string; reply_to?: string; html: string }[];
let ip = 0;

async function setup(env: Record<string, string | undefined> = {}) {
  vi.resetModules(); sent = [];
  const fake = createFakeNeon();
  vi.doMock("@neondatabase/serverless", () => ({ neon: fake.neon }));
  Object.assign(process.env, { DATABASE_URL: "postgres://fake", RESEND_API_KEY: "re_test", EMAIL_FROM: "El Diván <hola@tienda.test>", ADMIN_NOTIFY_EMAIL: "tienda@gmail.test" });
  for (const [key, value] of Object.entries(env)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  delete process.env.VERCEL;
  vi.stubGlobal("fetch", async (input: string | URL, init: RequestInit = {}) => {
    if (String(input).includes("api.resend.com")) { sent.push(JSON.parse(String(init.body))); return new Response("{}", { status: 200 }); }
    return new Response("no", { status: 599 });
  });
  const route = await import("@/app/api/contact/route");
  const post = (body: unknown, from = `10.1.0.${++ip}`) => route.POST(new Request("https://tienda.test/api/contact", { method: "POST", headers: { "x-forwarded-for": from }, body: JSON.stringify(body) }));
  return { post };
}
const valid = { name: "Ana López", email: "ana@example.com", topic: "Un pedido", order: "ED-1048", message: "Hola, <b>¿ya salió</b> mi pedido?" };

beforeEach(() => { vi.spyOn(console, "info").mockImplementation(() => {}); vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("contact form", () => {
  it("sends the message to the store inbox only, with reply-to the customer and escaped content", async () => {
    const { post } = await setup();
    const response = await post(valid);
    expect(response.status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: ["tienda@gmail.test"], reply_to: "ana@example.com", subject: "Contacto web · Un pedido · Ana López" });
    expect(sent[0].html).toContain("&lt;b&gt;¿ya salió&lt;/b&gt;");
    expect(sent[0].html).toContain("ED-1048");
  });

  it("validates fields and reports them by name", async () => {
    const { post } = await setup();
    const response = await post({ name: "A", email: "no", topic: "Hackeo", message: "corto", order: "<script>" });
    expect(response.status).toBe(400);
    expect(Object.keys((await response.json()).fields).sort()).toEqual(["email", "message", "name", "order", "topic"]);
    expect(sent).toHaveLength(0);
  });

  it("silently drops bots that fill the hidden field", async () => {
    const { post } = await setup();
    expect((await post({ ...valid, website: "http://spam.example" })).status).toBe(200);
    expect(sent).toHaveLength(0);
  });

  it("limits repeated messages from the same connection", async () => {
    const { post } = await setup();
    const codes = [];
    for (let i = 0; i < 7; i += 1) codes.push((await post(valid, "10.9.9.9")).status);
    expect(codes).toEqual([200, 200, 200, 200, 200, 429, 429]);
  });

  it("says the form is unavailable when the store inbox is not configured", async () => {
    const { post } = await setup({ ADMIN_NOTIFY_EMAIL: undefined });
    expect((await post(valid)).status).toBe(503);
  });

  it("sends presentations and collaborations to the events contact when it is configured", async () => {
    const topic = "Presentaciones, conferencias y colaboraciones";
    const { post } = await setup({ CONTACT_EVENTS_EMAIL: "eventos@tienda.test" });
    await post({ ...valid, topic, order: "" });
    await post(valid);
    expect(sent.map((mail) => mail.to[0])).toEqual(["eventos@tienda.test", "tienda@gmail.test"]);
    const fallback = await setup({ CONTACT_EVENTS_EMAIL: undefined });
    await fallback.post({ ...valid, topic, order: "" });
    expect(sent.map((mail) => mail.to[0])).toEqual(["tienda@gmail.test"]);
  });
});

describe("store contact and social links", () => {
  it("builds WhatsApp links for Mexican numbers and accepts only real https social profiles", async () => {
    vi.resetModules();
    Object.assign(process.env, { CONTACT_PHONE: "55 1234 5678", INSTAGRAM_URL: "https://www.instagram.com/eldivan.libreria/", FACEBOOK_URL: "http://facebook.com/x", TIKTOK_URL: "https://tiktok.com.evil.example/@x" });
    const info = await import("@/lib/store-info");
    expect(info.whatsappLink("Hola, El Diván")).toBe("https://wa.me/525512345678?text=Hola%2C%20El%20Div%C3%A1n");
    // Instagram de la variable; Facebook mal escrito vuelve al perfil de la tienda; TikTok falso no se muestra.
    expect(info.socialLinks()).toEqual([
      { key: "instagram", label: "Instagram", url: "https://www.instagram.com/eldivan.libreria/", handle: "@eldivan.libreria" },
      { key: "facebook", label: "Facebook", url: "https://www.facebook.com/share/1A9WTTSPe7/", handle: "" },
    ]);
    for (const key of ["CONTACT_PHONE", "INSTAGRAM_URL", "FACEBOOK_URL", "TIKTOK_URL"]) delete process.env[key];
    vi.resetModules();
    const empty = await import("@/lib/store-info");
    expect(empty.whatsappLink("x")).toBe("");
    expect(empty.socialLinks().map((link) => link.url)).toEqual(["https://www.instagram.com/eldivan_mundopsicoanalitico", "https://www.facebook.com/share/1A9WTTSPe7/"]);
    expect(empty.contactInfo().email).toBe("contacto@eldivan-mundopsicoanalitico.com.mx");
  });

  it("the sales WhatsApp comes first; the events contact shows only what is configured", async () => {
    vi.resetModules();
    Object.assign(process.env, { NEXT_PUBLIC_WHATSAPP_VENTAS: "5598765432", CONTACT_PHONE: "5512345678", CONTACT_EVENTS_EMAIL: "no-es-correo", CONTACT_EVENTS_WHATSAPP: "+52 55 1111 2222" });
    const info = await import("@/lib/store-info");
    expect(info.contactInfo()).toMatchObject({ phone: "55 9876 5432", whatsappUrl: "https://wa.me/525598765432" });
    expect(info.eventsContact()).toEqual({ name: "", email: "", phone: "55 1111 2222", whatsappUrl: "https://wa.me/525511112222" });
    for (const key of ["NEXT_PUBLIC_WHATSAPP_VENTAS", "CONTACT_PHONE", "CONTACT_EVENTS_EMAIL", "CONTACT_EVENTS_WHATSAPP"]) delete process.env[key];
    vi.resetModules();
    expect((await import("@/lib/store-info")).eventsContact()).toEqual({ name: "", email: "", phone: "", whatsappUrl: "" });
  });
});
