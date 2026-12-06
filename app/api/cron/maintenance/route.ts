import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { claimAbandonedCartReminders, expireStaleOrders, getMlSettings, purgeRateLimits } from "@/lib/admin-data";
import { sendMail, templates } from "@/lib/email";
import { notifyRestocks } from "@/lib/order-flow";
import { retryPendingInvoices } from "@/lib/invoice-flow";
import { refreshAllTracking, retryPendingShipments } from "@/lib/shipment-flow";
import { mlConfigured, pollRecentMlOrders, reconcileMl, syncPricesFromMl } from "@/lib/mercadolibre";
import { logEvent, purgeOldEvents } from "@/lib/events";

// Called once a day by Vercel Cron (see vercel.json). Vercel sends `Authorization: Bearer $CRON_SECRET`.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") || "";
  const expected = `Bearer ${secret}`;
  if (!secret || given.length !== expected.length || !timingSafeEqual(Buffer.from(given), Buffer.from(expected))) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  const result = { expiredOrders: 0, cartReminders: 0, restockNotices: 0, invoices: undefined as unknown, shipments: undefined as unknown, tracking: undefined as unknown, mercadoLibre: undefined as unknown };
  try {
    result.expiredOrders = (await expireStaleOrders(24)).length;
    if (mlConfigured()) {
      try { // un fallo de ML no debe frenar el resto
        const prices = (await getMlSettings()).pricing.enabled ? await syncPricesFromMl() : undefined; // la regla de precio sigue a ML una vez al día
        result.mercadoLibre = { orders: await pollRecentMlOrders(3), stock: await reconcileMl(), ...(prices ? { prices } : {}) };
      }
      catch (error) { await logEvent("mercadolibre", "error", `Sincronización diaria falló: ${error instanceof Error ? error.message : error}`); result.mercadoLibre = { error: true }; }
    }
    for (const cart of await claimAbandonedCartReminders(24)) {
      if (await sendMail(templates.abandonedCart(cart.email, cart.customer || cart.email, cart.items))) result.cartReminders += 1;
    }
    result.restockNotices = await notifyRestocks();
    try { result.invoices = await retryPendingInvoices(25); } // una falla de Facturapi no debe frenar el resto
    catch (error) { await logEvent("facturas", "error", `Reintento diario de facturas falló: ${error instanceof Error ? error.message : error}`); result.invoices = { error: true }; }
    try { result.shipments = await retryPendingShipments(25); result.tracking = await refreshAllTracking(60); }
    catch (error) { await logEvent("envios", "error", `Revisión diaria de guías/rastreo falló: ${error instanceof Error ? error.message : error}`); result.shipments = { error: true }; }
    await purgeRateLimits();
    await purgeOldEvents();
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    await logEvent("cron", "error", `Mantenimiento diario falló: ${error instanceof Error ? error.message : error}`);
    return NextResponse.json({ error: "Falló el mantenimiento.", ...result }, { status: 500 });
  }
}
