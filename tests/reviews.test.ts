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

describe("customer reviews", () => {
  it("any signed-in customer can review; only a paid and shipped purchase earns the verified badge", async () => {
    const { data, bought, other, route, adminRoute, post, purchase } = await setup();
    const review = { bookId: bought.id, rating: 5, title: "Imprescindible", body: "Lo recomiendo para la clínica con niños." };
    const verified = async () => (await data.getAdminSnapshot()).reviews!.map((item) => Boolean(item.orderId));
    expect((await post(route.POST, review)).status).toBe(401);
    customer.current = { email: "ana@example.com", name: "Ana María López" };
    expect((await post(route.POST, { ...review, rating: 6 })).status).toBe(400);
    expect((await post(route.POST, { ...review, bookId: "no-existe" })).status).toBe(403);
    expect(await (await post(route.POST, review)).json()).toMatchObject({ review: { status: "pendiente" } });
    expect(await verified()).toEqual([false]);                              // sin compra
    await purchase("Procesando"); await post(route.POST, review);
    expect(await verified()).toEqual([false]);                              // pagado pero aún no enviado
    await purchase("Enviado", "Reembolsado"); await post(route.POST, review);
    expect(await verified()).toEqual([false]);                              // reembolsado no cuenta
    await purchase("Entregado"); await post(route.POST, review);
    expect(await verified()).toEqual([true]);
    expect(await data.getReviewerState("ana@example.com", bought.id)).toMatchObject({ verified: true, review: { rating: 5 } });
    expect(await data.getReviewerState("ana@example.com", other.id)).toEqual({ verified: false, review: null });
    const [saved] = (await data.getAdminSnapshot()).reviews!;
    await post(adminRoute.POST, { id: saved.id, status: "aprobada" });
    expect((await data.getApprovedReviews(bought.id))[0].verified).toBe(true);
  });

  /** Reseña publicada de Ana, lista para votar y comentar. */
  async function published() {
    const ctx = await setup();
    const helpful = await import("@/app/api/reviews/helpful/route"); const comments = await import("@/app/api/reviews/comments/route");
    customer.current = { email: "ana@example.com", name: "Ana María López" };
    const { review } = await (await ctx.post(ctx.route.POST, { bookId: ctx.bought.id, rating: 4, body: "Muy claro y bien escrito." })).json();
    return { ...ctx, helpful, comments, id: review.id as string };
  }

  it("helpful votes: one per account, reversible, never on your own or an unpublished review", async () => {
    const { data, bought, adminRoute, post, helpful, id } = await published();
    const vote = (value: unknown = true) => post(helpful.POST, { reviewId: id, helpful: value });
    customer.current = { email: "beto@example.com", name: "Beto Ruiz" };
    expect((await vote()).status).toBe(403);                                // aún no publicada
    await post(adminRoute.POST, { id, status: "aprobada" });
    expect((await vote("sí")).status).toBe(400);
    expect(await (await vote()).json()).toMatchObject({ helpful: 1 });
    expect(await (await vote()).json()).toMatchObject({ helpful: 1 });      // votar dos veces no suma
    expect((await data.getApprovedReviews(bought.id, "BETO@example.com"))[0]).toMatchObject({ helpful: 1, voted: true, mine: false });
    expect(JSON.stringify(await data.getApprovedReviews(bought.id))).not.toContain("example.com");
    expect(await (await vote(false)).json()).toMatchObject({ helpful: 0 });
    customer.current = { email: "ana@example.com", name: "Ana María López" };
    expect((await vote()).status).toBe(403);
    customer.current = null;
    expect((await vote()).status).toBe(401);
  });

  it("comments need an account and approval, and never expose the email", async () => {
    const { data, bought, adminRoute, post, comments, id } = await published();
    const comment = (body: unknown) => post(comments.POST, { reviewId: id, body });
    customer.current = { email: "beto@example.com", name: "Beto Ruiz" };
    expect((await comment("Coincido contigo.")).status).toBe(403);          // la reseña aún no está publicada
    await post(adminRoute.POST, { id, status: "aprobada" });
    expect((await comment(" ")).status).toBe(400);
    const sent = await (await comment("Coincido contigo.")).json();
    expect(sent).toMatchObject({ comment: { status: "pendiente" } });
    expect((await data.getApprovedReviews(bought.id))[0].comments).toEqual([]);

    admin.ok = false;
    expect((await post(adminRoute.POST, { id, commentId: sent.comment.id, status: "aprobada" })).status).toBe(401);
    admin.ok = true;
    expect((await post(adminRoute.POST, { id, commentId: sent.comment.id, status: "otra" })).status).toBe(400);
    await post(adminRoute.POST, { id, commentId: sent.comment.id, status: "aprobada" });
    const visible = await data.getApprovedReviews(bought.id);
    expect(visible[0].comments).toEqual([{ id: sent.comment.id, displayName: "Beto R.", body: "Coincido contigo.", createdAt: expect.any(String) }]);
    expect(JSON.stringify(visible)).not.toContain("example.com");

    await post(adminRoute.POST, { id, commentId: sent.comment.id, action: "delete" });
    expect(await data.getApprovedReviews(bought.id)).toMatchObject([{ id, comments: [] }]); // borra el comentario, no la reseña
    for (let i = 0; i < 3; i++) expect((await comment(`Comentario ${i}`)).status).toBe(200);
    expect((await comment("Uno más")).status).toBe(403);                    // tope de pendientes
    customer.current = null;
    expect((await comment("Sin cuenta")).status).toBe(401);
  });

  it("catalog cards get the rating of approved reviews only, without saving it in the book", async () => {
    const { data, bought, other, adminRoute, post, id } = await published();
    const rating = async (bookId: string) => (await data.getStorefrontBooks()).find((book) => book.id === bookId)!.rating;
    expect(await rating(bought.id)).toBeUndefined();
    await post(adminRoute.POST, { id, status: "aprobada" });
    expect(await rating(bought.id)).toEqual({ average: 4, count: 1 });
    expect(await rating(other.id)).toBeUndefined();
    expect((await data.getCatalogBooks()).some((book) => "rating" in book)).toBe(false);
  });

  it("returns to the book after signing in, never to another site", async () => {
    const { readReturnPath, accountHref } = await import("@/lib/return-path");
    expect(readReturnPath("/libro/el-yo-y-el-ello")).toBe("/libro/el-yo-y-el-ello");
    for (const bad of ["https://malo.test", "//malo.test", "/libro/../administracion", "/libro/x?y=1", "/cuenta", null, undefined]) expect(readReturnPath(bad)).toBeUndefined();
    expect(accountHref("/libro/x", { error: "acceso" })).toBe("/cuenta?error=acceso&volver=%2Flibro%2Fx");
    expect(accountHref(undefined)).toBe("/cuenta");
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
    expect(published).toEqual([{ id: all[0].id, displayName: "Ana María L.", rating: 4, body: "Versión corregida de mi opinión.", createdAt: expect.any(String), reply: "¡Gracias por leernos!", verified: true, helpful: 0, comments: [], mine: false, voted: false }]);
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
    expect(publicName("  ")).toBe("Lector de El Diván");
    expect(ratingSummary([{ rating: 5 }, { rating: 4 }, { rating: 4 }])).toEqual({ average: 4.3, count: 3 });
    expect(ratingSummary([])).toBeNull();
    const { ratingBreakdown } = await import("@/lib/reviews");
    expect(ratingBreakdown([{ rating: 5 }, { rating: 5 }, { rating: 1 }]).map((row) => [row.stars, row.count, row.percent])).toEqual([[5, 2, 67], [4, 0, 0], [3, 0, 0], [2, 0, 0], [1, 1, 33]]);
  });
});
