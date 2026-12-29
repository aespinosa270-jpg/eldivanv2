import ReviewForm from "@/components/reviews/review-form";
import ReviewList from "@/components/reviews/review-list";
import Stars from "@/components/reviews/stars";
import { ButtonLink } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { accountHref } from "@/lib/return-path";
import { ratingSummary, type PublicReview, type Review } from "@/lib/reviews";

export type ReviewViewer = { signedIn: false } | { signedIn: true; verified: boolean; review: Review | null };

/** Opiniones de un libro: promedio y desglose por estrellas, reseñas aprobadas con comentarios y formulario para quien tiene cuenta. */
export default function BookReviews({ bookId, slug, reviews, viewer }: { bookId: string; slug: string; reviews: PublicReview[]; viewer: ReviewViewer }) {
  const summary = ratingSummary(reviews);
  const loginHref = accountHref(`/libro/${slug}`);
  const mine = viewer.signedIn ? viewer.review : null;
  return (
    <section aria-labelledby="resenas-titulo" id="resenas" className="scroll-mt-32">
      <h2 id="resenas-titulo" className="text-heading flex items-center gap-3"><span aria-hidden="true" className="size-1.5 rotate-45 bg-accent" />Opiniones de lectores</h2>
      {summary ? (
        <p className="mt-3 flex flex-wrap items-center gap-3 text-text"><Stars value={summary.average} size={20} /><b className="text-lg">{summary.average.toLocaleString("es-MX")} de 5</b><span className="text-muted">· {summary.count} {summary.count === 1 ? "reseña" : "reseñas"}</span></p>
      ) : (
        <p className="mt-3 text-muted">Aún no hay reseñas de este libro. {!mine && "Sé la primera persona en opinar."}</p>
      )}

      {/* Las fechas se formatean aquí para que servidor y navegador muestren lo mismo. */}
      {reviews.length > 0 && <ReviewList signedIn={viewer.signedIn} loginHref={loginHref} reviews={reviews.map((review) => ({ ...review, date: formatDate(review.createdAt), comments: review.comments.map((comment) => ({ ...comment, date: formatDate(comment.createdAt) })) }))} />}

      <div id="escribir-resena" className="mt-8 max-w-prose scroll-mt-32">
        {!viewer.signedIn ? (
          <div className="grid justify-items-start gap-3 rounded-card border border-line bg-surface p-5 sm:p-6">
            <h3 className="font-serif text-xl text-ink">¿Ya lo leíste?</h3>
            <p className="text-text">Inicia sesión o crea tu cuenta para calificarlo y escribir tu reseña.</p>
            <ButtonLink href={loginHref} variant="secondary">Escribir una reseña</ButtonLink>
          </div>
        ) : mine?.status === "aprobada" ? (
          <p className="text-sm text-muted">Gracias por tu reseña: ya está publicada.</p>
        ) : (
          <>
            {mine?.status === "pendiente" && <p className="mb-3 text-sm text-muted">Tu reseña está en revisión. Puedes corregirla mientras tanto.</p>}
            {mine?.status === "rechazada" && <p className="mb-3 text-sm text-muted">Tu reseña anterior no se publicó. Puedes escribir una nueva.</p>}
            <h3 className="mb-3 font-serif text-xl text-ink">{mine ? "Tu reseña" : "Escribe tu reseña"}</h3>
            <ReviewForm bookId={bookId} verified={viewer.verified} initial={mine?.status === "pendiente" ? { rating: mine.rating, title: mine.title, body: mine.body } : undefined} />
          </>
        )}
      </div>
    </section>
  );
}
