import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import Header from "@/components/header";
import Footer from "@/components/footer";
import { PayOrderButton, RefreshWhilePending } from "@/components/order-actions";
import { getOrderById } from "@/lib/admin-data";
import { getSignedInCustomer } from "@/lib/customer-auth";
import { mercadoPagoConfigured } from "@/lib/mercadopago";
import { settleMercadoPagoPayment } from "@/lib/order-flow";
import { money } from "@/lib/site";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mi pedido | El Diván", robots: { index: false } };

export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ id }, query, customer] = await Promise.all([params, searchParams, getSignedInCustomer()]);
  if (!customer) redirect("/cuenta");
  let order = await getOrderById(decodeURIComponent(id));
  if (!order || order.email.toLowerCase() !== customer.email) notFound();

  // Returning from Mercado Pago: verify the payment directly instead of waiting for the webhook.
  const paymentId = query.payment_id || query.collection_id;
  if (order.paymentStatus === "Pendiente" && paymentId && /^\d{3,20}$/.test(paymentId)) {
    try { const settled = await settleMercadoPagoPayment(paymentId); if (settled.order?.id === order.id) order = settled.order; }
    catch (error) { console.error("[pagos] verificación al regresar falló:", error); }
  }
  const returning = Boolean(query.status || query.collection_status || paymentId);
  const paid = order.paymentStatus === "Pagado";
  const waiting = order.paymentStatus === "Pendiente" && order.status === "Pendiente";
  const cancelled = order.status === "Cancelado" && !paid;

  return <><Header/><main className="min-h-[70vh] bg-[#F7F3EC] py-8"><div className="page-shell"><section className="cart-success">
    <p className="admin-eyebrow">PEDIDO {order.id}</p>
    <h1 className="editorial-serif">{paid ? "Pago confirmado" : cancelled ? "Pedido cancelado" : returning ? "Estamos confirmando tu pago" : "Tu pedido está pendiente de pago"}</h1>
    <p>{paid ? `Recibimos tu pago de ${money(order.total)}. Prepararemos tu envío y te avisaremos por correo.`
      : cancelled ? "Este pedido se canceló porque no recibimos el pago a tiempo. Puedes volver a armar tu carrito."
      : returning ? "Mercado Pago puede tardar unos segundos en avisarnos. Esta página se actualiza sola."
      : mercadoPagoConfigured() ? `Total a pagar: ${money(order.total)}. Reservamos tus libros durante 24 horas.`
      : `Total a pagar: ${money(order.total)}. Te contactaremos para indicarte cómo completar el pago.`}</p>
    {order.tracking && <p>Guía de envío: <b>{order.tracking}</b>{order.carrier ? ` · ${order.carrier}` : ""}{order.shipment?.trackingUrl && <> · <a href={order.shipment.trackingUrl} target="_blank" rel="noopener noreferrer">Rastrear</a></>}</p>}
    {waiting && mercadoPagoConfigured() && <PayOrderButton orderId={order.id} />}
    <RefreshWhilePending active={waiting && returning} />
    <Link href="/cuenta" className="cart-back-link">Ver todos mis pedidos</Link>
  </section></div></main><Footer/></>;
}
