import type { Metadata } from "next";
import Link from "next/link";
import StoreShell from "@/components/store-shell";
import { mercadoPagoBrickConfigured } from "@/lib/mercadopago";
import { contactInfo } from "@/lib/store-info";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ayuda, envíos y devoluciones", description: "Cómo pagar, cuánto cuesta el envío, cómo pedir factura y a quién escribir si algo sale mal." };

const sections = [
  { id: "pagos", title: "Pagos" },
  { id: "envios", title: "Envíos" },
  { id: "facturacion", title: "Facturación" },
  { id: "devoluciones", title: "Cambios y devoluciones" },
  { id: "contacto", title: "Contacto" },
];

export default function HelpPage() {
  const contact = contactInfo();
  const online = mercadoPagoBrickConfigured();
  return (
    <StoreShell>
      <div className="container-page grid gap-10 py-10 md:grid-cols-[14rem_1fr] md:py-14">
        <div>
          <p className="eyebrow !text-accent">Ayuda</p>
          <h1 className="mt-2 text-title">Comprar en El Diván</h1>
          <div className="ornament mt-4"><span /></div>
          <nav aria-label="En esta página" className="mt-6 hidden md:block">
            <ul className="grid border-l border-line">
              {sections.map((section) => <li key={section.id}><a href={`#${section.id}`} className="-ml-px flex min-h-10 items-center border-l-2 border-transparent pl-4 text-[0.9375rem] text-muted hover:border-accent hover:text-ink">{section.title}</a></li>)}
            </ul>
          </nav>
        </div>
        <div className="grid max-w-2xl gap-10 text-[1.0625rem] leading-relaxed text-text [&_h2]:scroll-mt-32 [&_h2]:text-heading [&_section]:rounded-card [&_section]:border [&_section]:border-line [&_section]:bg-surface [&_section]:p-6 sm:[&_section]:p-8 [&_p]:mt-3 [&_li]:mt-2 [&_ul]:list-disc [&_ul]:pl-5">
          <section aria-labelledby="pagos">
            <h2 id="pagos">Pagos</h2>
            {online ? (
              <>
                <p>Al confirmar tu pedido te llevamos a <strong>Mercado Pago</strong> para pagar con tarjeta u otros medios disponibles. El pago se hace en su sitio: nosotros nunca vemos los datos de tu tarjeta.</p>
                <p>Reservamos tus libros durante <strong>24 horas</strong> mientras completas el pago. Si el pago no llega en ese plazo, el pedido se cancela y los libros vuelven al catálogo. Puedes retomar un pago pendiente desde <Link className="text-accent underline" href="/cuenta">Mi cuenta</Link>.</p>
              </>
            ) : (
              <p>Por ahora registramos tu pedido con pago pendiente y te escribimos para indicarte cómo completarlo. Reservamos tus libros durante <strong>24 horas</strong>.</p>
            )}
          </section>
          <section aria-labelledby="envios">
            <h2 id="envios">Envíos</h2>
            <p>Enviamos a todo México. Antes de pagar calculamos el costo con tu código postal y, cuando hay varias opciones, eliges la paquetería.</p>
            <p>Cuando despachemos tu pedido verás la guía y el enlace de rastreo en <Link className="text-accent underline" href="/cuenta">Mi cuenta</Link>. Los plazos de entrega son estimados por la paquetería y pueden variar en días inhábiles.</p>
          </section>
          <section aria-labelledby="facturacion">
            <h2 id="facturacion">Facturación</h2>
            <p>Si necesitas factura (CFDI 4.0), márcalo en el último paso de la compra y captura tus datos tal como aparecen en tu constancia de situación fiscal: RFC, nombre o razón social, régimen fiscal, código postal y uso del CFDI.</p>
            <p>Emitimos la factura después de confirmar el pago. La recibirás por correo y podrás descargarla en PDF y XML desde tu pedido.</p>
          </section>
          <section aria-labelledby="devoluciones">
            <h2 id="devoluciones">Cambios y devoluciones</h2>
            <p>Si tu pedido llegó incompleto, dañado o no es lo que pediste, escríbenos con tu <strong>número de pedido</strong> y el motivo. Revisamos cada caso conforme a la legislación de protección al consumidor.</p>
            <p>Consulta las condiciones completas en los <Link className="text-accent underline" href="/terminos-y-condiciones">términos y condiciones</Link>.</p>
          </section>
          <section aria-labelledby="contacto">
            <h2 id="contacto">Contacto</h2>
            {contact.email || contact.whatsappUrl ? (
              <ul>
                {contact.email && <li>Correo: <a className="text-accent underline" href={`mailto:${contact.email}`}>{contact.email}</a></li>}
                {contact.whatsappUrl && <li>WhatsApp: <a className="text-accent underline" href={contact.whatsappUrl} target="_blank" rel="noopener noreferrer">{contact.phone}</a></li>}
              </ul>
            ) : (
              <p>Responde a cualquiera de los correos de tu pedido y te contestaremos a la brevedad.</p>
            )}
            <p>También puedes dejarnos un mensaje en la página de <a className="text-accent underline" href="/contacto">contacto</a>.</p>
          </section>
        </div>
      </div>
    </StoreShell>
  );
}
