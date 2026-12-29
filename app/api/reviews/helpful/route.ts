import { NextResponse } from "next/server";
import { setReviewHelpful } from "@/lib/admin-data";
import { getSignedInCustomer } from "@/lib/customer-auth";
import { isRateLimited } from "@/lib/security";

// { reviewId, helpful } marca o desmarca una reseña como útil. Un voto por cuenta.
export async function POST(request: Request) {
  const customer = await getSignedInCustomer();
  if (!customer) return NextResponse.json({ error: "Inicia sesión para votar." }, { status: 401 });
  if (await isRateLimited(request, "review-votes", 60, 3600, customer.email)) return NextResponse.json({ error: "Demasiados intentos. Intenta más tarde." }, { status: 429 });
  const body = await request.json().catch(() => null) as { reviewId?: unknown; helpful?: unknown } | null;
  if (typeof body?.reviewId !== "string" || typeof body.helpful !== "boolean") return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  try {
    return NextResponse.json({ ok: true, helpful: await setReviewHelpful(customer.email, body.reviewId, body.helpful) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "No se pudo guardar tu voto." }, { status: 403 });
  }
}
