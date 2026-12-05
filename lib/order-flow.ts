import "server-only";
import { getOrderById, markOrderPaid, recordPaymentAttempt, updateOrder, type AdminOrder, type PaymentAttempt } from "@/lib/admin-data";
import {
  buildMpOrderBody, createMpOrder, getMpOrder, getPayment, mpOrderApproved, mpOrderPayment, rejectionMessage, satPaymentForm,
  type BrickFormData, type MpOrder, type PaymentKind,
} from "@/lib/mercadopago";
import { sendMail, templates } from "@/lib/email";
import { logEvent } from "@/lib/events";
import { runInBackground } from "@/lib/background";

type SettleResult = { order: AdminOrder | null; changed: boolean; reason?: string };

/**
 * Everything that happens once an order is paid, whatever the payment route. Idempotent by construction:
 * it only runs when markOrderPaid reports a change. Invoice and shipping label hooks are added here.
 */
async function afterOrderPaid(order: AdminOrder) {
  await sendMail(templates.orderPaid(order), order.id);
  const notify = process.env.ADMIN_NOTIFY_EMAIL;
  if (notify) await sendMail(templates.adminNewPaidOrder(order, notify), order.id);
  else await logEvent("correo", "warn", "ADMIN_NOTIFY_EMAIL está vacía: la tienda no recibió aviso de este pedido pagado.", order.id);
  // CFDI y guía automáticos (y, de paso, reintenta los atrasados de otros pedidos).
  await runInBackground(async () => {
    const { invoiceOrder, retryPendingInvoices } = await import("@/lib/invoice-flow");
    await invoiceOrder(order.id);
    await retryPendingInvoices(3);
  });
  await runInBackground(async () => {
    const { autoLabelsEnabled, retryPendingShipments, shipOrder } = await import("@/lib/shipment-flow");
    if (!autoLabelsEnabled()) return;
    await shipOrder(order.id);
    await retryPendingShipments(3);
  });
}

/** A refunded order that already had a CFDI needs it cancelled (or a credit note) in Facturapi: that is a fiscal decision, so the shop is told. */
async function warnInvoiceOnRefund(order: AdminOrder) {
  if (!order.invoice) return;
  await logEvent("facturas", "warn", `Pedido reembolsado con factura emitida (UUID ${order.invoice.uuid || order.invoice.invoiceId}): cancélala o emite nota de crédito en Facturapi.`, order.id);
  const notify = process.env.ADMIN_NOTIFY_EMAIL;
  if (notify) await sendMail({ to: notify, subject: `Reembolso con factura · ${order.id}`, html: `<p>El pedido <b>${order.id}</b> se reembolsó y ya tenía factura (UUID ${order.invoice.uuid || order.invoice.invoiceId}). Cancélala o emite una nota de crédito desde Facturapi.</p>` }, order.id);
}

/** A second, different payment for an order that is already paid: money that must be returned. */
async function flagDuplicate(order: AdminOrder, paymentId: string, amount: number) {
  if (order.payment?.paymentId === paymentId) return;
  await logEvent("pagos", "error", `PAGO DUPLICADO: el pedido ya estaba pagado (operación ${order.payment?.paymentId || "?"}) y llegó otro pago aprobado (${paymentId}) por ${amount} MXN. Reembólsalo desde Mercado Pago.`, order.id);
  const notify = process.env.ADMIN_NOTIFY_EMAIL;
  if (notify) await sendMail({ to: notify, subject: `Pago duplicado en ${order.id}: reembolsar`, html: `<p>El pedido <b>${order.id}</b> recibió un segundo pago aprobado (operación ${paymentId}, ${amount} MXN). Reembólsalo desde tu cuenta de Mercado Pago.</p>` }, order.id);
}

async function applyApproved(order: AdminOrder, paymentId: string, paidAmount: number, paymentType: string | undefined, attempt?: PaymentAttempt): Promise<SettleResult> {
  if (Math.abs(paidAmount - order.total) > 0.01) {
    await logEvent("pagos", "error", `Monto inesperado: pagado ${paidAmount} MXN, esperado ${order.total} MXN. El pedido NO se marcó como pagado; revisa en Mercado Pago.`, order.id);
    return { order, changed: false, reason: "monto no coincide" };
  }
  if (order.paymentStatus === "Pagado") { await flagDuplicate(order, paymentId, paidAmount); return { order, changed: false, reason: "ya pagado" }; }
  const result = await markOrderPaid(order.id, { paymentId, form: satPaymentForm(paymentType), attempt });
  if (result.changed) {
    await logEvent("pagos", "info", `Pago ${paymentId} aprobado (${paymentType || "?"}) por ${paidAmount} MXN: pedido marcado como pagado.`, order.id);
    await afterOrderPaid(result.order);
  }
  return result;
}

/**
 * Applies a Mercado Pago payment (topic "payment": wallet/Checkout Pro payments) to its order. Shared by the webhook
 * and the return page. The payment is always re-fetched from Mercado Pago, and the amount must match the order total.
 */
export async function settleMercadoPagoPayment(paymentId: string): Promise<SettleResult> {
  const payment = await getPayment(paymentId);
  const reference = payment.external_reference;
  const order = reference ? await getOrderById(reference) : null;
  if (!order) {
    await logEvent("pagos", "warn", `Pago ${payment.id} (${payment.status}) no corresponde a ningún pedido de la tienda (external_reference: ${reference || "vacío"}).`);
    return { order: null, changed: false, reason: "pedido no encontrado" };
  }
  if (payment.status === "approved") {
    if (payment.currency_id !== "MXN") {
      await logEvent("pagos", "error", `Moneda inesperada (${payment.currency_id}); el pedido no se marcó como pagado.`, order.id);
      return { order, changed: false, reason: "monto no coincide" };
    }
    return applyApproved(order, String(payment.id), payment.transaction_amount, payment.payment_type_id);
  }
  if (payment.status === "refunded" && order.paymentStatus === "Pagado" && order.payment?.paymentId === String(payment.id)) {
    const updated = await updateOrder(order.id, { paymentStatus: "Reembolsado", status: order.status, tracking: order.tracking, carrier: order.carrier });
    await logEvent("pagos", "warn", `Pago ${payment.id} reembolsado; el pedido pasó a «Reembolsado».`, order.id);
    await warnInvoiceOnRefund(updated);
    return { order: updated, changed: true };
  }
  if (["rejected", "cancelled", "pending", "in_process"].includes(payment.status)) await logEvent("pagos", payment.status === "rejected" ? "warn" : "info", `Pago ${payment.id} en estado «${payment.status}»${payment.status_detail ? ` (${payment.status_detail})` : ""}.`, order.id);
  return { order, changed: false, reason: `estado ${payment.status}` };
}

function attemptFrom(mp: MpOrder, kind: string): PaymentAttempt {
  const payment = mpOrderPayment(mp);
  const method = payment?.payment_method;
  const waiting = mp.status === "action_required";
  return {
    mpOrderId: mp.id, kind, ...(method?.id ? { methodId: method.id } : {}), status: mp.status, ...(payment?.status_detail || mp.status_detail ? { statusDetail: payment?.status_detail || mp.status_detail } : {}),
    ...(method?.ticket_url ? { ticketUrl: method.ticket_url } : {}), ...(method?.reference ? { reference: method.reference } : {}), ...(method?.barcode_content ? { barcode: method.barcode_content } : {}),
    ...(waiting ? { expiresAt: new Date(Date.now() + 24 * 3600_000).toISOString() } : {}), at: new Date().toISOString(),
  };
}

/** Applies a Mercado Pago order (topic "order": cards, OXXO/PayCash, bank counters and SPEI) to the shop order. Re-fetched from Mercado Pago. */
export async function settleMercadoPagoOrder(mpOrderId: string, known?: MpOrder): Promise<SettleResult> {
  const mp = known ?? await getMpOrder(mpOrderId);
  const order = mp.external_reference ? await getOrderById(mp.external_reference) : null;
  if (!order) {
    await logEvent("pagos", "warn", `Orden ${mp.id} (${mp.status}) no corresponde a ningún pedido de la tienda (external_reference: ${mp.external_reference || "vacío"}).`);
    return { order: null, changed: false, reason: "pedido no encontrado" };
  }
  const payment = mpOrderPayment(mp);
  const kind = payment?.payment_method?.type || order.payment?.attempt?.kind || "?";
  if (mpOrderApproved(mp)) {
    const paid = Number(payment?.paid_amount ?? mp.total_paid_amount ?? mp.total_amount);
    return applyApproved(order, payment?.id || mp.id, paid, kind, attemptFrom(mp, kind));
  }
  if (mp.status === "refunded" && order.paymentStatus === "Pagado" && order.payment?.attempt?.mpOrderId === mp.id) {
    const updated = await updateOrder(order.id, { paymentStatus: "Reembolsado", status: order.status, tracking: order.tracking, carrier: order.carrier });
    await logEvent("pagos", "warn", `Orden ${mp.id} reembolsada; el pedido pasó a «Reembolsado».`, order.id);
    await warnInvoiceOnRefund(updated);
    return { order: updated, changed: true };
  }
  if (order.paymentStatus !== "Pagado") {
    const updated = await recordPaymentAttempt(order.id, attemptFrom(mp, kind));
    const detail = payment?.status_detail || mp.status_detail;
    await logEvent("pagos", ["failed", "canceled", "expired"].includes(mp.status) ? "warn" : "info", `Orden ${mp.id} (${kind}) en estado «${mp.status}»${detail ? ` (${detail})` : ""}.`, order.id);
    return { order: updated, changed: false, reason: `estado ${mp.status}` };
  }
  return { order, changed: false, reason: `estado ${mp.status}` };
}

export type PayOutcome =
  | { outcome: "paid"; order: AdminOrder }
  | { outcome: "pending"; order: AdminOrder; attempt: PaymentAttempt }
  | { outcome: "rejected"; message: string };

/** Processes a payment the buyer submitted from the Payment Brick (or the SPEI button) for one of their orders. */
export async function payOrderWithMercadoPago(order: AdminOrder, kind: PaymentKind, form: BrickFormData, attemptKey: string): Promise<PayOutcome> {
  const body = buildMpOrderBody(order, kind, form); // throws MpPaymentInputError on malformed input
  const mp = await createMpOrder(body, `${order.id}:${attemptKey}`);
  if (mpOrderApproved(mp)) {
    const result = await settleMercadoPagoOrder(mp.id, mp);
    const fresh = result.order ?? order;
    return fresh.paymentStatus === "Pagado" ? { outcome: "paid", order: fresh } : { outcome: "rejected", message: "No pudimos confirmar el pago. Si se hizo un cargo, te contactaremos." };
  }
  if (mp.status === "action_required" || mp.status === "processing" || mp.status === "created") {
    const result = await settleMercadoPagoOrder(mp.id, mp);
    return { outcome: "pending", order: result.order ?? order, attempt: attemptFrom(mp, kind) };
  }
  await settleMercadoPagoOrder(mp.id, mp); // registra el rechazo en el pedido y la bitácora
  return { outcome: "rejected", message: rejectionMessage(mpOrderPayment(mp)?.status_detail || mp.status_detail) };
}

/** Emails everyone who asked to be told when a title is back, then marks the requests as notified. */
export async function notifyRestocks() {
  const { claimRestockNotifications } = await import("@/lib/admin-data");
  const claimed = await claimRestockNotifications();
  for (const { request, book } of claimed) await sendMail(templates.restock(request.email, request.name, book.title, book.slug));
  return claimed.length;
}
