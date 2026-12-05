import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { getOrderById } from "@/lib/admin-data";
import { shipOrder } from "@/lib/shipment-flow";

/** Botón «Generar / Reintentar guía» del panel: mismo flujo que el automático, sin esperar el siguiente reintento. */
export async function POST(request: Request) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const id = String((await request.json().catch(() => ({}))).id || "");
  const order = await getOrderById(id);
  if (!order) return NextResponse.json({ error: "No se encontró el pedido." }, { status: 404 });
  if (order.paymentStatus !== "Pagado" || order.status === "Cancelado") return NextResponse.json({ error: "Solo se genera guía para pedidos pagados y no cancelados." }, { status: 409 });
  if (order.shipment) return NextResponse.json({ error: "Este pedido ya tiene una guía generada." }, { status: 409 });
  const result = await shipOrder(order.id, { force: true });
  const fresh = await getOrderById(order.id);
  if (result.status === "generada") return NextResponse.json({ order: fresh });
  if (result.status === "omitida") return NextResponse.json({ error: result.error || "Otra solicitud está generando esta guía; espera un momento y actualiza." }, { status: 409 });
  return NextResponse.json({ error: result.error || "No se pudo generar la guía.", order: fresh }, { status: 502 });
}
