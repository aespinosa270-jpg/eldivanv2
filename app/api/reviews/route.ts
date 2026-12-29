import { NextResponse } from "next/server";
import { submitReview } from "@/lib/admin-data";
import { getSignedInCustomer } from "@/lib/customer-auth";
import { logEvent } from "@/lib/events";
import { parseReviewInput } from "@/lib/reviews";
import { isRateLimited } from "@/lib/security";

// Reseña de un libro: requiere sesión de cliente. Si la cuenta ya lo compró y recibió, se marca «Compra verificada».
// Queda «pendiente» hasta que la tienda la apruebe.
export async function POST(request: Request) {
  const customer = await getSignedInCustomer();
  if (!customer) return NextResponse.json({ error: "Inicia sesión para escribir tu reseña." }, { status: 401 });
  if (await isRateLimited(request, "reviews", 10, 3600, customer.email)) return NextResponse.json({ error: "Demasiados intentos. Intenta más tarde." }, { status: 429 });
  const parsed = parseReviewInput(await request.json().catch(() => ({})));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    const review = await submitReview({ email: customer.email, name: customer.name, ...parsed.value });
    await logEvent("catalogo", "info", `Nueva reseña por moderar (${review.rating}★).`, review.bookId);
    return NextResponse.json({ ok: true, review: { id: review.id, status: review.status } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "No se pudo guardar tu reseña." }, { status: 403 });
  }
}
