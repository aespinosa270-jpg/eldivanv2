import { siteContact } from "@/config/site";
import { whatsappLink } from "@/lib/store-info";

/**
 * Botón flotante de WhatsApp de ventas (NEXT_PUBLIC_WHATSAPP_VENTAS). Sin número no aparece.
 * En celular sube cuando la página tiene una barra fija de compra (ver .whatsapp-fab en globals.css).
 */
export default function WhatsAppButton() {
  const href = whatsappLink(siteContact.sales.whatsappMessage);
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" aria-label="Escríbenos por WhatsApp (se abre en otra pestaña)"
      className="whatsapp-fab fixed right-4 z-40 grid size-14 place-items-center rounded-full bg-[#1f7a4d] text-white shadow-[0_12px_30px_-8px_rgb(19_32_58/0.55)] ring-1 ring-white/20 transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-reduce:transform-none print:hidden"
    >
      {/* Símbolo genérico de chat: no se usa el logotipo de WhatsApp. */}
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4.1A8 8 0 1 1 20 11.5Z" />
        <path d="M9.2 8.8c.2-.4.5-.4.8-.4h.4c.2 0 .4.1.5.4l.6 1.4c.1.2 0 .5-.1.7l-.4.5c.5 1 1.3 1.8 2.3 2.3l.5-.4c.2-.2.5-.2.7-.1l1.4.6c.3.1.4.3.4.5v.4c0 .3-.1.6-.4.8-.6.4-1.4.5-2.1.2a8.6 8.6 0 0 1-4.6-4.6c-.3-.7-.2-1.5.2-2.1Z" fill="currentColor" stroke="none" />
      </svg>
    </a>
  );
}
