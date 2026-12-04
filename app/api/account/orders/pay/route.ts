import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getOrderById } from "@/lib/admin-data";
import { getSignedInCustomer } from "@/lib/customer-auth";
import { logEvent } from "@/lib/events";
import { mercadoPagoBrickConfigured, MpPaymentInputError, paymentKinds, type PaymentKind } from "@/lib/mercadopago";
import { scheduleMlSync } from "@/lib/mercadolibre";
import { payOrderWithMercadoPago } from "@/lib/order-flow";
import { isRateLimited } from "@/lib/security";

/**
 * Receives what the Payment Brick collected (card token, OXXO/bank choice) or the SPEI button, and charges
 * the order through Mercado Pago's Orders API. The amount always comes from the stored order, never from here.
 */
export async function POST(request: Request) {
  const customer = await getSignedInCustomer();
  if (!customer) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
  if (await isRateLimited(request, "pay", 12, 600, customer.email)) return NextResponse.json({ error: "Demasiados intentos. Espera unos minutos." }, { status: 429 });
  if (!mercadoPagoBrickConfigured()) return NextResponse.json({ error: "El pago en línea no está disponible por ahora." }, { status: 503 });

  let body: { orderId?: unknown; kind?: unknown; formData?: unknown; attemptKey?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Solicitud no válida." }, { status: 400 }); }
  const kind = String(body.kind || "") as PaymentKind;
  if (!paymentKinds.includes(kind)) return NextResponse.json({ error: "Medio de pago no disponible." }, { status: 400 });
  const order = await getOrderById(String(body.orderId || ""));
  if (!order || order.email.toLowerCase() !== customer.email) return NextResponse.json({ error: "No encontramos ese pedido." }, { status: 404 });
  if (order.paymentStatus !== "Pendiente" || order.status !== "Pendiente") return NextResponse.json({ error: "Este pedido ya no está pendiente de pago." }, { status: 409 });
  const attemptKey = typeof body.attemptKey === "string" && /^[A-Za-z0-9-]{8,64}$/.test(body.attemptKey) ? body.attemptKey : randomUUID();

  try {
    const result = await payOrderWithMercadoPago(order, kind, (body.formData && typeof body.formData === "object" ? body.formData : {}) as never, attemptKey);
    if (result.outcome === "paid") { scheduleMlSync(); return NextResponse.json({ status: "paid" }); }
    if (result.outcome === "pending") return NextResponse.json({ status: "pending", ticketUrl: result.attempt.ticketUrl, reference: result.attempt.reference, expiresAt: result.attempt.expiresAt });
    return NextResponse.json({ status: "rejected", error: result.message }, { status: 402 });
  } catch (error) {
    if (error instanceof MpPaymentInputError) return NextResponse.json({ error: error.message }, { status: 400 });
    await logEvent("pagos", "error", `No se pudo cobrar (${kind}): ${error instanceof Error ? error.message : error}`, order.id);
    return NextResponse.json({ error: "No pudimos procesar el pago. No se hizo ningún cargo; intenta de nuevo en un momento." }, { status: 502 });
  }
}
