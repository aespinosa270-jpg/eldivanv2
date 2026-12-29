import { NextResponse } from "next/server";
import { addReviewComment } from "@/lib/admin-data";
import { getSignedInCustomer } from "@/lib/customer-auth";
import { logEvent } from "@/lib/events";
import { parseCommentInput } from "@/lib/reviews";
import { isRateLimited } from "@/lib/security";

// { reviewId, body } comenta una reseña publicada. Requiere cuenta y queda «pendiente» hasta que la tienda lo apruebe.
export async function POST(request: Request) {
  const customer = await getSignedInCustomer();
  if (!customer) return NextResponse.json({ error: "Inicia sesión para comentar." }, { status: 401 });
  if (await isRateLimited(request, "review-comments", 15, 3600, customer.email)) return NextResponse.json({ error: "Demasiados intentos. Intenta más tarde." }, { status: 429 });
  const parsed = parseCommentInput(await request.json().catch(() => null) ?? {});
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    const { comment, bookId } = await addReviewComment({ email: customer.email, name: customer.name, ...parsed.value });
    await logEvent("catalogo", "info", "Nuevo comentario por moderar en una reseña.", bookId);
    return NextResponse.json({ ok: true, comment: { id: comment.id, status: comment.status } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "No se pudo guardar tu comentario." }, { status: 403 });
  }
}
