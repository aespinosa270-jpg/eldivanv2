import Image from "next/image";
import Link from "next/link";
import CookiePreferencesButton from "@/components/cookie-preferences-button";
import TrustStrip from "@/components/trust-strip";
import { catalogHref } from "@/lib/catalog-links";
import { contactInfo, socialLinks } from "@/lib/store-info";

const linkClass = "inline-flex min-h-11 items-center text-[0.9375rem] text-on-ink-muted transition-colors hover:text-on-ink sm:min-h-9";

export default function Footer() {
  const contact = contactInfo();
  const social = socialLinks();
  return (
    <footer className="mt-auto">
      <div className="border-t border-line bg-gradient-to-b from-paper-2/80 to-paper">
        <div className="container-page py-10">
          <TrustStrip />
        </div>
      </div>
      <div data-on-ink className="grain relative bg-ink text-on-ink">
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sand/60 to-transparent" />
        <div className="container-page grid gap-10 py-14 md:grid-cols-[1.3fr_repeat(3,1fr)]">
          <div className="grid content-start gap-4">
            <Image src="/logo-el-divan.png" alt="El Diván, Mundo Psicoanalítico" width={2172} height={724} sizes="180px" className="h-14 w-auto" />
            <p className="max-w-xs text-[0.9375rem] leading-relaxed text-on-ink-muted">Librería especializada en psicoanálisis, clínica y pensamiento contemporáneo. Enviamos a todo México.</p>
          </div>

          <nav aria-labelledby="footer-explorar">
            <h2 id="footer-explorar" className="font-sans text-xs font-semibold uppercase tracking-[0.14em] text-sand">Explorar</h2>
            <ul className="mt-3 grid">
              <li><Link className={linkClass} href="/catalogo">Catálogo completo</Link></li>
              <li><Link className={linkClass} href={catalogHref({ novedades: "1", orden: "novedades" })}>Novedades</Link></li>
              <li><Link className={linkClass} href={catalogHref({ disponible: "1" })}>Disponibles hoy</Link></li>
              <li><Link className={linkClass} href="/noticias">Noticias y lecturas</Link></li>
              <li><Link className={linkClass} href="/nosotros">Nosotros</Link></li>
            </ul>
          </nav>

          <nav aria-labelledby="footer-ayuda">
            <h2 id="footer-ayuda" className="font-sans text-xs font-semibold uppercase tracking-[0.14em] text-sand">Ayuda</h2>
            <ul className="mt-3 grid">
              <li><Link className={linkClass} href="/ayuda#pagos">Pagos</Link></li>
              <li><Link className={linkClass} href="/ayuda#envios">Envíos</Link></li>
              <li><Link className={linkClass} href="/ayuda#facturacion">Facturación</Link></li>
              <li><Link className={linkClass} href="/ayuda#devoluciones">Devoluciones</Link></li>
              <li><Link className={linkClass} href="/cuenta">Mi cuenta y pedidos</Link></li>
            </ul>
          </nav>

          <div>
            <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.14em] text-sand">Contacto</h2>
            <ul className="mt-3 grid">
              {contact.email && <li><a className={linkClass} href={`mailto:${contact.email}`}>{contact.email}</a></li>}
              {contact.whatsappUrl && <li><a className={linkClass} href={contact.whatsappUrl} target="_blank" rel="noopener noreferrer">WhatsApp {contact.phone}</a></li>}
              <li><Link className={linkClass} href="/contacto">Escríbenos</Link></li>
              {social.map((network) => <li key={network.key}><a className={linkClass} href={network.url} target="_blank" rel="noopener noreferrer me">{network.label} <span className="ml-1 text-sand/80">{network.handle !== network.label ? network.handle : ""}</span></a></li>)}
            </ul>
          </div>
        </div>

        <div className="border-t border-white/10">
          <div className="container-page flex flex-col gap-2 py-6 text-sm text-on-ink-muted md:flex-row md:items-center md:justify-between">
            <p>© {new Date().getFullYear()} El Diván, Mundo Psicoanalítico</p>
            <ul className="flex flex-wrap gap-x-5">
              <li><Link className={linkClass} href="/aviso-de-privacidad">Aviso de privacidad</Link></li>
              <li><Link className={linkClass} href="/terminos-y-condiciones">Términos y condiciones</Link></li>
              <li><Link className={linkClass} href="/politica-de-cookies">Cookies</Link></li>
              <li><CookiePreferencesButton className={linkClass} /></li>
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
}
