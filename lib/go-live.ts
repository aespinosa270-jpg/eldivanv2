import type { IntegrationStatus } from "@/lib/diagnostics";
import type { Book } from "@/lib/types";

/**
 * «¿Lista para vender?»: lo que se puede comprobar solo antes de abrir la tienda.
 * - falta: impide vender con seguridad o con datos reales.
 * - revisar: recomendable; la tienda funciona sin ello.
 * Nunca incluye valores de variables, solo si están y en qué modo.
 */
export type GoLiveLevel = "listo" | "falta" | "revisar";
export type GoLiveCheck = { id: string; label: string; level: GoLiveLevel; detail: string };

type Input = {
  env: Record<string, string | undefined>;
  integrations: IntegrationStatus[];
  books: Pick<Book, "id" | "author" | "publisher" | "description" | "coverImage" | "weightKg">[];
  demoIds: string[];
  mlConnected: boolean;
  draftTexts: string[];
};

const DEMO_TEXT = /demostrativ/i;

export function goLiveChecks({ env, integrations, books, demoIds, mlConnected, draftTexts }: Input): GoLiveCheck[] {
  const value = (name: string) => env[name]?.trim() || "";
  const integration = (id: string) => integrations.find((item) => item.id === id);
  const check = (id: string, label: string, ok: boolean, detail: string, missing: GoLiveLevel = "falta"): GoLiveCheck => ({ id, label, level: ok ? "listo" : missing, detail });

  const site = value("SITE_URL");
  const mpToken = value("MP_ACCESS_TOKEN");
  const fapiKey = value("FACTURAPI_KEY");
  const demo = new Set(demoIds);
  const demoBooks = books.filter((book) => demo.has(book.id) || DEMO_TEXT.test(`${book.author} ${book.publisher} ${book.description}`));
  const realBooks = books.length - demoBooks.length;
  const noCover = books.filter((book) => !book.coverImage).length;
  const noWeight = books.filter((book) => !book.weightKg).length;
  const password = value("ADMIN_PASSWORD");

  return [
    check("dominio", "Dominio final con https", site.startsWith("https://") && !/vercel\.app|localhost/.test(site), site ? "SITE_URL debe ser https://eldivan-mundopsicoanalitico.com.mx (los correos y avisos de pago usan esta dirección)." : "Falta SITE_URL."),
    check("sitio", "Base de datos, imágenes y tareas diarias", Boolean(integration("sitio")?.ok), "Faltan variables del bloque «Sitio y almacenamiento» (ver Diagnóstico)."),
    check("pagos", "Mercado Pago en modo producción", Boolean(mpToken) && !mpToken.startsWith("TEST-") && Boolean(value("MP_WEBHOOK_SECRET")), !mpToken ? "Faltan las credenciales de Mercado Pago (las pone la dueña)." : mpToken.startsWith("TEST-") ? "Las credenciales son de PRUEBA: los cobros no son reales." : "Falta MP_WEBHOOK_SECRET del modo productivo."),
    check("correo", "Correos con dominio verificado", Boolean(integration("correo")?.ok) && !/resend\.dev/i.test(value("EMAIL_FROM")), "Configura Resend con el dominio de la tienda verificado y ADMIN_NOTIFY_EMAIL (Gmail de la tienda)."),
    check("facturas", "Facturación en producción", fapiKey.startsWith("sk_live") && Boolean(integration("facturapi")?.ok), !fapiKey ? "Falta FACTURAPI_KEY." : !fapiKey.startsWith("sk_live") ? "La clave de Facturapi es de prueba: las facturas no son válidas ante el SAT." : "Facturapi reporta pasos pendientes (CSD o datos fiscales)."),
    check("envios", "Cotización de envíos con Skydropx", Boolean(integration("skydropx")?.ok), "Sin Skydropx se cobra la tarifa fija SHIPPING_FLAT_RATE.", "revisar"),
    check("legal", "Responsable en aviso de privacidad y términos", Boolean(value("LEGAL_NAME") && value("LEGAL_ADDRESS")), "Faltan LEGAL_NAME y LEGAL_ADDRESS (obligatorios por ley)."),
    check("admin", "Contraseña del panel segura", password.length >= 12, "ADMIN_PASSWORD debe tener al menos 12 caracteres y no usarse en otro lugar."),
    check("catalogo", "Catálogo real cargado", realBooks > 0, "Todavía no hay libros reales. Importa desde Mercado Libre o con un CSV."),
    check("demo", "Sin libros de demostración", demoBooks.length === 0, `${demoBooks.length} libro(s) de demostración siguen publicados. Bórralos en Mercado Libre → «No están en ML» o desde el editor.`),
    check("whatsapp", "WhatsApp de ventas", Boolean(value("NEXT_PUBLIC_WHATSAPP_VENTAS") || value("CONTACT_PHONE")), "Falta NEXT_PUBLIC_WHATSAPP_VENTAS: no aparece el botón de WhatsApp.", "revisar"),
    check("mercadolibre", "Mercado Libre conectado", mlConnected, "Conéctalo para compartir existencias y no vender dos veces el mismo ejemplar.", "revisar"),
    check("portadas", "Portadas", books.length > 0 && noCover === 0, books.length ? `${noCover} libro(s) sin portada.` : "Sin libros todavía.", "revisar"),
    check("peso", "Peso de los libros para cotizar envíos", books.length > 0 && noWeight === 0, books.length ? `${noWeight} libro(s) sin peso: se cotizan con el peso estimado.` : "Sin libros todavía.", "revisar"),
    check("textos", "Textos provisionales", draftTexts.length === 0, `Por reemplazar: ${draftTexts.join(", ")}.`, "revisar"),
  ];
}
