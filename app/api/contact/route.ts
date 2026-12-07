import { NextResponse } from "next/server";
import { emailConfigured, sendMailDetailed, templates } from "@/lib/email";
import { EVENTS_TOPIC, parseContact } from "@/lib/contact";
import { eventsContact } from "@/lib/store-info";
import { isRateLimited } from "@/lib/security";

// Formulario de contacto → correo de la tienda (ADMIN_NOTIFY_EMAIL). No se envía nada a la dirección que escriben,
// así el formulario no puede usarse para mandar correos a terceros.
export async function POST(request: Request) {
  if (await isRateLimited(request, "contact", 5, 3600)) return NextResponse.json({ error: "Enviaste varios mensajes seguidos. Intenta de nuevo en una hora o escríbenos por WhatsApp." }, { status: 429 });
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  // Trampa para robots: un campo oculto que una persona nunca llena. Se responde «ok» sin enviar nada.
  if (typeof body.website === "string" && body.website.trim()) return NextResponse.json({ ok: true });
  const parsed = parseContact(body);
  if (!parsed.ok) return NextResponse.json({ error: "Revisa los campos marcados.", fields: parsed.errors }, { status: 400 });
  // Presentaciones y colaboraciones van al contacto de eventos cuando está configurado; lo demás, al correo de la tienda.
  const eventsTo = parsed.value.topic === EVENTS_TOPIC ? eventsContact().email : "";
  const to = eventsTo || process.env.ADMIN_NOTIFY_EMAIL?.trim();
  if (!to || !emailConfigured()) return NextResponse.json({ error: "El formulario no está disponible en este momento. Escríbenos por correo o WhatsApp." }, { status: 503 });
  const result = await sendMailDetailed(templates.contactMessage(to, parsed.value), "contacto");
  if (!result.ok) return NextResponse.json({ error: "No pudimos enviar tu mensaje. Intenta de nuevo en unos minutos o escríbenos por WhatsApp." }, { status: 502 });
  return NextResponse.json({ ok: true });
}
