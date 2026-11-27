import "server-only";

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { books as initialBooks } from "@/data/books";
import type { Book } from "@/lib/types";

export type OrderStatus = "Pendiente" | "Procesando" | "Enviado" | "Entregado" | "Cancelado";
export type PaymentStatus = "Pendiente" | "Pagado" | "Reembolsado";
export type AdminOrder = {
  id: string;
  customer: string;
  email: string;
  date: string;
  total: number;
  subtotal?: number;
  discount?: number;
  couponCode?: string;
  couponType?: "reward" | "promotion";
  stockReserved?: boolean;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  tracking: string;
  carrier: string;
  address: string;
  createdAt?: string;
  note?: string;
  shippingCost?: number;
  shipTo?: ShippingAddress;
  shippingService?: { provider: string; service: string; days?: number };
  fiscal?: FiscalData;
  payment?: { provider: "mercadopago"; preferenceId?: string; paymentId?: string; paidAt?: string; form?: string };
  shipment?: { provider: "skydropx"; shipmentId: string; labelUrl?: string; trackingUrl?: string; createdAt: string };
  invoice?: { provider: "facturapi"; invoiceId: string; uuid?: string; createdAt: string };
  /** "mercadolibre" = venta hecha en Mercado Libre e importada aquí (sin correo del cliente ni cobro propio). */
  channel?: "web" | "mercadolibre";
  marketplace?: { provider: "mercadolibre"; orderId: string; shippingId?: string; packId?: string };
  items: { bookId: string; title: string; quantity: number; unitPrice: number }[];
};
export type ShippingAddress = { name: string; phone: string; street: string; neighborhood: string; city: string; state: string; postalCode: string; references?: string };
export type FiscalData = { rfc: string; legalName: string; taxSystem: string; postalCode: string; cfdiUse: string };
export type AdminCustomer = {
  email: string;
  name: string;
  orders: AdminOrder[];
  purchasedBooks: number;
  completedBooks: number;
  earnedCoupons: number;
  nextRewardProgress: number;
};
export type RestockRequest = { id: string; bookId: string; name: string; email: string; createdAt: string; notifiedAt?: string };
export type RewardCoupon = { id: string; code: string; email: string; percent: number; milestone: number; createdAt: string; used: boolean; reservedOrderId?: string };
export type PromotionCoupon = { id: string; code: string; percent: number; startsAt: string; expiresAt: string; usageLimit: number; uses: number; reservedOrderIds: string[]; active: boolean; createdAt: string };
export type SiteSettings = { promotion: { enabled: boolean; eyebrow: string; title: string; description: string; buttonLabel: string; href: string; palette: "navy" | "beige" | "olive" }; hero: { title: string; description: string; accent: "beige" | "olive" | "rose" } };
export type CustomerAccount = { id: string; name: string; email: string; passwordHash: string; createdAt: string };
export type ContentPost = { id: string; kind: "articulo" | "noticia" | "instagram"; title: string; slug: string; excerpt: string; content: string; sourceUrl: string; status: "borrador" | "publicado"; createdAt: string; updatedAt: string };
export type NewsletterSubscriber = { id: string; email: string; name: string; consentedAt: string; active: boolean };
export type CampaignDraft = { id: string; name: string; kind: "novedades" | "promocion" | "carrito"; subject: string; preheader: string; body: string; status: "borrador" | "enviada"; createdAt: string; sentAt?: string; recipients?: number };
export type AbandonedCart = { id: string; email: string; customer: string; items: { bookId: string; title: string; quantity: number; unitPrice: number }[]; total: number; updatedAt: string; status: "abierto" | "convertido" | "descartado"; reminderSentAt?: string };
export type PasswordReset = { tokenHash: string; email: string; expiresAt: number };
export type MlConnection = { userId: number; nickname: string; accessToken: string; refreshToken: string; expiresAt: number; connectedAt: string; lastOrderPollAt?: string };
export type MarketplaceOrderInput = { orderId: string; status: string; createdAt: string; customer: string; total: number; shippingId?: string; packId?: string; items: { itemId: string; title: string; quantity: number; unitPrice: number }[] };
type Store = { mercadolibre?: MlConnection; books: Book[]; orders: AdminOrder[]; restockRequests: RestockRequest[]; coupons: RewardCoupon[]; promotionCoupons: PromotionCoupon[]; accounts: CustomerAccount[]; siteSettings: SiteSettings; posts: ContentPost[]; subscribers: NewsletterSubscriber[]; campaigns: CampaignDraft[]; carts: AbandonedCart[]; passwordResets: PasswordReset[] };

const defaultSiteSettings: SiteSettings = { promotion: { enabled: false, eyebrow: "PROMOCIÓN", title: "Una buena lectura te espera", description: "Explora novedades y títulos seleccionados por El Diván.", buttonLabel: "Ver catálogo", href: "/catalogo", palette: "navy" }, hero: { title: "El psicoanálisis tiene una biblioteca.", description: "Encuentra libros por etapa del desarrollo, tema clínico, orientación teórica, autor o editorial.", accent: "beige" } };

const storePath = path.join(process.cwd(), "data", "admin-store.json");
const demoOrders: AdminOrder[] = [
  { id: "ED-1048", customer: "Mariana López", email: "mariana@example.com", date: "2026-10-01", total: 1000, paymentStatus: "Pagado", status: "Procesando", tracking: "", carrier: "", address: "Roma Norte, Ciudad de México", items: [{ bookId: "1", title: "Nacemos para siempre", quantity: 1, unitPrice: 480 }, { bookId: "2", title: "Adolescencia, cuerpo y alimentación", quantity: 1, unitPrice: 520 }] },
  { id: "ED-1047", customer: "Diego Ramírez", email: "diego@example.com", date: "2026-09-30", total: 610, paymentStatus: "Pagado", status: "Enviado", tracking: "99MX1047821", carrier: "Estafeta", address: "Centro, Guadalajara, Jalisco", items: [{ bookId: "3", title: "Autismo y clínica infantil", quantity: 1, unitPrice: 610 }] },
  { id: "ED-1046", customer: "Lucía Herrera", email: "lucia@example.com", date: "2026-09-29", total: 885, paymentStatus: "Pendiente", status: "Pendiente", tracking: "", carrier: "", address: "Del Valle, Ciudad de México", items: [{ bookId: "4", title: "Realidad y juego", quantity: 1, unitPrice: 430 }, { bookId: "6", title: "Pareja, familia y vínculos", quantity: 1, unitPrice: 455 }] },
  { id: "ED-1045", customer: "Sofía Castillo", email: "sofia@example.com", date: "2026-09-27", total: 390, paymentStatus: "Pagado", status: "Entregado", tracking: "99MX1045119", carrier: "DHL", address: "Condesa, Ciudad de México", items: [{ bookId: "5", title: "Duelo y pérdida", quantity: 1, unitPrice: 390 }] },
];

function createInitialStore(includeDemoOrders: boolean): Store {
  // Demo books are only seeded in local development; a live shop starts with an empty catalog.
  return { books: includeDemoOrders ? initialBooks : [], orders: includeDemoOrders ? demoOrders : [], restockRequests: [], coupons: [], promotionCoupons: [], accounts: [], siteSettings: defaultSiteSettings, posts: [], subscribers: [], campaigns: [], carts: [], passwordResets: [] };
}

// ---------------------------------------------------------------------------
// Storage layer
//
// The whole shop lives in one JSON document. To keep concurrent requests (two checkouts,
// a payment webhook, an admin edit) from overwriting each other we use optimistic
// concurrency: every read remembers the row `version`, every write only succeeds if the
// version is unchanged, and writers are retried against fresh data on conflict.
// ---------------------------------------------------------------------------
class ConflictError extends Error { constructor() { super("Conflicto de escritura en el almacenamiento."); } }
const versions = new WeakMap<Store, number>();
let schemaReady: Promise<void> | null = null;

function sqlClient() { return neon(process.env.DATABASE_URL!); }
function ensureSchema() {
  schemaReady ||= (async () => {
    const sql = sqlClient();
    await sql`CREATE TABLE IF NOT EXISTS eldivan_app_store (id text PRIMARY KEY, payload jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`;
    await sql`ALTER TABLE eldivan_app_store ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 0`;
    await sql`CREATE TABLE IF NOT EXISTS eldivan_rate_limits (key text PRIMARY KEY, count integer NOT NULL, window_start timestamptz NOT NULL)`;
  })().catch((error) => { schemaReady = null; throw error; });
  return schemaReady;
}
function parsePayload(payload: unknown) { return (typeof payload === "string" ? JSON.parse(payload) : payload) as Store; }

async function ensureDatabaseStore(): Promise<Store> {
  await ensureSchema();
  const sql = sqlClient();
  let rows = await sql`SELECT payload, version FROM eldivan_app_store WHERE id = 'main' LIMIT 1`;
  if (!rows[0]) {
    // Production starts with an empty catalog and never copies demo orders/customers into the live shop.
    await sql`INSERT INTO eldivan_app_store (id, payload) VALUES ('main', ${JSON.stringify(createInitialStore(false))}::jsonb) ON CONFLICT (id) DO NOTHING`;
    rows = await sql`SELECT payload, version FROM eldivan_app_store WHERE id = 'main' LIMIT 1`;
  }
  if (!rows[0]) throw new Error("No se pudo inicializar el almacenamiento de la tienda.");
  const store = parsePayload(rows[0].payload);
  versions.set(store, Number(rows[0].version) || 0);
  return store;
}

async function ensureStore(): Promise<Store> {
  if (process.env.DATABASE_URL) return ensureDatabaseStore();
  // Vercel Functions do not provide a persistent writable project filesystem.
  // Keep the storefront renderable while storage is being connected, but never pretend writes succeeded.
  if (process.env.VERCEL) return createInitialStore(false);
  await mkdir(path.dirname(storePath), { recursive: true });
  try { return JSON.parse(await readFile(storePath, "utf8")) as Store; }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    const initial = createInitialStore(true);
    await writeFile(storePath, JSON.stringify(initial, null, 2), "utf8");
    return initial;
  }
}

async function save(store: Store) {
  if (process.env.DATABASE_URL) {
    await ensureSchema();
    const expected = versions.get(store) ?? 0;
    const rows = await sqlClient()`UPDATE eldivan_app_store SET payload = ${JSON.stringify(store)}::jsonb, version = version + 1, updated_at = now() WHERE id = 'main' AND version = ${expected} RETURNING version`;
    if (!rows[0]) throw new ConflictError();
    versions.set(store, Number(rows[0].version));
    return;
  }
  if (process.env.VERCEL) throw new Error("Conecta Postgres a Vercel para guardar cambios de la tienda.");
  await writeFile(storePath, JSON.stringify(store, null, 2), "utf8");
}

// Local-file mode has no row versions, so writers are simply serialized inside the process.
let fileQueue: Promise<unknown> = Promise.resolve();
async function retryOnConflict<R>(operation: () => Promise<R>): Promise<R> {
  if (!process.env.DATABASE_URL) {
    const run = fileQueue.then(operation, operation);
    fileQueue = run.catch(() => undefined);
    return run;
  }
  for (let attempt = 0; ; attempt++) {
    try { return await operation(); }
    catch (error) {
      if (!(error instanceof ConflictError) || attempt >= 7) throw error;
      await new Promise((resolve) => setTimeout(resolve, 15 + Math.random() * 60 * (attempt + 1)));
    }
  }
}
/** Wraps a read-modify-write function so it re-runs on fresh data if another writer got there first. */
function writer<A extends unknown[], R>(operation: (...args: A) => Promise<R>) { return (...args: A) => retryOnConflict(() => operation(...args)); }

function migrateStore(store: Store): Store {
  store.restockRequests ||= [];
  store.coupons ||= [];
  store.promotionCoupons ||= [];
  store.accounts ||= [];
  store.siteSettings ||= defaultSiteSettings;
  store.posts ||= [];
  store.subscribers ||= [];
  store.campaigns ||= [];
  store.carts ||= [];
  store.passwordResets ||= [];
  store.books = store.books.map((book) => {
    const initialStock = initialBooks.find((initial) => initial.id === book.id)?.stock;
    const stock = Number.isFinite(book.stock) ? Math.max(0, book.stock) : initialStock ?? (book.available ? 8 : 0);
    return { ...book, stock, available: stock > 0 };
  });
  return store;
}
async function readStore() { return migrateStore(await ensureStore()); }
function customerRows(store: Store): AdminCustomer[] {
  const emails = new Map<string, AdminOrder[]>();
  for (const order of store.orders) {
    if (order.channel === "mercadolibre") continue; // compradores de Mercado Libre no son clientes de la tienda
    const key = order.email.trim().toLowerCase();
    emails.set(key, [...(emails.get(key) || []), order]);
  }
  const rows = [...emails.entries()].map(([email, orders]) => {
    const purchasedBooks = orders.filter((o) => o.paymentStatus !== "Reembolsado" && o.status !== "Cancelado").reduce((n, o) => n + o.items.reduce((a, item) => a + item.quantity, 0), 0);
    const completedBooks = orders.filter((o) => o.paymentStatus === "Pagado" && o.status === "Entregado").reduce((n, o) => n + o.items.reduce((a, item) => a + item.quantity, 0), 0);
    const earnedCoupons = store.coupons.filter((coupon) => coupon.email.toLowerCase() === email).length;
    return { email, name: orders[0]?.customer || email, orders: [...orders].sort((a,b) => b.date.localeCompare(a.date)), purchasedBooks, completedBooks, earnedCoupons, nextRewardProgress: completedBooks % 5 };
  });
  for (const account of store.accounts) {
    const existing = rows.find((row) => row.email === account.email);
    if (existing) existing.name = account.name;
    else rows.push({ email: account.email, name: account.name, orders: [], purchasedBooks: 0, completedBooks: 0, earnedCoupons: 0, nextRewardProgress: 0 });
  }
  return rows.sort((a,b) => b.purchasedBooks - a.purchasedBooks);
}
export async function getAdminSnapshot() { const { mercadolibre: _tokens, ...store } = await readStore(); void _tokens; return { ...store, customers: customerRows(store as Store) }; }

async function subscribeNewsletterImpl(email: string, name: string) {
  const store = await readStore(); const normalized = email.trim().toLowerCase();
  const existing = store.subscribers.find((item) => item.email === normalized);
  if (existing) { existing.name = name.trim().slice(0, 100); existing.active = true; existing.consentedAt = new Date().toISOString(); await save(store); return existing; }
  const subscriber: NewsletterSubscriber = { id: randomUUID(), email: normalized, name: name.trim().slice(0, 100), consentedAt: new Date().toISOString(), active: true };
  store.subscribers.unshift(subscriber); await save(store); return subscriber;
}
async function saveCampaignImpl(input: Omit<CampaignDraft, "id" | "createdAt" | "status">) {
  const store = await readStore(); const campaign: CampaignDraft = { ...input, id: randomUUID(), createdAt: new Date().toISOString(), status: "borrador" };
  store.campaigns.unshift(campaign); await save(store); return campaign;
}
async function setSubscriberActiveImpl(id: string, active: boolean) {
  const store = await readStore(); const subscriber = store.subscribers.find((item) => item.id === id);
  if (!subscriber) throw new Error("No se encontró el suscriptor.");
  subscriber.active = active; await save(store); return subscriber;
}
async function recordAbandonedCartImpl(input: Omit<AbandonedCart, "id" | "updatedAt" | "status">) {
  const store = await readStore(); const existing = store.carts.find((item) => item.email === input.email && item.status === "abierto");
  if (existing) { Object.assign(existing, input, { updatedAt: new Date().toISOString() }); await save(store); return existing; }
  const cart: AbandonedCart = { ...input, id: randomUUID(), updatedAt: new Date().toISOString(), status: "abierto" };
  store.carts.unshift(cart); await save(store); return cart;
}
export async function recordCustomerCart(items: { bookId: string; quantity: number }[], email: string, customer: string) {
  const store = await readStore();
  const hydrated = items.flatMap((item) => { const book = store.books.find((entry) => entry.id === item.bookId); return book ? [{ bookId: book.id, title: book.title, quantity: item.quantity, unitPrice: book.price }] : []; });
  if (!hydrated.length) return null;
  return recordAbandonedCart({ email: email.trim().toLowerCase(), customer, items: hydrated, total: hydrated.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0) });
}
export async function getCatalogBooks() { return (await readStore()).books; }
export async function getSiteSettings() { return (await readStore()).siteSettings; }
export async function getPublishedPosts() { return (await readStore()).posts.filter((post) => post.status === "publicado").sort((a,b) => b.updatedAt.localeCompare(a.updatedAt)); }
async function saveSiteSettingsImpl(settings: SiteSettings) { const store = await readStore(); store.siteSettings = settings; await save(store); return store.siteSettings; }

async function createPromotionCouponImpl(input: Omit<PromotionCoupon, "id" | "uses" | "reservedOrderIds" | "createdAt">) {
  const store = await readStore();
  const code = input.code.trim().toUpperCase();
  if (store.coupons.some((coupon) => coupon.code.toUpperCase() === code) || store.promotionCoupons.some((coupon) => coupon.code.toUpperCase() === code)) throw new Error("Ya existe un cupón con ese código.");
  const coupon: PromotionCoupon = { ...input, code, id: randomUUID(), uses: 0, reservedOrderIds: [], createdAt: new Date().toISOString() };
  store.promotionCoupons.unshift(coupon); await save(store); return coupon;
}

async function togglePromotionCouponImpl(id: string, active: boolean) {
  const store = await readStore(); const coupon = store.promotionCoupons.find((item) => item.id === id);
  if (!coupon) throw new Error("No se encontró el cupón.");
  coupon.active = active; await save(store); return coupon;
}

async function saveContentPostImpl(input: Omit<ContentPost, "id" | "createdAt" | "updatedAt"> & { id?: string }) {
  const store = await readStore();
  const slug = input.slug.trim().toLowerCase();
  if (store.posts.some((post) => post.slug === slug && post.id !== input.id)) throw new Error("Ya existe una publicación con ese enlace.");
  const existing = store.posts.find((post) => post.id === input.id);
  const post: ContentPost = { ...input, slug, id: existing?.id || randomUUID(), createdAt: existing?.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() };
  if (existing) store.posts = store.posts.map((item) => item.id === existing.id ? post : item); else store.posts.unshift(post);
  await save(store); return post;
}

async function deleteContentPostImpl(id: string) {
  const store = await readStore(); store.posts = store.posts.filter((post) => post.id !== id); await save(store);
}

export async function getPublishedPost(slug: string) {
  return (await readStore()).posts.find((post) => post.slug === slug && post.status === "publicado") || null;
}
async function saveBookImpl(input: Omit<Book, "id"> & { id?: string }) {
  const store = await readStore();
  const id = input.id || randomUUID();
  const stock = Math.max(0, Math.floor(Number(input.stock) || 0));
  if (store.books.some((item) => item.slug === input.slug && item.id !== id)) throw new Error("Ya existe un libro con ese enlace (slug). Cámbialo para evitar duplicados.");
  const previous = store.books.find((item) => item.id === id);
  const mlItemId = input.mlItemId === undefined ? previous?.mlItemId : input.mlItemId.trim().toUpperCase() || undefined;
  if (mlItemId && store.books.some((item) => item.mlItemId === mlItemId && item.id !== id)) throw new Error("Esa publicación de Mercado Libre ya está vinculada a otro libro.");
  const isbn = input.isbn === undefined ? previous?.isbn : input.isbn.trim() || undefined;
  const { mlSynced: _drop, ...rest } = input; void _drop;
  const book: Book = { ...rest, id, stock, available: stock > 0 };
  if (isbn) book.isbn = isbn; else delete book.isbn;
  if (mlItemId) { book.mlItemId = mlItemId; if (previous?.mlSynced && previous.mlItemId === mlItemId) book.mlSynced = previous.mlSynced; } else delete book.mlItemId;
  const index = store.books.findIndex((item) => item.id === id);
  if (index < 0) store.books.unshift(book); else store.books[index] = book;
  await save(store);
  return book;
}
async function deleteBookImpl(id: string) {
  const store = await readStore();
  if (store.orders.some((order) => order.items.some((item) => item.bookId === id))) throw new Error("Este libro aparece en pedidos y no se puede eliminar.");
  store.books = store.books.filter((book) => book.id !== id);
  await save(store);
}
type OrderChanges = Partial<Pick<AdminOrder, "paymentStatus" | "status" | "tracking" | "carrier" | "note">>;
function applyOrderChanges(store: Store, order: AdminOrder, changes: OrderChanges) {
  const wasPaid = order.paymentStatus === "Pagado";
  Object.assign(order, changes);
  if (order.couponCode) {
    const coupon = store.coupons.find((item) => item.code === order.couponCode);
    if (coupon && order.paymentStatus === "Pagado") { coupon.used = true; delete coupon.reservedOrderId; }
    if (coupon && (order.status === "Cancelado" || order.paymentStatus === "Reembolsado")) { coupon.used = false; delete coupon.reservedOrderId; }
    const promotion = store.promotionCoupons.find((item) => item.code === order.couponCode);
    if (promotion && promotion.reservedOrderIds.includes(order.id) && order.paymentStatus === "Pagado" && order.status !== "Cancelado") {
      promotion.reservedOrderIds = promotion.reservedOrderIds.filter((value) => value !== order.id);
      promotion.uses += 1;
    }
    if (promotion && (order.status === "Cancelado" || order.paymentStatus === "Reembolsado")) {
      const wasReserved = promotion.reservedOrderIds.includes(order.id);
      promotion.reservedOrderIds = promotion.reservedOrderIds.filter((value) => value !== order.id);
      if (!wasReserved && wasPaid && promotion.uses > 0) promotion.uses -= 1;
    }
  }
  if (order.stockReserved && (order.status === "Cancelado" || order.paymentStatus === "Reembolsado")) {
    for (const item of order.items) {
      const book = store.books.find((entry) => entry.id === item.bookId);
      if (book) { book.stock += item.quantity; book.available = book.stock > 0; }
    }
    order.stockReserved = false;
  }
  if (order.paymentStatus === "Pagado" && order.status === "Entregado" && order.channel !== "mercadolibre") {
    const email = order.email.toLowerCase();
    const fulfilled = store.orders.filter((item) => item.email.toLowerCase() === email && item.paymentStatus === "Pagado" && item.status === "Entregado").reduce((n, item) => n + item.items.reduce((a, product) => a + product.quantity, 0), 0);
    const target = Math.floor(fulfilled / 5);
    const current = store.coupons.filter((coupon) => coupon.email.toLowerCase() === email).length;
    for (let milestone = current + 1; milestone <= target; milestone++) {
      const code = `DIVAN10-${randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase()}`;
      store.coupons.push({ id: randomUUID(), code, email, percent: 10, milestone, createdAt: new Date().toISOString(), used: false });
    }
  }
}

function findOrder(store: Store, id: string) {
  const order = store.orders.find((item) => item.id === id);
  if (!order) throw new Error("No se encontró el pedido.");
  return order;
}

async function updateOrderImpl(id: string, changes: Pick<AdminOrder, "paymentStatus" | "status" | "tracking" | "carrier">) {
  const store = await readStore();
  const order = findOrder(store, id);
  applyOrderChanges(store, order, changes);
  await save(store);
  return order;
}

/** Idempotent: called by the payment webhook, which providers may deliver more than once. */
async function markOrderPaidImpl(id: string, payment: { paymentId: string; form?: string }) {
  const store = await readStore();
  const order = findOrder(store, id);
  if (order.paymentStatus === "Pagado") return { order, changed: false };
  const paidAt = new Date().toISOString();
  order.payment = { ...order.payment, provider: "mercadopago", paymentId: payment.paymentId, paidAt, form: payment.form };
  if (order.status === "Cancelado") {
    // The shop cancelled this order (unpaid timeout) but the customer paid anyway: take the stock back if it is still there.
    const enough = order.items.every((item) => (store.books.find((book) => book.id === item.bookId)?.stock ?? 0) >= item.quantity);
    if (enough) {
      for (const item of order.items) { const book = store.books.find((entry) => entry.id === item.bookId)!; book.stock -= item.quantity; book.available = book.stock > 0; }
      order.stockReserved = true;
      applyOrderChanges(store, order, { paymentStatus: "Pagado", status: "Procesando", note: "Pago recibido después de la cancelación automática; se reservaron existencias de nuevo." });
    } else {
      applyOrderChanges(store, order, { paymentStatus: "Pagado", note: "ATENCIÓN: pago recibido después de la cancelación y sin existencias suficientes. Contacta al cliente o reembolsa." });
    }
  } else {
    applyOrderChanges(store, order, { paymentStatus: "Pagado", status: order.status === "Pendiente" ? "Procesando" : order.status });
  }
  await save(store);
  return { order, changed: true };
}

async function setOrderPaymentPreferenceImpl(id: string, preferenceId: string) {
  const store = await readStore(); const order = findOrder(store, id);
  order.payment = { ...order.payment, provider: "mercadopago", preferenceId };
  await save(store); return order;
}

async function setOrderShipmentImpl(id: string, shipment: NonNullable<AdminOrder["shipment"]>, carrier: string, tracking: string) {
  const store = await readStore(); const order = findOrder(store, id);
  order.shipment = shipment; if (carrier) order.carrier = carrier; if (tracking) order.tracking = tracking;
  await save(store); return order;
}

async function setOrderInvoiceImpl(id: string, invoice: NonNullable<AdminOrder["invoice"]>) {
  const store = await readStore(); const order = findOrder(store, id);
  order.invoice = invoice;
  await save(store); return order;
}

export async function getOrderById(id: string) { return (await readStore()).orders.find((order) => order.id === id) || null; }

function expireStaleOrdersInStore(store: Store, hours: number) {
  const cutoff = Date.now() - hours * 3600_000;
  const expired: string[] = [];
  for (const order of store.orders) {
    if (order.paymentStatus !== "Pendiente" || order.status !== "Pendiente" || !order.createdAt) continue;
    if (Date.parse(order.createdAt) > cutoff) continue;
    applyOrderChanges(store, order, { status: "Cancelado", note: "Cancelado automáticamente por falta de pago." });
    expired.push(order.id);
  }
  return expired;
}
/** Releases the stock held by orders that were never paid. */
async function expireStaleOrdersImpl(hours: number) {
  const store = await readStore(); const expired = expireStaleOrdersInStore(store, hours);
  if (expired.length) await save(store);
  return expired;
}

// ---- Password recovery ----
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
async function createPasswordResetImpl(email: string, token: string) {
  const store = await readStore(); const normalized = email.trim().toLowerCase();
  if (!store.accounts.some((account) => account.email === normalized)) return false;
  const now = Date.now();
  store.passwordResets = store.passwordResets.filter((item) => item.expiresAt > now && item.email !== normalized);
  store.passwordResets.push({ tokenHash: sha256(token), email: normalized, expiresAt: now + 3600_000 });
  await save(store); return true;
}
async function consumePasswordResetImpl(token: string, passwordHash: string) {
  const store = await readStore(); const hash = sha256(token);
  const reset = store.passwordResets.find((item) => item.tokenHash === hash && item.expiresAt > Date.now());
  if (!reset) return null;
  const account = store.accounts.find((item) => item.email === reset.email);
  if (!account) return null;
  account.passwordHash = passwordHash;
  store.passwordResets = store.passwordResets.filter((item) => item.email !== reset.email);
  await save(store); return reset.email;
}
export async function peekPasswordReset(token: string) {
  const hash = sha256(token);
  return (await readStore()).passwordResets.some((item) => item.tokenHash === hash && item.expiresAt > Date.now());
}

// ---- Email automation. "Claim" operations mark work as done before it is sent so overlapping runs never send twice. ----
async function claimAbandonedCartRemindersImpl(afterHours: number, maxDays = 7) {
  const store = await readStore(); const now = Date.now(); const claimed: AbandonedCart[] = [];
  for (const cart of store.carts) {
    const age = now - Date.parse(cart.updatedAt);
    if (cart.status !== "abierto" || cart.reminderSentAt || age < afterHours * 3600_000 || age > maxDays * 86400_000) continue;
    cart.reminderSentAt = new Date().toISOString(); claimed.push({ ...cart });
  }
  if (claimed.length) await save(store);
  return claimed;
}
async function claimRestockNotificationsImpl() {
  const store = await readStore(); const claimed: { request: RestockRequest; book: Book }[] = [];
  for (const request of store.restockRequests) {
    const book = store.books.find((item) => item.id === request.bookId);
    if (request.notifiedAt || !book || book.stock < 1) continue;
    request.notifiedAt = new Date().toISOString(); claimed.push({ request: { ...request }, book: { ...book } });
  }
  if (claimed.length) await save(store);
  return claimed;
}
export async function getCampaign(id: string) { return (await readStore()).campaigns.find((campaign) => campaign.id === id) || null; }
export async function listActiveSubscribers() { return (await readStore()).subscribers.filter((subscriber) => subscriber.active); }
async function markCampaignSentImpl(id: string, recipients: number) {
  const store = await readStore(); const campaign = store.campaigns.find((item) => item.id === id);
  if (!campaign) throw new Error("No se encontró la campaña.");
  campaign.status = "enviada"; campaign.sentAt = new Date().toISOString(); campaign.recipients = recipients;
  await save(store); return campaign;
}
async function claimCampaignImpl(id: string) {
  // Moves a draft to "enviada" before sending so a double click cannot send the same campaign twice.
  const store = await readStore(); const campaign = store.campaigns.find((item) => item.id === id);
  if (!campaign) throw new Error("No se encontró la campaña.");
  if (campaign.status === "enviada") throw new Error("Esta campaña ya se envió.");
  campaign.status = "enviada"; campaign.sentAt = new Date().toISOString();
  await save(store); return { ...campaign };
}
async function unsubscribeByEmailImpl(email: string) {
  const store = await readStore(); const subscriber = store.subscribers.find((item) => item.email === email.trim().toLowerCase());
  if (!subscriber || !subscriber.active) return false;
  subscriber.active = false; await save(store); return true;
}

async function addRestockRequestImpl(input: Omit<RestockRequest, "id" | "createdAt">) {
  const store = await readStore();
  if (!store.books.some((book) => book.id === input.bookId)) throw new Error("No se encontró ese título.");
  const duplicate = store.restockRequests.some((item) => item.bookId === input.bookId && item.email.toLowerCase() === input.email.toLowerCase());
  if (!duplicate) store.restockRequests.unshift({ ...input, id: randomUUID(), createdAt: new Date().toISOString() });
  await save(store);
  return { duplicate };
}

/** Adds (or removes, if negative) copies atomically, so two people restocking at once don't overwrite each other. */
async function adjustBookStockImpl(id: string, delta: number) {
  const store = await readStore(); const book = store.books.find((item) => item.id === id);
  if (!book) throw new Error("No se encontró el libro.");
  book.stock = Math.max(0, book.stock + Math.floor(delta)); book.available = book.stock > 0;
  await save(store); return book;
}
async function updateBookStockImpl(id: string, quantity: number) {
  const store = await readStore();
  const book = store.books.find((item) => item.id === id);
  if (!book) throw new Error("No se encontró el libro.");
  book.stock = Math.max(0, Math.floor(quantity));
  book.available = book.stock > 0;
  await save(store);
  return book;
}

async function createCustomerAccountImpl(input: Omit<CustomerAccount, "id" | "createdAt">) {
  const store = await readStore();
  if (store.accounts.some((account) => account.email === input.email)) throw new Error("Ya existe una cuenta con ese correo.");
  const account = { ...input, id: randomUUID(), createdAt: new Date().toISOString() };
  store.accounts.push(account);
  await save(store);
  return account;
}

export async function getCustomerAccount(email: string) {
  const store = await readStore();
  const account = store.accounts.find((item) => item.email === email.toLowerCase());
  if (!account) return null;
  const customer = customerRows(store).find((item) => item.email === account.email);
  return { id: account.id, name: account.name, email: account.email, createdAt: account.createdAt, orders: customer?.orders || [], completedBooks: customer?.completedBooks || 0, earnedCoupons: store.coupons.filter((coupon) => coupon.email.toLowerCase() === account.email).length, nextRewardProgress: customer?.nextRewardProgress || 0, coupons: store.coupons.filter((coupon) => coupon.email.toLowerCase() === account.email) };
}

export async function getCustomerAuth(email: string) {
  const store = await readStore();
  return store.accounts.find((item) => item.email === email.toLowerCase()) || null;
}

export async function validateRewardCoupon(email: string, code: string) {
  const store = await readStore();
  const coupon = store.coupons.find((item) => item.code.toUpperCase() === code.trim().toUpperCase() && item.email.toLowerCase() === email.toLowerCase() && !item.used && !item.reservedOrderId);
  if (coupon) return { code: coupon.code, percent: coupon.percent, type: "reward" as const };
  const today = new Date().toISOString().slice(0, 10);
  const promotion = store.promotionCoupons.find((item) => item.code.toUpperCase() === code.trim().toUpperCase() && item.active && item.startsAt <= today && item.expiresAt >= today && item.uses + item.reservedOrderIds.length < item.usageLimit);
  return promotion ? { code: promotion.code, percent: promotion.percent, type: "promotion" as const } : null;
}

export type CheckoutInput = {
  name: string; email: string;
  shipTo: ShippingAddress;
  shipping: { cost: number; provider: string; service: string; days?: number };
  items: { bookId: string; quantity: number }[];
  couponCode?: string; fiscal?: FiscalData;
};
const addressLine = (a: ShippingAddress) => `${a.street}, ${a.neighborhood}, ${a.city}, ${a.state}, C.P. ${a.postalCode}${a.references ? ` (${a.references})` : ""} · Recibe: ${a.name} · Tel. ${a.phone}`;

/** Resolves cart lines against the live catalog. Prices always come from the server. */
export async function priceCartLines(items: { bookId: string; quantity: number }[]) {
  const store = await readStore();
  if (!items.length || items.length > 30) throw new Error("Tu carrito está vacío o es demasiado grande.");
  const quantities = new Map<string, number>();
  for (const line of items) quantities.set(line.bookId, (quantities.get(line.bookId) || 0) + line.quantity);
  const lines: AdminOrder["items"] = [];
  for (const [bookId, quantity] of quantities) {
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) throw new Error("La cantidad solicitada no es válida.");
    const book = store.books.find((item) => item.id === bookId);
    if (!book || book.stock < quantity) throw new Error(`No hay existencias suficientes de “${book?.title || "un libro"}”.`);
    lines.push({ bookId: book.id, title: book.title, quantity, unitPrice: book.price });
  }
  return lines;
}

async function createCheckoutOrderImpl(input: CheckoutInput) {
  const store = await readStore();
  expireStaleOrdersInStore(store, 24); // frees stock held by abandoned, unpaid orders
  if (!input.items.length || input.items.length > 30) throw new Error("Tu carrito está vacío o es demasiado grande.");
  const quantities = new Map<string, number>();
  for (const line of input.items) quantities.set(line.bookId, (quantities.get(line.bookId) || 0) + line.quantity);
  const orderItems: AdminOrder["items"] = [];
  for (const [bookId, quantity] of quantities) {
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) throw new Error("La cantidad solicitada no es válida.");
    const book = store.books.find((item) => item.id === bookId);
    if (!book || book.stock < quantity) throw new Error(`No hay existencias suficientes de “${book?.title || "un libro"}”.`);
    orderItems.push({ bookId: book.id, title: book.title, quantity, unitPrice: book.price });
  }
  const subtotal = orderItems.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  let coupon: RewardCoupon | undefined;
  let promotion: PromotionCoupon | undefined;
  if (input.couponCode) {
    coupon = store.coupons.find((item) => item.code.toUpperCase() === input.couponCode?.trim().toUpperCase() && item.email.toLowerCase() === input.email.toLowerCase() && !item.used && !item.reservedOrderId);
    if (!coupon) {
      const today = new Date().toISOString().slice(0, 10);
      promotion = store.promotionCoupons.find((item) => item.code.toUpperCase() === input.couponCode?.trim().toUpperCase() && item.active && item.startsAt <= today && item.expiresAt >= today && item.uses + item.reservedOrderIds.length < item.usageLimit);
    }
    if (!coupon && !promotion) throw new Error("Ese cupón no existe, no está vigente, ya se usó o alcanzó su límite.");
  }
  const percent = coupon?.percent ?? promotion?.percent ?? 0;
  const discount = Math.round(subtotal * percent) / 100;
  const shippingCost = Math.max(0, Math.round(input.shipping.cost * 100) / 100);
  const id = `ED-${Date.now().toString().slice(-8)}-${randomUUID().slice(0, 4).toUpperCase()}`;
  for (const line of orderItems) {
    const book = store.books.find((item) => item.id === line.bookId)!;
    book.stock -= line.quantity;
    book.available = book.stock > 0;
  }
  if (coupon) coupon.reservedOrderId = id;
  if (promotion) promotion.reservedOrderIds.push(id);
  const now = new Date();
  const order: AdminOrder = {
    id, customer: input.name, email: input.email, date: now.toISOString().slice(0, 10), createdAt: now.toISOString(),
    total: Math.round((subtotal - discount + shippingCost) * 100) / 100, subtotal, discount, shippingCost,
    couponCode: coupon?.code ?? promotion?.code, couponType: coupon ? "reward" : promotion ? "promotion" : undefined,
    stockReserved: true, paymentStatus: "Pendiente", status: "Pendiente", tracking: "", carrier: "",
    address: addressLine(input.shipTo), shipTo: input.shipTo,
    shippingService: { provider: input.shipping.provider, service: input.shipping.service, days: input.shipping.days },
    fiscal: input.fiscal, items: orderItems,
  };
  store.orders.unshift(order);
  for (const cart of store.carts) if (cart.email === input.email.toLowerCase() && cart.status === "abierto") cart.status = "convertido";
  await save(store);
  return order;
}


// ---- Mercado Libre ----
export async function getMlConnection() { return (await readStore()).mercadolibre || null; }
async function saveMlConnectionImpl(connection: MlConnection | null) {
  const store = await readStore();
  if (connection) store.mercadolibre = connection; else delete store.mercadolibre;
  if (!connection) for (const book of store.books) delete book.mlSynced;
  await save(store);
}
/** Stores refreshed tokens only if nobody else rotated them first (refresh tokens are single-use). */
async function rotateMlTokensImpl(previousRefreshToken: string, tokens: { accessToken: string; refreshToken: string; expiresAt: number }) {
  const store = await readStore();
  if (!store.mercadolibre || store.mercadolibre.refreshToken !== previousRefreshToken) return false;
  Object.assign(store.mercadolibre, tokens);
  await save(store);
  return true;
}
async function touchMlPollImpl(iso: string) { const store = await readStore(); if (!store.mercadolibre) return; store.mercadolibre.lastOrderPollAt = iso; await save(store); }
async function linkBooksToMlImpl(links: { bookId: string; itemId: string; isbn?: string; stock?: number }[]) {
  const store = await readStore(); let linked = 0;
  for (const link of links) {
    const book = store.books.find((item) => item.id === link.bookId);
    if (!book) continue;
    for (const other of store.books) if (other.id !== book.id && other.mlItemId === link.itemId) { delete other.mlItemId; delete other.mlSynced; }
    book.mlItemId = link.itemId;
    if (!book.isbn && link.isbn) book.isbn = link.isbn;
    if (link.stock !== undefined) { book.stock = Math.max(0, Math.floor(link.stock)); book.available = book.stock > 0; book.mlSynced = { stock: book.stock, at: new Date().toISOString() }; } else delete book.mlSynced;
    linked += 1;
  }
  await save(store);
  return linked;
}
async function markMlSyncedImpl(bookId: string, synced: { stock: number; price?: number }) {
  const store = await readStore(); const book = store.books.find((item) => item.id === bookId);
  if (!book) return;
  book.mlSynced = { stock: synced.stock, ...(synced.price !== undefined ? { price: synced.price } : {}), at: new Date().toISOString() };
  await save(store);
}
/** Records a Mercado Libre sale (once) and takes its copies out of the shared stock. Cancelling it on ML puts them back. */
async function upsertMarketplaceOrderImpl(input: MarketplaceOrderInput) {
  const store = await readStore(); const id = `ML-${input.orderId}`;
  const existing = store.orders.find((order) => order.id === id);
  if (existing) {
    if (input.status === "cancelled" && existing.status !== "Cancelado") { applyOrderChanges(store, existing, { status: "Cancelado", note: "Cancelada en Mercado Libre." }); await save(store); return { order: existing, created: false, changed: true }; }
    return { order: existing, created: false, changed: false };
  }
  if (input.status !== "paid") return { order: null, created: false, changed: false };
  let unmatched = false;
  const items = input.items.map((line) => {
    const book = store.books.find((entry) => entry.mlItemId === line.itemId);
    if (book) { book.stock = Math.max(0, book.stock - line.quantity); book.available = book.stock > 0; } else unmatched = true;
    return { bookId: book?.id ?? "", title: book?.title ?? line.title, quantity: line.quantity, unitPrice: line.unitPrice };
  });
  const order: AdminOrder = {
    id, customer: input.customer || "Comprador de Mercado Libre", email: "", date: input.createdAt.slice(0, 10), createdAt: input.createdAt, total: input.total, subtotal: input.total,
    stockReserved: true, paymentStatus: "Pagado", status: "Procesando", tracking: "", carrier: "Mercado Libre", address: "Envío gestionado desde Mercado Libre", channel: "mercadolibre",
    marketplace: { provider: "mercadolibre", orderId: input.orderId, ...(input.shippingId ? { shippingId: input.shippingId } : {}), ...(input.packId ? { packId: input.packId } : {}) }, items,
    ...(unmatched ? { note: "Algún artículo no está vinculado a un libro del catálogo: su stock no se descontó aquí." } : {}),
  };
  store.orders.unshift(order);
  await save(store);
  return { order, created: true, changed: true };
}
export const subscribeNewsletter = writer(subscribeNewsletterImpl);
export const saveCampaign = writer(saveCampaignImpl);
export const setSubscriberActive = writer(setSubscriberActiveImpl);
export const recordAbandonedCart = writer(recordAbandonedCartImpl);
export const saveSiteSettings = writer(saveSiteSettingsImpl);
export const createPromotionCoupon = writer(createPromotionCouponImpl);
export const togglePromotionCoupon = writer(togglePromotionCouponImpl);
export const saveContentPost = writer(saveContentPostImpl);
export const deleteContentPost = writer(deleteContentPostImpl);
export const saveBook = writer(saveBookImpl);
export const deleteBook = writer(deleteBookImpl);
export const addRestockRequest = writer(addRestockRequestImpl);
export const updateBookStock = writer(updateBookStockImpl);
export const createCustomerAccount = writer(createCustomerAccountImpl);

export const updateOrder = writer(updateOrderImpl);
export const markOrderPaid = writer(markOrderPaidImpl);
export const setOrderPaymentPreference = writer(setOrderPaymentPreferenceImpl);
export const setOrderShipment = writer(setOrderShipmentImpl);
export const setOrderInvoice = writer(setOrderInvoiceImpl);
export const expireStaleOrders = writer(expireStaleOrdersImpl);
export const createPasswordReset = writer(createPasswordResetImpl);
export const consumePasswordReset = writer(consumePasswordResetImpl);
export const claimAbandonedCartReminders = writer(claimAbandonedCartRemindersImpl);
export const claimRestockNotifications = writer(claimRestockNotificationsImpl);
export const markCampaignSent = writer(markCampaignSentImpl);
export const claimCampaign = writer(claimCampaignImpl);
export const unsubscribeByEmail = writer(unsubscribeByEmailImpl);
export const createCheckoutOrder = writer(createCheckoutOrderImpl);

// ---- Rate limiting (shared across serverless instances through Postgres; in-memory in local development) ----
const memoryHits = new Map<string, { count: number; start: number }>();
/** Registers one hit and returns how many hits the key has inside the current window. */
export async function hitRateLimit(key: string, windowSeconds: number): Promise<number> {
  if (process.env.DATABASE_URL) {
    await ensureSchema();
    const rows = await sqlClient()`INSERT INTO eldivan_rate_limits (key, count, window_start) VALUES (${key}, 1, now())
      ON CONFLICT (key) DO UPDATE SET
        count = CASE WHEN eldivan_rate_limits.window_start < now() - make_interval(secs => ${windowSeconds}::double precision) THEN 1 ELSE eldivan_rate_limits.count + 1 END,
        window_start = CASE WHEN eldivan_rate_limits.window_start < now() - make_interval(secs => ${windowSeconds}::double precision) THEN now() ELSE eldivan_rate_limits.window_start END
      RETURNING count`;
    return Number(rows[0]?.count) || 1;
  }
  const now = Date.now(); const entry = memoryHits.get(key);
  if (!entry || now - entry.start > windowSeconds * 1000) { memoryHits.set(key, { count: 1, start: now }); return 1; }
  entry.count += 1; return entry.count;
}
export async function purgeRateLimits() {
  if (!process.env.DATABASE_URL) return;
  await ensureSchema(); await sqlClient()`DELETE FROM eldivan_rate_limits WHERE window_start < now() - interval '1 day'`;
}
export const saveMlConnection = writer(saveMlConnectionImpl);
export const rotateMlTokens = writer(rotateMlTokensImpl);
export const touchMlPoll = writer(touchMlPollImpl);
export const linkBooksToMl = writer(linkBooksToMlImpl);
export const markMlSynced = writer(markMlSyncedImpl);
export const upsertMarketplaceOrder = writer(upsertMarketplaceOrderImpl);
export const adjustBookStock = writer(adjustBookStockImpl);
