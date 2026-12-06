import Link from "next/link";
import { BadgeCheck } from "lucide-react";
import ReviewForm from "@/components/reviews/review-form";
import Stars from "@/components/reviews/stars";
import { formatDate } from "@/lib/format";
import { ratingSummary, type PublicReview, type Review } from "@/lib/reviews";

type Viewer =
  | { state: "anonimo" }
  | { state: "sin-compra" }
  | { state: "puede"; review: Review | null };

/** Reseñas aprobadas de un libro y, para quien lo compró, el formulario para opinar. */
export default function BookReviews({ bookId, reviews, viewer }: { bookId: string; reviews: PublicReview[]; viewer: Viewer }) {
  const summary = ratingSummary(reviews);
  return (
    <section aria-labelledby="resenas-titulo" id="resenas" className="scroll-mt-32">
      <h2 id="resenas-titulo" className="text-heading flex items-center gap-3"><span aria-hidden="true" className="size-1.5 rotate-45 bg-accent" />Opiniones de lectores</h2>
      {summary ? (
        <p className="mt-3 flex flex-wrap items-center gap-3 text-text"><Stars value={summary.average} size={20} /><b className="text-lg">{summary.average.toLocaleString("es-MX")}</b><span className="text-muted">· {summary.count} {summary.count === 1 ? "reseña" : "reseñas"} de compradores verificados</span></p>
      ) : (
        <p className="mt-3 text-muted">Aún no hay reseñas de este libro.</p>
      )}

      {reviews.length > 0 && (
        <ul className="mt-5 grid max-w-prose gap-4">
          {reviews.map((review) => (
            <li key={review.id} className="rounded-card border border-line bg-surface p-5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><Stars value={review.rating} /><b className="text-ink">{review.title}</b></div>
              <p className="mt-2 whitespace-pre-line text-text">{review.body}</p>
              <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted"><span className="inline-flex items-center gap-1 font-medium text-success"><BadgeCheck size={15} aria-hidden="true" /> Compra verificada</span>· {review.displayName} · {formatDate(review.createdAt)}</p>
              {review.reply && <div className="mt-3 border-l-2 border-gold pl-3 text-sm text-text"><b className="block text-ink">Respuesta de El Diván</b><span className="whitespace-pre-line">{review.reply}</span></div>}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6 max-w-prose">
        {viewer.state === "anonimo" && <p className="text-sm text-muted">¿Compraste este libro? <Link href="/cuenta" className="text-accent underline underline-offset-2">Inicia sesión</Link> con la cuenta de tu compra para dejar tu opinión.</p>}
        {viewer.state === "sin-compra" && <p className="text-sm text-muted">Solo pueden opinar quienes compraron este libro en la tienda y ya lo recibieron.</p>}
        {viewer.state === "puede" && (viewer.review?.status === "aprobada"
          ? <p className="text-sm text-muted">Gracias por tu reseña: ya está publicada.</p>
          : <>
              {viewer.review?.status === "pendiente" && <p className="mb-3 text-sm text-muted">Tu reseña está en revisión. Puedes corregirla mientras tanto.</p>}
              {viewer.review?.status === "rechazada" && <p className="mb-3 text-sm text-muted">Tu reseña anterior no se publicó. Puedes escribir una nueva.</p>}
              <h3 className="mb-3 font-serif text-xl text-ink">{viewer.review ? "Tu reseña" : "Escribe tu reseña"}</h3>
              <ReviewForm bookId={bookId} initial={viewer.review && viewer.review.status === "pendiente" ? { rating: viewer.review.rating, title: viewer.review.title, body: viewer.review.body } : undefined} />
            </>)}
      </div>
    </section>
  );
}
