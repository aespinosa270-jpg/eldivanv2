import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { getOrderById } from "@/lib/admin-data";
import { downloadInvoice } from "@/lib/invoicing";
import { invoiceOrder } from "@/lib/invoice-flow";

/** Botón «Emitir / Reintentar factura» del panel: mismo flujo que el automático, sin esperar el siguiente reintento. */
export async function POST(request: Request) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const id = String((await request.json().catch(() => ({}))).id || "");
  const order = await getOrderById(id);
  if (!order) return NextResponse.json({ error: "No se encontró el pedido." }, { status: 404 });
  if (order.invoice) return NextResponse.json({ error: "Este pedido ya tiene factura." }, { status: 409 });
  if (order.paymentStatus !== "Pagado" || order.status === "Cancelado") return NextResponse.json({ error: "Solo se factura un pedido pagado y no cancelado." }, { status: 409 });
  const result = await invoiceOrder(order.id, { force: true });
  const fresh = await getOrderById(order.id);
  if (result.status === "emitida") return NextResponse.json({ order: fresh, emailed: Boolean(fresh?.invoice?.emailedAt) });
  if (result.status === "omitida") return NextResponse.json({ error: result.error || "Otra solicitud está emitiendo esta factura; espera un momento y actualiza." }, { status: 409 });
  return NextResponse.json({ error: result.error || "No se pudo emitir la factura.", order: fresh }, { status: 502 });
}

export async function GET(request: Request) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const url = new URL(request.url);
  const format = url.searchParams.get("format");
  const order = await getOrderById(url.searchParams.get("id") || "");
  if (!order?.invoice || (format !== "pdf" && format !== "xml" && format !== "zip")) return NextResponse.json({ error: "Factura no encontrada." }, { status: 404 });
  try {
    const upstream = await downloadInvoice(order.invoice.invoiceId, format);
    return new Response(upstream.body, { headers: { "Content-Type": upstream.headers.get("content-type") || "application/octet-stream", "Content-Disposition": `attachment; filename="factura-${order.id}.${format}"`, "Cache-Control": "no-store" } });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "No se pudo descargar." }, { status: 502 }); }
}
