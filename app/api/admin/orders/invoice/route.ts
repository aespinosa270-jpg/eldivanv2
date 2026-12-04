import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { getOrderById, setOrderInvoice } from "@/lib/admin-data";
import { downloadInvoice, emailInvoice, issueInvoice } from "@/lib/invoicing";
import { logEvent } from "@/lib/events";

export async function POST(request: Request) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  let id = "";
  try {
    id = String((await request.json()).id || "");
    const order = await getOrderById(id);
    if (!order) return NextResponse.json({ error: "No se encontró el pedido." }, { status: 404 });
    const invoice = await issueInvoice(order);
    const updated = await setOrderInvoice(order.id, { provider: "facturapi", invoiceId: invoice.invoiceId, uuid: invoice.uuid, createdAt: new Date().toISOString() });
    let emailed = true;
    try { await emailInvoice(invoice.invoiceId, order.email); } catch (error) { emailed = false; await logEvent("facturas", "error", `Factura emitida pero Facturapi no pudo enviarla por correo: ${error instanceof Error ? error.message : error}`, order.id); }
    return NextResponse.json({ order: updated, emailed });
  } catch (error) {
    await logEvent("facturas", "error", `No se pudo emitir la factura: ${error instanceof Error ? error.message : error}`, id);
    return NextResponse.json({ error: error instanceof Error ? error.message : "No se pudo emitir la factura." }, { status: 502 });
  }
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
