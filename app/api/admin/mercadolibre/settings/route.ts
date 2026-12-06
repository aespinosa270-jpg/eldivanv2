import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { saveMlPricing, setBookMlOptions } from "@/lib/admin-data";
import { scheduleMlSync } from "@/lib/mercadolibre";
import { validDiscount } from "@/lib/ml-pricing";

// { pricing: { enabled, discountPct } }                     → regla general de precio (apagada por defecto).
// { bookId, noSync?: boolean, discountPct?: number | null | "general" } → opciones de un libro vinculado.
export async function POST(request: Request) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const body = await request.json().catch(() => ({})) as { pricing?: { enabled?: unknown; discountPct?: unknown }; bookId?: unknown; noSync?: unknown; discountPct?: unknown };
  try {
    if (body.pricing) {
      const pricing = { enabled: body.pricing.enabled === true, discountPct: Number(body.pricing.discountPct) };
      if (!validDiscount(pricing.discountPct)) return NextResponse.json({ error: "El porcentaje debe estar entre 0 y 50." }, { status: 400 });
      return NextResponse.json({ ok: true, pricing: await saveMlPricing(pricing) });
    }
    if (typeof body.bookId === "string" && body.bookId) {
      const noSync = typeof body.noSync === "boolean" ? body.noSync : undefined;
      const discountPct = body.discountPct === "general" || body.discountPct === null ? body.discountPct : body.discountPct === undefined ? undefined : Number(body.discountPct);
      if (typeof discountPct === "number" && !validDiscount(discountPct)) return NextResponse.json({ error: "El porcentaje debe estar entre 0 y 50." }, { status: 400 });
      const book = await setBookMlOptions(body.bookId, { noSync, discountPct });
      if (noSync === false) scheduleMlSync(); // al volver a sincronizar, se envía su existencia actual
      return NextResponse.json({ ok: true, book: { id: book.id, noSync: Boolean(book.mlNoSync), priceRule: book.mlDiscountPct } });
    }
    return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "No se pudo guardar." }, { status: 400 });
  }
}
