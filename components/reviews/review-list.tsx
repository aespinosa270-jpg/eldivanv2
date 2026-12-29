"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { BadgeCheck, MessageCircle, ThumbsUp } from "lucide-react";
import Stars from "@/components/reviews/stars";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { ratingBreakdown, REVIEW_LIMITS, type PublicComment, type PublicReview } from "@/lib/reviews";

type Dated<T> = T & { date: string };
type ListedReview = Dated<Omit<PublicReview, "comments">> & { comments: Dated<PublicComment>[] };

async function send(url: string, body: unknown): Promise<{ ok: true; data: { helpful?: number } } | { ok: false; error: string }> {
  try {
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await response.json().catch(() => ({}));
    return response.ok ? { ok: true, data } : { ok: false, error: data.error || "No se pudo guardar." };
  } catch { return { ok: false, error: "Sin conexión. Inténtalo de nuevo." }; }
}

/** Desglose por estrellas (también filtra), orden y lista de reseñas publicadas. */
export default function ReviewList({ reviews, signedIn, loginHref }: { reviews: ListedReview[]; signedIn: boolean; loginHref: string }) {
  const [stars, setStars] = useState<number | null>(null);
  const [sort, setSort] = useState<"utiles" | "recientes">("utiles");
  const newest = (a: ListedReview, b: ListedReview) => b.createdAt.localeCompare(a.createdAt);
  const shown = reviews
    .filter((review) => stars === null || review.rating === stars)
    .sort(sort === "recientes" ? newest : (a, b) => b.helpful - a.helpful || Number(b.verified) - Number(a.verified) || newest(a, b));

  return (
    <>
      <ul aria-label="Calificaciones por estrellas" className="mt-4 grid max-w-md">
        {ratingBreakdown(reviews).map((row) => (
          <li key={row.stars}>
            <button type="button" disabled={!row.count} aria-pressed={stars === row.stars} onClick={() => setStars(stars === row.stars ? null : row.stars)}
              aria-label={`${row.stars} ${row.stars === 1 ? "estrella" : "estrellas"}: ${row.count} ${row.count === 1 ? "reseña" : "reseñas"}`}
              className={cn("grid min-h-11 w-full grid-cols-[5.5rem_1fr_3rem] items-center gap-3 rounded-control px-2 text-left text-sm text-text enabled:hover:bg-paper-2 disabled:text-muted", stars === row.stars && "bg-paper-2 font-semibold")}>
              <span>{row.stars} {row.stars === 1 ? "estrella" : "estrellas"}</span>
              <span className="h-2.5 overflow-hidden rounded-full bg-paper-2 ring-1 ring-inset ring-line"><span className="block h-full bg-gold" style={{ width: `${row.percent}%` }} /></span>
              <span className="text-right tabular-nums">{row.percent} %</span>
            </button>
          </li>
        ))}
      </ul>

      <div className="mt-4 flex max-w-prose flex-wrap items-center justify-between gap-3">
        <p aria-live="polite" className="text-sm text-muted">
          {stars === null ? "Todas las reseñas" : `Reseñas de ${stars} ${stars === 1 ? "estrella" : "estrellas"}`}
          {stars !== null && <button type="button" onClick={() => setStars(null)} className="ml-2 min-h-11 text-accent underline underline-offset-2">Ver todas</button>}
        </p>
        {reviews.length > 1 && (
          <label className="flex items-center gap-2 text-sm text-muted">Ordenar
            <select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)} className="min-h-11 rounded-control border border-line-strong/70 bg-surface px-3 text-text">
              <option value="utiles">Más útiles</option><option value="recientes">Más recientes</option>
            </select>
          </label>
        )}
      </div>

      <ul className="mt-3 grid max-w-prose gap-4">
        {shown.map((review) => <ReviewItem key={review.id} review={review} signedIn={signedIn} loginHref={loginHref} />)}
      </ul>
    </>
  );
}

const action = "inline-flex min-h-11 items-center gap-2 rounded-control border border-line-strong/70 px-3 text-sm font-medium text-ink hover:border-ink disabled:opacity-60";

function ReviewItem({ review, signedIn, loginHref }: { review: ListedReview; signedIn: boolean; loginHref: string }) {
  const [helpful, setHelpful] = useState(review.helpful);
  const [voted, setVoted] = useState(review.voted);
  const [writing, setWriting] = useState(false);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function vote() {
    setBusy(true); setError("");
    const result = await send("/api/reviews/helpful", { reviewId: review.id, helpful: !voted });
    if (result.ok) { setVoted(!voted); setHelpful(result.data.helpful ?? helpful); } else setError(result.error);
    setBusy(false);
  }
  async function comment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = new FormData(event.currentTarget).get("body");
    setBusy(true); setError("");
    const result = await send("/api/reviews/comments", { reviewId: review.id, body });
    if (result.ok) { setSent(true); setWriting(false); } else setError(result.error);
    setBusy(false);
  }

  return (
    <li className="rounded-card border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><Stars value={review.rating} />{review.title && <b className="text-ink">{review.title}</b>}</div>
      <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted">
        <span>{review.displayName} · {review.date}</span>
        {review.verified && <span className="inline-flex items-center gap-1 font-medium text-success"><BadgeCheck size={15} aria-hidden="true" /> Compra verificada</span>}
      </p>
      <p className="mt-3 whitespace-pre-line break-words text-text">{review.body}</p>
      {review.reply && <div className="mt-3 border-l-2 border-gold pl-3 text-sm text-text"><b className="block text-ink">Respuesta de El Diván</b><span className="whitespace-pre-line">{review.reply}</span></div>}

      {helpful > 0 && <p className="mt-3 text-sm text-muted">A {helpful} {helpful === 1 ? "persona le" : "personas les"} resultó útil.</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {!review.mine && (signedIn
          ? <button type="button" onClick={vote} disabled={busy} aria-pressed={voted} className={cn(action, voted && "border-ink bg-paper-2")}><ThumbsUp size={16} aria-hidden="true" /> {voted ? "Te resultó útil" : "Útil"}</button>
          : <Link href={loginHref} className={action}><ThumbsUp size={16} aria-hidden="true" /> Útil</Link>)}
        {signedIn
          ? <button type="button" onClick={() => { setWriting(!writing); setSent(false); setError(""); }} aria-expanded={writing} className={action}><MessageCircle size={16} aria-hidden="true" /> Comentar</button>
          : <Link href={loginHref} className={action}><MessageCircle size={16} aria-hidden="true" /> Inicia sesión para comentar</Link>}
      </div>
      {error && <p role="alert" className="mt-3 rounded-control bg-danger-soft p-3 text-sm text-danger">{error}</p>}
      {sent && <p role="status" className="mt-3 rounded-control bg-success-soft p-3 text-sm text-text">Gracias. Tu comentario quedó en revisión y aparecerá aquí cuando lo aprobemos.</p>}
      {writing && (
        <form onSubmit={comment} className="mt-3 grid gap-3">
          <Textarea label="Tu comentario" name="body" required minLength={REVIEW_LIMITS.minComment} maxLength={REVIEW_LIMITS.comment} rows={3} hint="Se publica con tu nombre y la inicial de tu apellido, después de revisarlo." />
          <div><Button type="submit" disabled={busy}>{busy ? "Enviando…" : "Enviar comentario"}</Button></div>
        </form>
      )}

      {review.comments.length > 0 && (
        <ul aria-label="Comentarios" className="mt-4 grid gap-3 border-t border-line pt-4">
          {review.comments.map((item) => (
            <li key={item.id} className="border-l-2 border-line pl-3 text-sm">
              <p className="text-muted"><b className="font-semibold text-ink">{item.displayName}</b> · {item.date}</p>
              <p className="mt-1 whitespace-pre-line break-words text-text">{item.body}</p>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
