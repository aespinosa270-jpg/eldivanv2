import "server-only";
import { getOrderById, markOrderPaid, updateOrder, type AdminOrder } from "@/lib/admin-data";
import { getPayment, satPaymentForm } from "@/lib/mercadopago";
import { sendMail, templates } from "@/lib/email";

/**
 * Applies a Mercado Pago payment to its order. Shared by the webhook and the return page.
 * The payment is always re-fetched from Mercado Pago, and the amount must match the order total.
 */
export async function settleMercadoPagoPayment(paymentId: string): Promise<{ order: AdminOrder | null; changed: boolean; reason?: string }> {
  const payment = await getPayment(paymentId);
  const reference = payment.external_reference;
  const order = reference ? await getOrderById(reference) : null;
  if (!order) return { order: null, changed: false, reason: "pedido no encontrado" };

  if (payment.status === "approved") {
    if (payment.currency_id !== "MXN" || Math.abs(payment.transaction_amount - order.total) > 0.01) {
      console.error(`[pagos] Monto inesperado en ${order.id}: pagado ${payment.transaction_amount} ${payment.currency_id}, esperado ${order.total} MXN.`);
      return { order, changed: false, reason: "monto no coincide" };
    }
    const result = await markOrderPaid(order.id, { paymentId: String(payment.id), form: satPaymentForm(payment.payment_type_id) });
    if (result.changed) {
      await sendMail(templates.orderPaid(result.order));
      if (process.env.ADMIN_NOTIFY_EMAIL) await sendMail(templates.adminNewPaidOrder(result.order, process.env.ADMIN_NOTIFY_EMAIL));
    }
    return result;
  }
  if (payment.status === "refunded" && order.paymentStatus === "Pagado") {
    const updated = await updateOrder(order.id, { paymentStatus: "Reembolsado", status: order.status, tracking: order.tracking, carrier: order.carrier });
    return { order: updated, changed: true };
  }
  return { order, changed: false, reason: `estado ${payment.status}` };
}

/** Emails everyone who asked to be told when a title is back, then marks the requests as notified. */
export async function notifyRestocks() {
  const { claimRestockNotifications } = await import("@/lib/admin-data");
  const claimed = await claimRestockNotifications();
  for (const { request, book } of claimed) await sendMail(templates.restock(request.email, request.name, book.title, book.slug));
  return claimed.length;
}
