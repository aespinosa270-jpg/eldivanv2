import type { AdminOrder } from "@/lib/admin-data";

export type CustomerOrderStatus = {
  key: "awaiting-payment" | "paid" | "shipped" | "delivered" | "cancelled" | "refunded";
  label: string;
  tone: "warning" | "success" | "neutral" | "danger" | "ink";
  description: string;
};

/** Traduce el estado interno del pedido (estado + pago) a algo que el cliente entiende. */
export function customerOrderStatus(order: Pick<AdminOrder, "status" | "paymentStatus" | "tracking">): CustomerOrderStatus {
  if (order.paymentStatus === "Reembolsado") return { key: "refunded", label: "Reembolsado", tone: "neutral", description: "Te devolvimos el importe de este pedido." };
  if (order.status === "Cancelado") return { key: "cancelled", label: "Cancelado", tone: "danger", description: order.paymentStatus === "Pagado" ? "El pedido se canceló. Escríbenos si tienes dudas sobre tu pago." : "Se canceló porque no recibimos el pago en 24 horas. Los libros volvieron al catálogo." };
  if (order.status === "Entregado") return { key: "delivered", label: "Entregado", tone: "success", description: "La paquetería reporta tu pedido como entregado." };
  if (order.status === "Enviado") return { key: "shipped", label: "En camino", tone: "ink", description: order.tracking ? "Tu pedido va en camino. Usa la guía para rastrearlo." : "Tu pedido va en camino." };
  if (order.paymentStatus === "Pagado") return { key: "paid", label: "Preparando envío", tone: "success", description: "Recibimos tu pago. Estamos preparando tu paquete." };
  return { key: "awaiting-payment", label: "Pendiente de pago", tone: "warning", description: "Apartamos tus libros 24 horas mientras completas el pago." };
}

/** Pasos de la línea de tiempo del pedido y hasta cuál se ha llegado. */
export const ORDER_STEPS = ["Pedido recibido", "Pago confirmado", "En camino", "Entregado"] as const;
export function orderProgress(status: CustomerOrderStatus["key"]) {
  return { "awaiting-payment": 0, paid: 1, shipped: 2, delivered: 3, cancelled: -1, refunded: -1 }[status];
}
