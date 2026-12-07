import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Mail, MessageCircle, ShoppingBag } from "lucide-react";
import ContactForm from "@/components/contact-form";
import SocialButtons from "@/components/social-icons";
import StoreShell from "@/components/store-shell";
import { EVENTS_TOPIC } from "@/lib/contact";
import { contactInfo, eventsContact, socialLinks, whatsappLink } from "@/lib/store-info";

export const metadata: Metadata = {
  title: "Contacto",
  description: "Ventas y cotizaciones de libros de psicoanálisis por WhatsApp o correo, y contacto para presentaciones, conferencias y colaboraciones.",
  alternates: { canonical: "/contacto" },
  openGraph: { type: "website", locale: "es_MX", siteName: "El Diván", url: "/contacto", title: "Contacto | El Diván, Mundo Psicoanalítico", images: ["/opengraph-image"] },
};

const card = "grid content-start gap-4 rounded-card border border-line bg-surface p-6 shadow-card md:p-7";
const action = "inline-flex min-h-12 items-center justify-center gap-2 rounded-control px-5 font-semibold transition-colors";
const primaryWa = `${action} bg-[#1f7a4d] text-white hover:bg-[#186440]`;
const secondary = `${action} border border-line-strong/70 bg-paper text-ink hover:border-ink`;

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ tema?: string }> }) {
  const { tema } = await searchParams;
  const sales = contactInfo(); const events = eventsContact(); const social = socialLinks();
  const salesWhatsapp = whatsappLink("Hola, me interesa información sobre los libros de El Diván");
  const eventsWhatsapp = events.whatsappUrl ? `${events.whatsappUrl}?text=${encodeURIComponent("Hola, les escribo por una presentación, conferencia o colaboración con El Diván.")}` : "";
  const eventsFormHref = `/contacto?tema=${encodeURIComponent(EVENTS_TOPIC)}#formulario`;
  return (
    <StoreShell>
      <div className="container-page py-10 md:py-14">
        <header className="max-w-2xl">
          <p className="eyebrow !text-accent">Contacto</p>
          <h1 className="mt-2 text-title">Hablemos</h1>
          <div className="ornament mt-4"><span /></div>
          <p className="mt-5 text-lg text-muted">Elige el apartado que corresponde a lo que necesitas y te responderemos a la brevedad.</p>
        </header>

        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <section aria-labelledby="ventas" className={card}>
            <span aria-hidden="true" className="grid size-12 place-items-center rounded-full bg-accent-soft text-accent"><ShoppingBag size={22} /></span>
            <div>
              <h2 id="ventas" className="text-heading">Ventas y cotizaciones</h2>
              <p className="mt-2 text-muted">Disponibilidad y precios de libros, pedidos especiales, compras para instituciones y cotizaciones.</p>
            </div>
            <div className="grid gap-3 sm:flex sm:flex-wrap">
              {salesWhatsapp && <a href={salesWhatsapp} target="_blank" rel="noopener noreferrer" aria-label={`Escribir por WhatsApp al ${sales.phone} (se abre en otra pestaña)`} className={primaryWa}><MessageCircle size={20} aria-hidden="true" />WhatsApp</a>}
              <a href={`mailto:${sales.email}`} className={secondary}><Mail size={20} aria-hidden="true" />Correo</a>
            </div>
            <ul className="grid gap-1 text-sm text-muted">
              {sales.phone && <li>WhatsApp: <span className="text-ink">{sales.phone}</span></li>}
              <li className="break-words">Correo: <a className="text-accent underline underline-offset-2" href={`mailto:${sales.email}`}>{sales.email}</a></li>
            </ul>
          </section>

          <section aria-labelledby="colaboraciones" className={card}>
            <span aria-hidden="true" className="grid size-12 place-items-center rounded-full bg-paper-2 text-ink"><CalendarDays size={22} /></span>
            <div>
              <h2 id="colaboraciones" className="text-heading">Presentaciones, conferencias y colaboraciones</h2>
              <p className="mt-2 text-muted">Presentaciones de libros, conferencias, mesas de venta en congresos y proyectos en colaboración.</p>
            </div>
            {events.email || eventsWhatsapp ? (
              <>
                <div className="grid gap-3 sm:flex sm:flex-wrap">
                  {eventsWhatsapp && <a href={eventsWhatsapp} target="_blank" rel="noopener noreferrer" aria-label={`Escribir por WhatsApp al ${events.phone} (se abre en otra pestaña)`} className={primaryWa}><MessageCircle size={20} aria-hidden="true" />WhatsApp</a>}
                  {events.email && <a href={`mailto:${events.email}`} className={secondary}><Mail size={20} aria-hidden="true" />Correo</a>}
                </div>
                <ul className="grid gap-1 text-sm text-muted">
                  {events.name && <li>Contacto: <span className="text-ink">{events.name}</span></li>}
                  {events.phone && <li>WhatsApp: <span className="text-ink">{events.phone}</span></li>}
                  {events.email && <li className="break-words">Correo: <a className="text-accent underline underline-offset-2" href={`mailto:${events.email}`}>{events.email}</a></li>}
                </ul>
              </>
            ) : (
              <>
                <p className="rounded-control bg-paper-2 px-4 py-3 text-sm text-text">Muy pronto publicaremos aquí un contacto directo. Mientras tanto, escríbenos con el formulario y lo hacemos llegar.</p>
                <div><Link href={eventsFormHref} className={secondary}>Escribir con el formulario</Link></div>
              </>
            )}
          </section>
        </div>

        <div className="mt-14 grid gap-10 lg:grid-cols-[1fr_20rem]">
          <section aria-labelledby="formulario" className="max-w-2xl">
            <h2 id="formulario" className="text-heading scroll-mt-28">¿Prefieres dejarnos un mensaje?</h2>
            <p className="mt-2 text-muted">Dudas sobre un pedido, facturación o cualquier otro tema. Te respondemos por correo.</p>
            <div className="mt-6"><ContactForm defaultTopic={tema} /></div>
          </section>
          <aside className="grid content-start gap-4">
            {social.length > 0 && <div className="rounded-card border border-line bg-surface p-5">
              <h2 className="font-sans text-base font-semibold text-ink">Síguenos</h2>
              <p className="mt-1 text-sm text-muted">Novedades, presentaciones y recomendaciones.</p>
              <SocialButtons links={social} className="mt-3" />
            </div>}
            <p className="text-sm text-muted">Antes de escribir, quizá tu respuesta ya está en <Link href="/ayuda" className="text-accent underline underline-offset-2">Ayuda</Link>: pagos, envíos, facturación y devoluciones.</p>
          </aside>
        </div>
      </div>
    </StoreShell>
  );
}
