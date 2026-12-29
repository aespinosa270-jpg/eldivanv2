import "server-only";

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { books as initialBooks } from "@/data/books";
import type { Book } from "@/lib/types";
import { freeShippingStatus } from "@/lib/free-shipping";
import { isbnCandidates, normalizeIsbn } from "@/lib/isbn";
import { planImport, type ImportFields, type ImportRow } from "@/lib/csv-import";
import { defaultMlPricing, sitePriceFromMl, validDiscount, type MlPricingRule } from "@/lib/ml-pricing";
import { isNovelty, noveltyUntil } from "@/lib/novelty";
import { publicName, ratingSummary, REVIEW_LIMITS, type PublicReview, type Review, type ReviewComment, type ReviewStatus, type Testimonial } from "@/lib/reviews";
import type { Congress, CongressDetail, CongressLine, CongressSummary, InventoryBatchInput, InventoryBatchLine, InventoryBatchResult, InventoryBook, InventoryKind, InventoryLineError, InventoryMove } from "@/lib/inventory";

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
  shippingService?: { provider: string; service: string; days?: number; free?: boolean };
  fiscal?: FiscalData;
  payment?: { provider: "mercadopago"; preferenceId?: string; paymentId?: string; paidAt?: string; form?: string; attempt?: PaymentAttempt };
  shipment?: { provider: "skydropx"; shipmentId: string; labelUrl?: string; trackingUrl?: string; createdAt: string; trackingStatus?: TrackingStatus; trackingCheckedAt?: string };
  /** Generación automática de la guía de Skydropx: mismo mecanismo de reintentos que la factura. */
  shipmentJob?: InvoiceJob;
  invoice?: { provider: "facturapi"; invoiceId: string; uuid?: string; createdAt: string; kind?: "cliente" | "publico"; total?: number; series?: string; folio?: number; verificationUrl?: string; emailedAt?: string };
  /** Emisión automática del CFDI: estado, intentos y último error (se reintenta con espera creciente). */
  invoiceJob?: InvoiceJob;
  /** "mercadolibre" = venta hecha en Mercado Libre e importada aquí (sin correo del cliente ni cobro propio). */
  channel?: "web" | "mercadolibre";
  marketplace?: { provider: "mercadolibre"; orderId: string; shippingId?: string; packId?: string };
  /** onDemand: la línea se vendió «bajo pedido» (no apartó existencias; al cancelar no se devuelven). */
  items: { bookId: string; title: string; quantity: number; unitPrice: number; onDemand?: true }[];
};
/** Último intento de pago con la Orders API. Para efectivo/SPEI guarda las instrucciones que se muestran al cliente. */
export type TrackingStatus = "creada" | "en_camino" | "entregado" | "incidencia";
export type InvoiceJob = { status: "emitiendo" | "error" | "requiere_atencion"; attempts: number; lastError?: string; nextAttemptAt?: string; startedAt?: string; updatedAt: string };
export type PaymentAttempt = { mpOrderId: string; kind: string; methodId?: string; status: string; statusDetail?: string; ticketUrl?: string; reference?: string; barcode?: string; expiresAt?: string; at: string };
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
export type ShippingSettings = { freeEnabled: boolean; freeThreshold: number };
export type SiteSettings = { shipping?: ShippingSettings; promotion: { enabled: boolean; eyebrow: string; title: string; description: string; buttonLabel: string; href: string; palette: "navy" | "beige" | "olive" | "rojo" }; hero: { title: string; description: string; accent: "beige" | "olive" | "rose" } };
export type CustomerAccount = { id: string; name: string; email: string; passwordHash: string; createdAt: string };
export type ContentPost = { id: string; kind: "articulo" | "noticia" | "instagram"; title: string; slug: string; excerpt: string; content: string; sourceUrl: string; status: "borrador" | "publicado"; createdAt: string; updatedAt: string };
/**
 * Suscriptor del boletín con doble confirmación: al suscribirse queda «pendiente» (inactivo) hasta abrir el enlace del correo.
 * Los registros anteriores a la doble confirmación no tienen pendingSince ni confirmedAt y conservan su estado.
 */
export type NewsletterSubscriber = { id: string; email: string; name: string; consentedAt: string; active: boolean; pendingSince?: string; confirmedAt?: string };
export type CampaignDraft = { id: string; name: string; kind: "novedades" | "promocion" | "carrito"; subject: string; preheader: string; body: string; status: "borrador" | "enviada"; createdAt: string; sentAt?: string; recipients?: number };
export type AbandonedCart = { id: string; email: string; customer: string; items: { bookId: string; title: string; quantity: number; unitPrice: number }[]; total: number; updatedAt: string; status: "abierto" | "convertido" | "descartado"; reminderSentAt?: string };
export type PasswordReset = { tokenHash: string; email: string; expiresAt: number };
/** Cuenta de administración creada por invitación. La dueña (ADMIN_USERNAME/ADMIN_PASSWORD) no vive aquí. */
export type AdminUser = { id: string; username: string; name: string; passwordHash: string; createdAt: string; invitedBy: string };
/** Invitación de un solo uso: solo se guarda el hash del token que va en el enlace. */
export type AdminInvite = { id: string; tokenHash: string; name: string; createdAt: string; expiresAt: number; invitedBy: string };
/**
 * Ajustes de la integración con Mercado Libre. Viven aparte de la conexión para no perderse al desconectar.
 * itemOverrides: "excluir" = publicación solo de ML (no se importa ni se vincula); "incluir" = se importa aunque sea usada.
 * Sin override, las publicaciones usadas quedan excluidas.
 */
export type MlSettings = { itemOverrides: Record<string, "excluir" | "incluir">; pricing: MlPricingRule };
export const defaultMlSettings = (): MlSettings => ({ itemOverrides: {}, pricing: { ...defaultMlPricing } });
export type MlConnection = { userId: number; nickname: string; accessToken: string; refreshToken: string; expiresAt: number; connectedAt: string; lastOrderPollAt?: string };
export type MarketplaceOrderInput = { orderId: string; status: string; createdAt: string; customer: string; total: number; shippingId?: string; packId?: string; items: { itemId: string; title: string; quantity: number; unitPrice: number }[] };
type Store = { mercadolibre?: MlConnection; mlSettings?: MlSettings; reviews?: Review[]; testimonials?: Testimonial[]; books: Book[]; orders: AdminOrder[]; restockRequests: RestockRequest[]; coupons: RewardCoupon[]; promotionCoupons: PromotionCoupon[]; accounts: CustomerAccount[]; siteSettings: SiteSettings; posts: ContentPost[]; subscribers: NewsletterSubscriber[]; campaigns: CampaignDraft[]; carts: AbandonedCart[]; passwordResets: PasswordReset[]; adminUsers?: AdminUser[]; adminInvites?: AdminInvite[] };

// Envío gratis desde $500 activo por defecto (decisión de la dueña, dic 2026); se puede apagar o cambiar en Promociones.
export const defaultShippingSettings: ShippingSettings = { freeEnabled: true, freeThreshold: 500 };
const defaultSiteSettings: SiteSettings = { shipping: defaultShippingSettings, promotion: { enabled: false, eyebrow: "PROMOCIÓN", title: "Una buena lectura te espera", description: "Explora novedades y títulos seleccionados por El Diván.", buttonLabel: "Ver catálogo", href: "/catalogo", palette: "navy" }, hero: { title: "El psicoanálisis tiene una biblioteca.", description: "Encuentra libros por etapa del desarrollo, tema clínico, orientación teórica, autor o editorial.", accent: "beige" } };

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
// Libros y pedidos viven en tablas propias (una fila por registro, cada una con su `version`);
// el resto de la tienda (cupones, cuentas, ajustes, campañas…) sigue en un documento JSON pequeño.
//
// Cada operación declara qué filas necesita (`Scope`) y solo esas se leen. Al guardar se escriben
// únicamente las filas que cambiaron, en una sola transacción, y cada UPDATE exige que la versión
// no haya cambiado desde la lectura (concurrencia optimista por fila). Si otra petición se adelantó,
// la transacción completa se revierte y la operación se repite con datos frescos. Así dos ventas de
// libros distintos ya no chocan entre sí, y la portada no descarga los pedidos.
// ---------------------------------------------------------------------------
class ConflictError extends Error { constructor() { super("Conflicto de escritura en el almacenamiento."); } }
/** The same inventory batch (idempotency key) was committed by a concurrent request. */
class DuplicateBatchError extends Error {}
export class StoreConstraintError extends Error {}

type RowMeta = { version: number; json: string };
type Snapshot = { mainVersion: number; mainJson: string; books: Map<string, RowMeta>; orders: Map<string, RowMeta> };
const snapshots = new WeakMap<Store, Snapshot>();

/** Qué libros y pedidos cargar. `undefined` = ninguno, "all" = todos. */
export type Scope = {
  books?: "all" | { ids?: string[]; mlItemIds?: string[] };
  orders?: "all" | { ids?: string[]; emails?: string[]; pending?: boolean; bookIds?: string[] };
};
const ALL: Scope = { books: "all", orders: "all" };
const MAIN: Scope = {};

type Query = { text: string; params: unknown[] };
type Sql = {
  query: (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>;
  transaction: (queries: Promise<Record<string, unknown>[]>[]) => Promise<unknown>;
};
function sqlClient(): Sql { return neon(process.env.DATABASE_URL!) as unknown as Sql; }
const q = (text: string, params: unknown[] = []): Query => ({ text, params });
const run = (sql: Sql, query: Query) => sql.query(query.text, query.params);

let schemaReady: Promise<void> | null = null;
function ensureSchema() {
  schemaReady ||= (async () => {
    const sql = sqlClient();
    for (const statement of [
      "CREATE TABLE IF NOT EXISTS eldivan_app_store (id text PRIMARY KEY, payload jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())",
      "ALTER TABLE eldivan_app_store ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 0",
      "CREATE TABLE IF NOT EXISTS eldivan_rate_limits (key text PRIMARY KEY, count integer NOT NULL, window_start timestamptz NOT NULL)",
      "CREATE TABLE IF NOT EXISTS eldivan_books (id text PRIMARY KEY, seq bigserial, slug text NOT NULL UNIQUE, ml_item_id text UNIQUE, payload jsonb NOT NULL, version integer NOT NULL DEFAULT 0, updated_at timestamptz NOT NULL DEFAULT now())",
      "CREATE TABLE IF NOT EXISTS eldivan_orders (id text PRIMARY KEY, email text NOT NULL DEFAULT '', status text NOT NULL, payment_status text NOT NULL, sort_at timestamptz NOT NULL, payload jsonb NOT NULL, version integer NOT NULL DEFAULT 0, updated_at timestamptz NOT NULL DEFAULT now())",
      "CREATE INDEX IF NOT EXISTS eldivan_orders_email ON eldivan_orders (lower(email))",
      "CREATE INDEX IF NOT EXISTS eldivan_orders_pending ON eldivan_orders (sort_at) WHERE payment_status = 'Pendiente' AND status = 'Pendiente'",
      // Aborta la transacción completa cuando una fila cambió desde que se leyó.
      // Inventario por escáner: lotes idempotentes, movimientos (historial de solo inserción) y congresos.
      "CREATE TABLE IF NOT EXISTS eldivan_inventory_batches (key text PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), kind text NOT NULL, congress_id text, result jsonb NOT NULL)",
      "CREATE TABLE IF NOT EXISTS eldivan_inventory_moves (id bigserial PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), batch_key text NOT NULL, kind text NOT NULL, book_id text NOT NULL, title text NOT NULL, quantity integer NOT NULL CHECK (quantity > 0), stock_after integer NOT NULL, unit_price numeric(12,2), congress_id text, actor text, note text)",
      "CREATE INDEX IF NOT EXISTS eldivan_inventory_moves_congress ON eldivan_inventory_moves (congress_id, book_id) WHERE congress_id IS NOT NULL",
      "CREATE INDEX IF NOT EXISTS eldivan_inventory_moves_at ON eldivan_inventory_moves (at DESC, id DESC)",
      "CREATE TABLE IF NOT EXISTS eldivan_congresses (id text PRIMARY KEY, name text NOT NULL, starts_on date, ends_on date, status text NOT NULL DEFAULT 'abierto', note text, created_at timestamptz NOT NULL DEFAULT now(), closed_at timestamptz)",
      // Búsqueda por código de barras: el ISBN guardado, solo dígitos y X.
      "CREATE INDEX IF NOT EXISTS eldivan_books_isbn ON eldivan_books ((upper(regexp_replace(payload->>'isbn', '[^0-9Xx]', '', 'g'))))",
      "CREATE OR REPLACE FUNCTION eldivan_check(ok boolean) RETURNS integer LANGUAGE plpgsql AS $$ BEGIN IF NOT ok THEN RAISE EXCEPTION 'eldivan_conflict'; END IF; RETURN 1; END $$",
    ]) await sql.query(statement);
    await migrateEmbeddedRows(sql);
  })().catch((error) => { schemaReady = null; throw error; });
  return schemaReady;
}

const bookParams = (book: Book) => [book.id, book.slug, book.mlItemId || null, JSON.stringify(book)];
const orderSortAt = (order: AdminOrder) => order.createdAt || `${order.date}T12:00:00.000Z`;
const orderParams = (order: AdminOrder) => [order.id, order.email || "", order.status, order.paymentStatus, orderSortAt(order), JSON.stringify(order)];

/** Una sola vez: mueve los libros y pedidos que vivían dentro del documento JSON a sus tablas. */
async function migrateEmbeddedRows(sql: Sql) {
  const rows = await sql.query("SELECT payload, version FROM eldivan_app_store WHERE id = 'main' LIMIT 1");
  if (!rows[0]) return;
  const payload = parsePayload(rows[0].payload) as Store & { storageVersion?: number };
  if (payload.storageVersion === 2) return;
  const books = payload.books || []; const orders = payload.orders || [];
  const { books: _b, orders: _o, ...rest } = payload; void _b; void _o;
  // Se insertan al revés para que el primer libro del arreglo quede con el `seq` más alto (orden "más nuevo primero").
  const reversedBooks = [...books].reverse();
  try {
    await sql.transaction([
      sql.query("INSERT INTO eldivan_books (id, slug, ml_item_id, payload) SELECT e->>'id', e->>'slug', NULLIF(e->>'mlItemId', ''), e FROM jsonb_array_elements($1::jsonb) WITH ORDINALITY AS t(e, n) ORDER BY n ON CONFLICT (id) DO NOTHING", [JSON.stringify(reversedBooks)]),
      sql.query("INSERT INTO eldivan_orders (id, email, status, payment_status, sort_at, payload) SELECT e->>'id', COALESCE(e->>'email', ''), e->>'status', e->>'paymentStatus', COALESCE((e->>'createdAt')::timestamptz, ((e->>'date') || 'T12:00:00Z')::timestamptz), e FROM jsonb_array_elements($1::jsonb) AS e ON CONFLICT (id) DO NOTHING", [JSON.stringify(orders)]),
      sql.query("WITH u AS (UPDATE eldivan_app_store SET payload = $1::jsonb, version = version + 1, updated_at = now() WHERE id = 'main' AND version = $2 RETURNING 1) SELECT eldivan_check(count(*) = 1) FROM u", [JSON.stringify({ ...rest, storageVersion: 2 }), Number(rows[0].version) || 0]),
    ]);
    console.info(`[almacenamiento] Migrados ${books.length} libros y ${orders.length} pedidos a tablas propias.`);
  } catch (error) {
    if (!isConflict(error)) throw error; // otra instancia migró al mismo tiempo
  }
}

function parsePayload(payload: unknown) { return (typeof payload === "string" ? JSON.parse(payload) : payload) as Store; }
const isConflict = (error: unknown) => String((error as { message?: string })?.message || error).includes("eldivan_conflict");
const isUniqueViolation = (error: unknown) => (error as { code?: string })?.code === "23505" || /duplicate key|unique constraint/i.test(String((error as { message?: string })?.message || ""));

async function loadMain(sql: Sql): Promise<{ store: Store; version: number }> {
  let rows = await sql.query("SELECT payload, version FROM eldivan_app_store WHERE id = 'main' LIMIT 1");
  if (!rows[0]) {
    // Production starts with an empty catalog and never copies demo orders/customers into the live shop.
    const initial = { ...createInitialStore(false), storageVersion: 2 } as Store;
    await sql.query("INSERT INTO eldivan_app_store (id, payload) VALUES ('main', $1::jsonb) ON CONFLICT (id) DO NOTHING", [JSON.stringify(initial)]);
    rows = await sql.query("SELECT payload, version FROM eldivan_app_store WHERE id = 'main' LIMIT 1");
  }
  if (!rows[0]) throw new Error("No se pudo inicializar el almacenamiento de la tienda.");
  return { store: parsePayload(rows[0].payload), version: Number(rows[0].version) || 0 };
}
const jsonList = (values: string[] | undefined) => JSON.stringify([...new Set(values || [])]);
async function loadBooks(sql: Sql, scope: Scope["books"]) {
  if (!scope) return [];
  if (scope === "all") return sql.query("SELECT payload, version FROM eldivan_books ORDER BY seq DESC");
  if (!scope.ids?.length && !scope.mlItemIds?.length) return [];
  return sql.query("SELECT payload, version FROM eldivan_books WHERE id IN (SELECT jsonb_array_elements_text($1::jsonb)) OR ml_item_id IN (SELECT jsonb_array_elements_text($2::jsonb)) ORDER BY seq DESC", [jsonList(scope.ids), jsonList(scope.mlItemIds)]);
}
async function loadOrders(sql: Sql, scope: Scope["orders"]) {
  if (!scope) return [];
  if (scope === "all") return sql.query("SELECT payload, version FROM eldivan_orders ORDER BY sort_at DESC, id DESC");
  if (!scope.ids?.length && !scope.emails?.length && !scope.pending && !scope.bookIds?.length) return [];
  return sql.query(`SELECT payload, version FROM eldivan_orders WHERE id IN (SELECT jsonb_array_elements_text($1::jsonb))
    OR lower(email) IN (SELECT lower(jsonb_array_elements_text($2::jsonb)))
    OR ($3::boolean AND payment_status = 'Pendiente' AND status = 'Pendiente')
    OR EXISTS (SELECT 1 FROM jsonb_array_elements_text($4::jsonb) AS b(id) WHERE payload->'items' @> jsonb_build_array(jsonb_build_object('bookId', b.id)))
    ORDER BY sort_at DESC, id DESC`, [jsonList(scope.ids), jsonList(scope.emails?.filter(Boolean)), Boolean(scope.pending), jsonList(scope.bookIds)]);
}

async function ensureDatabaseStore(scope: Scope): Promise<Store> {
  await ensureSchema();
  const sql = sqlClient();
  const [{ store, version }, bookRows, orderRows] = await Promise.all([loadMain(sql), loadBooks(sql, scope.books), loadOrders(sql, scope.orders)]);
  const snapshot: Snapshot = { mainVersion: version, mainJson: "", books: new Map(), orders: new Map() };
  store.books = bookRows.map((row) => { const book = parsePayload(row.payload) as unknown as Book; snapshot.books.set(book.id, { version: Number(row.version), json: JSON.stringify(book) }); return book; });
  store.orders = orderRows.map((row) => { const order = parsePayload(row.payload) as unknown as AdminOrder; snapshot.orders.set(order.id, { version: Number(row.version), json: JSON.stringify(order) }); return order; });
  snapshot.mainJson = JSON.stringify(mainPart(store));
  snapshots.set(store, snapshot);
  return store;
}
function mainPart(store: Store) { const { books: _b, orders: _o, ...rest } = store; void _b; void _o; return { ...rest, storageVersion: 2 }; }

async function ensureStore(scope: Scope = ALL): Promise<Store> {
  if (process.env.DATABASE_URL) return ensureDatabaseStore(scope);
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

/** Builds the statements for every row that changed since the read. Each one aborts the transaction on a version conflict. */
function diffStatements(store: Store, snapshot: Snapshot): Query[] {
  const statements: Query[] = [];
  const check = (inner: string) => `WITH w AS (${inner} RETURNING 1) SELECT eldivan_check(count(*) = 1) FROM w`;
  const mainJson = JSON.stringify(mainPart(store));
  if (mainJson !== snapshot.mainJson) statements.push(q(check("UPDATE eldivan_app_store SET payload = $1::jsonb, version = version + 1, updated_at = now() WHERE id = 'main' AND version = $2"), [mainJson, snapshot.mainVersion]));
  const seenBooks = new Set<string>();
  for (const book of store.books) {
    seenBooks.add(book.id);
    const before = snapshot.books.get(book.id); const json = JSON.stringify(book);
    if (!before) statements.push(q(check("INSERT INTO eldivan_books (id, slug, ml_item_id, payload) VALUES ($1, $2, $3, $4::jsonb) ON CONFLICT (id) DO NOTHING"), bookParams(book)));
    else if (before.json !== json) statements.push(q(check("UPDATE eldivan_books SET slug = $2, ml_item_id = $3, payload = $4::jsonb, version = version + 1, updated_at = now() WHERE id = $1 AND version = $5"), [...bookParams(book), before.version]));
  }
  for (const [id, before] of snapshot.books) if (!seenBooks.has(id)) statements.push(q(check("DELETE FROM eldivan_books WHERE id = $1 AND version = $2"), [id, before.version]));
  const seenOrders = new Set<string>();
  for (const order of store.orders) {
    seenOrders.add(order.id);
    const before = snapshot.orders.get(order.id); const json = JSON.stringify(order);
    if (!before) statements.push(q(check("INSERT INTO eldivan_orders (id, email, status, payment_status, sort_at, payload) VALUES ($1, $2, $3, $4, $5::timestamptz, $6::jsonb) ON CONFLICT (id) DO NOTHING"), orderParams(order)));
    else if (before.json !== json) statements.push(q(check("UPDATE eldivan_orders SET email = $2, status = $3, payment_status = $4, sort_at = $5::timestamptz, payload = $6::jsonb, version = version + 1, updated_at = now() WHERE id = $1 AND version = $7"), [...orderParams(order), before.version]));
  }
  for (const [id, before] of snapshot.orders) if (!seenOrders.has(id)) statements.push(q(check("DELETE FROM eldivan_orders WHERE id = $1 AND version = $2"), [id, before.version]));
  return statements;
}

/** `extra` statements (inventory history rows…) commit in the same transaction as the changed rows. */
async function save(store: Store, extra: Query[] = []) {
  if (process.env.DATABASE_URL) {
    await ensureSchema();
    const snapshot = snapshots.get(store);
    if (!snapshot) throw new Error("save() recibió una tienda que no se leyó de la base de datos.");
    const statements = [...diffStatements(store, snapshot), ...extra];
    if (!statements.length) return;
    const sql = sqlClient();
    try {
      if (statements.length === 1) await run(sql, statements[0]);
      else await sql.transaction(statements.map((statement) => run(sql, statement)));
    } catch (error) {
      if (isConflict(error)) throw new ConflictError();
      if (isUniqueViolation(error) && /eldivan_inventory_batches/.test(String((error as { message?: string })?.message || ""))) throw new DuplicateBatchError();
      if (isUniqueViolation(error)) throw new StoreConstraintError("Ya existe un libro con ese enlace (slug) o esa publicación de Mercado Libre ya está vinculada a otro libro.");
      throw error;
    }
    // La misma instancia puede volver a guardarse: refresca la instantánea.
    const fresh: Snapshot = { mainVersion: snapshot.mainVersion, mainJson: JSON.stringify(mainPart(store)), books: new Map(), orders: new Map() };
    if (fresh.mainJson !== snapshot.mainJson) fresh.mainVersion += 1;
    for (const book of store.books) { const before = snapshot.books.get(book.id); const json = JSON.stringify(book); fresh.books.set(book.id, { version: before ? before.version + (before.json !== json ? 1 : 0) : 0, json }); }
    for (const order of store.orders) { const before = snapshot.orders.get(order.id); const json = JSON.stringify(order); fresh.orders.set(order.id, { version: before ? before.version + (before.json !== json ? 1 : 0) : 0, json }); }
    snapshots.set(store, fresh);
    return;
  }
  if (process.env.VERCEL) throw new Error("Conecta Postgres a Vercel para guardar cambios de la tienda.");
  await writeFile(storePath, JSON.stringify(store, null, 2), "utf8");
}

/** Light read of one order row, used to work out which other rows an order operation needs. */
async function peekOrder(id: string): Promise<AdminOrder | null> {
  if (!process.env.DATABASE_URL) return (await ensureStore()).orders.find((order) => order.id === id) || null;
  await ensureSchema();
  const rows = await sqlClient().query("SELECT payload FROM eldivan_orders WHERE id = $1", [id]);
  return rows[0] ? parsePayload(rows[0].payload) as unknown as AdminOrder : null;
}
/** Rows needed to change an order: the order, the customer's other orders (loyalty rewards) and the books it holds (stock). */
async function orderScope(id: string): Promise<Scope> {
  const order = await peekOrder(id);
  if (!order) return { orders: { ids: [id] } };
  return { orders: { ids: [id], emails: order.email ? [order.email] : [] }, books: { ids: order.items.map((item) => item.bookId).filter(Boolean) } };
}
async function pendingOrderBookIds(): Promise<string[]> {
  if (!process.env.DATABASE_URL) return [];
  await ensureSchema();
  const rows = await sqlClient().query("SELECT DISTINCT item->>'bookId' AS id FROM eldivan_orders, jsonb_array_elements(payload->'items') AS item WHERE payment_status = 'Pendiente' AND status = 'Pendiente'");
  return rows.map((row) => String(row.id)).filter(Boolean);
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
      if (!(error instanceof ConflictError) || attempt >= 9) throw error;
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
  store.siteSettings.shipping ||= defaultShippingSettings;
  store.posts ||= [];
  store.subscribers ||= [];
  store.campaigns ||= [];
  store.carts ||= [];
  store.passwordResets ||= [];
  store.adminUsers ||= [];
  store.adminInvites ||= [];
  store.reviews ||= [];
  store.testimonials ||= [];
  store.books ||= [];
  store.orders ||= [];
  store.books = store.books.map((book) => {
    const initialStock = initialBooks.find((initial) => initial.id === book.id)?.stock;
    const stock = Number.isFinite(book.stock) ? Math.max(0, book.stock) : initialStock ?? (book.available ? 8 : 0);
    return { ...book, stock, available: stock > 0 };
  });
  return store;
}
async function readStore(scope: Scope = ALL) {
  const store = migrateStore(await ensureStore(scope));
  // Defaults filled in by migrateStore are re-applied on every read, so they must not count as changes to write.
  const snapshot = snapshots.get(store);
  if (snapshot) {
    snapshot.mainJson = JSON.stringify(mainPart(store));
    for (const book of store.books) { const meta = snapshot.books.get(book.id); if (meta) meta.json = JSON.stringify(book); }
    for (const order of store.orders) { const meta = snapshot.orders.get(order.id); if (meta) meta.json = JSON.stringify(order); }
  }
  return store;
}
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
export async function getAdminSnapshot() { const { mercadolibre: _tokens, adminUsers: _users, adminInvites: _invites, ...store } = await readStore(); void _tokens; void _users; void _invites; return { ...store, customers: customerRows(store as Store) }; }

/** Registra la solicitud. Devuelve needsConfirmation=false si ya estaba activo (no se le vuelve a escribir). */
async function subscribeNewsletterImpl(email: string, name: string) {
  const store = await readStore(MAIN); const normalized = email.trim().toLowerCase(); const now = new Date().toISOString();
  const existing = store.subscribers.find((item) => item.email === normalized);
  if (existing?.active) return { subscriber: existing, needsConfirmation: false };
  if (existing) { existing.name = name.trim().slice(0, 100) || existing.name; existing.consentedAt = now; existing.pendingSince = now; await save(store); return { subscriber: existing, needsConfirmation: true }; }
  const subscriber: NewsletterSubscriber = { id: randomUUID(), email: normalized, name: name.trim().slice(0, 100), consentedAt: now, active: false, pendingSince: now };
  store.subscribers.unshift(subscriber); await save(store); return { subscriber, needsConfirmation: true };
}
/** Activa la suscripción desde el enlace del correo de confirmación. */
async function confirmSubscriberImpl(email: string) {
  const store = await readStore(MAIN); const subscriber = store.subscribers.find((item) => item.email === email.trim().toLowerCase());
  if (!subscriber) return false;
  if (subscriber.active) return true;
  if (!subscriber.pendingSince) return false; // se dio de baja después: hay que volver a suscribirse
  subscriber.active = true; subscriber.confirmedAt = new Date().toISOString(); delete subscriber.pendingSince;
  await save(store); return true;
}
async function saveCampaignImpl(input: Omit<CampaignDraft, "id" | "createdAt" | "status">) {
  const store = await readStore(MAIN); const campaign: CampaignDraft = { ...input, id: randomUUID(), createdAt: new Date().toISOString(), status: "borrador" };
  store.campaigns.unshift(campaign); await save(store); return campaign;
}
async function setSubscriberActiveImpl(id: string, active: boolean) {
  const store = await readStore(MAIN); const subscriber = store.subscribers.find((item) => item.id === id);
  if (!subscriber) throw new Error("No se encontró el suscriptor.");
  // La administración puede dar de baja, pero no activar a alguien que no confirmó su correo.
  if (active && subscriber.pendingSince) throw new Error("Esta persona aún no confirma su correo; no se puede activar a mano.");
  subscriber.active = active; await save(store); return subscriber;
}
async function recordAbandonedCartImpl(input: Omit<AbandonedCart, "id" | "updatedAt" | "status">) {
  const store = await readStore(MAIN); const existing = store.carts.find((item) => item.email === input.email && item.status === "abierto");
  if (existing) { Object.assign(existing, input, { updatedAt: new Date().toISOString() }); await save(store); return existing; }
  const cart: AbandonedCart = { ...input, id: randomUUID(), updatedAt: new Date().toISOString(), status: "abierto" };
  store.carts.unshift(cart); await save(store); return cart;
}
export async function recordCustomerCart(items: { bookId: string; quantity: number }[], email: string, customer: string) {
  const store = await readStore({ books: { ids: items.map((item) => item.bookId) } });
  const hydrated = items.flatMap((item) => { const book = store.books.find((entry) => entry.id === item.bookId); return book ? [{ bookId: book.id, title: book.title, quantity: item.quantity, unitPrice: book.price }] : []; });
  if (!hydrated.length) return null;
  return recordAbandonedCart({ email: email.trim().toLowerCase(), customer, items: hydrated, total: hydrated.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0) });
}
/** Only the requested books (shipping sizes, cart pricing) — never the whole catalog. */
export async function getBooksByIds(ids: string[]) { return ids.length ? (await readStore({ books: { ids } })).books : []; }
/** Catálogo con la marca de novedad ya vencida apagada (lo que ve la tienda y el editor). */
export async function getCatalogBooks() { const now = Date.now(); return (await readStore({ books: "all" })).books.map((book) => (book.isNew && !isNovelty(book, now) ? { ...book, isNew: false } : book)); }
/** Catálogo para la tienda: igual que getCatalogBooks, más la calificación de las reseñas aprobadas (misma lectura). */
export async function getStorefrontBooks(): Promise<Book[]> {
  const now = Date.now(); const store = await readStore({ books: "all" });
  const byBook = new Map<string, Review[]>();
  for (const review of store.reviews || []) if (review.status === "aprobada") byBook.set(review.bookId, [...(byBook.get(review.bookId) || []), review]);
  return store.books.map((book) => {
    const rating = ratingSummary(byBook.get(book.id) || []);
    return { ...book, isNew: book.isNew && isNovelty(book, now), ...(rating ? { rating } : {}) };
  });
}
export async function getSiteSettings() { return (await readStore(MAIN)).siteSettings; }
export async function getPublishedPosts() { return (await readStore(MAIN)).posts.filter((post) => post.status === "publicado").sort((a,b) => b.updatedAt.localeCompare(a.updatedAt)); }
async function saveSiteSettingsImpl(settings: SiteSettings) { const store = await readStore(MAIN); store.siteSettings = settings; await save(store); return store.siteSettings; }

async function createPromotionCouponImpl(input: Omit<PromotionCoupon, "id" | "uses" | "reservedOrderIds" | "createdAt">) {
  const store = await readStore(MAIN);
  const code = input.code.trim().toUpperCase();
  if (store.coupons.some((coupon) => coupon.code.toUpperCase() === code) || store.promotionCoupons.some((coupon) => coupon.code.toUpperCase() === code)) throw new Error("Ya existe un cupón con ese código.");
  const coupon: PromotionCoupon = { ...input, code, id: randomUUID(), uses: 0, reservedOrderIds: [], createdAt: new Date().toISOString() };
  store.promotionCoupons.unshift(coupon); await save(store); return coupon;
}

async function togglePromotionCouponImpl(id: string, active: boolean) {
  const store = await readStore(MAIN); const coupon = store.promotionCoupons.find((item) => item.id === id);
  if (!coupon) throw new Error("No se encontró el cupón.");
  coupon.active = active; await save(store); return coupon;
}

async function saveContentPostImpl(input: Omit<ContentPost, "id" | "createdAt" | "updatedAt"> & { id?: string }) {
  const store = await readStore(MAIN);
  const slug = input.slug.trim().toLowerCase();
  if (store.posts.some((post) => post.slug === slug && post.id !== input.id)) throw new Error("Ya existe una publicación con ese enlace.");
  const existing = store.posts.find((post) => post.id === input.id);
  const post: ContentPost = { ...input, slug, id: existing?.id || randomUUID(), createdAt: existing?.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() };
  if (existing) store.posts = store.posts.map((item) => item.id === existing.id ? post : item); else store.posts.unshift(post);
  await save(store); return post;
}

async function deleteContentPostImpl(id: string) {
  const store = await readStore(MAIN); store.posts = store.posts.filter((post) => post.id !== id); await save(store);
}

export async function getPublishedPost(slug: string) {
  return (await readStore(MAIN)).posts.find((post) => post.slug === slug && post.status === "publicado") || null;
}
async function saveBookImpl(input: Omit<Book, "id"> & { id?: string }) {
  const store = await readStore({ books: "all" });
  const id = input.id || randomUUID();
  const stock = Math.max(0, Math.floor(Number(input.stock) || 0));
  if (store.books.some((item) => item.slug === input.slug && item.id !== id)) throw new Error("Ya existe un libro con ese enlace (slug). Cámbialo para evitar duplicados.");
  const previous = store.books.find((item) => item.id === id);
  const mlItemId = input.mlItemId === undefined ? previous?.mlItemId : input.mlItemId.trim().toUpperCase() || undefined;
  if (mlItemId && store.books.some((item) => item.mlItemId === mlItemId && item.id !== id)) throw new Error("Esa publicación de Mercado Libre ya está vinculada a otro libro.");
  const isbn = input.isbn === undefined ? previous?.isbn : input.isbn.trim() || undefined;
  const { mlSynced: _drop, ...rest } = input; void _drop;
  const book: Book = { ...rest, id, stock, available: stock > 0 };
  // Novedad automática: al marcarla (o al dar de alta un libro marcado) dura 30 días.
  const newUntil = noveltyUntil(book, previous);
  if (newUntil) book.newUntil = newUntil; else delete book.newUntil;
  book.createdAt = previous?.createdAt || input.createdAt || new Date().toISOString();
  // Datos de la integración que el editor no maneja: se conservan.
  if (previous) {
    for (const key of ["mlNoSync", "mlPrice", "mlDiscountPct", "mlProductId", "coverSource", "importNotes"] as const) if (input[key] === undefined && previous[key] !== undefined) (book as Record<string, unknown>)[key] = previous[key];
    // Un precio cambiado a mano en el editor deja de seguir la regla de Mercado Libre (no se sobrescribe después).
    if (previous.mlItemId && Number(input.price) !== previous.price && input.mlDiscountPct === undefined) book.mlDiscountPct = null;
  }
  if (isbn) book.isbn = isbn; else delete book.isbn;
  const onDemand = input.onDemand === undefined ? previous?.onDemand : input.onDemand;
  if (onDemand) book.onDemand = true; else delete book.onDemand;
  if (mlItemId) { book.mlItemId = mlItemId; if (previous?.mlSynced && previous.mlItemId === mlItemId) book.mlSynced = previous.mlSynced; } else delete book.mlItemId;
  const index = store.books.findIndex((item) => item.id === id);
  if (index < 0) store.books.unshift(book); else store.books[index] = book;
  await save(store);
  return book;
}
async function deleteBookImpl(id: string) {
  const store = await readStore({ books: { ids: [id] }, orders: { bookIds: [id] } });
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
      if (item.onDemand) continue; // bajo pedido: nunca apartó existencias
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
  const store = await readStore(await orderScope(id));
  const order = findOrder(store, id);
  applyOrderChanges(store, order, changes);
  await save(store);
  return order;
}

/** Idempotent: called by the payment webhook, which providers may deliver more than once. */
async function markOrderPaidImpl(id: string, payment: { paymentId: string; form?: string; attempt?: PaymentAttempt }) {
  const store = await readStore(await orderScope(id));
  const order = findOrder(store, id);
  if (order.paymentStatus === "Pagado") return { order, changed: false };
  const paidAt = new Date().toISOString();
  order.payment = { ...order.payment, provider: "mercadopago", paymentId: payment.paymentId, paidAt, form: payment.form, ...(payment.attempt ? { attempt: payment.attempt } : {}) };
  if (order.status === "Cancelado") {
    // The shop cancelled this order (unpaid timeout) but the customer paid anyway: take the stock back if it is still there.
    const enough = order.items.every((item) => item.onDemand || (store.books.find((book) => book.id === item.bookId)?.stock ?? 0) >= item.quantity);
    if (enough) {
      for (const item of order.items) { if (item.onDemand) continue; const book = store.books.find((entry) => entry.id === item.bookId)!; book.stock -= item.quantity; book.available = book.stock > 0; }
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
  const store = await readStore({ orders: { ids: [id] } }); const order = findOrder(store, id);
  order.payment = { ...order.payment, provider: "mercadopago", preferenceId };
  await save(store); return order;
}

async function recordPaymentAttemptImpl(id: string, attempt: PaymentAttempt) {
  const store = await readStore({ orders: { ids: [id] } }); const order = findOrder(store, id);
  if (order.paymentStatus === "Pagado") return order; // un aviso tardío no debe pisar el pago confirmado
  order.payment = { ...order.payment, provider: "mercadopago", attempt };
  await save(store); return order;
}

async function setOrderShipmentImpl(id: string, shipment: NonNullable<AdminOrder["shipment"]>, carrier: string, tracking: string) {
  const store = await readStore({ orders: { ids: [id] } }); const order = findOrder(store, id);
  order.shipment = shipment; delete order.shipmentJob; if (carrier) order.carrier = carrier; if (tracking) order.tracking = tracking;
  await save(store); return order;
}

async function setOrderInvoiceImpl(id: string, invoice: NonNullable<AdminOrder["invoice"]>) {
  const store = await readStore({ orders: { ids: [id] } }); const order = findOrder(store, id);
  order.invoice = invoice; delete order.invoiceJob;
  await save(store); return order;
}

/** Orders that should have a CFDI: paid in the web shop, not refunded/cancelled, no invoice yet. */
const needsInvoice = (order: AdminOrder) => order.channel !== "mercadolibre" && order.paymentStatus === "Pagado" && order.status !== "Cancelado" && !order.invoice;
/** Orders that should get a Skydropx label: paid web orders with a structured address and no label yet. */
const needsShipment = (order: AdminOrder) => order.channel !== "mercadolibre" && order.paymentStatus === "Pagado" && order.status !== "Cancelado" && Boolean(order.shipTo) && !order.shipment;
type JobKind = "invoice" | "shipment";
const jobField = (kind: JobKind) => kind === "invoice" ? "invoiceJob" as const : "shipmentJob" as const;
const jobNeeded = (kind: JobKind, order: AdminOrder) => kind === "invoice" ? needsInvoice(order) : needsShipment(order);
const JOB_LOCK_MS = 3 * 60_000;

/**
 * Marks an order's background job (CFDI or label) as running so two workers (webhook, cron, admin button) never do it twice.
 * Returns null when there is nothing to do: already done, someone else is on it, or not due yet (unless forced).
 */
async function claimJobImpl(kind: JobKind, id: string, force = false) {
  const store = await readStore({ orders: { ids: [id] } }); const order = findOrder(store, id);
  if (!jobNeeded(kind, order)) return null;
  const field = jobField(kind); const job = order[field]; const now = Date.now();
  if (job?.status === "emitiendo" && job.startedAt && now - Date.parse(job.startedAt) < JOB_LOCK_MS) return null;
  if (!force && job?.status === "requiere_atencion") return null;
  if (!force && job?.status === "error" && job.nextAttemptAt && Date.parse(job.nextAttemptAt) > now) return null;
  const stamp = new Date(now).toISOString();
  order[field] = { ...job, status: "emitiendo", attempts: (job?.attempts || 0) + 1, startedAt: stamp, updatedAt: stamp };
  await save(store); return { ...order };
}
async function failJobImpl(kind: JobKind, id: string, error: string, permanent: boolean, retryInMs: number) {
  const store = await readStore({ orders: { ids: [id] } }); const order = findOrder(store, id);
  if (!jobNeeded(kind, order)) return order;
  const field = jobField(kind); const now = new Date();
  order[field] = { attempts: order[field]?.attempts || 1, status: permanent ? "requiere_atencion" : "error", lastError: error.slice(0, 500), ...(permanent ? {} : { nextAttemptAt: new Date(now.getTime() + retryInMs).toISOString() }), updatedAt: now.toISOString() };
  await save(store); return order;
}
const claimInvoiceJobImpl = (id: string, force = false) => claimJobImpl("invoice", id, force);
const failInvoiceJobImpl = (id: string, error: string, permanent: boolean, retryInMs: number) => failJobImpl("invoice", id, error, permanent, retryInMs);
const claimShipmentJobImpl = (id: string, force = false) => claimJobImpl("shipment", id, force);
const failShipmentJobImpl = (id: string, error: string, permanent: boolean, retryInMs: number) => failJobImpl("shipment", id, error, permanent, retryInMs);
async function setTrackingStatusImpl(id: string, status: TrackingStatus | undefined) {
  const store = await readStore({ orders: { ids: [id] } }); const order = findOrder(store, id);
  if (!order.shipment) return order;
  order.shipment.trackingCheckedAt = new Date().toISOString();
  if (status) order.shipment.trackingStatus = status;
  await save(store); return order;
}
async function markInvoiceEmailedImpl(id: string) {
  const store = await readStore({ orders: { ids: [id] } }); const order = findOrder(store, id);
  if (order.invoice) { order.invoice.emailedAt = new Date().toISOString(); await save(store); }
  return order;
}
/** Paid web orders still waiting for their CFDI whose retry is due (light query: no full catalog). */
export async function listOrdersAwaitingInvoice(limit = 20) { return listOrdersAwaiting("invoice", limit); }
/** Paid web orders still waiting for their Skydropx label whose retry is due. */
export async function listOrdersAwaitingShipment(limit = 20) { return listOrdersAwaiting("shipment", limit); }
async function listOrdersAwaiting(kind: JobKind, limit: number) {
  const store = await readStore(process.env.DATABASE_URL ? { orders: { ids: await paidOrderIdsMissing(kind === "invoice" ? "invoice" : "shipment") } } : { orders: "all" });
  const now = Date.now(); const field = jobField(kind);
  return store.orders.filter((order) => jobNeeded(kind, order) && order[field]?.status !== "requiere_atencion" && (!order[field]?.nextAttemptAt || Date.parse(order[field]!.nextAttemptAt!) <= now)).slice(0, limit);
}
async function paidOrderIdsMissing(key: "invoice" | "shipment"): Promise<string[]> {
  await ensureSchema();
  const rows = await sqlClient().query("SELECT id FROM eldivan_orders WHERE payment_status = 'Pagado' AND status <> 'Cancelado' AND NOT (payload ? $1) AND COALESCE(payload->>'channel', 'web') <> 'mercadolibre' ORDER BY sort_at LIMIT 200", [key]);
  return rows.map((row) => String(row.id));
}
/** Orders with a label whose delivery is not confirmed yet (for tracking refresh). */
export async function listOrdersInTransit(limit = 50) {
  const ids = process.env.DATABASE_URL ? (await (async () => { await ensureSchema(); return (await sqlClient().query("SELECT id FROM eldivan_orders WHERE payment_status = 'Pagado' AND status IN ('Procesando', 'Enviado') AND payload ? 'shipment' ORDER BY sort_at DESC LIMIT $1", [limit])).map((row) => String(row.id)); })()) : null;
  const store = await readStore(ids ? { orders: { ids } } : { orders: "all" });
  return store.orders.filter((order) => order.shipment && order.paymentStatus === "Pagado" && (order.status === "Procesando" || order.status === "Enviado")).slice(0, limit);
}
export async function getOrderById(id: string) { return (await readStore({ orders: { ids: [id] } })).orders.find((order) => order.id === id) || null; }

function expireStaleOrdersInStore(store: Store, hours: number) {
  const cutoff = Date.now() - hours * 3600_000;
  const expired: string[] = [];
  for (const order of store.orders) {
    if (order.paymentStatus !== "Pendiente" || order.status !== "Pendiente" || !order.createdAt) continue;
    if (Date.parse(order.createdAt) > cutoff) continue;
    // Una ficha de OXXO/banco o una CLABE vigente todavía puede pagarse: no se cancela hasta que venza.
    const attempt = order.payment?.attempt;
    if (attempt?.status === "action_required" && attempt.expiresAt && Date.parse(attempt.expiresAt) > Date.now()) continue;
    applyOrderChanges(store, order, { status: "Cancelado", note: "Cancelado automáticamente por falta de pago." });
    expired.push(order.id);
  }
  return expired;
}
/** Releases the stock held by orders that were never paid. */
async function expireStaleOrdersImpl(hours: number) {
  const store = await readStore({ orders: { pending: true }, books: { ids: await pendingOrderBookIds() } }); const expired = expireStaleOrdersInStore(store, hours);
  if (expired.length) await save(store);
  return expired;
}

// ---- Password recovery ----
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
async function createPasswordResetImpl(email: string, token: string) {
  const store = await readStore(MAIN); const normalized = email.trim().toLowerCase();
  if (!store.accounts.some((account) => account.email === normalized)) return false;
  const now = Date.now();
  store.passwordResets = store.passwordResets.filter((item) => item.expiresAt > now && item.email !== normalized);
  store.passwordResets.push({ tokenHash: sha256(token), email: normalized, expiresAt: now + 3600_000 });
  await save(store); return true;
}
async function consumePasswordResetImpl(token: string, passwordHash: string) {
  const store = await readStore(MAIN); const hash = sha256(token);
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
  return (await readStore(MAIN)).passwordResets.some((item) => item.tokenHash === hash && item.expiresAt > Date.now());
}

// ---- Cuentas de administración por invitación ----
const INVITE_DAYS = 7;
export const ADMIN_USERNAME_RULE = /^[a-z0-9][a-z0-9._-]{2,31}$/;
export class AdminAccessError extends Error {}
export async function getAdminUser(id: string) { return (await readStore(MAIN)).adminUsers!.find((user) => user.id === id) || null; }
export async function findAdminUserByUsername(username: string) {
  const normalized = username.trim().toLowerCase();
  return (await readStore(MAIN)).adminUsers!.find((user) => user.username === normalized) || null;
}
/** Lo que ve la dueña en el panel: nunca los hashes. */
export async function listAdminAccess() {
  const store = await readStore(MAIN); const now = Date.now();
  return {
    users: store.adminUsers!.map(({ id, username, name, createdAt, invitedBy }) => ({ id, username, name, createdAt, invitedBy })),
    invites: store.adminInvites!.filter((invite) => invite.expiresAt > now).map(({ id, name, createdAt, expiresAt, invitedBy }) => ({ id, name, createdAt, expiresAt, invitedBy })),
  };
}
async function createAdminInviteImpl(name: string, invitedBy: string, token: string) {
  const clean = name.trim().replace(/\s+/g, " ").slice(0, 80);
  if (!clean) throw new AdminAccessError("Escribe el nombre de la persona que vas a invitar.");
  const store = await readStore(MAIN); const now = Date.now();
  store.adminInvites = store.adminInvites!.filter((invite) => invite.expiresAt > now);
  if (store.adminInvites.length >= 20) throw new AdminAccessError("Hay demasiadas invitaciones pendientes. Cancela alguna antes de crear otra.");
  const invite: AdminInvite = { id: randomUUID(), tokenHash: sha256(token), name: clean, createdAt: new Date(now).toISOString(), expiresAt: now + INVITE_DAYS * 86400_000, invitedBy };
  store.adminInvites.push(invite); await save(store);
  return { id: invite.id, name: invite.name, expiresAt: invite.expiresAt };
}
export async function peekAdminInvite(token: string) {
  const hash = sha256(token);
  const invite = (await readStore(MAIN)).adminInvites!.find((item) => item.tokenHash === hash && item.expiresAt > Date.now());
  return invite ? { name: invite.name, expiresAt: invite.expiresAt } : null;
}
/** Consume la invitación y crea la cuenta. `reserved` = nombres de usuario que no se pueden tomar (el de la dueña). */
async function acceptAdminInviteImpl(token: string, input: { username: string; name: string; passwordHash: string }, reserved: string[] = []) {
  const store = await readStore(MAIN); const hash = sha256(token); const now = Date.now();
  const invite = store.adminInvites!.find((item) => item.tokenHash === hash && item.expiresAt > now);
  if (!invite) throw new AdminAccessError("La invitación ya se usó, se canceló o venció. Pide una nueva.");
  const username = input.username.trim().toLowerCase();
  if (!ADMIN_USERNAME_RULE.test(username)) throw new AdminAccessError("El usuario debe tener de 3 a 32 caracteres: letras minúsculas, números, punto, guion o guion bajo.");
  if (reserved.some((item) => item.trim().toLowerCase() === username) || store.adminUsers!.some((user) => user.username === username)) throw new AdminAccessError("Ese nombre de usuario ya está ocupado. Elige otro.");
  const user: AdminUser = { id: randomUUID(), username, name: input.name.trim().replace(/\s+/g, " ").slice(0, 80) || invite.name, passwordHash: input.passwordHash, createdAt: new Date(now).toISOString(), invitedBy: invite.invitedBy };
  store.adminUsers!.push(user);
  store.adminInvites = store.adminInvites!.filter((item) => item.id !== invite.id && item.expiresAt > now);
  await save(store); return user;
}
async function revokeAdminUserImpl(id: string) {
  const store = await readStore(MAIN); const before = store.adminUsers!.length;
  store.adminUsers = store.adminUsers!.filter((user) => user.id !== id);
  if (store.adminUsers.length === before) throw new AdminAccessError("Esa cuenta ya no existe.");
  await save(store);
}
async function cancelAdminInviteImpl(id: string) {
  const store = await readStore(MAIN);
  store.adminInvites = store.adminInvites!.filter((invite) => invite.id !== id);
  await save(store);
}
export const createAdminInvite = writer(createAdminInviteImpl);
export const acceptAdminInvite = writer(acceptAdminInviteImpl);
export const revokeAdminUser = writer(revokeAdminUserImpl);
export const cancelAdminInvite = writer(cancelAdminInviteImpl);

// ---- Email automation. "Claim" operations mark work as done before it is sent so overlapping runs never send twice. ----
async function claimAbandonedCartRemindersImpl(afterHours: number, maxDays = 7) {
  const store = await readStore(MAIN); const now = Date.now(); const claimed: AbandonedCart[] = [];
  for (const cart of store.carts) {
    const age = now - Date.parse(cart.updatedAt);
    if (cart.status !== "abierto" || cart.reminderSentAt || age < afterHours * 3600_000 || age > maxDays * 86400_000) continue;
    cart.reminderSentAt = new Date().toISOString(); claimed.push({ ...cart });
  }
  if (claimed.length) await save(store);
  return claimed;
}
async function claimRestockNotificationsImpl() {
  const store = await readStore({ books: "all" }); const claimed: { request: RestockRequest; book: Book }[] = [];
  for (const request of store.restockRequests) {
    const book = store.books.find((item) => item.id === request.bookId);
    if (request.notifiedAt || !book || book.stock < 1) continue;
    request.notifiedAt = new Date().toISOString(); claimed.push({ request: { ...request }, book: { ...book } });
  }
  if (claimed.length) await save(store);
  return claimed;
}
export async function getCampaign(id: string) { return (await readStore(MAIN)).campaigns.find((campaign) => campaign.id === id) || null; }
export async function listActiveSubscribers() { return (await readStore(MAIN)).subscribers.filter((subscriber) => subscriber.active); }
async function markCampaignSentImpl(id: string, recipients: number) {
  const store = await readStore(MAIN); const campaign = store.campaigns.find((item) => item.id === id);
  if (!campaign) throw new Error("No se encontró la campaña.");
  campaign.status = "enviada"; campaign.sentAt = new Date().toISOString(); campaign.recipients = recipients;
  await save(store); return campaign;
}
async function claimCampaignImpl(id: string) {
  // Moves a draft to "enviada" before sending so a double click cannot send the same campaign twice.
  const store = await readStore(MAIN); const campaign = store.campaigns.find((item) => item.id === id);
  if (!campaign) throw new Error("No se encontró la campaña.");
  if (campaign.status === "enviada") throw new Error("Esta campaña ya se envió.");
  campaign.status = "enviada"; campaign.sentAt = new Date().toISOString();
  await save(store); return { ...campaign };
}
async function unsubscribeByEmailImpl(email: string) {
  const store = await readStore(MAIN); const subscriber = store.subscribers.find((item) => item.email === email.trim().toLowerCase());
  if (!subscriber || (!subscriber.active && !subscriber.pendingSince)) return false;
  subscriber.active = false; delete subscriber.pendingSince; await save(store); return true;
}

async function addRestockRequestImpl(input: Omit<RestockRequest, "id" | "createdAt">) {
  const store = await readStore({ books: { ids: [input.bookId] } });
  if (!store.books.some((book) => book.id === input.bookId)) throw new Error("No se encontró ese título.");
  const duplicate = store.restockRequests.some((item) => item.bookId === input.bookId && item.email.toLowerCase() === input.email.toLowerCase());
  if (!duplicate) store.restockRequests.unshift({ ...input, id: randomUUID(), createdAt: new Date().toISOString() });
  await save(store);
  return { duplicate };
}

/** Adds (or removes, if negative) copies atomically, so two people restocking at once don't overwrite each other. */
async function adjustBookStockImpl(id: string, delta: number) {
  const store = await readStore({ books: { ids: [id] } }); const book = store.books.find((item) => item.id === id);
  if (!book) throw new Error("No se encontró el libro.");
  book.stock = Math.max(0, book.stock + Math.floor(delta)); book.available = book.stock > 0;
  await save(store); return book;
}
async function updateBookStockImpl(id: string, quantity: number) {
  const store = await readStore({ books: { ids: [id] } });
  const book = store.books.find((item) => item.id === id);
  if (!book) throw new Error("No se encontró el libro.");
  book.stock = Math.max(0, Math.floor(quantity));
  book.available = book.stock > 0;
  await save(store);
  return book;
}

async function createCustomerAccountImpl(input: Omit<CustomerAccount, "id" | "createdAt">) {
  const store = await readStore(MAIN);
  if (store.accounts.some((account) => account.email === input.email)) throw new Error("Ya existe una cuenta con ese correo.");
  const account = { ...input, id: randomUUID(), createdAt: new Date().toISOString() };
  store.accounts.push(account);
  await save(store);
  return account;
}

export async function getCustomerAccount(email: string) {
  const store = await readStore({ orders: { emails: [email] } });
  const account = store.accounts.find((item) => item.email === email.toLowerCase());
  if (!account) return null;
  const customer = customerRows(store).find((item) => item.email === account.email);
  return { id: account.id, name: account.name, email: account.email, createdAt: account.createdAt, orders: customer?.orders || [], completedBooks: customer?.completedBooks || 0, earnedCoupons: store.coupons.filter((coupon) => coupon.email.toLowerCase() === account.email).length, nextRewardProgress: customer?.nextRewardProgress || 0, coupons: store.coupons.filter((coupon) => coupon.email.toLowerCase() === account.email) };
}

export async function getCustomerAuth(email: string) {
  const store = await readStore(MAIN);
  return store.accounts.find((item) => item.email === email.toLowerCase()) || null;
}

export async function validateRewardCoupon(email: string, code: string) {
  const store = await readStore(MAIN);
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
  const store = await readStore({ books: { ids: items.map((item) => item.bookId) } });
  if (!items.length || items.length > 30) throw new Error("Tu carrito está vacío o es demasiado grande.");
  const quantities = new Map<string, number>();
  for (const line of items) quantities.set(line.bookId, (quantities.get(line.bookId) || 0) + line.quantity);
  const lines: AdminOrder["items"] = [];
  for (const [bookId, quantity] of quantities) {
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) throw new Error("La cantidad solicitada no es válida.");
    const book = store.books.find((item) => item.id === bookId);
    if (!book || (!book.onDemand && book.stock < quantity)) throw new Error(`No hay existencias suficientes de “${book?.title || "un libro"}”.`);
    lines.push({ bookId: book.id, title: book.title, quantity, unitPrice: book.price, ...(book.onDemand ? { onDemand: true as const } : {}) });
  }
  return lines;
}

async function createCheckoutOrderImpl(input: CheckoutInput) {
  const store = await readStore({ books: { ids: [...input.items.map((item) => item.bookId), ...(await pendingOrderBookIds())] }, orders: { pending: true } });
  expireStaleOrdersInStore(store, 24); // frees stock held by abandoned, unpaid orders
  if (!input.items.length || input.items.length > 30) throw new Error("Tu carrito está vacío o es demasiado grande.");
  const quantities = new Map<string, number>();
  for (const line of input.items) quantities.set(line.bookId, (quantities.get(line.bookId) || 0) + line.quantity);
  const orderItems: AdminOrder["items"] = [];
  for (const [bookId, quantity] of quantities) {
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) throw new Error("La cantidad solicitada no es válida.");
    const book = store.books.find((item) => item.id === bookId);
    if (!book || (!book.onDemand && book.stock < quantity)) throw new Error(`No hay existencias suficientes de “${book?.title || "un libro"}”.`);
    orderItems.push({ bookId: book.id, title: book.title, quantity, unitPrice: book.price, ...(book.onDemand ? { onDemand: true as const } : {}) });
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
  // Envío gratis desde el monto configurado en Administración (sobre libros ya con descuento). Se decide aquí, en el servidor.
  const free = freeShippingStatus(store.siteSettings.shipping, subtotal - discount).applies;
  const shippingCost = free ? 0 : Math.max(0, Math.round(input.shipping.cost * 100) / 100);
  const id = `ED-${Date.now().toString().slice(-8)}-${randomUUID().slice(0, 4).toUpperCase()}`;
  for (const line of orderItems) {
    if (line.onDemand) continue; // bajo pedido: no descuenta existencias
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
    shippingService: { provider: input.shipping.provider, service: input.shipping.service, days: input.shipping.days, ...(free ? { free: true } : {}) },
    fiscal: input.fiscal, items: orderItems,
  };
  store.orders.unshift(order);
  for (const cart of store.carts) if (cart.email === input.email.toLowerCase() && cart.status === "abierto") cart.status = "convertido";
  await save(store);
  return order;
}


// ---- Mercado Libre ----
export async function getMlConnection() { return (await readStore(MAIN)).mercadolibre || null; }
async function saveMlConnectionImpl(connection: MlConnection | null) {
  const store = await readStore(connection ? MAIN : { books: "all" });
  if (connection) store.mercadolibre = connection; else delete store.mercadolibre;
  if (!connection) for (const book of store.books) delete book.mlSynced;
  await save(store);
}
/** Stores refreshed tokens only if nobody else rotated them first (refresh tokens are single-use). */
async function rotateMlTokensImpl(previousRefreshToken: string, tokens: { accessToken: string; refreshToken: string; expiresAt: number }) {
  const store = await readStore(MAIN);
  if (!store.mercadolibre || store.mercadolibre.refreshToken !== previousRefreshToken) return false;
  Object.assign(store.mercadolibre, tokens);
  await save(store);
  return true;
}
export async function getMlSettings(): Promise<MlSettings> {
  const stored = (await readStore(MAIN)).mlSettings;
  return { ...defaultMlSettings(), ...stored, pricing: { ...defaultMlPricing, ...stored?.pricing } };
}
async function saveMlPricingImpl(pricing: MlPricingRule) {
  if (typeof pricing.enabled !== "boolean" || !validDiscount(pricing.discountPct)) throw new Error("El porcentaje debe estar entre 0 y 50.");
  const store = await readStore(MAIN); store.mlSettings = { ...defaultMlSettings(), ...store.mlSettings, pricing: { enabled: pricing.enabled, discountPct: pricing.discountPct } };
  await save(store); return store.mlSettings.pricing;
}
async function setMlItemOverrideImpl(itemId: string, value: "excluir" | "incluir" | null) {
  const store = await readStore(MAIN); const settings = { ...defaultMlSettings(), ...store.mlSettings };
  const overrides = { ...settings.itemOverrides };
  if (value) overrides[itemId] = value; else delete overrides[itemId];
  store.mlSettings = { ...settings, itemOverrides: overrides }; await save(store);
}
/** Opciones de un libro vinculado: sincronizar o no sus existencias, y su regla de precio. */
async function setBookMlOptionsImpl(bookId: string, options: { noSync?: boolean; discountPct?: number | null | "general" }) {
  const store = await readStore({ books: { ids: [bookId] } }); const book = store.books.find((item) => item.id === bookId);
  if (!book) throw new Error("No encontramos ese libro.");
  if (options.noSync !== undefined) { if (options.noSync) book.mlNoSync = true; else { delete book.mlNoSync; delete book.mlSynced; } }
  if (options.discountPct !== undefined) {
    if (options.discountPct === "general") delete book.mlDiscountPct;
    else if (options.discountPct === null || validDiscount(options.discountPct)) book.mlDiscountPct = options.discountPct;
    else throw new Error("El porcentaje debe estar entre 0 y 50.");
  }
  await save(store); return book;
}

export type MlImportDraft = Omit<Book, "id" | "slug" | "price" | "available"> & { mlItemId: string; mlPrice: number };
export type MlImportResult = { created: { id: string; title: string; itemId: string }[]; skipped: { itemId: string; title: string; reason: string }[] };
const slugify = (value: string) => value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 80) || "libro";
/**
 * Da de alta en la tienda publicaciones de Mercado Libre. Nunca duplica: salta las que ya están vinculadas,
 * las excluidas (solo ML) y las que comparten ISBN con un libro existente (esas se vinculan, no se importan).
 */
async function importMlBooksImpl(drafts: MlImportDraft[]): Promise<MlImportResult> {
  const store = await readStore({ books: "all" }); const settings = { ...defaultMlSettings(), ...store.mlSettings };
  const pricing = { ...defaultMlPricing, ...settings.pricing };
  const slugs = new Set(store.books.map((book) => book.slug)); const linked = new Set(store.books.map((book) => book.mlItemId).filter(Boolean));
  const isbns = new Set(store.books.map((book) => normalizeIsbn(book.isbn)).filter(Boolean));
  const result: MlImportResult = { created: [], skipped: [] }; const now = new Date().toISOString();
  for (const draft of drafts) {
    const itemId = draft.mlItemId.trim().toUpperCase(); const isbn = normalizeIsbn(draft.isbn);
    if (linked.has(itemId)) { result.skipped.push({ itemId, title: draft.title, reason: "Ya está en la tienda." }); continue; }
    if (settings.itemOverrides[itemId] === "excluir") { result.skipped.push({ itemId, title: draft.title, reason: "Marcada como solo Mercado Libre." }); continue; }
    if (isbn && isbns.has(isbn)) { result.skipped.push({ itemId, title: draft.title, reason: "Ya existe un libro con ese ISBN: vincúlalo en «Buscar coincidencias»." }); continue; }
    let slug = slugify(draft.title); for (let n = 2; slugs.has(slug); n += 1) slug = `${slugify(draft.title).slice(0, 74)}-${n}`;
    const stock = Math.max(0, Math.floor(Number(draft.stock) || 0));
    const book: Book = { ...draft, id: randomUUID(), slug, mlItemId: itemId, stock, available: stock > 0, price: sitePriceFromMl(draft.mlPrice, pricing, undefined) ?? draft.mlPrice, mlSynced: { stock, at: now }, createdAt: now, isNew: false };
    if (!book.isbn) delete book.isbn;
    store.books.unshift(book); slugs.add(slug); linked.add(itemId); if (isbn) isbns.add(isbn);
    result.created.push({ id: book.id, title: book.title, itemId });
  }
  if (result.created.length) await save(store);
  return result;
}
/** Guarda el precio actual de ML de los libros vinculados y, si la regla está activa, recalcula el precio de la tienda. */
async function refreshMlPricesImpl(prices: { itemId: string; price: number }[]) {
  const store = await readStore({ books: { mlItemIds: prices.map((entry) => entry.itemId) } }); const settings = { ...defaultMlSettings(), ...store.mlSettings };
  const pricing = { ...defaultMlPricing, ...settings.pricing }; let seen = 0; let repriced = 0;
  for (const { itemId, price } of prices) {
    const book = store.books.find((item) => item.mlItemId === itemId);
    if (!book || !(price > 0)) continue;
    book.mlPrice = price; seen += 1;
    const next = sitePriceFromMl(price, pricing, book.mlDiscountPct);
    if (next !== undefined && next !== book.price) { book.price = next; repriced += 1; }
  }
  await save(store);
  return { seen, repriced };
}
/** Borra varios libros de una vez (p. ej. productos de prueba). Los que aparecen en pedidos no se borran. */
export async function deleteBooks(ids: string[]) {
  const deleted: string[] = []; const kept: { id: string; reason: string }[] = [];
  for (const id of [...new Set(ids)].slice(0, 500)) {
    try { await deleteBook(id); deleted.push(id); } catch (error) { kept.push({ id, reason: error instanceof Error ? error.message : "No se pudo borrar." }); }
  }
  return { deleted, kept };
}
// ---- Reseñas, comentarios y testimonios ----
/** Pedidos que cuentan como compra verificada: pagados, no cancelados y ya enviados o entregados. */
const verifiedPurchase = (order: AdminOrder) => order.paymentStatus === "Pagado" && order.status !== "Cancelado" && (order.status === "Enviado" || order.status === "Entregado");

/** Libros que esta cuenta compró y aún puede reseñar (o corregir mientras su reseña no esté aprobada). */
export async function getReviewableBooks(email: string) {
  const normalized = email.trim().toLowerCase();
  const store = await readStore({ orders: { emails: [normalized] } });
  const bought = new Map<string, { bookId: string; orderId: string; title: string }>();
  for (const order of store.orders) if (order.email.toLowerCase() === normalized && verifiedPurchase(order)) for (const item of order.items) if (item.bookId && !bought.has(item.bookId)) bought.set(item.bookId, { bookId: item.bookId, orderId: order.id, title: item.title });
  const mine = (store.reviews || []).filter((review) => review.email === normalized);
  return [...bought.values()].map((entry) => ({ ...entry, review: mine.find((review) => review.bookId === entry.bookId) || null }));
}

/** Lo que la ficha necesita saber de quien la visita: su reseña de este libro y si su compra está verificada. */
export async function getReviewerState(email: string, bookId: string) {
  const normalized = email.trim().toLowerCase();
  const store = await readStore({ orders: { emails: [normalized] } });
  return {
    verified: store.orders.some((order) => order.email.toLowerCase() === normalized && verifiedPurchase(order) && order.items.some((item) => item.bookId === bookId)),
    review: (store.reviews || []).find((review) => review.email === normalized && review.bookId === bookId) || null,
  };
}

/** Guarda la reseña como pendiente de moderación. Una por libro y cuenta; si la cuenta compró el libro, queda como compra verificada. */
async function submitReviewImpl(input: { email: string; name: string; bookId: string; rating: number; title?: string; body: string }) {
  const email = input.email.trim().toLowerCase();
  const store = await readStore({ orders: { emails: [email] }, books: { ids: [input.bookId] } });
  const order = store.orders.find((item) => item.email.toLowerCase() === email && verifiedPurchase(item) && item.items.some((line) => line.bookId === input.bookId));
  if (!store.books.some((book) => book.id === input.bookId)) throw new Error("Ese libro ya no está en el catálogo.");
  store.reviews ||= [];
  const existing = store.reviews.find((review) => review.email === email && review.bookId === input.bookId);
  const now = new Date().toISOString();
  if (existing?.status === "aprobada") throw new Error("Ya publicaste tu reseña de este libro. Gracias.");
  const review: Review = { id: existing?.id || randomUUID(), bookId: input.bookId, ...(order ? { orderId: order.id } : {}), email, displayName: publicName(input.name), rating: input.rating, ...(input.title ? { title: input.title } : {}), body: input.body, status: "pendiente", createdAt: existing?.createdAt || now, ...(existing ? { updatedAt: now } : {}) };
  if (existing) store.reviews[store.reviews.indexOf(existing)] = review; else store.reviews.unshift(review);
  await save(store);
  return review;
}
async function moderateReviewImpl(id: string, changes: { status?: ReviewStatus; reply?: string | null }) {
  const store = await readStore(MAIN); const review = (store.reviews || []).find((item) => item.id === id);
  if (!review) throw new Error("No encontramos esa reseña.");
  if (changes.status) { review.status = changes.status; review.moderatedAt = new Date().toISOString(); }
  if (changes.reply !== undefined) { const reply = (changes.reply || "").trim().slice(0, REVIEW_LIMITS.reply); if (reply) review.reply = reply; else delete review.reply; }
  await save(store); return review;
}
async function deleteReviewImpl(id: string) {
  const store = await readStore(MAIN); const before = (store.reviews || []).length;
  store.reviews = (store.reviews || []).filter((item) => item.id !== id);
  if (store.reviews.length === before) throw new Error("No encontramos esa reseña.");
  await save(store);
}
const publishedReview = (store: Store, id: string) => {
  const review = (store.reviews || []).find((item) => item.id === id && item.status === "aprobada");
  if (!review) throw new Error("Esa reseña ya no está publicada.");
  return review;
};
/** Marca o desmarca una reseña como útil: un voto por cuenta y nadie vota la suya. Devuelve el total. */
async function setReviewHelpfulImpl(email: string, reviewId: string, helpful: boolean) {
  const store = await readStore(MAIN); const review = publishedReview(store, reviewId);
  const normalized = email.trim().toLowerCase(); const voter = sha256(normalized);
  if (review.email === normalized) throw new Error("No puedes votar tu propia reseña.");
  const others = (review.helpful || []).filter((item) => item !== voter);
  review.helpful = helpful ? [...others, voter] : others;
  await save(store); return review.helpful.length;
}
/** Comentario en una reseña publicada; queda pendiente de moderación. */
async function addReviewCommentImpl(input: { email: string; name: string; reviewId: string; body: string }) {
  const store = await readStore(MAIN); const review = publishedReview(store, input.reviewId);
  const email = input.email.trim().toLowerCase(); review.comments ||= [];
  if (review.comments.filter((item) => item.email === email && item.status === "pendiente").length >= 3) throw new Error("Ya tienes comentarios en revisión en esta reseña. Espera a que los publiquemos.");
  const comment: ReviewComment = { id: randomUUID(), email, displayName: publicName(input.name), body: input.body, status: "pendiente", createdAt: new Date().toISOString() };
  review.comments.push(comment); await save(store);
  return { comment, bookId: review.bookId };
}
/** Publica, rechaza o borra (status = null) un comentario. Devuelve la reseña completa. */
async function moderateReviewCommentImpl(reviewId: string, commentId: string, status: ReviewStatus | null) {
  const store = await readStore(MAIN); const review = (store.reviews || []).find((item) => item.id === reviewId);
  const comment = review?.comments?.find((item) => item.id === commentId);
  if (!review || !comment) throw new Error("No encontramos ese comentario.");
  if (status) comment.status = status; else review.comments = review.comments!.filter((item) => item !== comment);
  await save(store); return review;
}
const toPublic = (review: Review, viewer: string): PublicReview => ({
  id: review.id, displayName: review.displayName, rating: review.rating, ...(review.title ? { title: review.title } : {}), body: review.body, createdAt: review.createdAt, ...(review.reply ? { reply: review.reply } : {}),
  verified: Boolean(review.orderId), helpful: review.helpful?.length || 0,
  comments: (review.comments || []).filter((item) => item.status === "aprobada").map(({ id, displayName, body, createdAt }) => ({ id, displayName, body, createdAt })),
  mine: Boolean(viewer) && review.email === viewer, voted: Boolean(viewer) && Boolean(review.helpful?.includes(sha256(viewer))),
});
/** Reseñas aprobadas de un libro, sin datos privados. `viewerEmail` solo sirve para marcar cuáles son suyas o ya votó. */
export async function getApprovedReviews(bookId: string, viewerEmail = "") {
  const viewer = viewerEmail.trim().toLowerCase();
  return ((await readStore(MAIN)).reviews || []).filter((review) => review.bookId === bookId && review.status === "aprobada").sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((review) => toPublic(review, viewer));
}

async function saveTestimonialImpl(input: { id?: string; quote: string; author: string; role?: string; visible: boolean }) {
  const quote = input.quote.trim().slice(0, REVIEW_LIMITS.quote); const author = input.author.trim().slice(0, REVIEW_LIMITS.author); const role = input.role?.trim().slice(0, REVIEW_LIMITS.role);
  if (quote.length < 10 || author.length < 2) throw new Error("Escribe el testimonio y el nombre de quien lo dio.");
  const store = await readStore(MAIN); store.testimonials ||= [];
  const existing = input.id ? store.testimonials.find((item) => item.id === input.id) : undefined;
  const testimonial: Testimonial = { id: existing?.id || randomUUID(), quote, author, ...(role ? { role } : {}), visible: Boolean(input.visible), createdAt: existing?.createdAt || new Date().toISOString() };
  if (existing) store.testimonials[store.testimonials.indexOf(existing)] = testimonial; else store.testimonials.unshift(testimonial);
  await save(store); return testimonial;
}
async function deleteTestimonialImpl(id: string) {
  const store = await readStore(MAIN); store.testimonials = (store.testimonials || []).filter((item) => item.id !== id); await save(store);
}
export async function getVisibleTestimonials() { return ((await readStore(MAIN)).testimonials || []).filter((item) => item.visible); }

async function touchMlPollImpl(iso: string) { const store = await readStore(MAIN); if (!store.mercadolibre) return; store.mercadolibre.lastOrderPollAt = iso; await save(store); }
async function linkBooksToMlImpl(links: { bookId: string; itemId: string; isbn?: string; stock?: number }[]) {
  const store = await readStore({ books: { ids: links.map((link) => link.bookId), mlItemIds: links.map((link) => link.itemId) } }); let linked = 0;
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
  const store = await readStore({ books: { ids: [bookId] } }); const book = store.books.find((item) => item.id === bookId);
  if (!book) return;
  book.mlSynced = { stock: synced.stock, ...(synced.price !== undefined ? { price: synced.price } : {}), at: new Date().toISOString() };
  await save(store);
}
/** Records a Mercado Libre sale (once) and takes its copies out of the shared stock. Cancelling it on ML puts them back. */
async function upsertMarketplaceOrderImpl(input: MarketplaceOrderInput) {
  const store = await readStore({ orders: { ids: [`ML-${input.orderId}`] }, books: { ids: (await peekOrder(`ML-${input.orderId}`))?.items.map((item) => item.bookId).filter(Boolean) || [], mlItemIds: input.items.map((line) => line.itemId) } }); const id = `ML-${input.orderId}`;
  const existing = store.orders.find((order) => order.id === id);
  if (existing) {
    if (input.status === "cancelled" && existing.status !== "Cancelado") { applyOrderChanges(store, existing, { status: "Cancelado", note: "Cancelada en Mercado Libre." }); await save(store); return { order: existing, created: false, changed: true }; }
    return { order: existing, created: false, changed: false };
  }
  if (input.status !== "paid") return { order: null, created: false, changed: false };
  let unmatched = false;
  const items = input.items.map((line) => {
    const book = store.books.find((entry) => entry.mlItemId === line.itemId);
    if (book && !book.mlNoSync) { book.stock = Math.max(0, book.stock - line.quantity); book.available = book.stock > 0; } else if (!book) unmatched = true;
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
export const confirmSubscriber = writer(confirmSubscriberImpl);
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
export const recordPaymentAttempt = writer(recordPaymentAttemptImpl);
export const setOrderShipment = writer(setOrderShipmentImpl);
export const setOrderInvoice = writer(setOrderInvoiceImpl);
export const claimInvoiceJob = writer(claimInvoiceJobImpl);
export const claimShipmentJob = writer(claimShipmentJobImpl);
export const failShipmentJob = writer(failShipmentJobImpl);
export const setTrackingStatus = writer(setTrackingStatusImpl);
export const failInvoiceJob = writer(failInvoiceJobImpl);
export const markInvoiceEmailed = writer(markInvoiceEmailedImpl);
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
    const rows = await sqlClient().query(`INSERT INTO eldivan_rate_limits (key, count, window_start) VALUES ($1, 1, now())
      ON CONFLICT (key) DO UPDATE SET
        count = CASE WHEN eldivan_rate_limits.window_start < now() - make_interval(secs => $2::double precision) THEN 1 ELSE eldivan_rate_limits.count + 1 END,
        window_start = CASE WHEN eldivan_rate_limits.window_start < now() - make_interval(secs => $2::double precision) THEN now() ELSE eldivan_rate_limits.window_start END
      RETURNING count`, [key, windowSeconds]);
    return Number(rows[0]?.count) || 1;
  }
  const now = Date.now(); const entry = memoryHits.get(key);
  if (!entry || now - entry.start > windowSeconds * 1000) { memoryHits.set(key, { count: 1, start: now }); return 1; }
  entry.count += 1; return entry.count;
}
export async function purgeRateLimits() {
  if (!process.env.DATABASE_URL) return;
  await ensureSchema(); await sqlClient().query("DELETE FROM eldivan_rate_limits WHERE window_start < now() - interval '1 day'");
}
export const submitReview = writer(submitReviewImpl);
export const moderateReview = writer(moderateReviewImpl);
export const deleteReview = writer(deleteReviewImpl);
export const setReviewHelpful = writer(setReviewHelpfulImpl);
export const addReviewComment = writer(addReviewCommentImpl);
export const moderateReviewComment = writer(moderateReviewCommentImpl);
export const saveTestimonial = writer(saveTestimonialImpl);
export const deleteTestimonial = writer(deleteTestimonialImpl);
export const saveMlConnection = writer(saveMlConnectionImpl);
export const rotateMlTokens = writer(rotateMlTokensImpl);
export const touchMlPoll = writer(touchMlPollImpl);
export const linkBooksToMl = writer(linkBooksToMlImpl);
export const markMlSynced = writer(markMlSyncedImpl);
export const saveMlPricing = writer(saveMlPricingImpl);
export const setMlItemOverride = writer(setMlItemOverrideImpl);
export const setBookMlOptions = writer(setBookMlOptionsImpl);
export const importMlBooks = writer(importMlBooksImpl);

// ---------------------------------------------------------------- Importación de inventario por CSV

export type CatalogImportRow = { line: number; action: "crear" | "actualizar"; fields: ImportFields; coverImage?: string };
export type CatalogImportResult = { created: number; updated: number; stockChanged: boolean; skipped: { line: number; reason: string }[] };

/** Plan de la importación contra el catálogo actual (vista previa: no escribe). */
export async function previewCatalogImport(rows: ImportRow[]) {
  const store = await readStore({ books: "all" });
  return planImport(store.books, rows);
}

/**
 * Aplica filas ya validadas: actualiza solo las columnas que traen dato o crea el libro. Vuelve a decidir
 * crear/actualizar dentro de la transacción, así repetir la importación nunca duplica. No borra nada.
 */
async function applyCatalogImportImpl(rows: CatalogImportRow[]): Promise<CatalogImportResult> {
  const store = await readStore({ books: "all" });
  const result: CatalogImportResult = { created: 0, updated: 0, stockChanged: false, skipped: [] };
  const slugs = new Set(store.books.map((book) => book.slug)); const now = new Date().toISOString();
  const plan = planImport(store.books, rows.map((row) => ({ line: row.line, fields: row.fields, errors: [], warnings: [] })));
  plan.forEach((planned, index) => {
    const { fields } = planned; const cover = rows[index].coverImage;
    const changes: Partial<Book> = {
      ...(fields.title ? { title: fields.title } : {}), ...(fields.author !== undefined ? { author: fields.author } : {}), ...(fields.publisher !== undefined ? { publisher: fields.publisher } : {}),
      ...(fields.description !== undefined ? { description: fields.description } : {}), ...(fields.language ? { language: fields.language } : {}),
      ...(fields.price ? { price: fields.price } : {}), ...(fields.isbn ? { isbn: fields.isbn } : {}), ...(fields.year ? { year: fields.year } : {}), ...(fields.pages ? { pages: fields.pages } : {}),
      ...(fields.mexicanAuthor !== undefined ? { mexicanAuthor: fields.mexicanAuthor } : {}),
      ...(fields.lifeStages ? { lifeStages: fields.lifeStages, clinicalTopics: fields.clinicalTopics || [], theoreticalOrientations: fields.theoreticalOrientations || [] } : {}),
      ...(cover && fields.imageUrl ? { coverImage: cover, coverSource: fields.imageUrl } : {}),
    };
    if (planned.action === "actualizar") {
      const book = store.books.find((item) => item.id === planned.bookId)!;
      if (changes.price !== undefined && changes.price !== book.price && book.mlItemId) book.mlDiscountPct = null; // precio a mano: deja la regla de ML
      Object.assign(book, changes);
      if (fields.stock !== undefined && fields.stock !== book.stock) { book.stock = fields.stock; result.stockChanged = true; }
      book.available = book.stock > 0;
      result.updated += 1;
    } else if (planned.action === "crear") {
      const base = slugify(fields.title!); let slug = base; for (let n = 2; slugs.has(slug); n += 1) slug = `${base.slice(0, 74)}-${n}`;
      const stock = fields.stock ?? 0;
      const book: Book = { lifeStages: [], clinicalTopics: [], theoreticalOrientations: [], author: "", publisher: "", description: "", year: 0, ...changes, title: fields.title!, price: fields.price!, id: randomUUID(), slug, stock, available: stock > 0, isNew: false, createdAt: now };
      store.books.unshift(book); slugs.add(slug); result.created += 1;
    } else result.skipped.push({ line: planned.line, reason: planned.errors.join(" ") || "Sin datos suficientes." });
  });
  if (result.created || result.updated) await save(store);
  return result;
}
export const applyCatalogImport = writer(applyCatalogImportImpl);
export const refreshMlPrices = writer(refreshMlPricesImpl);
export const upsertMarketplaceOrder = writer(upsertMarketplaceOrderImpl);
export const adjustBookStock = writer(adjustBookStockImpl);

// ---------------------------------------------------------------------------
// Inventario por escáner (app del teléfono en /administracion/inventario)
//
// Cada lote cambia existencias y deja su historial en la MISMA transacción, con la concurrencia
// optimista de siempre: si alguien compra en línea mientras se escanea, el lote se repite con datos
// frescos y nunca se pierde ni duplica una pieza. La clave del lote (generada en el teléfono) hace que
// reenviarlo tras un corte de red no lo aplique dos veces.
// ---------------------------------------------------------------------------
export class InventoryError extends Error { constructor(message: string, public lineErrors: InventoryLineError[] = []) { super(message); } }
function requireDatabase() { if (!process.env.DATABASE_URL) throw new InventoryError("El inventario por escáner necesita la base de datos (DATABASE_URL)."); }

const OUTSTANDING_SQL = "SUM(CASE WHEN m.kind = 'salida_congreso' THEN m.quantity ELSE -m.quantity END)";
const iso = (value: unknown) => new Date(value as string).toISOString();
const toBookCard = (book: Book): Omit<InventoryBook, "inCongresses"> => ({ id: book.id, title: book.title, author: book.author, publisher: book.publisher, price: book.price, stock: book.stock, ...(book.isbn ? { isbn: book.isbn } : {}), ...(book.coverImage ? { coverImage: book.coverImage } : {}) });
const fold = (column: string) => `translate(lower(${column}), 'áéíóúüñàèìòù', 'aeiouunaeiou')`;

async function openCongressHoldings(bookIds: string[]) {
  const holdings = new Map<string, InventoryBook["inCongresses"]>();
  if (!process.env.DATABASE_URL || !bookIds.length) return holdings;
  await ensureSchema();
  const rows = await sqlClient().query(`SELECT m.book_id, c.id, c.name, ${OUTSTANDING_SQL}::int AS outstanding
    FROM eldivan_inventory_moves m JOIN eldivan_congresses c ON c.id = m.congress_id
    WHERE c.status = 'abierto' AND m.book_id IN (SELECT jsonb_array_elements_text($1::jsonb))
    GROUP BY m.book_id, c.id, c.name HAVING ${OUTSTANDING_SQL} > 0 ORDER BY c.name`, [jsonList(bookIds)]);
  for (const row of rows) holdings.set(String(row.book_id), [...(holdings.get(String(row.book_id)) || []), { id: String(row.id), name: String(row.name), outstanding: Number(row.outstanding) }]);
  return holdings;
}
async function withHoldings(books: Book[]): Promise<InventoryBook[]> {
  const holdings = await openCongressHoldings(books.map((book) => book.id));
  return books.map((book) => ({ ...toBookCard(book), inCongresses: holdings.get(book.id) || [] }));
}

/** Libros cuyo ISBN coincide con el código escaneado (EAN-13, ISBN-13 o ISBN-10, con o sin guiones). */
export async function findBooksByCode(code: string): Promise<InventoryBook[]> {
  const candidates = isbnCandidates(code);
  if (!candidates.length) return [];
  let books: Book[];
  if (process.env.DATABASE_URL) {
    await ensureSchema();
    const rows = await sqlClient().query("SELECT payload FROM eldivan_books WHERE upper(regexp_replace(payload->>'isbn', '[^0-9Xx]', '', 'g')) IN (SELECT jsonb_array_elements_text($1::jsonb)) ORDER BY seq DESC LIMIT 10", [jsonList(candidates)]);
    books = rows.map((row) => parsePayload(row.payload) as unknown as Book);
  } else {
    books = (await readStore({ books: "all" })).books.filter((book) => candidates.includes((book.isbn || "").replace(/[^0-9Xx]/g, "").toUpperCase()));
  }
  return withHoldings(books);
}

/** Búsqueda manual por título, autor o editorial (sin distinguir acentos), para libros sin código de barras. */
export async function searchInventoryBooks(text: string, limit = 20): Promise<InventoryBook[]> {
  const term = text.trim().slice(0, 100);
  if (term.length < 2) return [];
  let books: Book[];
  if (process.env.DATABASE_URL) {
    await ensureSchema();
    const pattern = `%${term.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
    const rows = await sqlClient().query(`SELECT payload FROM eldivan_books WHERE ${fold("payload->>'title'")} LIKE ${fold("$1")} OR ${fold("payload->>'author'")} LIKE ${fold("$1")} OR ${fold("payload->>'publisher'")} LIKE ${fold("$1")} ORDER BY payload->>'title' LIMIT $2`, [pattern, limit]);
    books = rows.map((row) => parsePayload(row.payload) as unknown as Book);
  } else {
    const normalize = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    const needle = normalize(term);
    books = (await readStore({ books: "all" })).books.filter((book) => normalize(`${book.title} ${book.author} ${book.publisher}`).includes(needle)).slice(0, limit);
  }
  return withHoldings(books);
}

const CONGRESS_COLUMNS = "c.id, c.name, to_char(c.starts_on, 'YYYY-MM-DD') AS starts_on, to_char(c.ends_on, 'YYYY-MM-DD') AS ends_on, c.status, c.note, c.created_at, c.closed_at";
function congressFromRow(row: Record<string, unknown>): Congress {
  return {
    id: String(row.id), name: String(row.name), status: row.status === "cerrado" ? "cerrado" : "abierto", createdAt: iso(row.created_at),
    ...(row.starts_on ? { startsOn: String(row.starts_on) } : {}), ...(row.ends_on ? { endsOn: String(row.ends_on) } : {}),
    ...(row.closed_at ? { closedAt: iso(row.closed_at) } : {}), ...(row.note ? { note: String(row.note) } : {}),
  };
}
const summaryFromRow = (row: Record<string, unknown>): CongressSummary => {
  const taken = Number(row.taken) || 0; const returned = Number(row.returned) || 0;
  return { ...congressFromRow(row), taken, returned, outstanding: taken - returned, outstandingValue: Math.round((Number(row.outstanding_value) || 0) * 100) / 100 };
};
const SUMMARY_SQL = `SELECT ${CONGRESS_COLUMNS},
  COALESCE(SUM(m.quantity) FILTER (WHERE m.kind = 'salida_congreso'), 0)::int AS taken,
  COALESCE(SUM(m.quantity) FILTER (WHERE m.kind = 'regreso_congreso'), 0)::int AS returned,
  COALESCE(SUM(CASE WHEN m.kind = 'salida_congreso' THEN m.quantity * m.unit_price ELSE -m.quantity * m.unit_price END), 0)::float8 AS outstanding_value
  FROM eldivan_congresses c LEFT JOIN eldivan_inventory_moves m ON m.congress_id = c.id`;

/** Congresos con sus totales: llevados, regresados, pendientes (= vendidos al cerrar) e importe estimado de lo no regresado. */
export async function listCongresses(): Promise<CongressSummary[]> {
  if (!process.env.DATABASE_URL) return [];
  await ensureSchema();
  const rows = await sqlClient().query(`${SUMMARY_SQL} GROUP BY c.id ORDER BY (c.status = 'abierto') DESC, c.created_at DESC LIMIT 100`);
  return rows.map(summaryFromRow);
}

async function congressLines(id: string): Promise<CongressLine[]> {
  const rows = await sqlClient().query(`SELECT m.book_id, (array_agg(m.title ORDER BY m.id DESC))[1] AS title,
    COALESCE(SUM(m.quantity) FILTER (WHERE m.kind = 'salida_congreso'), 0)::int AS taken,
    COALESCE(SUM(m.quantity) FILTER (WHERE m.kind = 'regreso_congreso'), 0)::int AS returned,
    COALESCE((array_agg(m.unit_price ORDER BY m.id DESC) FILTER (WHERE m.kind = 'salida_congreso'))[1], 0)::float8 AS unit_price
    FROM eldivan_inventory_moves m WHERE m.congress_id = $1 GROUP BY m.book_id ORDER BY 2`, [id]);
  return rows.map((row) => { const taken = Number(row.taken); const returned = Number(row.returned); return { bookId: String(row.book_id), title: String(row.title), taken, returned, outstanding: taken - returned, unitPrice: Number(row.unit_price) }; });
}

export async function getCongressDetail(id: string): Promise<CongressDetail | null> {
  if (!process.env.DATABASE_URL) return null;
  await ensureSchema();
  const rows = await sqlClient().query(`${SUMMARY_SQL} WHERE c.id = $1 GROUP BY c.id`, [id]);
  if (!rows[0]) return null;
  return { ...summaryFromRow(rows[0]), lines: await congressLines(id) };
}

async function getCongress(id: string): Promise<Congress | null> {
  const rows = await sqlClient().query(`SELECT ${CONGRESS_COLUMNS} FROM eldivan_congresses c WHERE c.id = $1`, [id]);
  return rows[0] ? congressFromRow(rows[0]) : null;
}

export async function createCongress(input: { name: string; startsOn?: string; endsOn?: string; note?: string }): Promise<Congress> {
  requireDatabase(); await ensureSchema();
  const id = `cg-${randomUUID().slice(0, 8)}`;
  const rows = await sqlClient().query(`WITH c AS (INSERT INTO eldivan_congresses (id, name, starts_on, ends_on, note) VALUES ($1, $2, $3::date, $4::date, $5) RETURNING *) SELECT ${CONGRESS_COLUMNS} FROM c`, [id, input.name, input.startsOn || null, input.endsOn || null, input.note || null]);
  return congressFromRow(rows[0]);
}

/** Cierra (lo no regresado queda como vendido) o reabre un congreso. */
export async function setCongressStatus(id: string, status: "abierto" | "cerrado"): Promise<Congress> {
  requireDatabase(); await ensureSchema();
  const rows = await sqlClient().query(`WITH c AS (UPDATE eldivan_congresses SET status = $2, closed_at = CASE WHEN $2 = 'cerrado' THEN now() ELSE NULL END WHERE id = $1 AND status <> $2 RETURNING *) SELECT ${CONGRESS_COLUMNS} FROM c`, [id, status]);
  if (rows[0]) return congressFromRow(rows[0]);
  const current = await getCongress(id);
  if (!current) throw new InventoryError("No se encontró el congreso.");
  return current; // ya estaba en ese estado
}

async function findBatch(key: string): Promise<InventoryBatchResult | null> {
  const rows = await sqlClient().query("SELECT result FROM eldivan_inventory_batches WHERE key = $1", [key]);
  return rows[0] ? (typeof rows[0].result === "string" ? JSON.parse(rows[0].result) : rows[0].result) as InventoryBatchResult : null;
}

async function applyInventoryBatchImpl(input: InventoryBatchInput): Promise<InventoryBatchResult> {
  const previous = await findBatch(input.key);
  if (previous) return { ...previous, replayed: true };
  // Primero los libros (con su versión) y después lo que hay en el congreso: si otro lote se cruza, cambia la versión del libro y este se repite.
  const store = await readStore({ books: { ids: input.lines.map((line) => line.bookId) } });
  let congress: Congress | null = null;
  if (input.kind !== "entrada") {
    if (!input.congressId) throw new InventoryError("Elige el congreso.");
    congress = await getCongress(input.congressId);
    if (!congress) throw new InventoryError("No se encontró el congreso.");
    if (congress.status !== "abierto") throw new InventoryError(`El congreso «${congress.name}» está cerrado. Reábrelo para registrar movimientos.`);
  }
  const held = input.kind === "regreso_congreso" && congress ? new Map((await congressLines(congress.id)).map((line) => [line.bookId, line])) : null;

  const errors: InventoryLineError[] = []; const lines: (InventoryBatchLine & { unitPrice: number })[] = [];
  for (const { bookId, quantity } of input.lines) {
    const book = store.books.find((item) => item.id === bookId);
    if (!book) { errors.push({ bookId, message: "Este libro ya no está en el catálogo." }); continue; }
    let unitPrice = book.price;
    if (input.kind === "salida_congreso" && quantity > book.stock) { errors.push({ bookId, title: book.title, message: book.stock ? `Solo hay ${book.stock} en el inventario principal.` : "No hay existencias en el inventario principal." }); continue; }
    if (held) {
      const line = held.get(bookId);
      if (!line || line.outstanding < quantity) { errors.push({ bookId, title: book.title, message: line?.outstanding ? `Solo faltan por regresar ${line.outstanding} de este congreso.` : "Este libro no está pendiente de regresar de este congreso." }); continue; }
      unitPrice = line.unitPrice; // el importe se calcula con el precio que tenía al salir
    }
    book.stock += input.kind === "salida_congreso" ? -quantity : quantity;
    book.available = book.stock > 0;
    lines.push({ bookId, title: book.title, quantity, stockAfter: book.stock, unitPrice });
  }
  if (errors.length) throw new InventoryError(errors.length === 1 ? `${errors[0].title ? `${errors[0].title}: ` : ""}${errors[0].message}` : "Algunos libros no se pudieron registrar; revisa las líneas marcadas. No se aplicó ningún cambio.", errors);

  const at = new Date().toISOString();
  const result: InventoryBatchResult = { key: input.key, kind: input.kind, ...(congress ? { congressId: congress.id } : {}), at, lines: lines.map(({ unitPrice: _price, ...line }) => { void _price; return line; }) };
  const extra: Query[] = [
    q("INSERT INTO eldivan_inventory_batches (key, at, kind, congress_id, result) VALUES ($1, $2::timestamptz, $3, $4, $5::jsonb)", [input.key, at, input.kind, congress?.id || null, JSON.stringify(result)]),
    q(`INSERT INTO eldivan_inventory_moves (at, batch_key, kind, book_id, title, quantity, stock_after, unit_price, congress_id, actor, note)
      SELECT $1::timestamptz, $2, $3, m.book_id, m.title, m.quantity, m.stock_after, m.unit_price, $4, $5, $6
      FROM jsonb_to_recordset($7::jsonb) AS m(n integer, book_id text, title text, quantity integer, stock_after integer, unit_price numeric) ORDER BY m.n`,
      [at, input.key, input.kind, congress?.id || null, input.actor || null, input.note || null, JSON.stringify(lines.map((line, n) => ({ n, book_id: line.bookId, title: line.title, quantity: line.quantity, stock_after: line.stockAfter, unit_price: line.unitPrice })))]),
  ];
  // Si el congreso se cerró mientras tanto, la transacción se revierte y el reintento lo reporta.
  if (congress) extra.push(q("SELECT eldivan_check(EXISTS (SELECT 1 FROM eldivan_congresses WHERE id = $1 AND status = 'abierto' FOR SHARE))", [congress.id]));
  await save(store, extra);
  return result;
}
const applyInventoryBatchWriter = writer(applyInventoryBatchImpl);

/** Aplica un lote escaneado (todo o nada). Reenviar la misma clave devuelve el resultado original con `replayed: true`. */
export async function applyInventoryBatch(input: InventoryBatchInput): Promise<InventoryBatchResult> {
  requireDatabase(); await ensureSchema();
  try { return await applyInventoryBatchWriter(input); }
  catch (error) {
    if (error instanceof DuplicateBatchError) { const done = await findBatch(input.key); if (done) return { ...done, replayed: true }; }
    throw error;
  }
}

/** Historial de movimientos, del más reciente al más antiguo. */
export async function listInventoryMoves(options: { limit?: number; congressId?: string; beforeId?: string } = {}): Promise<InventoryMove[]> {
  if (!process.env.DATABASE_URL) return [];
  await ensureSchema();
  const limit = Math.min(Math.max(Math.floor(options.limit || 100), 1), 5000);
  const rows = await sqlClient().query(`SELECT m.id, m.at, m.batch_key, m.kind, m.book_id, m.title, m.quantity, m.stock_after, m.unit_price::float8 AS unit_price, m.congress_id, m.actor, m.note, c.name AS congress_name
    FROM eldivan_inventory_moves m LEFT JOIN eldivan_congresses c ON c.id = m.congress_id
    WHERE ($1::text IS NULL OR m.congress_id = $1) AND ($2::bigint IS NULL OR m.id < $2::bigint)
    ORDER BY m.id DESC LIMIT $3`, [options.congressId || null, options.beforeId && /^\d+$/.test(options.beforeId) ? options.beforeId : null, limit]);
  return rows.map((row) => ({
    id: String(row.id), at: iso(row.at), batchKey: String(row.batch_key), kind: row.kind as InventoryKind, bookId: String(row.book_id), title: String(row.title), quantity: Number(row.quantity), stockAfter: Number(row.stock_after),
    ...(row.unit_price !== null && row.unit_price !== undefined ? { unitPrice: Number(row.unit_price) } : {}), ...(row.congress_id ? { congressId: String(row.congress_id) } : {}),
    ...(row.congress_name ? { congressName: String(row.congress_name) } : {}), ...(row.actor ? { actor: String(row.actor) } : {}), ...(row.note ? { note: String(row.note) } : {}),
  }));
}
