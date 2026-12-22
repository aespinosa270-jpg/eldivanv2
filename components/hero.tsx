import Link from "next/link";
import { ArrowRight } from "lucide-react";
import BookCover from "@/components/book-cover";
import { ButtonLink } from "@/components/ui/button";
import type { SiteSettings } from "@/lib/admin-data";
import { catalogHref } from "@/lib/catalog-links";
import type { Book } from "@/lib/types";

// El acento configurable en la administración tiñe el filete decorativo del encabezado.
const accents = { beige: "#d8c9b3", olive: "#a9b78f", rose: "#d9a8a2" };
const quickLinks = [
  { label: "Freud", href: catalogHref({ corriente: "Freud y tradición freudiana" }) },
  { label: "Lacan", href: catalogHref({ corriente: "Lacan y orientación lacaniana" }) },
  { label: "Winnicott", href: catalogHref({ corriente: "Winnicott" }) },
  { label: "Klein", href: catalogHref({ corriente: "Melanie Klein y postkleinianos" }) },
  { label: "Bion", href: catalogHref({ corriente: "Bion y desarrollos bionianos" }) },
  { label: "Clínica con niños", href: catalogHref({ etapa: "Infancia" }) },
];

/** `available`: títulos que se pueden pedir hoy (con existencias o bajo pedido). */
export default function Hero({ settings, books, available }: { settings: SiteSettings["hero"]; books: Book[]; available: number }) {
  const covers = books.slice(0, 3);
  return (
    <section aria-labelledby="hero-title" data-on-ink className="grain relative overflow-hidden bg-ink text-on-ink">
      {/* Luz ambiental y filete inferior */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(900px_520px_at_82%_20%,rgb(47_70_114/0.9),transparent_65%),radial-gradient(700px_420px_at_0%_100%,rgb(158_47_29/0.18),transparent_60%)]" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-sand/50 to-transparent" />

      <div className="container-page relative grid items-center gap-12 py-14 md:py-20 lg:grid-cols-[1.05fr_.95fr] lg:py-28">
        <div>
          <p className="eyebrow flex items-center gap-3 !text-sand">
            <span aria-hidden="true" className="h-px w-10" style={{ backgroundColor: accents[settings.accent] }} />
            Librería especializada en psicoanálisis
          </p>
          <h1 id="hero-title" className="mt-6 max-w-[16ch] text-display text-on-ink">{settings.title}</h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-on-ink-muted">{settings.description}</p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <ButtonLink href="/catalogo" size="lg" variant="on-ink" className="shadow-[0_10px_30px_-10px_rgb(0_0_0/0.6)]">Explorar el catálogo<ArrowRight size={18} aria-hidden="true" /></ButtonLink>
            <Link href={catalogHref({ novedades: "1", orden: "novedades" })} className="inline-flex min-h-12 items-center gap-2 rounded-control border border-white/25 px-6 text-base font-semibold text-on-ink transition-colors hover:border-sand hover:bg-white/5">Ver novedades</Link>
          </div>
          {available > 0 && (
            <p className="mt-6 flex items-center gap-2 text-sm text-on-ink-muted">
              <span aria-hidden="true" className="size-2 rounded-full bg-[#7fcf9a] shadow-[0_0_0_4px_rgb(127_207_154/0.18)]" />
              {available.toLocaleString("es-MX")} {available === 1 ? "título" : "títulos"} en catálogo con envío a todo México
            </p>
          )}
          <nav aria-label="Accesos rápidos" className="mt-10 border-t border-white/10 pt-6">
            <p className="text-sm text-on-ink-muted">Empieza por un autor o una clínica:</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {quickLinks.map((link) => (
                <li key={link.label}><Link href={link.href} className="inline-flex min-h-10 items-center rounded-full border border-white/20 bg-white/[0.04] px-4 text-[0.9375rem] text-on-ink backdrop-blur-sm transition-all hover:-translate-y-px hover:border-sand hover:bg-white/10">{link.label}</Link></li>
              ))}
            </ul>
          </nav>
        </div>

        {covers.length > 0 && (
          <div aria-hidden="true" className="relative mx-auto hidden h-[30rem] w-full max-w-lg sm:block">
            <div className="absolute inset-x-6 bottom-6 h-24 rounded-[50%] bg-black/40 blur-2xl" />
            {covers.map((book, index) => (
              <div key={book.id} className={["absolute w-44 lg:w-52", index === 0 ? "left-0 top-16 -rotate-6" : index === 1 ? "left-1/2 top-0 z-10 -translate-x-1/2" : "right-0 top-20 rotate-6"].join(" ")}>
                <div className={index === 0 ? "float-slow-2" : index === 1 ? "float-slow" : "float-slow-3"}>
                  <BookCover title={book.title} author={book.author} src={book.coverImage} sizes="208px" preload={index === 1} className="ring-1 ring-white/10 shadow-[0_30px_60px_-15px_rgb(0_0_0/0.7)]" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
