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
  switch (type) { case "credit_card": return "04"; case "debit_card": return "28"; case "ticket": case "atm": return "01"; default: return "03"; }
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
