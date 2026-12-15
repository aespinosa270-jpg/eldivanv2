import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Check, FileDown, Truck } from "lucide-react";
import StoreShell from "@/components/store-shell";
import { RefreshWhilePending } from "@/components/order-actions";
import PaymentPanel from "@/components/payment-panel";
import { Badge } from "@/components/ui/badge";
import { getOrderById, setOrderPaymentPreference } from "@/lib/admin-data";
import { cn } from "@/lib/cn";
import { getSignedInCustomer } from "@/lib/customer-auth";
import { formatDate, formatMXN } from "@/lib/format";
import { createPreference, mercadoPagoBrickConfigured } from "@/lib/mercadopago";
import { logEvent } from "@/lib/events";
import { settleMercadoPagoOrder, settleMercadoPagoPayment } from "@/lib/order-flow";
import { refreshTrackingIfStale } from "@/lib/shipment-flow";
import { ORDER_STEPS, customerOrderStatus, orderProgress } from "@/lib/order-status";
import { ON_DEMAND_DELIVERY_TEXT } from "@/config/site";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mi pedido", robots: { index: false } };

const linkButton = "inline-flex min-h-11 items-center gap-2 rounded-control border border-line-strong px-4 text-sm font-semibold text-ink hover:border-ink";

export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ id }, query, customer] = await Promise.all([params, searchParams, getSignedInCustomer()]);
  if (!customer) redirect("/cuenta");
  let order = await getOrderById(decodeURIComponent(id));
  if (!order || order.email.toLowerCase() !== customer.email) notFound();

  // Al regresar de Mercado Pago se verifica el pago directamente, sin esperar el webhook.
  const paymentId = query.payment_id || query.collection_id;
  if (order.paymentStatus === "Pendiente" && paymentId && /^\d{3,20}$/.test(paymentId)) {
    try { const settled = await settleMercadoPagoPayment(paymentId); if (settled.order?.id === order.id) order = settled.order; }
    catch (error) { console.error("[pagos] verificación al regresar falló:", error); }
  }
  // Ficha de OXXO o CLABE pendiente: se consulta a Mercado Pago por si el aviso aún no llega.
  const pendingMpOrder = order.payment?.attempt?.status === "action_required" ? order.payment.attempt.mpOrderId : "";
  if (order.paymentStatus === "Pendiente" && pendingMpOrder) {
    try { const settled = await settleMercadoPagoOrder(pendingMpOrder); if (settled.order?.id === order.id) order = settled.order; }
    catch (error) { console.error("[pagos] verificación de la orden falló:", error); }
  }
  // Rastreo: se consulta a Skydropx como máximo una vez por hora por pedido.
  try { order = await refreshTrackingIfStale(order); } catch (error) { console.error("[envios] rastreo falló:", error); }
  const returning = Boolean(query.status || query.collection_status || paymentId);
  const paid = order.paymentStatus === "Pagado";
  const waiting = order.paymentStatus === "Pendiente" && order.status === "Pendiente";
  const cancelled = order.status === "Cancelado" && !paid;
  const online = mercadoPagoBrickConfigured();
  // La opción «cuenta de Mercado Pago» del Brick necesita una preferencia (vence junto con el apartado de 24 h).
  let preferenceId = order.payment?.preferenceId;
  if (waiting && online && !preferenceId) {
    try { preferenceId = (await createPreference(order)).id; order = await setOrderPaymentPreference(order.id, preferenceId); }
    catch (error) { preferenceId = undefined; await logEvent("pagos", "warn", `No se pudo crear la preferencia para pagar con cuenta de Mercado Pago (el resto de medios sigue disponible): ${error instanceof Error ? error.message : error}`, order.id); }
  }
  const status = customerOrderStatus(order);
  const progress = orderProgress(status.key);

  const headline = paid ? (status.key === "paid" ? "Pago confirmado" : status.label) : cancelled ? "Pedido cancelado" : returning ? "Estamos confirmando tu pago" : "Tu pedido está pendiente de pago";
  const lead = paid
    ? status.key === "paid" ? `Recibimos tu pago de ${formatMXN(order.total)}. Prepararemos tu envío y te avisaremos por correo cuando salga.` : status.description
    : cancelled ? "Este pedido se canceló porque no recibimos el pago a tiempo. Puedes volver a armar tu carrito."
    : returning ? "Mercado Pago puede tardar unos segundos en avisarnos. Esta página se actualiza sola; no necesitas pagar de nuevo."
    : online ? `Total a pagar: ${formatMXN(order.total)}. Apartamos tus libros durante 24 horas.`
    : `Total a pagar: ${formatMXN(order.total)}. Te contactaremos para indicarte cómo completar el pago.`;

  const subtotal = order.subtotal ?? order.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);

  return (
    <StoreShell>
      <div className="container-page max-w-4xl py-8 md:py-12">
        <nav aria-label="Ruta de navegación" className="text-sm text-muted">
          <ol className="flex flex-wrap items-center gap-x-1.5"><li><Link href="/cuenta" className="inline-flex min-h-11 items-center hover:text-ink hover:underline">Mi cuenta</Link></li><li aria-hidden="true">/</li><li aria-current="page" className="py-3">Pedido {order.id}</li></ol>
        </nav>

        <header className="mt-6 grid gap-3">
          <div className="flex flex-wrap items-center gap-3"><p className="eyebrow">Pedido {order.id} · {formatDate(order.date)}</p><Badge tone={status.tone} dot>{status.label}</Badge></div>
          <h1 className="text-title">{headline}</h1>
          <p aria-live="polite" className="max-w-2xl text-lg text-text">{lead}</p>
          {waiting && online && <div id="pago" className="mt-4 max-w-2xl"><PaymentPanel orderId={order.id} amount={order.total} email={order.email} publicKey={process.env.MP_PUBLIC_KEY || ""} preferenceId={preferenceId} attempt={order.payment?.attempt} /></div>}
          <RefreshWhilePending active={waiting && returning} />
        </header>

        {progress >= 0 && (
          <ol aria-label="Progreso del pedido" className="mt-8 grid grid-cols-4 gap-2">
            {ORDER_STEPS.map((label, index) => {
              const done = index <= progress;
              return (
                <li key={label} aria-current={index === progress ? "step" : undefined} className="grid gap-2">
                  <span aria-hidden="true" className={cn("h-1.5 rounded-full", done ? "bg-success" : "bg-paper-2")} />
                  <span className={cn("flex items-center gap-1 text-xs sm:text-sm", done ? "font-medium text-ink" : "text-muted")}>
                    {done && <Check size={14} aria-hidden="true" className="hidden shrink-0 text-success sm:block" />}{label}
                    <span className="sr-only">{done ? " (completado)" : " (pendiente)"}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        )}

        <div className="mt-10 grid gap-6 md:grid-cols-[minmax(0,1fr)_18rem]">
          <section aria-labelledby="articulos" className="rounded-card border border-line bg-surface">
            <h2 id="articulos" className="border-b border-line px-5 py-4 font-sans text-base font-semibold tracking-normal">Libros</h2>
            <ul className="divide-y divide-line">
              {order.items.map((item) => (
                <li key={item.bookId} className="flex justify-between gap-4 px-5 py-3 text-[0.9375rem]">
                  <span><span className="text-text">{item.title}</span><span className="block text-sm text-muted">{item.quantity} × {formatMXN(item.unitPrice)}</span>{item.onDemand && <span className="block text-sm text-muted">Bajo pedido{ON_DEMAND_DELIVERY_TEXT ? ` · ${ON_DEMAND_DELIVERY_TEXT}` : ""}</span>}</span>
                  <span className="tabular-nums text-text">{formatMXN(item.unitPrice * item.quantity)}</span>
                </li>
              ))}
            </ul>
            <dl className="grid gap-2 border-t border-line px-5 py-4 text-[0.9375rem]">
              <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="tabular-nums">{formatMXN(subtotal)}</dd></div>
              {order.discount ? <div className="flex justify-between text-success"><dt>Descuento{order.couponCode ? ` (${order.couponCode})` : ""}</dt><dd className="tabular-nums">−{formatMXN(order.discount)}</dd></div> : null}
              {order.shippingCost !== undefined && <div className="flex justify-between"><dt className="text-muted">Envío</dt><dd className="tabular-nums">{formatMXN(order.shippingCost)}</dd></div>}
              <div className="mt-1 flex justify-between border-t border-line pt-3 font-semibold text-ink"><dt>Total</dt><dd className="tabular-nums">{formatMXN(order.total)}</dd></div>
            </dl>
          </section>

          <div className="grid content-start gap-4">
            <section aria-labelledby="envio" className="rounded-card border border-line bg-surface p-5">
              <h2 id="envio" className="flex items-center gap-2 font-sans text-base font-semibold tracking-normal"><Truck size={18} aria-hidden="true" className="text-accent" /> Envío</h2>
              {order.shipTo ? (
                <address className="mt-2 text-sm not-italic leading-relaxed text-text">{order.shipTo.name}<br />{order.shipTo.street}, {order.shipTo.neighborhood}<br />{order.shipTo.city}, {order.shipTo.state}, C.P. {order.shipTo.postalCode}</address>
              ) : <p className="mt-2 text-sm text-text">{order.address}</p>}
              {order.shippingService && <p className="mt-2 text-sm text-muted">{order.shippingService.provider} · {order.shippingService.service}{order.shippingService.free ? " · envío gratis" : ""}</p>}
              {order.tracking ? (
                <div className="mt-3 grid gap-2">
                  <p className="text-sm text-text">Guía: <b className="font-mono">{order.tracking}</b>{order.carrier ? ` · ${order.carrier}` : ""}</p>
                  {order.shipment?.trackingStatus && <p className="text-sm text-text">Estado: <b>{{ creada: "Guía generada, por recolectar", en_camino: "En camino", entregado: "Entregado", incidencia: "Con incidencia (te contactaremos)" }[order.shipment.trackingStatus]}</b></p>}
                  {order.shipment?.trackingUrl && <a href={order.shipment.trackingUrl} target="_blank" rel="noopener noreferrer" className={linkButton}><Truck size={16} aria-hidden="true" /> Rastrear envío<span className="sr-only"> (se abre en otra pestaña)</span></a>}
                </div>
              ) : !cancelled && <p className="mt-3 text-sm text-muted">{paid ? "Te enviaremos la guía en cuanto despachemos tu paquete." : "La guía aparecerá aquí cuando enviemos tu pedido."}</p>}
            </section>

            <section aria-labelledby="factura" className="rounded-card border border-line bg-surface p-5">
              <h2 id="factura" className="flex items-center gap-2 font-sans text-base font-semibold tracking-normal"><FileDown size={18} aria-hidden="true" className="text-accent" /> Factura</h2>
              {order.invoice ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  <a href={`/api/account/orders/invoice?id=${encodeURIComponent(order.id)}&format=pdf`} className={linkButton}>Descargar PDF</a>
                  <a href={`/api/account/orders/invoice?id=${encodeURIComponent(order.id)}&format=xml`} className={linkButton}>Descargar XML</a>
                </div>
              ) : order.fiscal ? (
                <p className="mt-2 text-sm text-text">Solicitaste factura para RFC {order.fiscal.rfc}. {paid ? "La estamos emitiendo y te llegará por correo en unos minutos." : "La emitiremos cuando se confirme el pago."}</p>
              ) : (
                <p className="mt-2 text-sm text-muted">No capturaste datos fiscales{paid ? ", así que emitiremos un comprobante a público en general" : ""}. Si necesitas factura a tu nombre, <Link href="/ayuda#contacto" className="text-accent underline">escríbenos</Link> antes de que termine el mes.</p>
              )}
            </section>

            <p className="text-sm text-muted">¿Algún problema con tu pedido? <Link href="/ayuda#devoluciones" className="text-accent underline">Te ayudamos</Link>.</p>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap gap-3">
          <Link href="/cuenta" className={linkButton}>Ver todos mis pedidos</Link>
          {cancelled && <Link href="/catalogo" className={linkButton}>Volver al catálogo</Link>}
        </div>
      </div>
    </StoreShell>
  );
}
