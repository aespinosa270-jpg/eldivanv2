import "server-only";
import { claimShipmentJob, failShipmentJob, getBooksByIds, getOrderById, listOrdersAwaitingShipment, listOrdersInTransit, setOrderShipment, setTrackingStatus, updateOrder, type AdminOrder } from "@/lib/admin-data";
import { sendMail, templates } from "@/lib/email";
import { logEvent } from "@/lib/events";
import { createShipmentForOrder, getShipmentTracking, ShippingCoverageError, ShippingDataError, skydropxConfigured, type ParcelItem } from "@/lib/shipping";

/** Guía automática al pagarse el pedido salvo SKYDROPX_AUTO_LABEL=off (entonces solo con el botón del panel). */
export const autoLabelsEnabled = () => (process.env.SKYDROPX_AUTO_LABEL || "on").toLowerCase() !== "off";
const BACKOFF_MS = [5, 30, 120, 360, 720].map((minutes) => minutes * 60_000);
export const MAX_SHIPMENT_ATTEMPTS = 8;
const retryDelay = (attempts: number) => BACKOFF_MS[attempts - 1] ?? 24 * 3600_000;

/** Weight and size of each line from the catalog (the browser only sends ids and quantities). */
export async function parcelItemsFor(lines: { bookId: string; quantity: number }[]): Promise<ParcelItem[]> {
  const books = new Map((await getBooksByIds(lines.map((line) => line.bookId).filter(Boolean))).map((book) => [book.id, book]));
  return lines.map((line) => { const book = books.get(line.bookId); return { quantity: line.quantity, weightKg: book?.weightKg, lengthCm: book?.lengthCm, widthCm: book?.widthCm, heightCm: book?.heightCm }; });
}

export type ShipmentOutcome = { status: "generada" | "omitida" | "error" | "requiere_atencion"; order?: AdminOrder; error?: string };

/** Buys (once) the Skydropx label for a paid order and stores label, tracking number and carrier on it. */
export async function shipOrder(orderId: string, options: { force?: boolean } = {}): Promise<ShipmentOutcome> {
  if (!skydropxConfigured()) return { status: "omitida", error: "Skydropx no está configurado (SKYDROPX_CLIENT_ID, SKYDROPX_CLIENT_SECRET y dirección de origen)." };
  const order = await claimShipmentJob(orderId, options.force);
  if (!order) return { status: "omitida" };
  try {
    const label = await createShipmentForOrder(order, await parcelItemsFor(order.items));
    const updated = await setOrderShipment(order.id, { provider: "skydropx", shipmentId: label.shipmentId, labelUrl: label.labelUrl, trackingUrl: label.trackingUrl, createdAt: new Date().toISOString(), trackingStatus: "creada" }, label.carrier, label.tracking);
    await logEvent("envios", "info", `Guía generada con ${label.carrier}${label.tracking ? ` · ${label.tracking}` : " (número de guía pendiente)"} · costo ${label.price} MXN.`, order.id);
    const notify = process.env.ADMIN_NOTIFY_EMAIL;
    if (notify) await sendMail({ to: notify, subject: `Guía lista · ${order.id}`, html: `<p>La guía del pedido <b>${order.id}</b> está lista (${label.carrier}${label.tracking ? `, ${label.tracking}` : ""}).</p>${label.labelUrl ? `<p><a href="${label.labelUrl}">Descargar etiqueta</a></p>` : "<p>La etiqueta aparecerá en Administración → Pedidos en unos minutos.</p>"}` }, order.id);
    return { status: "generada", order: updated };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const attempts = order.shipmentJob?.attempts || 1;
    const permanent = error instanceof ShippingDataError || error instanceof ShippingCoverageError || attempts >= MAX_SHIPMENT_ATTEMPTS;
    const updated = await failShipmentJob(order.id, message, permanent, retryDelay(attempts));
    await logEvent("envios", "error", `${permanent ? "Guía detenida, necesita revisión" : `Guía falló (intento ${attempts}; se reintentará)`}: ${message}`, order.id);
    const notify = process.env.ADMIN_NOTIFY_EMAIL;
    if (permanent && notify) await sendMail({ to: notify, subject: `Guía pendiente del pedido ${order.id}`, html: `<p>No se pudo generar la guía del pedido <b>${order.id}</b>.</p><p>${message.replace(/</g, "&lt;")}</p><p>Revisa en Administración → Pedidos; desde ahí puedes reintentarla o capturarla a mano.</p>` }, order.id);
    return { status: permanent ? "requiere_atencion" : "error", order: updated, error: message };
  }
}

export async function retryPendingShipments(limit = 10) {
  if (!skydropxConfigured() || !autoLabelsEnabled()) return { attempted: 0, generated: 0 };
  let attempted = 0; let generated = 0;
  for (const order of await listOrdersAwaitingShipment(limit)) {
    attempted += 1;
    if ((await shipOrder(order.id)).status === "generada") generated += 1;
  }
  return { attempted, generated };
}

/**
 * Asks Skydropx where the parcel is and moves the order along: in transit → «Enviado» (customer email),
 * delivered → «Entregado» (which also counts towards the loyalty coupon).
 */
export async function refreshTracking(orderId: string) {
  const order = await getOrderById(orderId);
  if (!order?.shipment || !skydropxConfigured()) return order;
  const snapshot = await getShipmentTracking(order.shipment.shipmentId);
  let current = await setTrackingStatus(order.id, snapshot.status);
  const changed = snapshot.status && snapshot.status !== order.shipment.trackingStatus;
  if (snapshot.tracking && !order.tracking) current = await setOrderShipment(order.id, { ...current.shipment!, ...(snapshot.labelUrl ? { labelUrl: snapshot.labelUrl } : {}), ...(snapshot.trackingUrl ? { trackingUrl: snapshot.trackingUrl } : {}) }, order.carrier, snapshot.tracking);
  if (snapshot.status === "en_camino" && order.status === "Procesando") {
    current = await updateOrder(order.id, { status: "Enviado", paymentStatus: order.paymentStatus, tracking: current.tracking, carrier: current.carrier });
    if (current.email) await sendMail(templates.orderShipped(current), order.id);
  }
  if (snapshot.status === "entregado" && order.status !== "Entregado") {
    if (order.status === "Procesando" && current.email) await sendMail(templates.orderShipped(current), order.id);
    current = await updateOrder(order.id, { status: "Entregado", paymentStatus: order.paymentStatus, tracking: current.tracking, carrier: current.carrier });
  }
  if (changed) await logEvent("envios", snapshot.status === "incidencia" ? "warn" : "info", `Rastreo: ${snapshot.status}.`, order.id);
  return current;
}

/** Refreshes tracking when the order is on its way and the last check is older than an hour. */
export async function refreshTrackingIfStale(order: AdminOrder): Promise<AdminOrder> {
  const due = order.shipment && (order.status === "Procesando" || order.status === "Enviado") && (!order.shipment.trackingCheckedAt || Date.now() - Date.parse(order.shipment.trackingCheckedAt) > 3600_000);
  return due ? (await refreshTracking(order.id)) ?? order : order;
}

export async function refreshAllTracking(limit = 50) {
  if (!skydropxConfigured()) return { checked: 0 };
  let checked = 0;
  for (const order of await listOrdersInTransit(limit)) {
    try { await refreshTracking(order.id); checked += 1; }
    catch (error) { await logEvent("envios", "error", `No se pudo consultar el rastreo: ${error instanceof Error ? error.message : error}`, order.id); }
  }
  return { checked };
}
