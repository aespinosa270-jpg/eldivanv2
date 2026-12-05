import "server-only";
import type { AdminOrder } from "@/lib/admin-data";

/**
 * Facturación CFDI 4.0 con Facturapi (https://docs.facturapi.io).
 *
 * - Libros: clave SAT 60102300 e IVA **exento** (los libros están exentos de IVA para la tienda). Ambos se pueden
 *   cambiar por variable de entorno si el contador lo indica: FACTURAPI_BOOK_PRODUCT_KEY y FACTURAPI_BOOK_IVA=exento|tasa0.
 * - Envío: servicio gravado con IVA 16 % (FACTURAPI_SHIPPING_PRODUCT_KEY, 78102200 por defecto).
 * - Sin datos fiscales del cliente: factura a PUBLICO EN GENERAL (XAXX010101000, régimen 616, uso S01) con el nodo
 *   de información global diario que exige el SAT. Se puede apagar con FACTURAPI_PUBLIC_INVOICE=off.
 * - Cada pedido usa `idempotency_key` = cfdi-<pedido>, así un reintento nunca timbra dos facturas.
 */
const BASE = "https://www.facturapi.io/v2";
export const facturapiConfigured = () => Boolean(process.env.FACTURAPI_KEY);
export const facturapiMode = (): "test" | "production" | "unset" => { const key = process.env.FACTURAPI_KEY || ""; return !key ? "unset" : key.startsWith("sk_live") ? "production" : "test"; };
export const publicInvoicesEnabled = () => (process.env.FACTURAPI_PUBLIC_INVOICE || "auto").toLowerCase() !== "off";
const auth = () => ({ Authorization: `Bearer ${process.env.FACTURAPI_KEY}` });
const round2 = (n: number) => Math.round(n * 100) / 100;

export const BOOK_PRODUCT_KEY_DEFAULT = "60102300";
export const PUBLIC_RFC = "XAXX010101000";

/** Raised for answers that a retry will not fix (invalid RFC, regime/name mismatch with the SAT, bad data). */
export class InvoiceRejectedError extends Error {}
export class FacturapiError extends Error { constructor(public status: number, message: string, public code?: string) { super(message); } }

function bookTaxes() {
  return (process.env.FACTURAPI_BOOK_IVA || "exento").toLowerCase() === "tasa0" ? [{ type: "IVA", rate: 0, factor: "Tasa" }] : [{ type: "IVA", factor: "Exento" }];
}

/**
 * Builds the CFDI lines. The discount is spread over the book lines so the invoice adds up to the order total to the cent.
 * Prices include taxes (tax_included): exempt books carry no IVA and shipping's 16 % is broken out by Facturapi.
 */
export function buildInvoiceItems(order: AdminOrder) {
  const subtotal = order.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const ratio = subtotal > 0 ? (order.discount || 0) / subtotal : 0;
  let discountLeft = round2(order.discount || 0);
  const items = order.items.map((item, index) => {
    const line = item.unitPrice * item.quantity;
    const discount = index === order.items.length - 1 ? discountLeft : Math.min(discountLeft, round2(line * ratio));
    discountLeft = round2(discountLeft - discount);
    return { quantity: item.quantity, discount: discount || undefined, product: { description: item.title.slice(0, 1000), product_key: process.env.FACTURAPI_BOOK_PRODUCT_KEY || BOOK_PRODUCT_KEY_DEFAULT, unit_key: "H87", unit_name: "Pieza", price: item.unitPrice, tax_included: true, taxability: "02", taxes: bookTaxes() as { type: string; rate?: number; factor?: string }[] } };
  });
  if (order.shippingCost && order.shippingCost > 0) items.push({ quantity: 1, discount: undefined, product: { description: "Servicio de envío", product_key: process.env.FACTURAPI_SHIPPING_PRODUCT_KEY || "78102200", unit_key: "E48", unit_name: "Unidad de servicio", price: order.shippingCost, tax_included: true, taxability: "02", taxes: [{ type: "IVA", rate: 0.16, factor: "Tasa" }] } });
  return items;
}

const mxParts = (iso: string) => {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit" }).formatToParts(new Date(iso));
  return { year: Number(parts.find((p) => p.type === "year")?.value), month: parts.find((p) => p.type === "month")?.value || "01" };
};

/** Full Facturapi request body for an order: the customer's RFC when they gave one, PUBLICO EN GENERAL otherwise. */
export function buildInvoicePayload(order: AdminOrder, issuerZip: string) {
  const common = { payment_form: order.payment?.form || "03", payment_method: "PUE", items: buildInvoiceItems(order), external_id: order.id, idempotency_key: `cfdi-${order.id}` };
  if (order.fiscal) {
    const fiscal = order.fiscal;
    return { ...common, customer: { legal_name: fiscal.legalName, tax_id: fiscal.rfc, tax_system: fiscal.taxSystem, email: order.email, address: { zip: fiscal.postalCode } }, use: fiscal.cfdiUse };
  }
  if (!/^\d{5}$/.test(issuerZip)) throw new InvoiceRejectedError("Falta el código postal del lugar de expedición (en Facturapi → Organización → Domicilio fiscal, o FACTURAPI_EXPEDITION_ZIP).");
  const { year, month } = mxParts(order.payment?.paidAt || order.createdAt || new Date().toISOString());
  return {
    ...common,
    customer: { legal_name: "PUBLICO EN GENERAL", tax_id: PUBLIC_RFC, tax_system: "616", email: order.email, address: { zip: issuerZip } },
    use: "S01",
    global: { periodicity: "day", months: month, year },
  };
}

async function request(path: string, init: RequestInit = {}) {
  const response = await fetch(`${BASE}${path}`, { ...init, cache: "no-store", signal: AbortSignal.timeout(30000), headers: { ...auth(), ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers } });
  if (!response.ok) {
    let detail = ""; let code: string | undefined;
    try { const body = await response.json() as { message?: string; code?: string }; detail = body.message || ""; code = body.code; } catch { /* ignore */ }
    if (response.status === 401) throw new FacturapiError(401, "Facturapi rechazó FACTURAPI_KEY (401). Revisa la llave secreta en Vercel.", code);
    throw new FacturapiError(response.status, `Facturapi ${response.status}: ${detail || "no se pudo completar la operación"}`, code);
  }
  return response;
}

type FacturapiInvoice = { id: string; uuid?: string; status?: string; total?: number; series?: string; folio_number?: number; verification_url?: string };
export type IssuedInvoice = { invoiceId: string; uuid?: string; total?: number; series?: string; folio?: number; verificationUrl?: string; kind: "cliente" | "publico" };
const toIssued = (invoice: FacturapiInvoice, kind: IssuedInvoice["kind"]): IssuedInvoice => ({ invoiceId: invoice.id, uuid: invoice.uuid, total: invoice.total, series: invoice.series, folio: invoice.folio_number, verificationUrl: invoice.verification_url, kind });

/** Looks up the invoice already stamped for an order (used when the idempotency key reports a previous success). */
export async function findInvoiceForOrder(orderId: string): Promise<FacturapiInvoice | null> {
  const response = await request(`/invoices?${new URLSearchParams({ external_id: orderId, limit: "5" })}`);
  const page = await response.json() as { data?: FacturapiInvoice[] };
  return (page.data || []).find((invoice) => invoice.status !== "canceled") || null;
}

let orgCache: { zip: string; at: number } | null = null;
async function issuerZip() {
  if (process.env.FACTURAPI_EXPEDITION_ZIP) return process.env.FACTURAPI_EXPEDITION_ZIP.trim();
  if (orgCache && Date.now() - orgCache.at < 3600_000) return orgCache.zip;
  const org = await getOrganizationStatus();
  orgCache = { zip: org.zip || "", at: Date.now() };
  return orgCache.zip;
}

export async function issueInvoice(order: AdminOrder): Promise<IssuedInvoice> {
  if (!facturapiConfigured()) throw new Error("Facturapi no está configurado.");
  if (order.paymentStatus !== "Pagado") throw new InvoiceRejectedError("Solo se factura un pedido pagado.");
  if (order.invoice) throw new InvoiceRejectedError("Este pedido ya tiene factura.");
  if (!order.fiscal && !publicInvoicesEnabled()) throw new InvoiceRejectedError("El cliente no capturó datos fiscales y la factura a público en general está desactivada (FACTURAPI_PUBLIC_INVOICE=off).");
  const kind = order.fiscal ? "cliente" : "publico";
  const payload = buildInvoicePayload(order, order.fiscal ? "" : await issuerZip());
  try {
    const response = await request("/invoices", { method: "POST", body: JSON.stringify(payload) });
    return toIssued(await response.json() as FacturapiInvoice, kind);
  } catch (error) {
    if (error instanceof FacturapiError && error.status === 409 && error.code === "idempotency_key_in_use") {
      const existing = await findInvoiceForOrder(order.id);
      if (existing) return toIssued(existing, kind); // ya se había timbrado: se recupera, no se duplica
      throw new FacturapiError(409, "Facturapi está procesando la factura de este pedido; se volverá a revisar en el siguiente intento.");
    }
    // 400/422: datos que el SAT o Facturapi rechazan (RFC inexistente, nombre o régimen que no coinciden con la constancia…).
    if (error instanceof FacturapiError && (error.status === 400 || error.status === 422)) throw new InvoiceRejectedError(error.message);
    throw error;
  }
}
export async function emailInvoice(invoiceId: string, to: string) {
  await request(`/invoices/${encodeURIComponent(invoiceId)}/email`, { method: "POST", body: JSON.stringify({ email: to }) });
}
export async function downloadInvoice(invoiceId: string, format: "pdf" | "xml" | "zip") {
  return request(`/invoices/${encodeURIComponent(invoiceId)}/${format}`);
}

export type OrganizationStatus = { legalName?: string; rfc?: string; taxSystem?: string; zip?: string; hasCertificate: boolean; certificateUpdatedAt?: string; certificateExpiresAt?: string; productionReady: boolean; pendingSteps: string[] };
/** Datos fiscales cargados en Facturapi (RFC, CSD, domicilio). Sirve para verificar que la cuenta esté lista para timbrar. */
export async function getOrganizationStatus(): Promise<OrganizationStatus> {
  const org = await (await request("/organizations/me")).json() as {
    legal?: { legal_name?: string; tax_id?: string; tax_system?: string; address?: { zip?: string } };
    certificate?: { has_certificate?: boolean; updated_at?: string; expires_at?: string }; is_production_ready?: boolean; pending_steps?: { type?: string; description?: string }[];
  };
  return {
    legalName: org.legal?.legal_name, rfc: org.legal?.tax_id, taxSystem: org.legal?.tax_system, zip: org.legal?.address?.zip,
    hasCertificate: Boolean(org.certificate?.has_certificate), certificateUpdatedAt: org.certificate?.updated_at, certificateExpiresAt: org.certificate?.expires_at,
    productionReady: Boolean(org.is_production_ready), pendingSteps: (org.pending_steps || []).map((step) => step.description || step.type || "").filter(Boolean),
  };
}
