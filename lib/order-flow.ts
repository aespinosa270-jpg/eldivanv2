import "server-only";
import { getOrderById, markOrderPaid, updateOrder, type AdminOrder } from "@/lib/admin-data";
import { getPayment, satPaymentForm } from "@/lib/mercadopago";
import { sendMail, templates } from "@/lib/email";
import { logEvent } from "@/lib/events";

/**
 * Applies a Mercado Pago payment to its order. Shared by the webhook and the return page.
 * The payment is always re-fetched from Mercado Pago, and the amount must match the order total.
 */
export async function settleMercadoPagoPayment(paymentId: string): Promise<{ order: AdminOrder | null; changed: boolean; reason?: string }> {
  const payment = await getPayment(paymentId);
  const reference = payment.external_reference;
  const order = reference ? await getOrderById(reference) : null;
  if (!order) {
    await logEvent("pagos", "warn", `Pago ${payment.id} (${payment.status}) no corresponde a ningún pedido de la tienda (external_reference: ${reference || "vacío"}).`);
    return { order: null, changed: false, reason: "pedido no encontrado" };
  }

  if (payment.status === "approved") {
    if (payment.currency_id !== "MXN" || Math.abs(payment.transaction_amount - order.total) > 0.01) {
      await logEvent("pagos", "error", `Monto inesperado: pagado ${payment.transaction_amount} ${payment.currency_id}, esperado ${order.total} MXN. El pedido NO se marcó como pagado; revisa en Mercado Pago.`, order.id);
      return { order, changed: false, reason: "monto no coincide" };
    }
    const result = await markOrderPaid(order.id, { paymentId: String(payment.id), form: satPaymentForm(payment.payment_type_id) });
    if (result.changed) {
      await logEvent("pagos", "info", `Pago ${payment.id} aprobado (${payment.payment_type_id || "?"}) por ${payment.transaction_amount} MXN: pedido marcado como pagado.`, order.id);
      await sendMail(templates.orderPaid(result.order), order.id);
      const notify = process.env.ADMIN_NOTIFY_EMAIL;
      if (notify) await sendMail(templates.adminNewPaidOrder(result.order, notify), order.id);
      else await logEvent("correo", "warn", "ADMIN_NOTIFY_EMAIL está vacía: la tienda no recibió aviso de este pedido pagado.", order.id);
    }
    return result;
  }
  if (payment.status === "refunded" && order.paymentStatus === "Pagado") {
    const updated = await updateOrder(order.id, { paymentStatus: "Reembolsado", status: order.status, tracking: order.tracking, carrier: order.carrier });
    return { order: updated, changed: true };
  }
  if (["rejected", "cancelled", "pending", "in_process"].includes(payment.status)) await logEvent("pagos", payment.status === "rejected" ? "warn" : "info", `Pago ${payment.id} en estado «${payment.status}»${payment.status_detail ? ` (${payment.status_detail})` : ""}.`, order.id);
  return { order, changed: false, reason: `estado ${payment.status}` };
}

/** Emails everyone who asked to be told when a title is back, then marks the requests as notified. */
export async function notifyRestocks() {
  const { claimRestockNotifications } = await import("@/lib/admin-data");
  const claimed = await claimRestockNotifications();
  for (const { request, book } of claimed) await sendMail(templates.restock(request.email, request.name, book.title, book.slug));
  return claimed.length;
}
