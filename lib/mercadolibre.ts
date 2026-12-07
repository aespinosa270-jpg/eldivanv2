import "server-only";
import { after } from "next/server";
import { normalizeIsbn } from "@/lib/isbn";
import { getCatalogBooks, getMlConnection, markMlSynced, refreshMlPrices, rotateMlTokens, saveMlConnection, touchMlPoll, upsertMarketplaceOrder, type MlConnection, type MlImportDraft, type MlSettings } from "@/lib/admin-data";
import { siteUrl } from "@/lib/site";
import type { Book } from "@/lib/types";
import { logEvent } from "@/lib/events";

const API = "https://api.mercadolibre.com";

export class MlError extends Error {
  constructor(public status: number, public body: string) { super(`Mercado Libre respondió ${status}: ${body.slice(0, 300)}`); }
}

export const mlConfigured = () => Boolean(process.env.ML_APP_ID && process.env.ML_CLIENT_SECRET);
/** Debe coincidir EXACTAMENTE con la "URL de redirección" configurada en la aplicación de Mercado Libre. */
export const mlRedirectUri = () => `${siteUrl()}/api/admin/mercadolibre/callback`;
export function mlAuthUrl(state: string) {
  const host = process.env.ML_AUTH_HOST || "auth.mercadolibre.com.mx";
  return `https://${host}/authorization?${new URLSearchParams({ response_type: "code", client_id: process.env.ML_APP_ID || "", redirect_uri: mlRedirectUri(), state })}`;
}

type TokenResponse = { access_token: string; refresh_token: string; expires_in: number; user_id: number };
async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
  const response = await fetch(`${API}/oauth/token`, {
    method: "POST", headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" }, cache: "no-store", signal: AbortSignal.timeout(15000),
    body: new URLSearchParams({ client_id: process.env.ML_APP_ID || "", client_secret: process.env.ML_CLIENT_SECRET || "", ...params }),
  });
  if (!response.ok) throw new MlError(response.status, await response.text().catch(() => ""));
  return response.json();
}

/** Finishes the OAuth flow: swaps the authorization code for tokens and stores the connection. */
export async function connectWithCode(code: string): Promise<MlConnection> {
  const tokens = await tokenRequest({ grant_type: "authorization_code", code, redirect_uri: mlRedirectUri() });
  const me = await fetch(`${API}/users/me`, { headers: { Authorization: `Bearer ${tokens.access_token}`, Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(15000) });
  const profile = me.ok ? await me.json() as { id?: number; nickname?: string } : {};
  const connection: MlConnection = {
    userId: Number(profile.id || tokens.user_id), nickname: profile.nickname || String(tokens.user_id), accessToken: tokens.access_token, refreshToken: tokens.refresh_token,
    expiresAt: Date.now() + tokens.expires_in * 1000, connectedAt: new Date().toISOString(),
  };
  await saveMlConnection(connection);
  return connection;
}

/** Returns a valid access token, refreshing it when it is about to expire. Refresh tokens are single-use, so a lost race re-reads the stored ones. */
export async function getAccessToken(force = false): Promise<string> {
  const connection = await getMlConnection();
  if (!connection) throw new Error("Mercado Libre no está conectado.");
  if (!force && connection.expiresAt - Date.now() > 5 * 60 * 1000) return connection.accessToken;
  try {
    const tokens = await tokenRequest({ grant_type: "refresh_token", refresh_token: connection.refreshToken });
    const next = { accessToken: tokens.access_token, refreshToken: tokens.refresh_token, expiresAt: Date.now() + tokens.expires_in * 1000 };
    await rotateMlTokens(connection.refreshToken, next);
    return next.accessToken;
  } catch (error) {
    const latest = await getMlConnection(); // somebody else may have refreshed first
    if (latest && latest.refreshToken !== connection.refreshToken && latest.expiresAt - Date.now() > 60 * 1000) return latest.accessToken;
    throw error;
  }
}

export async function mlFetch<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const token = await getAccessToken();
  const response = await fetch(`${API}${path}`, {
    ...init, cache: "no-store", signal: AbortSignal.timeout(15000),
    headers: { Accept: "application/json", ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers, Authorization: `Bearer ${token}` },
  });
  if (response.status === 401 && retry) { await getAccessToken(true); return mlFetch<T>(path, init, false); }
  if (!response.ok) throw new MlError(response.status, await response.text().catch(() => ""));
  return (response.status === 204 ? undefined : await response.json()) as T;
}

// ---------------------------------------------------------------- Publicaciones

export type MlItem = {
  id: string; title: string; price: number; available_quantity: number; status: string; permalink?: string; condition?: string; seller_id?: number;
  thumbnail?: string; pictures?: { secure_url?: string; url?: string }[];
  seller_custom_field?: string | null; attributes?: { id: string; name?: string; value_name?: string | null }[];
};

/**
 * Todas las publicaciones activas y pausadas de la cuenta (una tienda en vacaciones tiene sus publicaciones pausadas).
 * Usa la búsqueda por scroll de Mercado Libre, que no tiene el tope de 1,000 resultados de la búsqueda normal.
 */
async function listItemIds(userId: number) {
  const ids = new Set<string>();
  for (const status of ["active", "paused"]) {
    let scrollId = "";
    for (let page = 0; page < 300; page += 1) { // 300 × 100 = 30,000 publicaciones como tope de seguridad
      const params = new URLSearchParams({ search_type: "scan", status, limit: "100", ...(scrollId ? { scroll_id: scrollId } : {}) });
      const result = await mlFetch<{ results: string[]; scroll_id?: string }>(`/users/${userId}/items/search?${params}`);
      result.results.forEach((id) => ids.add(id));
      if (!result.results.length || !result.scroll_id) break;
      scrollId = result.scroll_id;
    }
  }
  return [...ids];
}
/** Ejecuta tareas con un máximo de peticiones simultáneas a Mercado Libre. */
async function pool<T, R>(values: T[], size: number, task: (value: T) => Promise<R>) {
  const results: R[] = new Array(values.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, values.length) }, async () => { while (next < values.length) { const index = next++; results[index] = await task(values[index]); } }));
  return results;
}
const ITEM_FIELDS = "id,title,price,available_quantity,status,permalink,condition,seller_id,thumbnail,pictures,seller_custom_field,attributes";
/** Lee publicaciones por ID (de 20 en 20, como permite la API). */
export async function fetchItemsByIds(ids: string[]): Promise<MlItem[]> {
  const chunks: string[][] = []; for (let i = 0; i < ids.length; i += 20) chunks.push(ids.slice(i, i + 20));
  const pages = await pool(chunks, 4, (chunk) => mlFetch<{ code: number; body: MlItem }[]>(`/items?ids=${chunk.join(",")}&attributes=${ITEM_FIELDS}`));
  return pages.flat().filter((entry) => entry.code === 200 && entry.body).map((entry) => entry.body);
}
export async function fetchSellerItems(): Promise<MlItem[]> {
  const connection = await getMlConnection();
  if (!connection) throw new Error("Mercado Libre no está conectado.");
  return fetchItemsByIds(await listItemIds(connection.userId));
}

const normalizeText = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export { normalizeIsbn };

export type LinkProposal = {
  bookId: string; bookTitle: string; itemId: string; itemTitle: string; matchedBy: "isbn" | "sku" | "titulo"; isbn?: string;
  mlStock: number; siteStock: number; mlPrice: number; sitePrice: number; permalink?: string; alreadyLinked: boolean; status: string;
};
export type LinkReport = { proposals: LinkProposal[]; unmatchedItems: { id: string; title: string; stock: number }[]; unmatchedBooks: { id: string; title: string }[] };

/** Pairs Mercado Libre listings with catalog books: by ISBN first, then by seller SKU, then by an unambiguous identical title. */
export function matchItemsToBooks(items: MlItem[], books: Book[]): LinkReport {
  const bookIsbn = new Map<string, Book[]>(); const bookTitle = new Map<string, Book[]>();
  for (const book of books) {
    const isbn = normalizeIsbn(book.isbn); if (isbn) bookIsbn.set(isbn, [...(bookIsbn.get(isbn) || []), book]);
    const title = normalizeText(book.title); bookTitle.set(title, [...(bookTitle.get(title) || []), book]);
  }
  const usedBooks = new Set<string>(); const proposals: LinkProposal[] = []; const unmatchedItems: LinkReport["unmatchedItems"] = [];
  const attempt = (item: MlItem, candidates: Book[] | undefined, matchedBy: LinkProposal["matchedBy"], isbn?: string) => {
    const free = (candidates || []).filter((book) => !usedBooks.has(book.id));
    if (free.length !== 1) return false;
    const book = free[0]; usedBooks.add(book.id);
    proposals.push({ bookId: book.id, bookTitle: book.title, itemId: item.id, itemTitle: item.title, matchedBy, ...(isbn ? { isbn } : {}), mlStock: item.available_quantity, siteStock: book.stock, mlPrice: item.price, sitePrice: book.price, ...(item.permalink ? { permalink: item.permalink } : {}), alreadyLinked: book.mlItemId === item.id, status: item.status });
    return true;
  };
  // 1) books that are already linked keep their pairing
  const pending: MlItem[] = [];
  for (const item of items) {
    const linked = books.find((book) => book.mlItemId === item.id);
    if (linked && attempt(item, [linked], "isbn", normalizeIsbn(linked.isbn) || undefined)) continue;
    pending.push(item);
  }
  for (const item of pending) {
    const attributeIsbns = (item.attributes || []).filter((attr) => ["ISBN", "GTIN"].includes(attr.id)).flatMap((attr) => (attr.value_name || "").split(",")).map(normalizeIsbn).filter(Boolean);
    const skus = [item.seller_custom_field, ...(item.attributes || []).filter((attr) => attr.id === "SELLER_SKU").map((attr) => attr.value_name)].filter((value): value is string => Boolean(value)).map((value) => value.trim());
    const byIsbn = attributeIsbns.find((isbn) => bookIsbn.has(isbn));
    if (byIsbn && attempt(item, bookIsbn.get(byIsbn), "isbn", byIsbn)) continue;
    const skuBooks = books.filter((book) => skus.some((sku) => sku === book.id || sku === book.slug || (normalizeIsbn(sku) && normalizeIsbn(sku) === normalizeIsbn(book.isbn))));
    if (skuBooks.length && attempt(item, skuBooks, "sku", attributeIsbns[0])) continue;
    if (attempt(item, bookTitle.get(normalizeText(item.title)), "titulo", attributeIsbns[0])) continue;
    unmatchedItems.push({ id: item.id, title: item.title, stock: item.available_quantity });
  }
  return { proposals, unmatchedItems, unmatchedBooks: books.filter((book) => !usedBooks.has(book.id) && !book.mlItemId).map((book) => ({ id: book.id, title: book.title })) };
}

/** Una publicación queda fuera de la tienda si la dueña la marcó «solo ML» o si es usada (salvo que la haya incluido). */
export const isExcludedItem = (item: Pick<MlItem, "id" | "condition">, settings: Pick<MlSettings, "itemOverrides">) =>
  settings.itemOverrides[item.id] === "excluir" || (item.condition === "used" && settings.itemOverrides[item.id] !== "incluir");

export type CatalogItemRow = { id: string; title: string; price: number; stock: number; status: string; condition?: string; permalink?: string; thumbnail?: string; override?: "excluir" | "incluir" };
export type CatalogReport = LinkReport & { totalItems: number; importable: CatalogItemRow[]; excluded: CatalogItemRow[]; siteOnly: { id: string; title: string; stock: number }[] };
/**
 * Panorama completo: qué publicaciones se pueden vincular con libros que ya existen, cuáles importar como libros nuevos,
 * cuáles quedan solo en ML (usadas o excluidas) y qué libros de la tienda no están en ML (posibles productos de prueba).
 */
export function buildCatalogReport(items: MlItem[], books: Book[], settings: Pick<MlSettings, "itemOverrides">): CatalogReport {
  const row = (item: MlItem): CatalogItemRow => ({ id: item.id, title: item.title, price: item.price, stock: item.available_quantity, status: item.status, ...(item.condition ? { condition: item.condition } : {}), ...(item.permalink ? { permalink: item.permalink } : {}), ...(item.thumbnail ? { thumbnail: item.thumbnail.replace(/^http:/, "https:") } : {}), ...(settings.itemOverrides[item.id] ? { override: settings.itemOverrides[item.id] } : {}) });
  const linkedIds = new Set(books.map((book) => book.mlItemId).filter(Boolean));
  // Lo ya vinculado se respeta aunque después se marque como usado: desvincular es decisión de la dueña.
  const excluded = items.filter((item) => !linkedIds.has(item.id) && isExcludedItem(item, settings));
  const excludedIds = new Set(excluded.map((item) => item.id));
  const report = matchItemsToBooks(items.filter((item) => !excludedIds.has(item.id)), books);
  const itemById = new Map(items.map((item) => [item.id, item]));
  const liveIds = new Set(items.map((item) => item.id));
  const proposed = new Set(report.proposals.map((proposal) => proposal.bookId));
  return {
    ...report, totalItems: items.length,
    importable: report.unmatchedItems.map((entry) => row(itemById.get(entry.id)!)),
    excluded: excluded.map(row),
    // Los que tienen una coincidencia por vincular no cuentan: no deben ofrecerse para borrar.
    siteOnly: books.filter((book) => !proposed.has(book.id) && (!book.mlItemId || !liveIds.has(book.mlItemId))).map((book) => ({ id: book.id, title: book.title, stock: book.stock })),
  };
}

// ---------------------------------------------------------------- Importar publicaciones como libros

const attribute = (item: MlItem, ids: string[], names: RegExp) => {
  const found = (item.attributes || []).find((attr) => ids.includes(attr.id) && attr.value_name) || (item.attributes || []).find((attr) => attr.name && names.test(attr.name) && attr.value_name);
  return found?.value_name?.trim() || "";
};
/** Quita del título de ML el relleno típico de los anuncios («Libro …», «Nuevo», «Envío gratis») cuando no hay un atributo de título. */
const cleanTitle = (title: string) => title.replace(/^\s*libros?\s*[:\-–]?\s*/i, "").replace(/\s*[-–|]?\s*\b(nuevo|original|env[ií]o gratis)\b\s*$/i, "").trim() || title.trim();
const MAX_DESCRIPTION = 5000;
/** Medida del paquete que la dueña capturó en ML («500 g», «0.4 kg», «23 cm»), convertida a kg o cm. Sin unidad reconocible, no se usa. */
const measure = (item: MlItem, id: string, kind: "kg" | "cm") => {
  const match = attribute(item, [id], /^$/).replace(",", ".").match(/^([\d.]+)\s*(kg|g|cm|mm|m)$/i);
  if (!match) return undefined;
  const value = Number(match[1]); const unit = match[2].toLowerCase();
  const factor = kind === "kg" ? ({ kg: 1, g: 0.001 } as Record<string, number>)[unit] : ({ cm: 1, mm: 0.1, m: 100 } as Record<string, number>)[unit];
  const result = factor && value > 0 ? Math.round(value * factor * 1000) / 1000 : 0;
  return result > 0 && result < (kind === "kg" ? 30 : 200) ? result : undefined;
};

/** Convierte una publicación en la ficha de un libro. Lo que ML no trae (autor, editorial, año) queda vacío para completarlo a mano. */
export function itemToBookDraft(item: MlItem, description: string): MlImportDraft {
  const pictures = (item.pictures || []).map((picture) => (picture.secure_url || picture.url || "").replace(/^http:/, "https:")).filter((url) => /^https:\/\/[a-z0-9-]+\.mlstatic\.com\//i.test(url));
  const isbn = (item.attributes || []).filter((attr) => ["ISBN", "GTIN"].includes(attr.id)).flatMap((attr) => (attr.value_name || "").split(",")).map(normalizeIsbn).find(Boolean);
  const year = Number(attribute(item, ["PUBLICATION_YEAR", "BOOK_PUBLICATION_YEAR"], /año de publicaci/i).slice(0, 4));
  const pages = Number(attribute(item, ["PAGES_NUMBER", "BOOK_PAGES_NUMBER"], /cantidad de p[aá]ginas|n[uú]mero de p[aá]ginas/i).replace(/\D/g, ""));
  const language = attribute(item, ["LANGUAGE", "BOOK_LANGUAGE"], /^idioma/i);
  // Peso y medidas del paquete para cotizar envíos (Skydropx); si ML no los tiene, quedan vacíos y se usa la estimación.
  const parcel = { weightKg: measure(item, "SELLER_PACKAGE_WEIGHT", "kg"), lengthCm: measure(item, "SELLER_PACKAGE_LENGTH", "cm"), widthCm: measure(item, "SELLER_PACKAGE_WIDTH", "cm"), heightCm: measure(item, "SELLER_PACKAGE_HEIGHT", "cm") };
  return {
    mlItemId: item.id, mlPrice: Number(item.price) || 0,
    title: (attribute(item, ["BOOK_TITLE"], /^t[ií]tulo del libro/i) || cleanTitle(item.title)).slice(0, 200),
    author: attribute(item, ["AUTHOR", "BOOK_AUTHOR"], /^autor/i).slice(0, 200),
    publisher: attribute(item, ["BOOK_PUBLISHER", "PUBLISHER"], /^editorial/i).slice(0, 120),
    description: description.trim().slice(0, MAX_DESCRIPTION),
    year: year >= 1000 && year <= 2100 ? year : 0,
    ...(pages > 0 && pages < 10000 ? { pages } : {}),
    ...(isbn ? { isbn } : {}), ...(language ? { language: language.slice(0, 40) } : {}),
    ...Object.fromEntries(Object.entries(parcel).filter(([, value]) => value !== undefined)),
    stock: Math.max(0, Math.floor(Number(item.available_quantity) || 0)), isNew: false,
    ...(pictures[0] ? { coverImage: pictures[0] } : {}), ...(pictures.length > 1 ? { productImages: pictures.slice(1, 5) } : {}),
    lifeStages: [], clinicalTopics: [], theoreticalOrientations: [],
  };
}

/** Palabras que la tienda no usa; se avisan para que la dueña revise la ficha (no se cambian solas los datos del libro). */
const REVIEW_WORDS = /psicolog|filosof/i;
export const needsWordingReview = (draft: Pick<MlImportDraft, "title" | "description">) => REVIEW_WORDS.test(draft.title) || REVIEW_WORDS.test(draft.description);

/** Prepara fichas para importar: lee las publicaciones y sus descripciones, y rechaza las de otra cuenta. */
export async function draftsForItems(itemIds: string[]) {
  const connection = await getMlConnection(); if (!connection) throw new Error("Mercado Libre no está conectado.");
  const items = (await fetchItemsByIds(itemIds)).filter((item) => !item.seller_id || Number(item.seller_id) === connection.userId);
  const descriptions = await pool(items, 6, (item) => mlFetch<{ plain_text?: string }>(`/items/${item.id}/description`).then((body) => body?.plain_text || "").catch(() => ""));
  return items.map((item, index) => ({ item, draft: itemToBookDraft(item, descriptions[index]) }));
}

// ---------------------------------------------------------------- Stock y precio

/**
 * Envía a Mercado Libre las existencias de cada libro vinculado que cambiaron desde la última vez.
 * Solo existencias: el precio de la publicación se administra en ML y nunca se toca desde aquí.
 * Idempotente: correrla dos veces solo envía las diferencias una vez. Los fallos se reintentan en la siguiente corrida.
 */
export async function reconcileMl(): Promise<{ skipped: boolean; pushed: number; failed: number }> {
  if (!mlConfigured() || !(await getMlConnection())) return { skipped: true, pushed: 0, failed: 0 };
  let pushed = 0; let failed = 0;
  for (const book of await getCatalogBooks()) {
    if (!book.mlItemId || book.mlNoSync || book.mlSynced?.stock === book.stock) continue;
    try {
      await mlFetch(`/items/${book.mlItemId}`, { method: "PUT", body: JSON.stringify({ available_quantity: book.stock }) });
      await markMlSynced(book.id, { stock: book.stock });
      pushed += 1;
    } catch (error) { failed += 1; await logEvent("mercadolibre", "error", `No se pudo actualizar el stock en ${book.mlItemId}: ${error instanceof Error ? error.message : error}`, book.id); }
  }
  return { skipped: false, pushed, failed };
}

/** Lee el precio actual en ML de los libros vinculados; si la regla de precio está activa, recalcula el de la tienda. */
export async function syncPricesFromMl() {
  if (!(await getMlConnection())) return { seen: 0, repriced: 0 };
  const linked = (await getCatalogBooks()).filter((book) => book.mlItemId);
  if (!linked.length) return { seen: 0, repriced: 0 };
  const items = await fetchItemsByIds(linked.map((book) => book.mlItemId!));
  return refreshMlPrices(items.map((item) => ({ itemId: item.id, price: Number(item.price) })));
}

/** Prueba la conexión: quién es la cuenta y cuántas publicaciones tiene activas y pausadas (todo pausado = tienda en vacaciones). */
export async function checkMlConnection() {
  const connection = await getMlConnection(); if (!connection) throw new Error("Mercado Libre no está conectado.");
  const me = await mlFetch<{ id: number; nickname: string }>("/users/me");
  const count = async (status: string) => (await mlFetch<{ paging?: { total?: number } }>(`/users/${connection.userId}/items/search?status=${status}&limit=1`)).paging?.total ?? 0;
  const [active, paused] = await Promise.all([count("active"), count("paused")]);
  return { ok: Number(me.id) === connection.userId, nickname: me.nickname, active, paused, checkedAt: new Date().toISOString() };
}

// ---------------------------------------------------------------- Pedidos

export type MlOrder = {
  id: number; status: string; date_created: string; total_amount: number; currency_id?: string; pack_id?: number | null; seller?: { id: number };
  shipping?: { id?: number } | null; buyer?: { id?: number; nickname?: string; first_name?: string; last_name?: string };
  order_items: { item: { id: string; title: string }; quantity: number; unit_price: number }[];
};

export async function recordMlOrder(order: MlOrder, sellerId: number) {
  if (order.seller?.id && Number(order.seller.id) !== sellerId) throw new Error("El pedido no pertenece a la cuenta conectada.");
  const buyer = order.buyer; const name = [buyer?.first_name, buyer?.last_name].filter(Boolean).join(" ") || buyer?.nickname || "";
  return upsertMarketplaceOrder({
    orderId: String(order.id), status: order.status, createdAt: new Date(order.date_created).toISOString(), customer: name, total: Number(order.total_amount) || 0,
    ...(order.shipping?.id ? { shippingId: String(order.shipping.id) } : {}), ...(order.pack_id ? { packId: String(order.pack_id) } : {}),
    items: order.order_items.map((line) => ({ itemId: line.item.id, title: line.item.title, quantity: Math.max(1, Math.floor(line.quantity)), unitPrice: Number(line.unit_price) || 0 })),
  });
}

/** Fetches one order from Mercado Libre (the source of truth, never the notification body) and records it. */
export async function importMlOrder(orderId: string) {
  const connection = await getMlConnection(); if (!connection) return null;
  return recordMlOrder(await mlFetch<MlOrder>(`/orders/${orderId}`), connection.userId);
}

/** Safety net for missed notifications: re-reads the last days of orders. Safe to repeat (orders are recorded once). */
export async function pollRecentMlOrders(days = 3) {
  const connection = await getMlConnection(); if (!connection) return { skipped: true, imported: 0, cancelled: 0 };
  const from = new Date(Date.now() - days * 86400_000).toISOString();
  let imported = 0; let cancelled = 0;
  for (let offset = 0; offset < 500; offset += 50) {
    const page = await mlFetch<{ results: MlOrder[]; paging?: { total: number } }>(`/orders/search?seller=${connection.userId}&order.date_created.from=${encodeURIComponent(from)}&sort=date_asc&limit=50&offset=${offset}`);
    for (const order of page.results) {
      const result = await recordMlOrder(order, connection.userId);
      if (result.created) imported += 1; else if (result.changed) cancelled += 1;
    }
    if (page.results.length < 50 || offset + 50 >= (page.paging?.total ?? 0)) break;
  }
  await touchMlPoll(new Date().toISOString());
  return { skipped: false, imported, cancelled };
}

export type MlNotification = { topic?: string; resource?: string; user_id?: number | string; application_id?: number | string };
/** Returns the order id a notification is about, or null when it is not ours / not an order. */
export async function orderIdFromNotification(body: MlNotification) {
  const connection = await getMlConnection();
  if (!connection || !mlConfigured()) return null;
  if (!["orders_v2", "orders"].includes(String(body.topic))) return null;
  if (String(body.application_id ?? "") !== String(process.env.ML_APP_ID)) return null;
  if (String(body.user_id ?? "") !== String(connection.userId)) return null;
  return /^\/orders\/(\d{1,20})$/.exec(String(body.resource || ""))?.[1] ?? null;
}

/** Call from a route after anything that changes stock: pushes the difference to Mercado Libre once the response is sent. No-op when ML is not set up. */
export function scheduleMlSync() {
  if (!mlConfigured()) return;
  after(() => reconcileMl().catch((error) => console.error("[mercadolibre] sincronización:", error)));
}
