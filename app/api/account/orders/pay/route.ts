import { NextResponse } from "next/server";
import { getOrderById, setOrderPaymentPreference } from "@/lib/admin-data";
import { getSignedInCustomer } from "@/lib/customer-auth";
import { createPreference, mercadoPagoConfigured } from "@/lib/mercadopago";
import { isRateLimited } from "@/lib/security";

export async function POST(request: Request) {
  const customer = await getSignedInCustomer();
  if (!customer) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
  if (await isRateLimited(request, "pay", 10, 600, customer.email)) return NextResponse.json({ error: "Demasiados intentos." }, { status: 429 });
  if (!mercadoPagoConfigured()) return NextResponse.json({ error: "El pago en línea no está disponible por ahora." }, { status: 503 });
  try {
    const { orderId } = await request.json();
    const order = await getOrderById(String(orderId || ""));
    if (!order || order.email.toLowerCase() !== customer.email) return NextResponse.json({ error: "No encontramos ese pedido." }, { status: 404 });
    if (order.paymentStatus !== "Pendiente" || order.status !== "Pendiente") return NextResponse.json({ error: "Este pedido ya no está pendiente de pago." }, { status: 409 });
    const preference = await createPreference(order);
    await setOrderPaymentPreference(order.id, preference.id);
    return NextResponse.json({ paymentUrl: preference.url });
  } catch (error) {
    console.error("[pagos]", error);
    return NextResponse.json({ error: "No pudimos iniciar el pago. Intenta de nuevo." }, { status: 502 });
  }
}
