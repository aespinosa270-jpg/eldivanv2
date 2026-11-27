import "server-only";
import type { AdminOrder } from "@/lib/admin-data";

const BASE = "https://www.facturapi.io/v2";
export const facturapiConfigured = () => Boolean(process.env.FACTURAPI_KEY);
const auth = () => ({ Authorization: `Bearer ${process.env.FACTURAPI_KEY}` });
const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Builds the CFDI 4.0 lines. Books are taxed at 0% IVA in Mexico; shipping is a service taxed at 16%.
 * SAT product/unit keys are configurable because they must be confirmed with the shop's accountant.
 */
export function buildInvoiceItems(order: AdminOrder) {
  const subtotal = order.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const ratio = subtotal > 0 ? (order.discount || 0) / subtotal : 0;
  let discountLeft = round2(order.discount || 0);
  const items = order.items.map((item, index) => {
    const line = item.unitPrice * item.quantity;
    const discount = index === order.items.length - 1 ? discountLeft : Math.min(discountLeft, round2(line * ratio));
    discountLeft = round2(discountLeft - discount);
    return { quantity: item.quantity, discount: discount || undefined, product: { description: item.title, product_key: process.env.FACTURAPI_BOOK_PRODUCT_KEY || "55101500", unit_key: "H87", unit_name: "Pieza", price: item.unitPrice, tax_included: true, taxes: [{ type: "IVA", rate: 0 }] } };
  });
  if (order.shippingCost && order.shippingCost > 0) items.push({ quantity: 1, discount: undefined, product: { description: "Servicio de envío", product_key: process.env.FACTURAPI_SHIPPING_PRODUCT_KEY || "78102200", unit_key: "E48", unit_name: "Unidad de servicio", price: order.shippingCost, tax_included: true, taxes: [{ type: "IVA", rate: 0.16 }] } });
  return items;
}

async function request(path: string, init: RequestInit = {}) {
  const response = await fetch(`${BASE}${path}`, { ...init, cache: "no-store", headers: { ...auth(), ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers } });
  if (!response.ok) {
    let detail = ""; try { detail = ((await response.json()) as { message?: string }).message || ""; } catch { /* ignore */ }
    throw new Error(`Facturapi ${response.status}: ${detail || "no se pudo completar la operación"}`);
  }
  return response;
}

export async function issueInvoice(order: AdminOrder) {
  if (!facturapiConfigured()) throw new Error("Facturapi no está configurado.");
  if (!order.fiscal) throw new Error("El cliente no capturó datos fiscales para este pedido.");
  if (order.paymentStatus !== "Pagado") throw new Error("Solo se factura un pedido pagado.");
  if (order.invoice) throw new Error("Este pedido ya tiene factura.");
  const fiscal = order.fiscal;
  const response = await request("/invoices", { method: "POST", body: JSON.stringify({
    customer: { legal_name: fiscal.legalName, tax_id: fiscal.rfc, tax_system: fiscal.taxSystem, email: order.email, address: { zip: fiscal.postalCode } },
    use: fiscal.cfdiUse, payment_form: order.payment?.form || "03", items: buildInvoiceItems(order),
  }) });
  const invoice = await response.json() as { id: string; uuid?: string };
  return { invoiceId: invoice.id, uuid: invoice.uuid };
}
export async function emailInvoice(invoiceId: string, to: string) {
  await request(`/invoices/${encodeURIComponent(invoiceId)}/email`, { method: "POST", body: JSON.stringify({ email: to }) });
}
export async function downloadInvoice(invoiceId: string, format: "pdf" | "xml" | "zip") {
  return request(`/invoices/${encodeURIComponent(invoiceId)}/${format}`);
}
