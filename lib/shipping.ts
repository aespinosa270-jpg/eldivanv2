import "server-only";
import type { AdminOrder, ShippingAddress } from "@/lib/admin-data";

/**
 * Shipping through Skydropx PRO (OAuth2 client credentials).
 * When Skydropx is not configured the shop falls back to a flat rate so checkout still works.
 */
const BASE = () => (process.env.SKYDROPX_BASE_URL || "https://pro.skydropx.com/api/v1").replace(/\/+$/, "");
export const skydropxConfigured = () => Boolean(process.env.SKYDROPX_CLIENT_ID && process.env.SKYDROPX_CLIENT_SECRET && process.env.SHIPPING_ORIGIN_ZIP);

export type ShippingRate = { quotationId: string; rateId: string; provider: string; service: string; price: number; days?: number };

// ---- parcel: real weight/size per book when the admin filled them in, otherwise shop-wide estimates (env) ----
const num = (value: string | number | undefined, fallback: number) => { const n = Number(value); return Number.isFinite(n) && n > 0 ? n : fallback; };
export type ParcelItem = { quantity: number; weightKg?: number; lengthCm?: number; widthCm?: number; heightCm?: number };
/** One box for the whole order: books stacked flat, plus packaging. */
export function estimateParcel(items: ParcelItem[]) {
  const defaultWeight = num(process.env.BOOK_WEIGHT_KG, 0.5);
  const weight = items.reduce((sum, item) => sum + item.quantity * num(item.weightKg, defaultWeight), 0) + 0.15;
  const length = Math.max(30, ...items.map((item) => num(item.lengthCm, 23) + 4));
  const width = Math.max(22, ...items.map((item) => num(item.widthCm, 16) + 4));
  const height = Math.max(5, Math.round(items.reduce((sum, item) => sum + item.quantity * num(item.heightCm, 3), 0) + 2));
  return { length: Math.ceil(length), width: Math.ceil(width), height, weight: Math.max(0.3, Math.round(weight * 100) / 100) };
}

/** No carrier delivers to that postal code (Skydropx answered, with no usable rate). */
export class ShippingCoverageError extends Error {
  constructor() { super("Las paqueterías no tienen cobertura para ese código postal. Revisa el C.P. o escríbenos para buscar otra opción de envío."); }
}

let tokenCache: { token: string; expiresAt: number } | null = null;
async function accessToken() {
  if (tokenCache && tokenCache.expiresAt > Date.now() + 60_000) return tokenCache.token;
  const response = await fetch(`${BASE()}/oauth/token`, { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", body: JSON.stringify({ grant_type: "client_credentials", client_id: process.env.SKYDROPX_CLIENT_ID, client_secret: process.env.SKYDROPX_CLIENT_SECRET }) });
  if (!response.ok) throw new Error(`Skydropx no autorizó las credenciales (${response.status}).`);
  const data = await response.json() as { access_token: string; expires_in?: number };
  tokenCache = { token: data.access_token, expiresAt: Date.now() + (data.expires_in ?? 7000) * 1000 };
  return tokenCache.token;
}
async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const response = await fetch(`${BASE()}${path}`, { method: init.method || "GET", cache: "no-store", signal: AbortSignal.timeout(20000), headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json" }, body: init.body ? JSON.stringify(init.body) : undefined });
  if (!response.ok) {
    const text = (await response.text()).slice(0, 400);
    // 422: Skydropx rejected the data (address, carta porte…): retrying will not fix it.
    if (response.status === 422) throw new ShippingDataError(`Skydropx rechazó los datos del envío: ${text}`);
    throw new Error(`Skydropx respondió ${response.status}: ${text}`);
  }
  return response.json() as Promise<T>;
}

const origin = () => ({
  name: process.env.SHIPPING_ORIGIN_NAME || "El Diván", company: process.env.SHIPPING_ORIGIN_COMPANY || "El Diván",
  phone: process.env.SHIPPING_ORIGIN_PHONE || "", email: process.env.SHIPPING_ORIGIN_EMAIL || process.env.EMAIL_REPLY_TO || "",
  street: process.env.SHIPPING_ORIGIN_STREET || "", neighborhood: process.env.SHIPPING_ORIGIN_NEIGHBORHOOD || "",
  city: process.env.SHIPPING_ORIGIN_CITY || "", state: process.env.SHIPPING_ORIGIN_STATE || "", postalCode: process.env.SHIPPING_ORIGIN_ZIP || "",
});
const quoteArea = (a: { postalCode: string; state: string; city: string; neighborhood: string }) => ({ country_code: "MX", postal_code: a.postalCode, area_level1: a.state, area_level2: a.city, area_level3: a.neighborhood });
const shipArea = (a: ReturnType<typeof origin> | (ShippingAddress & { company?: string; email?: string })) => ({
  country_code: "MX", postal_code: a.postalCode, area_level1: a.state, area_level2: a.city, area_level3: a.neighborhood,
  street1: a.street, name: a.name, company: ("company" in a && a.company) || a.name, phone: a.phone, email: ("email" in a && a.email) || "", reference: ("references" in a && a.references) || "",
});

type RawRate = { id: string; success?: boolean; status?: string; requires_origin_verification?: boolean; total?: number | string; days?: number | null; provider_name?: string; provider_display_name?: string; provider_service_name?: string };
type RawQuotation = { id: string; is_completed?: boolean; rates?: RawRate[] };
function normalize(q: RawQuotation): ShippingRate[] {
  return (q.rates || []).filter((r) => r.success !== false && r.total != null && Number(r.total) > 0 && (!r.status || ["price_found_internal", "price_found_external", "success"].includes(r.status) || r.success === true))
    .map((r) => ({ quotationId: q.id, rateId: r.id, provider: r.provider_display_name || r.provider_name || "Paquetería", service: r.provider_service_name || "Estándar", price: Math.round(Number(r.total) * 100) / 100, days: r.days ?? undefined }))
    .sort((a, b) => a.price - b.price);
}

/** Errors a retry will not fix (bad address, missing data, rejected by Skydropx). */
export class ShippingDataError extends Error {}

export function flatRate(): ShippingRate {
  return { quotationId: "flat", rateId: "flat", provider: "Envío estándar", service: "Nacional", price: num(process.env.SHIPPING_FLAT_RATE, 99), days: undefined };
}

async function waitForQuotation(first: RawQuotation) {
  let quotation = first;
  for (let attempt = 0; !quotation.is_completed && attempt < 10; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 700));
    quotation = await api<RawQuotation>(`/quotations/${quotation.id}`);
  }
  return quotation;
}

export async function quoteShipping(to: { postalCode: string; state: string; city: string; neighborhood: string }, items: ParcelItem[]): Promise<ShippingRate[]> {
  if (!skydropxConfigured()) return [flatRate()];
  const o = origin();
  const created = await api<RawQuotation>("/quotations", { method: "POST", body: { quotation: { address_from: quoteArea(o), address_to: quoteArea(to), parcels: [estimateParcel(items)] } } });
  const quotation = await waitForQuotation(created);
  const rates = normalize(quotation);
  if (rates.length) return rates;
  // Completed quotation without a usable rate = no coverage. An unfinished one (slow carriers) falls back to the flat rate.
  if (quotation.is_completed) throw new ShippingCoverageError();
  return [flatRate()];
}

/** Re-reads a quotation from Skydropx so the price charged at checkout never depends on what the browser sent. */
export async function verifyRate(quotationId: string, rateId: string): Promise<ShippingRate | null> {
  if (quotationId === "flat" && rateId === "flat") return flatRate();
  if (!skydropxConfigured()) return null;
  const rates = normalize(await waitForQuotation(await api<RawQuotation>(`/quotations/${encodeURIComponent(quotationId)}`)));
  return rates.find((rate) => rate.rateId === rateId) || null;
}

// ---- shipment creation ----
function deepFind(node: unknown, keys: string[]): string | undefined {
  if (!node || typeof node !== "object") return undefined;
  const record = node as Record<string, unknown>;
  for (const key of keys) if (typeof record[key] === "string" && record[key]) return record[key] as string;
  for (const value of Object.values(record)) { const found = deepFind(value, keys); if (found) return found; }
  return undefined;
}
const idOf = (data: unknown) => { const d = data as { data?: { id?: string }; id?: string }; return d?.data?.id || d?.id || ""; };

/** Buys the label for a paid order, re-quoting first because rate ids expire quickly. */
export async function createShipmentForOrder(order: AdminOrder, parcelItems: ParcelItem[] = order.items) {
  if (!skydropxConfigured()) throw new Error("Skydropx no está configurado.");
  if (!order.shipTo) throw new ShippingDataError("Este pedido no tiene dirección estructurada; captura la guía manualmente.");
  const rates = await quoteShipping(order.shipTo, parcelItems);
  const chosen = rates.find((r) => r.rateId !== "flat" && r.provider === order.shippingService?.provider && r.service === order.shippingService?.service) || rates.find((r) => r.rateId !== "flat");
  if (!chosen) throw new Error("Skydropx no devolvió tarifas para esta dirección.");
  const created = await api<unknown>("/shipments", { method: "POST", body: { shipment: {
    rate_id: chosen.rateId, printing_format: "standard",
    address_from: shipArea(origin()), address_to: shipArea({ ...order.shipTo, email: order.email }),
    consignment_note: process.env.SKYDROPX_CONSIGNMENT_NOTE || "55101500",
    package_type: process.env.SKYDROPX_PACKAGE_TYPE || "4G",
  } } });
  const shipmentId = idOf(created);
  if (!shipmentId) throw new Error("Skydropx no devolvió el identificador del envío.");
  // Labels are generated asynchronously; poll briefly for the tracking number and label.
  let detail: unknown = created;
  for (let attempt = 0; attempt < 8 && !deepFind(detail, ["tracking_number", "master_tracking_number"]); attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    detail = await api<unknown>(`/shipments/${encodeURIComponent(shipmentId)}`);
  }
  return {
    shipmentId, carrier: `${chosen.provider} ${chosen.service}`.trim(), price: chosen.price,
    tracking: deepFind(detail, ["master_tracking_number", "tracking_number"]) || "",
    labelUrl: deepFind(detail, ["label_url"]), trackingUrl: deepFind(detail, ["tracking_url_provider", "tracking_url"]),
  };
}

// ---- tracking ----
/** Collects every string under the given keys anywhere in a JSON:API-ish payload. */
function deepCollect(node: unknown, keys: string[], out: string[] = []): string[] {
  if (!node || typeof node !== "object") return out;
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if (keys.includes(key) && typeof value === "string" && value) out.push(value.toLowerCase());
    else if (value && typeof value === "object") deepCollect(value, keys, out);
  }
  return out;
}
export type TrackingSnapshot = { status?: "creada" | "en_camino" | "entregado" | "incidencia"; tracking?: string; trackingUrl?: string; labelUrl?: string };
/** Maps the carrier statuses Skydropx reports for a shipment to the four states the shop shows. */
export function interpretTracking(detail: unknown): TrackingSnapshot {
  const statuses = deepCollect(detail, ["status", "tracking_status", "workflow_status"]);
  const has = (re: RegExp) => statuses.some((value) => re.test(value));
  const status = has(/deliver(ed)?$|entregad/) ? "entregado" : has(/exception|incidenc|returned|devuelt|lost|extravi/) ? "incidencia" : has(/transit|picked|recolect|out_for_delivery|en_camino|in_route|shipped/) ? "en_camino" : statuses.length ? "creada" : undefined;
  return { status, tracking: deepFind(detail, ["master_tracking_number", "tracking_number"]), trackingUrl: deepFind(detail, ["tracking_url_provider", "tracking_url"]), labelUrl: deepFind(detail, ["label_url"]) };
}
export async function getShipmentTracking(shipmentId: string): Promise<TrackingSnapshot> {
  return interpretTracking(await api<unknown>(`/shipments/${encodeURIComponent(shipmentId)}`));
}
