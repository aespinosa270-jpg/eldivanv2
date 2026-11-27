import "server-only";

/**
 * Datos de atención al cliente. Se leen de variables de entorno opcionales para no inventar
 * datos de contacto: si faltan, la tienda muestra solo los enlaces de ayuda.
 */
export function contactInfo() {
  const email = process.env.CONTACT_EMAIL?.trim() || "";
  const phone = process.env.CONTACT_PHONE?.trim() || "";
  const whatsapp = phone.replace(/\D/g, "");
  return { email, phone, whatsappUrl: whatsapp.length >= 10 ? `https://wa.me/${whatsapp.length === 10 ? `52${whatsapp}` : whatsapp}` : "" };
}
