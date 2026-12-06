import { NextResponse } from "next/server";
import { hitRateLimit, subscribeNewsletter } from "@/lib/admin-data";
import { newsletterConfirmUrl, sendMail, templates } from "@/lib/email";
import { isRateLimited } from "@/lib/security";

// Doble confirmación: aquí solo se registra la solicitud y se envía el enlace; la suscripción se activa al abrirlo.
// La respuesta es la misma exista o no el correo, para no revelar quién está suscrito.
export async function POST(request: Request) {
  if (await isRateLimited(request, "newsletter", 8, 3600)) return NextResponse.json({ error: "Demasiados intentos. Inténtalo más tarde." }, { status: 429 });
  try {
    const body = await request.json();
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const name = typeof body.name === "string" ? body.name.trim().slice(0, 100) : "";
    if (body.consent !== true) return NextResponse.json({ error: "Necesitamos tu autorización para enviarte novedades." }, { status: 400 });
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Escribe un correo electrónico válido." }, { status: 400 });
    // Además del límite por IP, un mismo correo no recibe más de 3 confirmaciones por hora.
    if ((await hitRateLimit(`newsletter-email:${email}`, 3600).catch(() => 0)) > 3) return NextResponse.json({ ok: true, pending: true });
    const { needsConfirmation } = await subscribeNewsletter(email, name);
    if (needsConfirmation) await sendMail(templates.newsletterConfirm(email, name, newsletterConfirmUrl(email)));
    return NextResponse.json({ ok: true, pending: true });
  } catch { return NextResponse.json({ error: "No se pudo registrar tu suscripción." }, { status: 500 }); }
}
