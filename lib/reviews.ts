// Reseñas de compradores verificados y testimonios. Tipos y validación compartidos (sin dependencias de servidor).
// Regla de la tienda: nunca se inventan reseñas; solo opina quien compró el libro, y todo pasa por moderación.

export type ReviewStatus = "pendiente" | "aprobada" | "rechazada";
export type Review = {
  id: string; bookId: string; orderId: string;
  /** Correo de la cuenta que la escribió: privado, solo lo ve la administración. */
  email: string;
  /** Nombre público: nombre y la inicial del apellido. */
  displayName: string;
  rating: number; title?: string; body: string;
  status: ReviewStatus; createdAt: string; updatedAt?: string; moderatedAt?: string;
  /** Respuesta pública opcional de la tienda. */
  reply?: string;
};
export type PublicReview = Pick<Review, "id" | "displayName" | "rating" | "title" | "body" | "createdAt" | "reply">;
export type Testimonial = { id: string; quote: string; author: string; role?: string; visible: boolean; createdAt: string };

export const REVIEW_LIMITS = { title: 80, body: 2000, minBody: 10, reply: 600, quote: 400, author: 80, role: 80 } as const;

/** «Ana María López» → «Ana María L.» */
export function publicName(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "Comprador verificado";
  if (parts.length === 1) return parts[0].slice(0, 40);
  const last = parts.pop()!;
  return `${parts.slice(0, 2).join(" ").slice(0, 40)} ${last[0].toUpperCase()}.`;
}

export function parseReviewInput(body: Record<string, unknown>): { ok: true; value: { bookId: string; rating: number; title?: string; body: string } } | { ok: false; error: string } {
  const bookId = typeof body.bookId === "string" ? body.bookId.trim().slice(0, 100) : "";
  const rating = Number(body.rating);
  const title = typeof body.title === "string" ? body.title.trim().slice(0, REVIEW_LIMITS.title) : "";
  const text = typeof body.body === "string" ? body.body.trim().slice(0, REVIEW_LIMITS.body) : "";
  if (!bookId) return { ok: false, error: "Falta el libro." };
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { ok: false, error: "Elige de 1 a 5 estrellas." };
  if (text.length < REVIEW_LIMITS.minBody) return { ok: false, error: `Cuéntanos un poco más (al menos ${REVIEW_LIMITS.minBody} caracteres).` };
  return { ok: true, value: { bookId, rating, ...(title ? { title } : {}), body: text } };
}

export function ratingSummary(reviews: Pick<Review, "rating">[]) {
  if (!reviews.length) return null;
  const average = Math.round((reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length) * 10) / 10;
  return { average, count: reviews.length };
}
