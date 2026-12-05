import "server-only";
import { claimInvoiceJob, failInvoiceJob, listOrdersAwaitingInvoice, markInvoiceEmailed, setOrderInvoice, type AdminOrder } from "@/lib/admin-data";
import { sendMail } from "@/lib/email";
import { logEvent } from "@/lib/events";
import { emailInvoice, facturapiConfigured, InvoiceRejectedError, issueInvoice } from "@/lib/invoicing";

/** Espera antes de cada reintento: 5 min, 30 min, 2 h, 6 h, 12 h y luego cada 24 h. */
const BACKOFF_MS = [5, 30, 120, 360, 720].map((minutes) => minutes * 60_000);
export const MAX_INVOICE_ATTEMPTS = 8;
const retryDelay = (attempts: number) => BACKOFF_MS[attempts - 1] ?? 24 * 3600_000;

export type InvoiceOutcome = { status: "emitida" | "omitida" | "error" | "requiere_atencion"; order?: AdminOrder; error?: string };

async function alertShop(order: AdminOrder, problem: string) {
  const to = process.env.ADMIN_NOTIFY_EMAIL;
  if (to) await sendMail({ to, subject: `Factura pendiente del pedido ${order.id}`, html: `<p>No se pudo emitir la factura del pedido <b>${order.id}</b> (${order.customer}, ${order.email}).</p><p>${problem.replace(/</g, "&lt;")}</p><p>Revisa en Administración → Pedidos; desde ahí puedes reintentarla.</p>` }, order.id);
}

/**
 * Issues (once) the CFDI for a paid order, stores it in the order and emails PDF+XML to the customer through Facturapi.
 * Safe to call from several places at the same time: a claim on the order prevents double stamping, and Facturapi's
 * idempotency key prevents a duplicate even if a worker dies mid-request.
 */
export async function invoiceOrder(orderId: string, options: { force?: boolean } = {}): Promise<InvoiceOutcome> {
  if (!facturapiConfigured()) return { status: "omitida", error: "Facturapi no está configurado (FACTURAPI_KEY)." };
  const order = await claimInvoiceJob(orderId, options.force);
  if (!order) return { status: "omitida" };
  try {
    const issued = await issueInvoice(order);
    const updated = await setOrderInvoice(order.id, { provider: "facturapi", invoiceId: issued.invoiceId, uuid: issued.uuid, createdAt: new Date().toISOString(), kind: issued.kind, total: issued.total, series: issued.series, folio: issued.folio, verificationUrl: issued.verificationUrl });
    await logEvent("facturas", "info", `CFDI emitido${issued.kind === "publico" ? " a público en general" : ` a ${order.fiscal?.rfc}`}${issued.uuid ? ` · UUID ${issued.uuid}` : ""}.`, order.id);
    try {
      await emailInvoice(issued.invoiceId, order.email);
      await markInvoiceEmailed(order.id);
      await logEvent("facturas", "info", "PDF y XML enviados al cliente por correo (Facturapi).", order.id);
    } catch (error) {
      await logEvent("facturas", "error", `Factura emitida pero no se pudo enviar por correo: ${error instanceof Error ? error.message : error}. El cliente puede descargarla desde su pedido.`, order.id);
    }
    return { status: "emitida", order: updated };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const attempts = order.invoiceJob?.attempts || 1;
    const permanent = error instanceof InvoiceRejectedError || attempts >= MAX_INVOICE_ATTEMPTS;
    const updated = await failInvoiceJob(order.id, message, permanent, retryDelay(attempts));
    await logEvent("facturas", "error", `${permanent ? "Factura detenida, necesita revisión" : `Factura falló (intento ${attempts}; se reintentará)`}: ${message}`, order.id);
    if (permanent) await alertShop(order, message);
    return { status: permanent ? "requiere_atencion" : "error", order: updated, error: message };
  }
}

/** Retries the invoices whose next attempt is due. Called by the daily cron and opportunistically after each paid order. */
export async function retryPendingInvoices(limit = 10) {
  if (!facturapiConfigured()) return { attempted: 0, issued: 0 };
  let attempted = 0; let issued = 0;
  for (const order of await listOrdersAwaitingInvoice(limit)) {
    attempted += 1;
    if ((await invoiceOrder(order.id)).status === "emitida") issued += 1;
  }
  return { attempted, issued };
}
