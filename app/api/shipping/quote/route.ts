import { NextResponse } from "next/server";
import { isRateLimited } from "@/lib/security";
import { flatRate, quoteShipping } from "@/lib/shipping";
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
    const items = (Array.isArray(body.items) ? body.items : []).slice(0, 30).map((item: { quantity?: unknown }) => ({ quantity: Math.min(10, Math.max(1, Math.floor(Number(item.quantity) || 1))) }));
    if (!items.length) return NextResponse.json({ error: "Tu carrito está vacío." }, { status: 400 });
    try { return NextResponse.json({ rates: await quoteShipping({ postalCode, state, city, neighborhood: neighborhood || city }, items) }); }
    catch (error) { await logEvent("envios", "warn", `Cotización de Skydropx falló (C.P. ${postalCode}); se ofreció la tarifa fija: ${error instanceof Error ? error.message : error}`); return NextResponse.json({ rates: [flatRate()], fallback: true }); }
  } catch { return NextResponse.json({ error: "Solicitud no válida." }, { status: 400 }); }
}
