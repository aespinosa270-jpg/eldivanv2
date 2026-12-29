import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { deleteReview, moderateReview, moderateReviewComment } from "@/lib/admin-data";
import type { ReviewStatus } from "@/lib/reviews";

const statuses: ReviewStatus[] = ["pendiente", "aprobada", "rechazada"];

// { id, status?, reply? } modera o responde; { id, action: "delete" } la borra.
// Con commentId, lo mismo pero sobre un comentario de esa reseña.
export async function POST(request: Request) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const body = await request.json().catch(() => ({})) as { id?: unknown; status?: unknown; reply?: unknown; action?: unknown; commentId?: unknown };
  if (typeof body.id !== "string" || !body.id) return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  try {
    if (body.commentId !== undefined) {
      const next = statuses.find((item) => item === body.status);
      if (typeof body.commentId !== "string" || (body.action !== "delete" && !next)) return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
      return NextResponse.json({ ok: true, review: await moderateReviewComment(body.id, body.commentId, body.action === "delete" ? null : next!) });
    }
    if (body.action === "delete") { await deleteReview(body.id); return NextResponse.json({ ok: true }); }
    const status = statuses.includes(body.status as ReviewStatus) ? body.status as ReviewStatus : undefined;
    const reply = typeof body.reply === "string" || body.reply === null ? body.reply as string | null : undefined;
    if (!status && reply === undefined) return NextResponse.json({ error: "Nada que cambiar." }, { status: 400 });
    return NextResponse.json({ ok: true, review: await moderateReview(body.id, { status, reply }) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "No se pudo guardar." }, { status: 404 });
  }
}
