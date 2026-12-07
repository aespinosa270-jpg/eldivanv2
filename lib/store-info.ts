import "server-only";

/**
 * Datos de atención al cliente y redes. Se leen de variables de entorno opcionales para no inventar
 * datos de contacto: lo que falta simplemente no se muestra.
 */
export function contactInfo() {
  const email = process.env.CONTACT_EMAIL?.trim() || "";
  const phone = process.env.CONTACT_PHONE?.trim() || "";
  const whatsapp = phone.replace(/\D/g, "");
  return { email, phone, whatsappUrl: whatsapp.length >= 10 ? `https://wa.me/${whatsapp.length === 10 ? `52${whatsapp}` : whatsapp}` : "" };
}

/** Enlace de WhatsApp con un mensaje inicial ya escrito (la persona puede cambiarlo antes de enviar). */
export function whatsappLink(message: string) {
  const { whatsappUrl } = contactInfo();
  return whatsappUrl ? `${whatsappUrl}?text=${encodeURIComponent(message)}` : "";
}

const SOCIAL = [
  { key: "instagram", label: "Instagram", env: "INSTAGRAM_URL", hosts: ["instagram.com", "www.instagram.com"] },
  { key: "facebook", label: "Facebook", env: "FACEBOOK_URL", hosts: ["facebook.com", "www.facebook.com", "m.facebook.com"] },
  { key: "tiktok", label: "TikTok", env: "TIKTOK_URL", hosts: ["tiktok.com", "www.tiktok.com"] },
] as const;
export type SocialLink = { key: (typeof SOCIAL)[number]["key"]; label: string; url: string; handle: string };

/** Redes de la tienda. Solo se aceptan direcciones https de cada red (un valor mal escrito no se muestra). */
export function socialLinks(): SocialLink[] {
  return SOCIAL.flatMap(({ key, label, env, hosts }) => {
    const raw = process.env[env]?.trim();
    if (!raw) return [];
    try {
      const url = new URL(raw);
      if (url.protocol !== "https:" || !(hosts as readonly string[]).includes(url.hostname.toLowerCase())) return [];
      const handle = url.pathname.split("/").filter(Boolean)[0]?.replace(/^@/, "") || "";
      return [{ key, label, url: url.toString(), handle: handle ? `@${handle}` : label }];
    } catch { return []; }
  });
}

/**
 * Identidad legal de quien opera la tienda (aviso de privacidad y términos). Se capturan en Vercel:
 * LEGAL_NAME (nombre o razón social), LEGAL_ADDRESS (domicilio), LEGAL_RFC (opcional) y PRIVACY_EMAIL
 * (opcional; si falta se usa CONTACT_EMAIL). Lo que falta no se inventa: la página remite al formulario de contacto.
 */
export function legalInfo() {
  const env = (name: string) => process.env[name]?.trim() || "";
  return { name: env("LEGAL_NAME"), address: env("LEGAL_ADDRESS"), rfc: env("LEGAL_RFC").toUpperCase(), privacyEmail: env("PRIVACY_EMAIL") || env("CONTACT_EMAIL") };
}
