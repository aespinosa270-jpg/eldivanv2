import "server-only";
import { after } from "next/server";
import { getCatalogBooks, getMlConnection, markMlSynced, rotateMlTokens, saveMlConnection, touchMlPoll, upsertMarketplaceOrder, type MlConnection } from "@/lib/admin-data";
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
  id: string; title: string; price: number; available_quantity: number; status: string; permalink?: string;
  seller_custom_field?: string | null; attributes?: { id: string; value_name?: string | null }[];
};

async function listItemIds(userId: number) {
  const ids = new Set<string>();
  for (const status of ["active", "paused"]) {
    for (let offset = 0; offset < 1000; offset += 100) { // el buscador admite hasta 1,000 por consulta
      const page = await mlFetch<{ results: string[]; paging?: { total: number } }>(`/users/${userId}/items/search?status=${status}&limit=100&offset=${offset}`);
      page.results.forEach((id) => ids.add(id));
      if (page.results.length < 100 || offset + 100 >= (page.paging?.total ?? 0)) break;
    }
  }
  return [...ids];
}
export async function fetchSellerItems(): Promise<MlItem[]> {
  const connection = await getMlConnection();
  if (!connection) throw new Error("Mercado Libre no está conectado.");
  const ids = await listItemIds(connection.userId); const items: MlItem[] = [];
  for (let i = 0; i < ids.length; i += 20) {
    const chunk = await mlFetch<{ code: number; body: MlItem }[]>(`/items?ids=${ids.slice(i, i + 20).join(",")}`);
    for (const entry of chunk) if (entry.code === 200 && entry.body) items.push(entry.body);
  }
  return items;
}

const normalizeText = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** Canonical ISBN-13 digits (ISBN-10 is converted); anything else returns "". */
export function normalizeIsbn(value?: string | null) {
  const clean = (value || "").replace(/[^0-9Xx]/g, "").toUpperCase();
  if (clean.length === 13 && /^\d+$/.test(clean)) return clean;
  if (clean.length === 10 && /^\d{9}[\dX]$/.test(clean)) {
    const body = `978${clean.slice(0, 9)}`;
    const sum = [...body].reduce((total, digit, index) => total + Number(digit) * (index % 2 ? 3 : 1), 0);
    return `${body}${(10 - (sum % 10)) % 10}`;
  }
  return "";
}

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

// ---------------------------------------------------------------- Stock y precio

/** Precio publicado en Mercado Libre = precio del sitio + comisión opcional (ML_PRICE_MARKUP_PCT). Solo se sincroniza con ML_SYNC_PRICE=true. */
export function mlPriceFor(book: Book) {
  if (process.env.ML_SYNC_PRICE !== "true") return undefined;
  const markup = Number(process.env.ML_PRICE_MARKUP_PCT || 0);
  return Math.round(book.price * (1 + (Number.isFinite(markup) ? markup : 0) / 100) * 100) / 100;
}

/**
 * Pushes to Mercado Libre every linked book whose stock (or price, if enabled) differs from what ML last had.
 * Idempotent: running it twice only sends the differences once. Failures are retried on the next run.
 */
export async function reconcileMl(): Promise<{ skipped: boolean; pushed: number; failed: number }> {
  if (!mlConfigured() || !(await getMlConnection())) return { skipped: true, pushed: 0, failed: 0 };
  let pushed = 0; let failed = 0;
  for (const book of await getCatalogBooks()) {
    if (!book.mlItemId) continue;
    const price = mlPriceFor(book);
    const stockDrift = book.mlSynced?.stock !== book.stock; const priceDrift = price !== undefined && book.mlSynced?.price !== price;
    if (!stockDrift && !priceDrift) continue;
    try {
      await mlFetch(`/items/${book.mlItemId}`, { method: "PUT", body: JSON.stringify({ ...(stockDrift ? { available_quantity: book.stock } : {}), ...(priceDrift ? { price } : {}) }) });
      await markMlSynced(book.id, { stock: book.stock, price: price ?? book.mlSynced?.price });
      pushed += 1;
    } catch (error) { failed += 1; await logEvent("mercadolibre", "error", `No se pudo actualizar el stock en ${book.mlItemId}: ${error instanceof Error ? error.message : error}`, book.id); }
  }
  return { skipped: false, pushed, failed };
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
