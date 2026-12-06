import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeNeon } from "./fake-neon";

const customer: { current: { email: string; name: string } | null } = { current: null };
const admin = { ok: true };
vi.mock("@/lib/customer-auth", () => ({ getSignedInCustomer: async () => customer.current }));
vi.mock("@/lib/admin-auth", () => ({ hasAdminSession: async () => admin.ok }));

const address = { name: "Ana", phone: "5512345678", street: "Calle 1", neighborhood: "Centro", city: "CDMX", state: "Ciudad de México", postalCode: "06000" };
const shipping = { cost: 99, provider: "DHL", service: "Express" };
const bookInput = (slug: string) => ({ slug, title: `Libro ${slug}`, author: "A", publisher: "P", description: "d", price: 100, year: 2026, stock: 5, available: true, isNew: false, lifeStages: [], clinicalTopics: [], theoreticalOrientations: [] });

async function setup() {
  vi.resetModules();
  const fake = createFakeNeon();
  vi.doMock("@neondatabase/serverless", () => ({ neon: fake.neon }));
  process.env.DATABASE_URL = "postgres://fake"; delete process.env.VERCEL;
  const data = await import("@/lib/admin-data");
  const bought = await data.saveBook(bookInput("comprado"));
  const other = await data.saveBook(bookInput("otro"));
  const route = await import("@/app/api/reviews/route");
  const adminRoute = await import("@/app/api/admin/reviews/route");
  const testimonialsRoute = await import("@/app/api/admin/testimonials/route");
  let ip = 0;
  const post = (handler: (r: Request) => Promise<Response>, body: unknown) => handler(new Request("https://tienda.test/api", { method: "POST", headers: { "x-forwarded-for": `10.2.0.${++ip}` }, body: JSON.stringify(body) }));
  /** Pedido de Ana con el libro comprado, en el estado indicado. */
  const purchase = async (status: "Pendiente" | "Procesando" | "Enviado" | "Entregado" | "Cancelado", paymentStatus: "Pendiente" | "Pagado" | "Reembolsado" = "Pagado") => {
    const order = await data.createCheckoutOrder({ name: "Ana María López", email: "ana@example.com", shipTo: address, shipping, items: [{ bookId: bought.id, quantity: 1 }] });
    await data.updateOrder(order.id, { status, paymentStatus, tracking: "", carrier: "" });
    return order;
  };
  return { data, bought, other, route, adminRoute, testimonialsRoute, post, purchase };
}

beforeEach(() => { customer.current = null; admin.ok = true; vi.spyOn(console, "info").mockImplementation(() => {}); });
afterEach(() => { vi.restoreAllMocks(); });

describe("verified-buyer reviews", () => {
  it("only a signed-in customer who bought and received the book can review it", async () => {
    const { bought, other, route, post, purchase } = await setup();
    const review = { bookId: bought.id, rating: 5, title: "Imprescindible", body: "Lo recomiendo para la clínica con niños." };
    expect((await post(route.POST, review)).status).toBe(401);
    customer.current = { email: "ana@example.com", name: "Ana María López" };
    expect((await post(route.POST, review)).status).toBe(403);           // sin compra
    await purchase("Procesando");
    expect((await post(route.POST, review)).status).toBe(403);           // pagado pero aún no enviado
    await purchase("Enviado", "Reembolsado");
    expect((await post(route.POST, review)).status).toBe(403);           // reembolsado no cuenta
    await purchase("Entregado");
    expect((await post(route.POST, { ...review, bookId: other.id })).status).toBe(403); // otro libro
    expect((await post(route.POST, { ...review, rating: 6 })).status).toBe(400);
    const ok = await post(route.POST, review);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ review: { status: "pendiente" } });
  });

  it("nothing is public until approved; public data hides the email; one review per book that can be edited while pending", async () => {
    const { data, bought, route, adminRoute, post, purchase } = await setup();
    await purchase("Entregado");
    customer.current = { email: "ana@example.com", name: "Ana María López" };
    await post(route.POST, { bookId: bought.id, rating: 3, body: "Primera versión de mi opinión." });
    await post(route.POST, { bookId: bought.id, rating: 4, body: "Versión corregida de mi opinión." });
    const all = (await data.getAdminSnapshot()).reviews!;
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ rating: 4, displayName: "Ana María L.", email: "ana@example.com", status: "pendiente" });
    expect(await data.getApprovedReviews(bought.id)).toEqual([]);

    admin.ok = false;
    expect((await post(adminRoute.POST, { id: all[0].id, status: "aprobada" })).status).toBe(401);
    admin.ok = true;
    await post(adminRoute.POST, { id: all[0].id, status: "aprobada", reply: "¡Gracias por leernos!" });
    const published = await data.getApprovedReviews(bought.id);
    expect(published).toEqual([{ id: all[0].id, displayName: "Ana María L.", rating: 4, body: "Versión corregida de mi opinión.", createdAt: expect.any(String), reply: "¡Gracias por leernos!" }]);
    expect(JSON.stringify(published)).not.toContain("ana@example.com");
    expect((await post(route.POST, { bookId: bought.id, rating: 1, body: "Intento cambiarla ya publicada." })).status).toBe(403);

    expect((await data.getReviewableBooks("ana@example.com"))[0]).toMatchObject({ bookId: bought.id, review: { status: "aprobada" } });
    await post(adminRoute.POST, { id: all[0].id, action: "delete" });
    expect(await data.getApprovedReviews(bought.id)).toEqual([]);
  });

  it("testimonials are written by the store and only visible ones are shown", async () => {
    const { data, testimonialsRoute, post } = await setup();
    expect((await post(testimonialsRoute.POST, { quote: "corto", author: "X" })).status).toBe(400);
    const saved = await (await post(testimonialsRoute.POST, { quote: "Encuentro siempre lo que busco para mis seminarios.", author: "Dra. R. M.", role: "Psicoanalista", visible: true })).json();
    await post(testimonialsRoute.POST, { quote: "Este todavía no se muestra en la portada.", author: "Otra persona", visible: false });
    expect((await data.getVisibleTestimonials()).map((t) => t.author)).toEqual(["Dra. R. M."]);
    await post(testimonialsRoute.POST, { id: saved.testimonial.id, action: "delete" });
    expect(await data.getVisibleTestimonials()).toEqual([]);
  });

  it("formats public names and rating summaries", async () => {
    const { publicName, ratingSummary } = await import("@/lib/reviews");
    expect(publicName("ana maría lópez")).toBe("ana maría L.");
    expect(publicName("Luz")).toBe("Luz");
    expect(publicName("  ")).toBe("Comprador verificado");
    expect(ratingSummary([{ rating: 5 }, { rating: 4 }, { rating: 4 }])).toEqual({ average: 4.3, count: 3 });
    expect(ratingSummary([])).toBeNull();
  });
});
