import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { getOrderById, updateOrder, type OrderStatus, type PaymentStatus } from "@/lib/admin-data";
import { sendMail, templates } from "@/lib/email";
import { scheduleMlSync } from "@/lib/mercadolibre";

const statuses = ["Pendiente", "Procesando", "Enviado", "Entregado", "Cancelado"];
const payments = ["Pendiente", "Pagado", "Reembolsado"];

export async function PATCH(request: Request) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const body = await request.json();
  if (typeof body.id !== "string" || !statuses.includes(body.status) || !payments.includes(body.paymentStatus)) return NextResponse.json({ error: "Estado no válido." }, { status: 400 });
  try {
    const before = await getOrderById(body.id);
    const order = await updateOrder(body.id, { status: body.status as OrderStatus, paymentStatus: body.paymentStatus as PaymentStatus, tracking: String(body.tracking || "").trim().slice(0, 100), carrier: String(body.carrier || "").trim().slice(0, 100) });
    if (before && before.status !== "Enviado" && order.status === "Enviado" && order.channel !== "mercadolibre" && order.email) await sendMail(templates.orderShipped(order), order.id);
    scheduleMlSync(); // cancelar/reembolsar devuelve existencias
    return NextResponse.json({ order });
  } catch { return NextResponse.json({ error: "No se encontró el pedido." }, { status: 404 }); }
}
