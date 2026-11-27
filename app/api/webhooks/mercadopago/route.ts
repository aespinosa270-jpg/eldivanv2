import { NextResponse } from "next/server";
import { settleMercadoPagoPayment } from "@/lib/order-flow";
import { verifyWebhookSignature } from "@/lib/mercadopago";
import { scheduleMlSync } from "@/lib/mercadolibre";

export async function POST(request: Request) {
  const url = new URL(request.url);
  let body: { type?: string; topic?: string; data?: { id?: string | number } } = {};
  try { body = await request.json(); } catch { /* notifications may carry only query params */ }
  const type = url.searchParams.get("type") || url.searchParams.get("topic") || body.type || body.topic;
  const queryId = url.searchParams.get("data.id") || url.searchParams.get("id");
  const dataId = String(queryId || body.data?.id || "");

  const secret = process.env.MP_WEBHOOK_SECRET;
  if (secret) {
    const valid = verifyWebhookSignature({ signature: request.headers.get("x-signature"), requestId: request.headers.get("x-request-id"), dataId: String(queryId ?? dataId), secret });
    if (!valid) return NextResponse.json({ error: "Firma no válida." }, { status: 401 });
  } else if (process.env.NODE_ENV === "production") {
    console.warn("[pagos] MP_WEBHOOK_SECRET no está configurado: se confía solo en la consulta directa a Mercado Pago.");
  }
  if (type !== "payment" || !dataId) return NextResponse.json({ ok: true, ignored: true });

  try {
    const result = await settleMercadoPagoPayment(dataId);
    if (result.changed) scheduleMlSync();
    return NextResponse.json({ ok: true, changed: result.changed, reason: result.reason });
  } catch (error) {
    console.error("[pagos] webhook falló:", error);
    return NextResponse.json({ error: "Error temporal." }, { status: 500 }); // Mercado Pago retries non-2xx responses
  }
}
