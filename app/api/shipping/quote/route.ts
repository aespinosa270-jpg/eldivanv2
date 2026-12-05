import { NextResponse } from "next/server";
import { isRateLimited } from "@/lib/security";
import { flatRate, quoteShipping, ShippingCoverageError } from "@/lib/shipping";
import { parcelItemsFor } from "@/lib/shipment-flow";
import { logEvent } from "@/lib/events";

export async function POST(request: Request) {
  if (await isRateLimited(request, "quote", 40, 600)) return NextResponse.json({ error: "Demasiadas consultas. Intenta de nuevo en unos minutos." }, { status: 429 });
  try {
    const body = await request.json();
    const postalCode = String(body.postalCode || "").trim();
    const state = String(body.state || "").trim().slice(0, 60);
    const city = String(body.city || "").trim().slice(0, 100);
    const neighborhood = String(body.neighborhood || "").trim().slice(0, 100);
    if (!/^\d{5}$/.test(postalCode) || !state || !city) return NextResponse.json({ error: "Escribe código postal, estado y ciudad para calcular el envío." }, { status: 400 });
    const lines = (Array.isArray(body.items) ? body.items : []).slice(0, 30).map((item: { bookId?: unknown; quantity?: unknown }) => ({ bookId: String(item.bookId ?? "").slice(0, 80), quantity: Math.min(10, Math.max(1, Math.floor(Number(item.quantity) || 1))) }));
    if (!lines.length) return NextResponse.json({ error: "Tu carrito está vacío." }, { status: 400 });
    const items = await parcelItemsFor(lines);
    try { return NextResponse.json({ rates: await quoteShipping({ postalCode, state, city, neighborhood: neighborhood || city }, items) }); }
    catch (error) {
      if (error instanceof ShippingCoverageError) {
        await logEvent("envios", "warn", `Sin cobertura de paqueterías para C.P. ${postalCode} (${city}, ${state}).`);
        return NextResponse.json({ error: error.message, noCoverage: true }, { status: 422 });
      } await logEvent("envios", "warn", `Cotización de Skydropx falló (C.P. ${postalCode}); se ofreció la tarifa fija: ${error instanceof Error ? error.message : error}`); return NextResponse.json({ rates: [flatRate()], fallback: true }); }
  } catch { return NextResponse.json({ error: "Solicitud no válida." }, { status: 400 }); }
}
