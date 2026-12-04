import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { AdminOrder } from "@/lib/admin-data";
import { siteUrl } from "@/lib/site";

const API = "https://api.mercadopago.com";
export const mercadoPagoConfigured = () => Boolean(process.env.MP_ACCESS_TOKEN);
const headers = (extra: Record<string, string> = {}) => ({ Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}`, "Content-Type": "application/json", ...extra });

/** Creates a Checkout Pro preference whose single line equals the server-calculated order total. */
export async function createPreference(order: AdminOrder) {
  const base = siteUrl();
  const back = `${base}/pedido/${encodeURIComponent(order.id)}`;
  const https = base.startsWith("https://");
  const expires = new Date(Date.now() + 24 * 3600_000).toISOString().replace("Z", "+00:00");
  const body = {
    items: [{ id: order.id, title: `Pedido ${order.id} · El Diván`.slice(0, 120), description: order.items.map((i) => `${i.title} ×${i.quantity}`).join(", ").slice(0, 250), quantity: 1, currency_id: "MXN", unit_price: order.total }],
    payer: { name: order.customer, email: order.email },
    external_reference: order.id,
    back_urls: { success: back, pending: back, failure: back },
    ...(https ? { auto_return: "approved", notification_url: `${base}/api/webhooks/mercadopago` } : {}),
    statement_descriptor: "EL DIVAN",
    expires: true, expiration_date_to: expires,
  };
  const response = await fetch(`${API}/checkout/preferences`, { method: "POST", headers: headers({ "X-Idempotency-Key": `pref-${order.id}-${order.payment?.preferenceId ? "retry-" + Date.now() : "1"}` }), body: JSON.stringify(body), cache: "no-store" });
  if (!response.ok) throw new Error(`Mercado Pago rechazó la preferencia (${response.status}): ${(await response.text()).slice(0, 300)}`);
  const data = await response.json() as { id: string; init_point: string };
  return { id: data.id, url: data.init_point };
}

export type MpPayment = { id: number; status: string; status_detail?: string; external_reference?: string; transaction_amount: number; currency_id: string; payment_type_id?: string };
/** The payment fetched from Mercado Pago's API is the source of truth, never the webhook body. */
export class MpApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export async function getPayment(id: string): Promise<MpPayment> {
  const response = await fetch(`${API}/v1/payments/${encodeURIComponent(id)}`, { headers: headers(), cache: "no-store", signal: AbortSignal.timeout(15000) });
  if (response.status === 401 || response.status === 403) throw new MpApiError(response.status, `Mercado Pago rechazó MP_ACCESS_TOKEN (${response.status}) al consultar el pago ${id}. ¿La clave es de otra cuenta, o es de prueba y el pago es real (o al revés)?`);
  if (response.status === 404) throw new MpApiError(404, `El pago ${id} no existe para esta cuenta de Mercado Pago (puede venir de otra integración o de otro modo prueba/producción).`);
  if (!response.ok) throw new MpApiError(response.status, `Mercado Pago respondió ${response.status} al consultar el pago ${id}.`);
  return response.json();
}
/** "test" / "production" according to the access token prefix (never exposes the token itself). */
export function mercadoPagoMode(): "test" | "production" | "unset" {
  const token = process.env.MP_ACCESS_TOKEN || "";
  if (!token) return "unset";
  return token.startsWith("TEST-") ? "test" : "production";
}

/** Maps Mercado Pago's payment type to the SAT "forma de pago" catalog used on the CFDI. */
export function satPaymentForm(type?: string) {
  // 04 tarjeta de crédito · 28 débito/prepago · 01 efectivo (OXXO, PayCash, ventanilla) · 03 transferencia (SPEI y saldo MP).
  switch (type) { case "credit_card": return "04"; case "debit_card": case "prepaid_card": return "28"; case "ticket": case "atm": return "01"; default: return "03"; }
}

/** Validates the `x-signature` header: HMAC-SHA256 over `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`. */
export function verifyWebhookSignature(input: { signature: string | null; requestId: string | null; dataId: string; secret: string }) {
  if (!input.signature) return false;
  const parts = Object.fromEntries(input.signature.split(",").map((part) => { const [k, ...v] = part.trim().split("="); return [k, v.join("=")]; }));
  if (!parts.ts || !parts.v1) return false;
  const id = /^[a-z0-9]+$/i.test(input.dataId) ? input.dataId.toLowerCase() : input.dataId;
  const manifest = `id:${id};request-id:${input.requestId ?? ""};ts:${parts.ts};`;
  const expected = Buffer.from(createHmac("sha256", input.secret).update(manifest).digest("hex"));
  const given = Buffer.from(parts.v1);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

// ---------------------------------------------------------------- Orders API (Checkout API + Payment Brick)
// Docs: https://www.mercadopago.com.mx/developers/es/docs/checkout-api-orders/overview
// El monto SIEMPRE sale del pedido guardado en el servidor; del navegador solo se toman el token de la
// tarjeta, la marca, las cuotas y el medio elegido.

export type PaymentKind = "credit_card" | "debit_card" | "prepaid_card" | "ticket" | "atm" | "bank_transfer";
export const paymentKinds: PaymentKind[] = ["credit_card", "debit_card", "prepaid_card", "ticket", "atm", "bank_transfer"];
export type BrickFormData = { token?: unknown; payment_method_id?: unknown; installments?: unknown; issuer_id?: unknown; payer?: { identification?: { type?: unknown; number?: unknown } } };

export type MpOrderPayment = { id?: string; status?: string; status_detail?: string; amount?: string; paid_amount?: string; payment_method?: { id?: string; type?: string; ticket_url?: string; reference?: string; barcode_content?: string; installments?: number } };
export type MpOrder = { id: string; status: string; status_detail?: string; external_reference?: string; total_amount?: string; total_paid_amount?: string; transactions?: { payments?: MpOrderPayment[] } };

export class MpPaymentInputError extends Error {}

/** Cuánto tiempo puede pagarse una ficha de OXXO/banco o una CLABE: igual que el apartado de existencias. */
const CASH_EXPIRATION = "P1D";
const amount = (value: number) => value.toFixed(2);

/** Builds the Orders API body from the server-side order and the payment method the buyer picked. Throws on malformed browser input. */
export function buildMpOrderBody(order: AdminOrder, kind: PaymentKind, form: BrickFormData = {}) {
  const [firstName, ...rest] = order.customer.trim().split(/\s+/);
  const payer: Record<string, unknown> = { email: order.email, first_name: (firstName || "Cliente").slice(0, 60), last_name: (rest.join(" ") || firstName || "El Diván").slice(0, 60) };
  const idType = typeof form.payer?.identification?.type === "string" ? form.payer.identification.type : "";
  const idNumber = typeof form.payer?.identification?.number === "string" ? form.payer.identification.number : "";
  if (/^[A-Z]{2,10}$/.test(idType) && /^[A-Za-z0-9]{4,30}$/.test(idNumber)) payer.identification = { type: idType, number: idNumber };
  const methodId = typeof form.payment_method_id === "string" ? form.payment_method_id.trim().toLowerCase() : "";

  let paymentMethod: Record<string, unknown>;
  const payment: Record<string, unknown> = { amount: amount(order.total) };
  if (kind === "credit_card" || kind === "debit_card" || kind === "prepaid_card") {
    const token = typeof form.token === "string" ? form.token : "";
    const installments = Number(form.installments ?? 1);
    if (!/^[A-Za-z0-9_-]{8,200}$/.test(token)) throw new MpPaymentInputError("Faltan los datos de la tarjeta. Vuelve a capturarlos.");
    if (!/^[a-z_]{2,30}$/.test(methodId)) throw new MpPaymentInputError("No reconocimos la tarjeta.");
    if (!Number.isInteger(installments) || installments < 1 || installments > 24) throw new MpPaymentInputError("El número de meses no es válido.");
    paymentMethod = { id: methodId, type: kind, token, installments };
  } else if (kind === "ticket" || kind === "atm") {
    if (!/^[a-z_]{2,30}$/.test(methodId)) throw new MpPaymentInputError("Elige dónde quieres pagar.");
    paymentMethod = { id: methodId, type: kind };
    payment.expiration_time = CASH_EXPIRATION;
  } else if (kind === "bank_transfer") {
    paymentMethod = { id: "clabe", type: "bank_transfer" };
    payment.expiration_time = CASH_EXPIRATION;
  } else {
    throw new MpPaymentInputError("Medio de pago no disponible.");
  }
  return {
    type: "online", processing_mode: "automatic", total_amount: amount(order.total), external_reference: order.id,
    description: `Pedido ${order.id} · El Diván`.slice(0, 150), payer,
    transactions: { payments: [{ ...payment, payment_method: paymentMethod }] },
  };
}

/** Customer-facing explanation for a declined card (status_detail values from Mercado Pago). */
export function rejectionMessage(detail = "") {
  const d = detail.toLowerCase();
  if (d.includes("insufficient")) return "La tarjeta no tiene fondos suficientes. Prueba con otra tarjeta u otro medio de pago.";
  if (d.includes("bad_filled") || d.includes("invalid") || d.includes("security_code") || d.includes("date")) return "Algún dato de la tarjeta es incorrecto. Revísalos e intenta de nuevo.";
  if (d.includes("call_for_auth")) return "Tu banco pide que autorices este pago. Llámales y vuelve a intentarlo.";
  if (d.includes("duplicated")) return "Ya hiciste un pago igual hace un momento. Revisa tu correo antes de intentarlo otra vez.";
  if (d.includes("max_attempts")) return "Llegaste al límite de intentos con esta tarjeta. Usa otra tarjeta u otro medio de pago.";
  if (d.includes("disabled") || d.includes("card_disabled")) return "La tarjeta está desactivada. Actívala con tu banco o usa otra.";
  if (d.includes("high_risk") || d.includes("fraud") || d.includes("blacklist")) return "Mercado Pago no pudo aprobar este pago por seguridad. Usa otra tarjeta u otro medio de pago.";
  return "El pago fue rechazado. Intenta con otra tarjeta u otro medio de pago.";
}

const orderHeaders = (idempotencyKey?: string) => headers(idempotencyKey ? { "X-Idempotency-Key": idempotencyKey } : {});

/**
 * Creates and processes an order. A declined card is NOT an exception: Mercado Pago answers with the
 * failed order, which is returned so the caller can explain it. Only transport/config problems throw.
 */
export async function createMpOrder(body: ReturnType<typeof buildMpOrderBody>, idempotencyKey: string): Promise<MpOrder> {
  const response = await fetch(`${API}/v1/orders`, { method: "POST", headers: orderHeaders(idempotencyKey), body: JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(25000) });
  const text = await response.text();
  let data: unknown = null; try { data = JSON.parse(text); } catch { /* not JSON */ }
  const embedded = (data as { data?: MpOrder } | null)?.data;
  const asOrder = (data as MpOrder | null)?.id && (data as MpOrder).status ? data as MpOrder : embedded?.id && embedded.status ? embedded : null;
  if (asOrder) return asOrder; // includes 4xx answers that carry a failed order (declined card)
  if (response.status === 401 || response.status === 403) throw new MpApiError(response.status, `Mercado Pago rechazó MP_ACCESS_TOKEN (${response.status}) al crear la orden.`);
  const errors = (data as { errors?: { code?: string; message?: string }[] } | null)?.errors || [];
  const detail = errors.map((error) => `${error.code || ""} ${error.message || ""}`.trim()).join("; ") || text.slice(0, 300);
  throw new MpApiError(response.status, `Mercado Pago no creó la orden (${response.status}): ${detail}`);
}

export async function getMpOrder(id: string): Promise<MpOrder> {
  const response = await fetch(`${API}/v1/orders/${encodeURIComponent(id)}`, { headers: orderHeaders(), cache: "no-store", signal: AbortSignal.timeout(15000) });
  if (response.status === 401 || response.status === 403) throw new MpApiError(response.status, `Mercado Pago rechazó MP_ACCESS_TOKEN (${response.status}) al consultar la orden ${id}.`);
  if (response.status === 404) throw new MpApiError(404, `La orden ${id} no existe para esta cuenta de Mercado Pago.`);
  if (!response.ok) throw new MpApiError(response.status, `Mercado Pago respondió ${response.status} al consultar la orden ${id}.`);
  return response.json();
}

export const mpOrderPayment = (order: MpOrder) => order.transactions?.payments?.[0];
/** Approved = order processed and its payment accredited. */
export const mpOrderApproved = (order: MpOrder) => order.status === "processed" && (mpOrderPayment(order)?.status === "processed" || order.status_detail === "accredited");
export const mercadoPagoBrickConfigured = () => Boolean(process.env.MP_ACCESS_TOKEN && process.env.MP_PUBLIC_KEY);
