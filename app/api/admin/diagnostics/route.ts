import { NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/admin-auth";
import { integrationStatus, withLiveChecks } from "@/lib/diagnostics";
import { getCatalogBooks, getMlConnection } from "@/lib/admin-data";
import { books as seedBooks } from "@/data/books";
import { valoresMexicanos } from "@/content/valores-mexicanos";
import { goLiveChecks } from "@/lib/go-live";
import { logEvent, recentEvents } from "@/lib/events";
import { sendMailDetailed, templates } from "@/lib/email";

export async function GET() {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  let events: Awaited<ReturnType<typeof recentEvents>> = [];
  let eventsError = "";
  try { events = await recentEvents(150); } catch (error) { eventsError = error instanceof Error ? error.message : "No se pudo leer la bitácora."; }
  const integrations = await withLiveChecks(integrationStatus());
  const [books, ml] = await Promise.all([getCatalogBooks().catch(() => []), getMlConnection().catch(() => null)]);
  const goLive = goLiveChecks({ env: process.env, integrations, books, demoIds: seedBooks.map((book) => book.id), mlConnected: Boolean(ml), draftTexts: valoresMexicanos.draft ? ["introducción de Valores mexicanos (content/valores-mexicanos.ts)"] : [] });
  return NextResponse.json({ integrations, goLive, events, eventsError }, { headers: { "Cache-Control": "no-store" } });
}

/** Sends a test email to ADMIN_NOTIFY_EMAIL and returns Resend's verdict in plain words. */
export async function POST(request: Request) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const { action } = await request.json().catch(() => ({ action: "" }));
  if (action !== "test-email") return NextResponse.json({ error: "Acción no válida." }, { status: 400 });
  const to = process.env.ADMIN_NOTIFY_EMAIL;
  if (!to) {
    await logEvent("correo", "error", "Prueba de correo: ADMIN_NOTIFY_EMAIL está vacía.");
    return NextResponse.json({ error: "Falta ADMIN_NOTIFY_EMAIL (el Gmail de la tienda) en las variables de entorno de Vercel." }, { status: 400 });
  }
  const result = await sendMailDetailed(templates.diagnosticTest(to), "prueba");
  return result.ok
    ? NextResponse.json({ ok: true, message: "Resend aceptó el correo de prueba. Si no aparece en unos minutos, revisa Spam y Promociones en Gmail." })
    : NextResponse.json({ error: result.error }, { status: 502 });
}
