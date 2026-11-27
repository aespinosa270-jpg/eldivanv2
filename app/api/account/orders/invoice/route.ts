import { NextResponse } from "next/server";
import { getOrderById } from "@/lib/admin-data";
import { getSignedInCustomer } from "@/lib/customer-auth";
import { downloadInvoice } from "@/lib/invoicing";
import { isRateLimited } from "@/lib/security";

/** Descarga de la factura (PDF o XML) de un pedido propio del cliente con sesión iniciada. */
export async function GET(request: Request) {
  const customer = await getSignedInCustomer();
  if (!customer) return NextResponse.json({ error: "Inicia sesión para descargar tu factura." }, { status: 401 });
  if (await isRateLimited(request, "invoice-download", 30, 600, customer.email)) return NextResponse.json({ error: "Demasiadas descargas. Espera unos minutos." }, { status: 429 });
  const url = new URL(request.url);
  const format = url.searchParams.get("format");
  if (format !== "pdf" && format !== "xml") return NextResponse.json({ error: "Formato no válido." }, { status: 400 });
  const order = await getOrderById((url.searchParams.get("id") || "").slice(0, 80));
  // Mismo 404 si el pedido no existe, no es del cliente o aún no tiene factura: no revela pedidos ajenos.
  if (!order || order.email.toLowerCase() !== customer.email || !order.invoice) return NextResponse.json({ error: "Factura no encontrada." }, { status: 404 });
  try {
    const upstream = await downloadInvoice(order.invoice.invoiceId, format);
    return new Response(upstream.body, { headers: { "Content-Type": upstream.headers.get("content-type") || (format === "pdf" ? "application/pdf" : "application/xml"), "Content-Disposition": `attachment; filename="factura-${order.id}.${format}"`, "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("[facturas] descarga del cliente falló:", error);
    return NextResponse.json({ error: "No pudimos descargar la factura. Intenta más tarde." }, { status: 502 });
  }
}
