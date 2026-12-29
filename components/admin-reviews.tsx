"use client";

import { useState } from "react";
import { Check, Eye, EyeOff, Plus, Save, Trash2, X } from "lucide-react";
import type { Book } from "@/lib/types";
import { REVIEW_LIMITS, type Review, type ReviewComment, type ReviewStatus, type Testimonial } from "@/lib/reviews";

const tabs: { key: ReviewStatus | "comentarios" | "testimonios"; label: string }[] = [{ key: "pendiente", label: "Por revisar" }, { key: "aprobada", label: "Publicadas" }, { key: "rechazada", label: "Rechazadas" }, { key: "comentarios", label: "Comentarios" }, { key: "testimonios", label: "Testimonios" }];
const stars = (n: number) => "★".repeat(n) + "☆".repeat(5 - n);

/** Moderación de reseñas y comentarios, y edición de testimonios. */
export default function AdminReviews({ initialReviews, initialTestimonials, books }: { initialReviews: Review[]; initialTestimonials: Testimonial[]; books: Book[] }) {
  const [reviews, setReviews] = useState(initialReviews);
  const [testimonials, setTestimonials] = useState(initialTestimonials);
  const [tab, setTab] = useState<(typeof tabs)[number]["key"]>("pendiente");
  const [replying, setReplying] = useState<string | null>(null);
  const [draft, setDraft] = useState<Partial<Testimonial> | null>(null);
  const [busy, setBusy] = useState(""); const [error, setError] = useState(""); const [message, setMessage] = useState("");
  const title = (bookId: string) => books.find((book) => book.id === bookId)?.title || "Libro eliminado";

  async function post(url: string, body: unknown, kind: string) {
    setBusy(kind); setError(""); setMessage("");
    try {
      const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "No se pudo guardar.");
      return data;
    } catch (cause) { setError(cause instanceof Error ? cause.message : "No se pudo guardar."); return null; }
    finally { setBusy(""); }
  }
  async function moderate(review: Review, changes: { status?: ReviewStatus; reply?: string | null }) {
    const data = await post("/api/admin/reviews", { id: review.id, ...changes }, review.id);
    if (!data) return;
    setReviews((current) => current.map((item) => (item.id === review.id ? data.review : item)));
    setReplying(null);
    if (changes.status) setMessage(changes.status === "aprobada" ? "Reseña publicada en la ficha del libro." : changes.status === "rechazada" ? "Reseña rechazada: no se publica." : "Reseña devuelta a revisión.");
  }
  async function remove(review: Review) {
    if (!confirm("¿Borrar esta reseña definitivamente?")) return;
    if (await post("/api/admin/reviews", { id: review.id, action: "delete" }, review.id)) setReviews((current) => current.filter((item) => item.id !== review.id));
  }
  async function moderateComment(review: Review, comment: ReviewComment, change: { status: ReviewStatus } | { action: "delete" }) {
    if ("action" in change && !confirm("¿Borrar este comentario definitivamente?")) return;
    const data = await post("/api/admin/reviews", { id: review.id, commentId: comment.id, ...change }, comment.id);
    if (!data) return;
    setReviews((current) => current.map((item) => (item.id === review.id ? data.review : item)));
    setMessage("action" in change ? "Comentario borrado." : change.status === "aprobada" ? "Comentario publicado." : "Comentario rechazado: no se publica.");
  }
  async function saveTestimonial(event: React.FormEvent) {
    event.preventDefault(); if (!draft) return;
    const data = await post("/api/admin/testimonials", draft, "testimonial");
    if (!data) return;
    setTestimonials((current) => current.some((item) => item.id === data.testimonial.id) ? current.map((item) => (item.id === data.testimonial.id ? data.testimonial : item)) : [data.testimonial, ...current]);
    setDraft(null); setMessage("Testimonio guardado.");
  }
  async function removeTestimonial(item: Testimonial) {
    if (!confirm("¿Borrar este testimonio?")) return;
    if (await post("/api/admin/testimonials", { id: item.id, action: "delete" }, item.id)) setTestimonials((current) => current.filter((entry) => entry.id !== item.id));
  }

  // Primero los comentarios por revisar; después, los más recientes.
  const comments = reviews.flatMap((review) => (review.comments || []).map((comment) => ({ review, comment })))
    .sort((a, b) => Number(b.comment.status === "pendiente") - Number(a.comment.status === "pendiente") || b.comment.createdAt.localeCompare(a.comment.createdAt));
  const shown = tab === "testimonios" || tab === "comentarios" ? [] : reviews.filter((review) => review.status === tab);
  return <>
    <div className="admin-heading"><div><p className="admin-eyebrow">CONFIANZA</p><h1 className="editorial-serif">Reseñas y testimonios</h1><p className="admin-muted">Pueden opinar y comentar las personas con cuenta. Si compraron el libro, su reseña lleva «Compra verificada». Nada se publica sin tu aprobación.</p></div></div>
    {message && <p className="admin-notice" role="status">{message}</p>}{error && <p className="admin-error" role="alert">{error}</p>}
    <div className="admin-tabs" role="tablist">{tabs.map((item) => <button key={item.key} role="tab" aria-selected={tab === item.key} className={tab === item.key ? "active" : ""} onClick={() => setTab(item.key)}>{item.label} ({item.key === "testimonios" ? testimonials.length : item.key === "comentarios" ? comments.filter(({ comment }) => comment.status === "pendiente").length : reviews.filter((review) => review.status === item.key).length})</button>)}</div>

    {tab !== "testimonios" && tab !== "comentarios" && (shown.length ? <div style={{ display: "grid", gap: 12 }}>{shown.map((review) => <section key={review.id} className="admin-panel" style={{ padding: "16px 20px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div><b style={{ color: "#c9a96a", letterSpacing: 2 }} aria-label={`${review.rating} de 5`}>{stars(review.rating)}</b> <b>{review.title}</b><p className="admin-muted" style={{ margin: "4px 0 0" }}>{title(review.bookId)} · {review.displayName} ({review.email}) · {review.orderId ? `compra verificada, pedido ${review.orderId}` : "sin compra comprobada"} · {new Date(review.updatedAt || review.createdAt).toLocaleDateString("es-MX")}</p></div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-start" }}>
          {review.status !== "aprobada" && <button className="admin-primary" disabled={!!busy} onClick={() => moderate(review, { status: "aprobada" })}><Check size={15}/> Publicar</button>}
          {review.status !== "rechazada" && <button className="admin-secondary" disabled={!!busy} onClick={() => moderate(review, { status: "rechazada" })}><X size={15}/> Rechazar</button>}
          <button className="admin-secondary" disabled={!!busy} onClick={() => setReplying(replying === review.id ? null : review.id)}>{review.reply ? "Editar respuesta" : "Responder"}</button>
          <button className="admin-secondary" disabled={!!busy} onClick={() => remove(review)} aria-label="Borrar reseña"><Trash2 size={15}/></button>
        </div>
      </div>
      <p style={{ whiteSpace: "pre-wrap", margin: "10px 0 0", fontSize: 12, color: "#39495e" }}>{review.body}</p>
      {review.reply && replying !== review.id && <p className="admin-muted" style={{ borderLeft: "2px solid #c9a96a", paddingLeft: 10 }}><b>Tu respuesta:</b> {review.reply}</p>}
      {replying === review.id && <form className="admin-settings-form" style={{ padding: "10px 0 0" }} onSubmit={(e) => { e.preventDefault(); moderate(review, { reply: String(new FormData(e.currentTarget).get("reply") || "") || null }); }}>
        <label>Respuesta pública de la tienda (vacía = sin respuesta)<textarea name="reply" rows={3} maxLength={REVIEW_LIMITS.reply} defaultValue={review.reply} style={{ height: "auto", padding: 9 }}/></label>
        <div><button className="admin-primary" disabled={!!busy}><Save size={15}/> Guardar respuesta</button></div>
      </form>}
    </section>)}</div> : <p className="admin-empty">{tab === "pendiente" ? "No hay reseñas por revisar." : "No hay reseñas aquí."}</p>)}

    {tab === "comentarios" && (comments.length ? <div style={{ display: "grid", gap: 12 }}>{comments.map(({ review, comment }) => <section key={comment.id} className="admin-panel" style={{ padding: "16px 20px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div><b>{comment.displayName}</b> <span className={`admin-pill ${comment.status === "aprobada" ? "green" : comment.status === "pendiente" ? "amber" : "gray"}`}><i/> {comment.status === "aprobada" ? "Publicado" : comment.status === "pendiente" ? "Por revisar" : "Rechazado"}</span><p className="admin-muted" style={{ margin: "4px 0 0" }}>{comment.email} · {new Date(comment.createdAt).toLocaleDateString("es-MX")} · en la reseña de {review.displayName} sobre {title(review.bookId)}</p></div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-start" }}>
          {comment.status !== "aprobada" && <button className="admin-primary" disabled={!!busy} onClick={() => moderateComment(review, comment, { status: "aprobada" })}><Check size={15}/> Publicar</button>}
          {comment.status !== "rechazada" && <button className="admin-secondary" disabled={!!busy} onClick={() => moderateComment(review, comment, { status: "rechazada" })}><X size={15}/> Rechazar</button>}
          <button className="admin-secondary" disabled={!!busy} onClick={() => moderateComment(review, comment, { action: "delete" })} aria-label="Borrar comentario"><Trash2 size={15}/></button>
        </div>
      </div>
      <p style={{ whiteSpace: "pre-wrap", margin: "10px 0 0", fontSize: 12, color: "#39495e" }}>{comment.body}</p>
    </section>)}</div> : <p className="admin-empty">Aún no hay comentarios.</p>)}

    {tab === "testimonios" && <>
      <p className="admin-muted">Testimonios que tú escribes (de personas reales que te dieron permiso). Se muestran en la portada solo los visibles.</p>
      {draft ? <form className="admin-panel admin-settings-form" onSubmit={saveTestimonial}>
        <label>Testimonio<textarea required minLength={10} maxLength={REVIEW_LIMITS.quote} rows={3} value={draft.quote || ""} onChange={(e) => setDraft({ ...draft, quote: e.target.value })} style={{ height: "auto", padding: 9 }}/></label>
        <label>Nombre<input required minLength={2} maxLength={REVIEW_LIMITS.author} value={draft.author || ""} onChange={(e) => setDraft({ ...draft, author: e.target.value })}/></label>
        <label>Descripción (opcional)<input maxLength={REVIEW_LIMITS.role} placeholder="Ej. Psicoanalista, Ciudad de México" value={draft.role || ""} onChange={(e) => setDraft({ ...draft, role: e.target.value })}/></label>
        <label className="admin-switch"><input type="checkbox" checked={Boolean(draft.visible)} onChange={(e) => setDraft({ ...draft, visible: e.target.checked })}/> Mostrar en la portada</label>
        <div style={{ display: "flex", gap: 8 }}><button className="admin-primary" disabled={!!busy}><Save size={15}/> Guardar</button><button type="button" className="admin-secondary" onClick={() => setDraft(null)}>Cancelar</button></div>
      </form> : <button className="admin-primary" onClick={() => setDraft({ visible: true })}><Plus size={15}/> Nuevo testimonio</button>}
      <div style={{ display: "grid", gap: 10, marginTop: 14 }}>{testimonials.map((item) => <section key={item.id} className="admin-panel" style={{ padding: "14px 18px", display: "flex", justifyContent: "space-between", gap: 12 }}>
        <div><p style={{ margin: 0, fontFamily: "Georgia", fontSize: 14 }}>“{item.quote}”</p><p className="admin-muted" style={{ margin: "4px 0 0" }}>{item.author}{item.role ? ` · ${item.role}` : ""}</p></div>
        <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
          <button className="admin-secondary" disabled={!!busy} title={item.visible ? "Visible en la portada" : "Oculto"} onClick={async () => { const data = await post("/api/admin/testimonials", { ...item, visible: !item.visible }, item.id); if (data) setTestimonials((current) => current.map((entry) => (entry.id === item.id ? data.testimonial : entry))); }}>{item.visible ? <Eye size={15}/> : <EyeOff size={15}/>}</button>
          <button className="admin-secondary" onClick={() => setDraft(item)}>Editar</button>
          <button className="admin-secondary" disabled={!!busy} onClick={() => removeTestimonial(item)} aria-label="Borrar testimonio"><Trash2 size={15}/></button>
        </div>
      </section>)}</div>
      {!testimonials.length && !draft && <p className="admin-empty">Aún no hay testimonios.</p>}
    </>}
  </>;
}
