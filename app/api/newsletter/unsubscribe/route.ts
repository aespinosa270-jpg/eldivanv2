import { NextResponse } from "next/server";
import { unsubscribeByEmail } from "@/lib/admin-data";
import { esc } from "@/lib/email";
import { verifyToken } from "@/lib/security";

function valid(url: URL) {
  const email = (url.searchParams.get("e") || "").toLowerCase(); const token = url.searchParams.get("t") || "";
  return email && token && verifyToken("unsubscribe", email, token) ? email : null;
}
const page = (title: string, body: string, status = 200) => new NextResponse(`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><body style="font-family:Georgia,serif;background:#F7F3EC;color:#2b2b2b;display:grid;place-items:center;min-height:100vh;margin:0"><main style="background:#fff;padding:36px;max-width:440px;border-radius:8px;text-align:center"><h1 style="font-weight:400">${esc(title)}</h1><p>${body}</p><p><a href="/">Volver a El Diván</a></p></main></body></html>`, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });

// Browsers open the link (GET); mail clients using one-click unsubscribe POST to the same URL.
export async function GET(request: Request) {
  const email = valid(new URL(request.url));
  if (!email) return page("Enlace no válido", "Este enlace de cancelación no es válido.", 400);
  await unsubscribeByEmail(email);
  return page("Suscripción cancelada", "Ya no recibirás correos de novedades de El Diván.");
}
export async function POST(request: Request) {
  const email = valid(new URL(request.url));
  if (!email) return NextResponse.json({ error: "Enlace no válido." }, { status: 400 });
  await unsubscribeByEmail(email);
  return NextResponse.json({ ok: true });
}
