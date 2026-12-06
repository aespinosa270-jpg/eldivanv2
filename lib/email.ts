import "server-only";
import type { AdminOrder } from "@/lib/admin-data";
import { money, siteUrl } from "@/lib/site";
import { signToken } from "@/lib/security";
import { logEvent } from "@/lib/events";

const API = "https://api.resend.com";
export type Mail = { to: string; subject: string; html: string; text?: string; unsubscribeUrl?: string; replyTo?: string };

export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
export const esc = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

function payload(mail: Mail) {
  return {
    from: process.env.EMAIL_FROM, to: [mail.to], subject: mail.subject, html: mail.html,
    text: mail.text, reply_to: mail.replyTo || process.env.EMAIL_REPLY_TO || undefined,
    headers: mail.unsubscribeUrl ? { "List-Unsubscribe": `<${mail.unsubscribeUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } : undefined,
  };
}
export class ResendError extends Error {
  constructor(public status: number, body: string) { super(explainResendError(status, body)); }
}
/** Translates Resend's answers into what the shop owner has to fix. Never includes the API key. */
export function explainResendError(status: number, body: string) {
  const text = body.toLowerCase();
  if (status === 401 || text.includes("api key is invalid") || text.includes("missing api key")) return "RESEND_API_KEY no es válida o fue revocada. Genera otra en Resend y actualízala en Vercel.";
  if (text.includes("only send testing emails")) return "Resend está en modo prueba: con el remitente onboarding@resend.dev solo puede enviar al correo dueño de la cuenta. Verifica el dominio en Resend y usa un EMAIL_FROM de ese dominio.";
  if (text.includes("not verified") || text.includes("domain")) return `El dominio de EMAIL_FROM no está verificado en Resend (Domains → registros DNS en Hostinger). Respuesta: ${body.slice(0, 200)}`;
  if (status === 422) return `Resend rechazó el mensaje por datos inválidos (revisa el formato de EMAIL_FROM: "El Diván <pedidos@dominio>"). Respuesta: ${body.slice(0, 200)}`;
  if (status === 429) return "Resend limitó el envío por exceso de solicitudes; se reintentará en el siguiente aviso.";
  return `Resend respondió ${status}: ${body.slice(0, 200)}`;
}
async function call(path: string, body: unknown) {
  const response = await fetch(`${API}${path}`, { method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new ResendError(response.status, await response.text().catch(() => ""));
}
const maskEmail = (email: string) => email.replace(/^(.{2}).*(@.*)$/, "$1…$2");
export function missingEmailConfig() {
  return ["RESEND_API_KEY", "EMAIL_FROM"].filter((name) => !process.env[name]);
}

/** Sends one email and reports why it failed. Never throws: email problems must not break checkout or webhooks. */
export async function sendMailDetailed(mail: Mail, ref?: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const missing = missingEmailConfig();
  if (missing.length) {
    const error = `No se envió «${mail.subject}»: faltan ${missing.join(" y ")} en las variables de entorno.`;
    await logEvent("correo", "error", error, ref);
    return { ok: false, error };
  }
  try {
    await call("/emails", payload(mail));
    await logEvent("correo", "info", `Enviado «${mail.subject}» a ${maskEmail(mail.to)}.`, ref);
    return { ok: true };
  } catch (cause) {
    const error = cause instanceof Error ? cause.message : String(cause);
    await logEvent("correo", "error", `Falló «${mail.subject}» a ${maskEmail(mail.to)}: ${error}`, ref);
    return { ok: false, error };
  }
}
export async function sendMail(mail: Mail, ref?: string): Promise<boolean> {
  return (await sendMailDetailed(mail, ref)).ok;
}
/** Sends many emails using Resend's batch endpoint (100 per request). Returns how many were accepted. */
export async function sendMailBatch(mails: Mail[]): Promise<number> {
  if (!emailConfigured()) { await logEvent("correo", "error", "Campaña no enviada: faltan RESEND_API_KEY o EMAIL_FROM."); return 0; }
  let sent = 0;
  for (let i = 0; i < mails.length; i += 100) {
    const chunk = mails.slice(i, i + 100);
    try { await call("/emails/batch", chunk.map(payload)); sent += chunk.length; }
    catch (error) { await logEvent("correo", "error", `Lote de campaña falló: ${error instanceof Error ? error.message : error}`); }
  }
  return sent;
}

// ---------------------------------------------------------------------------
const brand = "#1F2A44";
function layout(title: string, body: string, footer = "") {
  return `<!doctype html><html lang="es"><body style="margin:0;background:#F7F3EC;font-family:Georgia,'Times New Roman',serif;color:#2b2b2b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:6px;overflow:hidden">
<tr><td style="background:${brand};color:#F7F3EC;padding:22px 28px;font-size:20px;letter-spacing:.04em">El Diván</td></tr>
<tr><td style="padding:28px;font-size:16px;line-height:1.6"><h1 style="margin:0 0 14px;font-size:22px;color:${brand}">${esc(title)}</h1>${body}</td></tr>
<tr><td style="padding:16px 28px;background:#EFE8DB;font-size:12px;color:#6b6558;font-family:Arial,sans-serif">${footer || "El Diván · Librería de psicoanálisis"}</td></tr>
</table></td></tr></table></body></html>`;
}
const button = (href: string, label: string) => `<p style="margin:22px 0"><a href="${esc(href)}" style="background:${brand};color:#fff;text-decoration:none;padding:12px 22px;border-radius:4px;font-family:Arial,sans-serif;font-size:15px;display:inline-block">${esc(label)}</a></p>`;
const itemsTable = (order: AdminOrder) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px;border-top:1px solid #e5dfd2">${order.items.map((item) => `<tr><td style="padding:8px 0;border-bottom:1px solid #e5dfd2">${esc(item.title)} × ${item.quantity}</td><td align="right" style="padding:8px 0;border-bottom:1px solid #e5dfd2">${money(item.unitPrice * item.quantity)}</td></tr>`).join("")}
${order.discount ? `<tr><td style="padding:6px 0">Descuento</td><td align="right">−${money(order.discount)}</td></tr>` : ""}
<tr><td style="padding:6px 0">Envío</td><td align="right">${money(order.shippingCost || 0)}</td></tr>
<tr><td style="padding:8px 0;font-weight:bold">Total</td><td align="right" style="font-weight:bold">${money(order.total)}</td></tr></table>`;

export const templates = {
  orderCreated(order: AdminOrder): Mail {
    const pay = `${siteUrl()}/pedido/${encodeURIComponent(order.id)}`;
    return { to: order.email, subject: `Recibimos tu pedido ${order.id}`, html: layout(`Gracias por tu pedido, ${order.customer.split(" ")[0]}`, `<p>Tu pedido <b>${esc(order.id)}</b> quedó registrado. Las existencias están reservadas por 24 horas mientras se confirma tu pago.</p>${itemsTable(order)}${button(pay, "Ver mi pedido y pagar")}`) };
  },
  orderPaid(order: AdminOrder): Mail {
    return { to: order.email, subject: `Pago confirmado · pedido ${order.id}`, html: layout("¡Pago confirmado!", `<p>Recibimos tu pago del pedido <b>${esc(order.id)}</b>. Estamos preparando tu envío y te avisaremos en cuanto salga.</p>${itemsTable(order)}<p style="font-size:14px;color:#6b6558">Entrega: ${esc(order.address)}</p>${order.fiscal ? "<p style=\"font-size:14px\">Tu factura (CFDI) llegará en un correo aparte en unos minutos; también podrás descargarla desde tu pedido.</p>" : ""}`) };
  },
  orderShipped(order: AdminOrder): Mail {
    const link = order.shipment?.trackingUrl;
    return { to: order.email, subject: `Tu pedido ${order.id} va en camino`, html: layout("Tu pedido va en camino", `<p>Enviamos tu pedido <b>${esc(order.id)}</b>${order.carrier ? ` con ${esc(order.carrier)}` : ""}.</p>${order.tracking ? `<p>Número de guía: <b>${esc(order.tracking)}</b></p>` : ""}${link ? button(link, "Rastrear mi envío") : ""}`) };
  },
  adminNewPaidOrder(order: AdminOrder, to: string): Mail {
    return { to, subject: `Nuevo pedido pagado ${order.id} · ${money(order.total)}`, html: layout("Nuevo pedido pagado", `<p>${esc(order.customer)} (${esc(order.email)}) pagó el pedido <b>${esc(order.id)}</b>.</p>${itemsTable(order)}<p>${esc(order.address)}</p>${button(`${siteUrl()}/administracion`, "Abrir administración")}`) };
  },
  abandonedCart(email: string, name: string, items: { title: string; quantity: number }[]): Mail {
    return { to: email, subject: "Dejaste libros en tu carrito", html: layout(`${name.split(" ")[0]}, tus libros te esperan`, `<p>Dejaste esto en tu carrito:</p><ul>${items.map((i) => `<li>${esc(i.title)} × ${i.quantity}</li>`).join("")}</ul>${button(`${siteUrl()}/carrito`, "Terminar mi compra")}<p style="font-size:13px;color:#6b6558">Las existencias son limitadas.</p>`) };
  },
  /** Mensaje del formulario de contacto, para el correo de la tienda. Responder contesta directo a quien escribió. */
  contactMessage(to: string, input: { name: string; email: string; topic: string; order?: string; message: string }): Mail {
    const rows = [["Nombre", input.name], ["Correo", input.email], ["Tema", input.topic], ...(input.order ? [["Pedido", input.order]] : [])];
    return {
      to, replyTo: input.email, subject: `Contacto web · ${input.topic} · ${input.name}`,
      html: layout("Nuevo mensaje desde la tienda", `<table style="font-size:14px;border-collapse:collapse">${rows.map(([label, value]) => `<tr><td style="padding:4px 12px 4px 0;color:#6b6558">${label}</td><td style="padding:4px 0"><b>${esc(value)}</b></td></tr>`).join("")}</table><p style="white-space:pre-wrap;border-left:3px solid #c9a96a;padding-left:12px">${esc(input.message)}</p><p style="font-size:13px;color:#6b6558">Responde este correo para contestarle directamente.</p>`),
      text: `${rows.map(([label, value]) => `${label}: ${value}`).join("\n")}\n\n${input.message}`,
    };
  },
  newsletterConfirm(email: string, name: string, url: string): Mail {
    const hello = name.split(" ")[0] ? `Hola ${esc(name.split(" ")[0])},` : "Hola,";
    return { to: email, subject: "Confirma tu suscripción a El Diván", html: layout("Confirma tu suscripción", `<p>${hello} recibimos tu solicitud para recibir novedades y promociones de El Diván.</p>${button(url, "Confirmar suscripción")}<p style="font-size:13px;color:#6b6558">El enlace vence en ${NEWSLETTER_CONFIRM_DAYS} días. Si no fuiste tú, ignora este correo: no te escribiremos.</p>`), text: `${name.split(" ")[0] ? `Hola ${name.split(" ")[0]},` : "Hola,"} confirma tu suscripción a El Diván: ${url}\n\nSi no fuiste tú, ignora este correo.` };
  },
    restock(email: string, name: string, title: string, slug: string): Mail {
    return { to: email, subject: `Ya hay existencias de «${title}»`, html: layout("Volvió a estar disponible", `<p>Hola ${esc(name.split(" ")[0] || "")}, pediste que te avisáramos: <b>${esc(title)}</b> ya tiene existencias.</p>${button(`${siteUrl()}/libro/${encodeURIComponent(slug)}`, "Ver el libro")}`) };
  },
  diagnosticTest(to: string): Mail {
    return { to, subject: "Prueba de correo · El Diván", html: layout("El correo de la tienda funciona", `<p>Si lees esto, los avisos de compra llegarán a esta dirección.</p><p style="font-size:13px;color:#6b6558">Si no lo ves en la bandeja principal, revisa Spam y Promociones en Gmail y marca el remitente como «No es spam».</p>`) };
  },
  passwordReset(email: string, link: string): Mail {
    return { to: email, subject: "Restablece tu contraseña de El Diván", html: layout("Restablecer contraseña", `<p>Recibimos una solicitud para restablecer tu contraseña. El enlace funciona durante 1 hora.</p>${button(link, "Crear nueva contraseña")}<p style="font-size:13px;color:#6b6558">Si no fuiste tú, ignora este mensaje: tu contraseña no cambiará.</p>`) };
  },
};

/** Enlace de confirmación del boletín: firmado y con vencimiento de 7 días. */
export const NEWSLETTER_CONFIRM_DAYS = 7;
export function newsletterConfirmUrl(email: string, now = Date.now()) {
  const expires = String(now + NEWSLETTER_CONFIRM_DAYS * 86_400_000);
  return `${siteUrl()}/api/newsletter/confirm?e=${encodeURIComponent(email)}&x=${expires}&t=${signToken("newsletter-confirm", `${email}|${expires}`)}`;
}
export function unsubscribeUrl(email: string) {
  return `${siteUrl()}/api/newsletter/unsubscribe?e=${encodeURIComponent(email)}&t=${signToken("unsubscribe", email)}`;
}
export function campaignMail(email: string, campaign: { subject: string; preheader: string; body: string }): Mail {
  const url = unsubscribeUrl(email);
  const paragraphs = esc(campaign.body).split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, "<br>")}</p>`).join("");
  const pre = campaign.preheader ? `<div style="display:none;max-height:0;overflow:hidden">${esc(campaign.preheader)}</div>` : "";
  const html = pre + layout(campaign.subject, `${paragraphs}${button(siteUrl() + "/catalogo", "Ver el catálogo")}`, `Recibes este correo porque te suscribiste a las novedades de El Diván. <a href="${esc(url)}" style="color:#6b6558">Cancelar suscripción</a>`);
  return { to: email, subject: campaign.subject, html, text: `${campaign.body}\n\nCancelar suscripción: ${url}`, unsubscribeUrl: url };
}
