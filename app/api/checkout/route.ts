import { after, NextResponse } from "next/server";
import { createCheckoutOrder, setOrderPaymentPreference, type ShippingAddress } from "@/lib/admin-data";
import { getSignedInCustomer } from "@/lib/customer-auth";
import { sendMail, templates } from "@/lib/email";
import { validateFiscal } from "@/lib/fiscal";
import { createPreference, mercadoPagoConfigured } from "@/lib/mercadopago";
import { isRateLimited } from "@/lib/security";
import { verifyRate } from "@/lib/shipping";
import { scheduleMlSync } from "@/lib/mercadolibre";

const clean = (value: unknown, max: number) => String(value ?? "").trim().replace(/\s+/g, " ").slice(0, max);

function parseAddress(raw: unknown, fallbackName: string): { ok: true; value: ShippingAddress } | { ok: false; error: string } {
  const a = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const phone = String(a.phone ?? "").replace(/\D/g, "").replace(/^52/, "").slice(-10);
  const value: ShippingAddress = { name: clean(a.name, 100) || fallbackName, phone, street: clean(a.street, 150), neighborhood: clean(a.neighborhood, 100), city: clean(a.city, 100), state: clean(a.state, 60), postalCode: clean(a.postalCode, 5), references: clean(a.references, 200) || undefined };
  if (value.name.length < 2) return { ok: false, error: "Escribe el nombre de quien recibe." };
  if (!/^\d{10}$/.test(value.phone)) return { ok: false, error: "Escribe un teléfono de 10 dígitos para la paquetería." };
  if (value.street.length < 3 || value.neighborhood.length < 2 || value.city.length < 2 || value.state.length < 2) return { ok: false, error: "Completa calle y número, colonia, ciudad y estado." };
  if (!/^\d{5}$/.test(value.postalCode)) return { ok: false, error: "El código postal debe tener 5 dígitos." };
  return { ok: true, value };
}

export async function POST(request: Request) {
  const customer = await getSignedInCustomer();
  if (!customer) return NextResponse.json({ error: "Inicia sesión para confirmar tu pedido." }, { status: 401 });
  if (await isRateLimited(request, "checkout", 12, 600, customer.email)) return NextResponse.json({ error: "Demasiados intentos. Espera unos minutos." }, { status: 429 });
  try {
    const body = await request.json();
    const address = parseAddress(body.shipTo, customer.name);
    if (!address.ok) return NextResponse.json({ error: address.error }, { status: 400 });

    const rate = await verifyRate(clean(body.shipping?.quotationId, 80), clean(body.shipping?.rateId, 80));
    if (!rate) return NextResponse.json({ error: "La tarifa de envío ya no está vigente. Vuelve a calcular el envío." }, { status: 400 });

    let fiscal;
    if (body.invoice === true) {
      const result = validateFiscal(body.fiscal);
      if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
      fiscal = result.value;
    }
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const items = rawItems.map((item: { bookId?: unknown; quantity?: unknown }) => ({ bookId: clean(item.bookId, 80), quantity: Number(item.quantity) }));

    const order = await createCheckoutOrder({
      name: customer.name, email: customer.email, shipTo: address.value,
      shipping: { cost: rate.price, provider: rate.provider, service: rate.service, days: rate.days },
      items, couponCode: clean(body.couponCode, 40) || undefined, fiscal,
    });
    after(() => sendMail(templates.orderCreated(order), order.id));
    scheduleMlSync(); // el stock apartado también baja en Mercado Libre

    const summary = { id: order.id, total: order.total, discount: order.discount || 0, shippingCost: order.shippingCost || 0 };
    if (!mercadoPagoConfigured()) return NextResponse.json({ order: summary, manualPayment: true }, { status: 201 });
    try {
      const preference = await createPreference(order);
      await setOrderPaymentPreference(order.id, preference.id);
      return NextResponse.json({ order: summary, paymentUrl: preference.url }, { status: 201 });
    } catch (error) {
      console.error("[pagos] no se pudo crear la preferencia:", error);
      // The order exists and its stock is reserved; the customer can retry the payment from the order page.
      return NextResponse.json({ order: summary, paymentError: true }, { status: 201 });
    }
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "No pudimos crear tu pedido." }, { status: 400 });
  }
}
