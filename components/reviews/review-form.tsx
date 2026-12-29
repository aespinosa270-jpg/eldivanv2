"use client";

import { FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/field";
import { REVIEW_LIMITS } from "@/lib/reviews";

const words = ["", "No me gustó", "Regular", "Bueno", "Muy bueno", "Excelente"];

/** Formulario de reseña para quien tiene cuenta. Se publica después de que la tienda la revisa. */
export default function ReviewForm({ bookId, verified, initial }: { bookId: string; verified: boolean; initial?: { rating: number; title?: string; body: string } }) {
  const [rating, setRating] = useState(initial?.rating || 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!rating) { setError("Elige de 1 a 5 estrellas."); return; }
    const data = new FormData(event.currentTarget);
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/reviews", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bookId, rating, title: data.get("title"), body: data.get("body") }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) { setError(result.error || "No se pudo enviar tu reseña."); return; }
      setDone(true);
    } catch { setError("Sin conexión. Inténtalo de nuevo."); }
    finally { setBusy(false); }
  }

  if (done) return <p role="status" className="rounded-card border border-success/30 bg-success-soft p-5 text-text">Gracias. Tu reseña quedó en revisión y aparecerá aquí cuando la aprobemos.</p>;

  return (
    <form onSubmit={submit} className="grid gap-4 rounded-card border border-line bg-surface p-5 sm:p-6">
      <fieldset>
        <legend className="text-sm font-medium text-text">Tu calificación</legend>
        <div className="mt-1 flex items-center gap-3">
          <div className="flex" role="radiogroup" aria-label="Calificación">
            {[1, 2, 3, 4, 5].map((value) => (
              <label key={value} className="cursor-pointer p-1">
                <input type="radio" name="rating" value={value} checked={rating === value} onChange={() => setRating(value)} className="peer sr-only" />
                <span className="sr-only">{value} {value === 1 ? "estrella" : "estrellas"}: {words[value]}</span>
                <svg aria-hidden="true" viewBox="0 0 20 20" className={`size-8 transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-ink ${value <= rating ? "fill-gold" : "fill-line-strong/60 hover:fill-gold/60"}`}><path d="M10 1.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.6 7.7l5.8-.8L10 1.6z" /></svg>
              </label>
            ))}
          </div>
          <span aria-live="polite" className="text-sm text-muted">{words[rating]}</span>
        </div>
      </fieldset>
      <Input label="Título" name="title" optional maxLength={REVIEW_LIMITS.title} defaultValue={initial?.title} />
      <Textarea label="Tu opinión" name="body" required minLength={REVIEW_LIMITS.minBody} maxLength={REVIEW_LIMITS.body} rows={5} defaultValue={initial?.body} hint="¿Para quién lo recomendarías? ¿Qué te aportó?" />
      {error && <p role="alert" className="rounded-control bg-danger-soft p-3 text-sm text-danger">{error}</p>}
      <div><Button type="submit" disabled={busy}>{busy ? "Enviando…" : initial ? "Actualizar reseña" : "Enviar reseña"}</Button></div>
      <p className="text-xs text-muted">{verified ? "Compraste este libro: tu reseña llevará la etiqueta «Compra verificada». " : ""}Se publica con tu nombre y la inicial de tu apellido. Revisamos cada reseña antes de publicarla.</p>
    </form>
  );
}
