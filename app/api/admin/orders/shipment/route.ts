import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { getOrderById, setOrderShipment } from "@/lib/admin-data";
import { createShipmentForOrder } from "@/lib/shipping";
import { logEvent } from "@/lib/events";

export async function POST(request: Request) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  let id = "";
  try {
    id = String((await request.json()).id || "");
    const order = await getOrderById(id);
    if (!order) return NextResponse.json({ error: "No se encontró el pedido." }, { status: 404 });
    if (order.paymentStatus !== "Pagado" || order.status === "Cancelado") return NextResponse.json({ error: "Solo se genera guía para pedidos pagados y no cancelados." }, { status: 409 });
    if (order.shipment) return NextResponse.json({ error: "Este pedido ya tiene una guía generada." }, { status: 409 });
    const shipment = await createShipmentForOrder(order);
    const updated = await setOrderShipment(order.id, { provider: "skydropx", shipmentId: shipment.shipmentId, labelUrl: shipment.labelUrl, trackingUrl: shipment.trackingUrl, createdAt: new Date().toISOString() }, shipment.carrier, shipment.tracking);
    return NextResponse.json({ order: updated });
  } catch (error) {
    await logEvent("envios", "error", `No se pudo generar la guía: ${error instanceof Error ? error.message : error}`, id);
    return NextResponse.json({ error: error instanceof Error ? error.message : "No se pudo generar la guía." }, { status: 502 });
  }
}
