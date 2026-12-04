import { NextResponse } from "next/server";
import { settleMercadoPagoOrder, settleMercadoPagoPayment } from "@/lib/order-flow";
import { verifyWebhookSignature, type MpApiError } from "@/lib/mercadopago";
import { scheduleMlSync } from "@/lib/mercadolibre";
import { logEvent } from "@/lib/events";

// URL a registrar en Mercado Pago → Tus integraciones → Webhooks: {SITE_URL}/api/webhooks/mercadopago
// con los eventos «Order (Mercado Pago)» (tarjetas, efectivo, SPEI) y «Pagos» (cuenta de Mercado Pago).
// Cada aviso se registra en Administración → Diagnóstico para poder ver si Mercado Pago está llegando y por qué falla.
export async function POST(request: Request) {
  const url = new URL(request.url);
  let body: { type?: string; topic?: string; action?: string; live_mode?: boolean; data?: { id?: string | number } } = {};
  try { body = await request.json(); } catch { /* notifications may carry only query params */ }
  const type = url.searchParams.get("type") || url.searchParams.get("topic") || body.type || body.topic;
  const queryId = url.searchParams.get("data.id") || url.searchParams.get("id");
  const dataId = String(queryId || body.data?.id || "");

  // Old-style IPN notifications (merchant_order, ?topic=…) carry no signature and are redundant with the "payment" webhook.
  // A preference's notification_url receives the same payment twice: as a signed webhook (?data.id=…&type=payment)
  // and as an unsigned IPN (?id=…&topic=payment). Only the signed one is processed.
  if ((type !== "payment" && type !== "order") || !dataId) return NextResponse.json({ ok: true, ignored: true });
  if (url.searchParams.get("topic") && !request.headers.get("x-signature")) return NextResponse.json({ ok: true, ignored: "ipn" });

  const secret = process.env.MP_WEBHOOK_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      await logEvent("pagos", "error", "Aviso de Mercado Pago rechazado: falta MP_WEBHOOK_SECRET. Cópiala de Tus integraciones → Webhooks → «Clave secreta» y agrégala en Vercel.", `${type} ${dataId}`);
      return NextResponse.json({ error: "Webhook sin configurar." }, { status: 503 });
    }
  } else if (!verifyWebhookSignature({ signature: request.headers.get("x-signature"), requestId: request.headers.get("x-request-id"), dataId: String(queryId ?? dataId), secret })) {
    await logEvent("pagos", "error", `Firma inválida en aviso de Mercado Pago (modo ${body.live_mode === false ? "prueba" : body.live_mode ? "productivo" : "desconocido"}). Mercado Pago usa una clave secreta distinta para modo prueba y modo productivo: revisa que MP_WEBHOOK_SECRET corresponda al modo de MP_ACCESS_TOKEN.`, `${type} ${dataId}`);
    return NextResponse.json({ error: "Firma no válida." }, { status: 401 });
  }

  try {
    const result = type === "order" ? await settleMercadoPagoOrder(dataId) : await settleMercadoPagoPayment(dataId);
    if (result.changed) scheduleMlSync();
    return NextResponse.json({ ok: true, changed: result.changed, reason: result.reason });
  } catch (error) {
    if (error instanceof Error && (error as MpApiError).status === 404) {
      await logEvent("pagos", "warn", error.message, `${type} ${dataId}`);
      return NextResponse.json({ ok: true, ignored: true }); // reintentar no lo arregla
    }
    await logEvent("pagos", "error", `No se pudo procesar el aviso: ${error instanceof Error ? error.message : error}. Mercado Pago lo reintentará.`, `${type} ${dataId}`);
    return NextResponse.json({ error: "Error temporal." }, { status: 500 }); // Mercado Pago retries non-2xx responses
  }
}
