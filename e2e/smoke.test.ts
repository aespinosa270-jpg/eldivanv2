/**
 * Pruebas de punta a punta contra la tienda en marcha (local o la de producción):
 *   E2E_BASE_URL=http://localhost:3000 npm run test:e2e
 * Solo leen: no compran, no escriben datos y no mandan correos.
 */
import { describe, expect, it } from "vitest";

const base = (process.env.E2E_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const get = (path: string, init?: RequestInit) => fetch(`${base}${path}`, { redirect: "manual", ...init });
const html = async (path: string) => { const response = await get(path); return { status: response.status, headers: response.headers, body: await response.text() }; };
const visibleText = (body: string) => body.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ");

// Páginas de la tienda con texto propio (no de los libros), donde rigen las reglas de redacción.
const STORE_PAGES = ["/", "/catalogo", "/valores-mexicanos", "/editoriales", "/nosotros", "/ayuda", "/contacto", "/noticias", "/aviso-de-privacidad", "/terminos-y-condiciones", "/politica-de-cookies"];

describe("public pages", () => {
  it.each(STORE_PAGES)("%s responds, has one h1, a title, a description and Spanish as language", async (path) => {
    const { status, body } = await html(path);
    expect(status).toBe(200);
    expect(body).toMatch(/<html[^>]+lang="es-MX"/);
    expect(body.match(/<h1[\s>]/g) || []).toHaveLength(1);
    expect(body).toMatch(/<title>[^<]{5,}<\/title>/);
    expect(body).toMatch(/<meta name="description" content="[^"]{20,}"/);
    expect(body).toMatch(/<meta property="og:image" content="[^"]+"/);
  });

  it.each(["/", "/nosotros", "/ayuda", "/contacto", "/editoriales", "/aviso-de-privacidad", "/terminos-y-condiciones", "/politica-de-cookies"])("%s never uses the words the store avoids", async (path) => {
    const text = visibleText((await html(path)).body);
    expect(text).not.toMatch(/psicolog[ií]a|filosof[ií]a/i);
  });

  it("a book page has its canonical URL and Book structured data", async () => {
    const sitemap = await (await get("/sitemap.xml")).text();
    const bookUrl = sitemap.match(/<loc>([^<]+\/libro\/[^<]+)<\/loc>/)?.[1];
    if (!bookUrl) return; // catálogo vacío
    const path = new URL(bookUrl).pathname;
    const { status, body } = await html(path);
    expect(status).toBe(200);
    expect(body).toContain(`<link rel="canonical" href="`);
    expect(body).toMatch(/"@type":"(Book|Product)"/);
  });

  it("unknown pages answer 404 with the store's page", async () => {
    const { status, body } = await html("/no-existe-esta-pagina");
    expect(status).toBe(404);
    expect(body).toContain("No encontramos esta página");
    expect(body).toMatch(/<meta name="robots" content="[^"]*noindex/);
  });
});

describe("search engines and sharing", () => {
  it("robots.txt keeps private areas out and points to the sitemap", async () => {
    const robots = await (await get("/robots.txt")).text();
    for (const path of ["/administracion", "/api/", "/cuenta", "/carrito"]) expect(robots).toContain(`Disallow: ${path}`);
    expect(robots).toMatch(/Sitemap: https?:\/\/\S+\/sitemap\.xml/);
  });

  it("the sitemap lists the main pages", async () => {
    const sitemap = await (await get("/sitemap.xml")).text();
    for (const path of ["/catalogo", "/editoriales", "/contacto", "/aviso-de-privacidad"]) expect(sitemap).toMatch(new RegExp(`<loc>[^<]+${path}</loc>`));
  });

  it("the home page has a share image and icons", async () => {
    const { body } = await html("/");
    const image = body.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
    expect(image).toBeTruthy();
    const response = await get(new URL(image!).pathname);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("image/png");
    expect(body).toMatch(/<link rel="icon"[^>]+icon\.svg/);
    expect(body).toMatch(/<link rel="apple-touch-icon"/);
  });
});

describe("security", () => {
  it("sends the security headers", async () => {
    const { headers } = await html("/");
    expect(headers.get("x-frame-options")).toBe("DENY");
    expect(headers.get("x-content-type-options")).toBe("nosniff");
    expect(headers.get("referrer-policy")).toBeTruthy();
  });

  it("the admin is private and not indexed", async () => {
    const { headers, body } = await html("/administracion");
    expect(headers.get("x-robots-tag")).toContain("noindex");
    expect(body).not.toContain("Pedidos recientes");
  });

  it.each([
    ["GET", "/api/admin/diagnostics"],
    ["POST", "/api/admin/books"],
    ["PATCH", "/api/admin/orders"],
    ["POST", "/api/admin/books/bulk-delete"],
    ["POST", "/api/admin/reviews"],
    ["GET", "/api/cron/maintenance"],
  ])("%s %s refuses requests without a session", async (method, path) => {
    const response = await get(path, { method, headers: { "content-type": "application/json", origin: base }, body: method === "GET" ? undefined : "{}" });
    expect([401, 403]).toContain(response.status);
  });

  it("payment notifications without a valid signature are rejected", async () => {
    const response = await get("/api/webhooks/mercadopago?type=payment&data.id=1", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "payment", data: { id: "1" } }) });
    expect(response.status).toBeGreaterThanOrEqual(400);
  });
});
