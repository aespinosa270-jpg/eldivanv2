import "server-only";

/**
 * Datos de atención al cliente y redes. Se leen de variables de entorno opcionales para no inventar
 * datos de contacto: lo que falta simplemente no se muestra.
 */
/** Correo público de la tienda (lo dio la dueña); CONTACT_EMAIL lo reemplaza si cambia. */
export const STORE_EMAIL = "contacto@eldivan-mundopsicoanalitico.com.mx";

/** Enlace wa.me a partir de un número de 10 dígitos (México) o con lada internacional. Vacío si el número no es válido. */
export function waMe(phone: string) {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15 ? `https://wa.me/${digits.length === 10 ? `52${digits}` : digits}` : "";
}
/** Muestra un número de 10 dígitos como 55 1234 5678. */
const prettyPhone = (phone: string) => { const d = phone.replace(/\D/g, "").slice(-10); return d.length === 10 ? `${d.slice(0, 2)} ${d.slice(2, 6)} ${d.slice(6)}` : phone; };

export function contactInfo() {
  const email = process.env.CONTACT_EMAIL?.trim() || STORE_EMAIL;
  // WhatsApp de ventas (de Giuly). CONTACT_PHONE queda como respaldo de configuraciones anteriores.
  const raw = process.env.NEXT_PUBLIC_WHATSAPP_VENTAS?.trim() || process.env.CONTACT_PHONE?.trim() || "";
  const whatsappUrl = waMe(raw);
  return { email, phone: whatsappUrl ? prettyPhone(raw) : "", whatsappUrl };
}

/**
 * Contacto para presentaciones, conferencias y colaboraciones. Todo opcional:
 * CONTACT_EVENTS_NAME, CONTACT_EVENTS_EMAIL y CONTACT_EVENTS_WHATSAPP. Lo que falta no se muestra.
 */
export function eventsContact() {
  const env = (name: string) => process.env[name]?.trim() || "";
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env("CONTACT_EVENTS_EMAIL")) ? env("CONTACT_EVENTS_EMAIL") : "";
  const whatsappUrl = waMe(env("CONTACT_EVENTS_WHATSAPP"));
  return { name: env("CONTACT_EVENTS_NAME").slice(0, 80), email, phone: whatsappUrl ? prettyPhone(env("CONTACT_EVENTS_WHATSAPP")) : "", whatsappUrl };
}

/** Enlace de WhatsApp con un mensaje inicial ya escrito (la persona puede cambiarlo antes de enviar). */
export function whatsappLink(message: string) {
  const { whatsappUrl } = contactInfo();
  return whatsappUrl ? `${whatsappUrl}?text=${encodeURIComponent(message)}` : "";
}

// Perfiles de la tienda que dio la dueña; cada variable de entorno los reemplaza si cambian.
const SOCIAL = [
  { key: "instagram", label: "Instagram", env: "INSTAGRAM_URL", fallback: "https://www.instagram.com/eldivan_mundopsicoanalitico", hosts: ["instagram.com", "www.instagram.com"] },
  { key: "facebook", label: "Facebook", env: "FACEBOOK_URL", fallback: "https://www.facebook.com/share/1A9WTTSPe7/", hosts: ["facebook.com", "www.facebook.com", "m.facebook.com"] },
  { key: "tiktok", label: "TikTok", env: "TIKTOK_URL", fallback: "", hosts: ["tiktok.com", "www.tiktok.com"] },
] as const;
export type SocialLink = { key: (typeof SOCIAL)[number]["key"]; label: string; url: string; handle: string };

/** Redes de la tienda. Solo se aceptan direcciones https de cada red (un valor mal escrito no se muestra). */
export function socialLinks(): SocialLink[] {
  return SOCIAL.flatMap(({ key, label, env, fallback, hosts }) => {
    // Una variable mal escrita (sin https o de otro sitio) no se muestra: se usa el perfil conocido, si hay.
    const link = toSocial(process.env[env]?.trim() || "", hosts) || toSocial(fallback, hosts);
    return link ? [{ key, label, ...link }] : [];
  });
}
function toSocial(raw: string, hosts: readonly string[]) {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || !hosts.includes(url.hostname.toLowerCase())) return null;
    // Un enlace para compartir (facebook.com/share/…) no lleva el nombre del perfil.
    const first = url.pathname.split("/").filter(Boolean)[0] || "";
    const handle = ["share", "profile.php", "people"].includes(first) ? "" : first.replace(/^@/, "");
    return { url: url.toString(), handle: handle ? `@${handle}` : "" };
  } catch { return null; }
}

/**
 * Identidad legal de quien opera la tienda (aviso de privacidad y términos). Se capturan en Vercel:
 * LEGAL_NAME (nombre o razón social), LEGAL_ADDRESS (domicilio), LEGAL_RFC (opcional) y PRIVACY_EMAIL
 * (opcional; si falta se usa CONTACT_EMAIL). Lo que falta no se inventa: la página remite al formulario de contacto.
 */
export function legalInfo() {
  const env = (name: string) => process.env[name]?.trim() || "";
  return { name: env("LEGAL_NAME"), address: env("LEGAL_ADDRESS"), rfc: env("LEGAL_RFC").toUpperCase(), privacyEmail: env("PRIVACY_EMAIL") || contactInfo().email };
}
