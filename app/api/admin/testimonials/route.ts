import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { deleteTestimonial, saveTestimonial } from "@/lib/admin-data";

// Testimonios que la tienda escribe a mano (de personas reales que dieron su permiso).
// { id?, quote, author, role?, visible } guarda; { id, action: "delete" } borra.
export async function POST(request: Request) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  try {
    if (body.action === "delete") {
      if (typeof body.id !== "string") return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
      await deleteTestimonial(body.id); return NextResponse.json({ ok: true });
    }
    const testimonial = await saveTestimonial({
      ...(typeof body.id === "string" && body.id ? { id: body.id } : {}),
      quote: String(body.quote || ""), author: String(body.author || ""), role: typeof body.role === "string" ? body.role : undefined, visible: body.visible === true,
    });
    return NextResponse.json({ ok: true, testimonial });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "No se pudo guardar." }, { status: 400 });
  }
}
