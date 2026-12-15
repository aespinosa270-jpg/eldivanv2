/**
 * Datos de contacto y redes de El Diván, en un solo lugar.
 * Los usan el botón flotante de WhatsApp, el menú, el pie de página, /contacto, /ayuda y las páginas legales
 * (a través de lib/store-info.ts, que además valida cada dato y aplica las variables de entorno).
 *
 * Los números y correos que no están confirmados NO se escriben aquí: van en variables de entorno de Vercel,
 * y mientras falten, la tienda simplemente no muestra ese dato (nunca se inventa).
 */
export const siteContact = {
  /** Ventas y cotizaciones (Giuly). */
  sales: {
    email: "contacto@eldivan-mundopsicoanalitico.com.mx", // CONTACT_EMAIL lo reemplaza si cambia
    // TODO(Giuly): número de WhatsApp de ventas → variable NEXT_PUBLIC_WHATSAPP_VENTAS en Vercel (10 dígitos).
    whatsappEnv: "NEXT_PUBLIC_WHATSAPP_VENTAS",
    whatsappMessage: "Hola, me interesa información sobre los libros de El Diván",
  },
  /** Presentaciones, conferencias y colaboraciones (papá de Giuly). */
  events: {
    // TODO(Giuly): nombre, correo y WhatsApp aún sin confirmar (falta ver si Hostinger permite otro buzón).
    // Se capturan en Vercel: CONTACT_EVENTS_NAME, CONTACT_EVENTS_EMAIL, CONTACT_EVENTS_WHATSAPP.
    // Sin correo ni WhatsApp, /contacto muestra «Muy pronto…» y ofrece el formulario.
    nameEnv: "CONTACT_EVENTS_NAME",
    emailEnv: "CONTACT_EVENTS_EMAIL",
    whatsappEnv: "CONTACT_EVENTS_WHATSAPP",
    whatsappMessage: "Hola, les escribo por una presentación, conferencia o colaboración con El Diván.",
  },
  /** Perfiles de la tienda (los dio la dueña). Cada variable de entorno los reemplaza si cambian. */
  social: [
    { key: "instagram", label: "Instagram", url: "https://www.instagram.com/eldivan_mundopsicoanalitico", env: "INSTAGRAM_URL", hosts: ["instagram.com", "www.instagram.com"] },
    { key: "facebook", label: "Facebook", url: "https://www.facebook.com/share/1A9WTTSPe7/", env: "FACEBOOK_URL", hosts: ["facebook.com", "www.facebook.com", "m.facebook.com"] },
    { key: "tiktok", label: "TikTok", url: "", env: "TIKTOK_URL", hosts: ["tiktok.com", "www.tiktok.com"] },
  ],
} as const;

/**
 * Tiempo de entrega de los libros «Bajo pedido» (total, incluye conseguirlo y enviarlo; confirmado por la dueña, dic 2026).
 * Se muestra junto al badge en la ficha del libro, en el carrito y en el checkout; no en las tarjetas del catálogo.
 * Si se deja vacío, no se muestra ningún plazo.
 */
export const ON_DEMAND_DELIVERY_TEXT = "Entrega estimada: 2 a 5 días hábiles";
