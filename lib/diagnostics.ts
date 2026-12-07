import "server-only";
import { mercadoPagoMode } from "@/lib/mercadopago";
import { siteUrl } from "@/lib/site";

/** Estado de configuración por integración. Solo informa NOMBRES de variables y si tienen valor; nunca sus valores. */
export type Check = { name: string; set: boolean; required: boolean };
export type IntegrationStatus = { id: string; label: string; ok: boolean; mode?: string; checks: Check[]; notes: string[] };

const has = (name: string) => Boolean(process.env[name]?.trim());
const checks = (required: string[], optional: string[] = []): Check[] => [
  ...required.map((name) => ({ name, set: has(name), required: true })),
  ...optional.map((name) => ({ name, set: has(name), required: false })),
];
const ok = (list: Check[]) => list.every((check) => !check.required || check.set);

export function integrationStatus(): IntegrationStatus[] {
  const base = siteUrl();
  const site = checks(["SITE_URL", "ADMIN_SESSION_SECRET", "DATABASE_URL", "BLOB_READ_WRITE_TOKEN", "CRON_SECRET"]);
  const siteNotes = [];
  if (!base.startsWith("https://")) siteNotes.push(`SITE_URL (${base}) no usa https: Mercado Pago no enviará avisos de pago ni regresará al cliente automáticamente.`);
  if (base.includes("vercel.app") || base.includes("localhost")) siteNotes.push("SITE_URL no es el dominio final; los enlaces de correos y la URL del webhook apuntarán a otro sitio.");

  const mp = checks(["MP_ACCESS_TOKEN", "MP_WEBHOOK_SECRET"], ["MP_PUBLIC_KEY"]);
  const mode = mercadoPagoMode();
  const mpNotes = [`URL del webhook para registrar en Mercado Pago (evento «Pagos»): ${base}/api/webhooks/mercadopago`];
  if (mode === "test") mpNotes.push("Credenciales de PRUEBA: los cobros no son reales.");
  mpNotes.push("La clave secreta del webhook es distinta en modo prueba y en modo productivo; debe corresponder al modo de MP_ACCESS_TOKEN.");

  const mail = checks(["RESEND_API_KEY", "EMAIL_FROM", "ADMIN_NOTIFY_EMAIL"], ["EMAIL_REPLY_TO"]);
  const mailNotes = [];
  const from = process.env.EMAIL_FROM || "";
  if (/resend\.dev/i.test(from)) mailNotes.push("EMAIL_FROM usa resend.dev: Resend solo entregará al dueño de la cuenta. Verifica el dominio y usa un remitente de ese dominio.");
  if (/tu-dominio/i.test(from)) mailNotes.push("EMAIL_FROM sigue con el valor de ejemplo.");
  if (!has("ADMIN_NOTIFY_EMAIL")) mailNotes.push("Sin ADMIN_NOTIFY_EMAIL la tienda no recibe aviso de pedidos pagados.");

  const fapiKey = process.env.FACTURAPI_KEY || "";
  const fapi = checks(["FACTURAPI_KEY"], ["FACTURAPI_BOOK_PRODUCT_KEY", "FACTURAPI_BOOK_IVA", "FACTURAPI_EXPEDITION_ZIP"]);
  const sky = checks(["SKYDROPX_CLIENT_ID", "SKYDROPX_CLIENT_SECRET", "SHIPPING_ORIGIN_ZIP", "SHIPPING_ORIGIN_STREET", "SHIPPING_ORIGIN_NEIGHBORHOOD", "SHIPPING_ORIGIN_CITY", "SHIPPING_ORIGIN_STATE", "SHIPPING_ORIGIN_PHONE"]);
  const ml = checks(["ML_APP_ID", "ML_CLIENT_SECRET"]);
  const legal = checks(["LEGAL_NAME", "LEGAL_ADDRESS"], ["NEXT_PUBLIC_WHATSAPP_VENTAS", "CONTACT_EMAIL", "LEGAL_RFC", "PRIVACY_EMAIL", "CONTACT_EVENTS_EMAIL", "CONTACT_EVENTS_WHATSAPP", "CONTACT_EVENTS_NAME", "INSTAGRAM_URL", "FACEBOOK_URL", "TIKTOK_URL"]);

  return [
    { id: "sitio", label: "Sitio y almacenamiento", ok: ok(site), checks: site, notes: siteNotes },
    { id: "mercadopago", label: "Mercado Pago", ok: ok(mp), mode: mode === "unset" ? undefined : mode === "test" ? "prueba" : "producción", checks: mp, notes: mpNotes },
    { id: "correo", label: "Correo (Resend)", ok: ok(mail), checks: mail, notes: mailNotes },
    { id: "facturapi", label: "Facturación (Facturapi)", ok: ok(fapi), mode: fapiKey ? (fapiKey.startsWith("sk_live") ? "producción" : "prueba") : undefined, checks: fapi, notes: [`Libros: clave SAT ${process.env.FACTURAPI_BOOK_PRODUCT_KEY || "60102300"}, IVA ${(process.env.FACTURAPI_BOOK_IVA || "exento").toLowerCase() === "tasa0" ? "tasa 0 %" : "exento"}. Envío: IVA 16 %.`, (process.env.FACTURAPI_PUBLIC_INVOICE || "auto").toLowerCase() === "off" ? "Factura a público en general DESACTIVADA: solo se factura a quien captura su RFC." : "Sin RFC del cliente se emite factura a PUBLICO EN GENERAL (global diaria)."] },
    { id: "skydropx", label: "Envíos (Skydropx)", ok: ok(sky), checks: sky, notes: ok(sky) ? [] : ["Sin estas variables el checkout cobra la tarifa fija SHIPPING_FLAT_RATE."] },
    { id: "mercadolibre", label: "Mercado Libre", ok: ok(ml), checks: ml, notes: [] },
    { id: "legal", label: "Datos legales y contacto", ok: ok(legal), checks: legal, notes: ok(legal) ? [] : ["El aviso de privacidad y los términos deben mostrar el nombre o razón social y el domicilio de quien opera la tienda antes de vender."] },
  ];
}

/** Adds what Facturapi itself reports (RFC, CSD, pending steps) to the static checks. Never throws. */
export async function withLiveChecks(list: IntegrationStatus[]): Promise<IntegrationStatus[]> {
  const fapi = list.find((item) => item.id === "facturapi");
  if (!fapi || !has("FACTURAPI_KEY")) return list;
  try {
    const { getOrganizationStatus } = await import("@/lib/invoicing");
    const org = await getOrganizationStatus();
    fapi.notes.unshift(
      `Emisor en Facturapi: ${org.legalName || "(sin razón social)"} · RFC ${org.rfc || "(sin RFC)"} · régimen ${org.taxSystem || "?"} · C.P. ${org.zip || "?"}`,
      org.hasCertificate ? `CSD cargado${org.certificateExpiresAt ? `, vence ${new Date(org.certificateExpiresAt).toLocaleDateString("es-MX")}` : ""}.` : "FALTA el CSD (sello digital) en Facturapi: no se puede timbrar.",
      ...(org.pendingSteps.length ? [`Pasos pendientes en Facturapi: ${org.pendingSteps.join("; ")}`] : []),
    );
    if (!org.hasCertificate || !org.rfc) fapi.ok = false;
  } catch (error) {
    fapi.ok = false;
    fapi.notes.unshift(`No se pudo consultar la organización en Facturapi: ${error instanceof Error ? error.message : error}`);
  }
  return list;
}
