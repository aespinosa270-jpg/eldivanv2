import { after, NextResponse } from "next/server";
import { importMlOrder, orderIdFromNotification, reconcileMl, type MlNotification } from "@/lib/mercadolibre";

// Mercado Libre wants a 200 within ~500 ms, so the work runs after the response. The notification body is never trusted:
// we only take the order id from it and re-read the order from the API. Missed notifications are covered by the daily cron.
export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as MlNotification | null;
  if (!body || typeof body !== "object") return NextResponse.json({ ok: true, ignored: true });
  after(async () => {
    try {
      const orderId = await orderIdFromNotification(body);
      if (!orderId) return;
      const result = await importMlOrder(orderId);
      if (result?.changed) await reconcileMl();
    } catch (error) { console.error("[mercadolibre] notificación:", error); }
  });
  return NextResponse.json({ ok: true });
}
