import { NextResponse } from "next/server";
import { confirmSubscriber } from "@/lib/admin-data";
import { esc } from "@/lib/email";
import { verifyToken } from "@/lib/security";

function valid(url: URL) {
  const email = (url.searchParams.get("e") || "").trim().toLowerCase(); const expires = url.searchParams.get("x") || ""; const token = url.searchParams.get("t") || "";
  if (!email || !/^\d{13}$/.test(expires) || !token || !verifyToken("newsletter-confirm", `${email}|${expires}`, token)) return { error: "invalid" as const };
  if (Number(expires) < Date.now()) return { error: "expired" as const };
  return { email };
}
const page = (title: string, body: string, status = 200) => new NextResponse(`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title><body style="font-family:Georgia,serif;background:#F7F3EC;color:#1d2d4c;display:grid;place-items:center;min-height:100vh;margin:0;padding:16px"><main style="background:#fff;padding:36px;max-width:440px;border-radius:8px;text-align:center"><h1 style="font-weight:400">${esc(title)}</h1>${body}<p><a href="/" style="color:#9e2f1d">Volver a El Diván</a></p></main></body></html>`, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
const problem = (error: "invalid" | "expired") => error === "expired"
  ? page("El enlace venció", "<p>Vuelve a suscribirte desde la tienda y te enviaremos uno nuevo.</p>", 410)
  : page("Enlace no válido", "<p>Este enlace de confirmación no es válido.</p>", 400);

// GET solo muestra el botón: los filtros de correo abren los enlaces por su cuenta y no deben confirmar a nadie.
export async function GET(request: Request) {
  const url = new URL(request.url); const result = valid(url);
  if ("error" in result) return problem(result.error!);
  return page("Confirma tu suscripción", `<p>Recibirás novedades y promociones de El Diván en <b>${esc(result.email)}</b>. Puedes darte de baja cuando quieras.</p><form method="post" action="${esc(url.pathname + url.search)}"><button style="font:inherit;font-size:16px;background:#1d2d4c;color:#fff;border:0;border-radius:6px;padding:12px 22px;cursor:pointer">Confirmar suscripción</button></form>`);
}
export async function POST(request: Request) {
  const result = valid(new URL(request.url));
  if ("error" in result) return problem(result.error!);
  if (!(await confirmSubscriber(result.email))) return page("No encontramos la solicitud", "<p>Vuelve a suscribirte desde la tienda.</p>", 404);
  return page("¡Listo!", "<p>Tu suscripción está confirmada. Te escribiremos cuando lleguen títulos nuevos o haya promociones.</p>");
}
