import Link from "next/link";
import BookCover from "@/components/book-cover";
import { ButtonLink } from "@/components/ui/button";
import type { SiteSettings } from "@/lib/admin-data";
import { catalogHref } from "@/lib/catalog-links";
import type { Book } from "@/lib/types";

// El acento configurable en la administración tiñe el filete decorativo del encabezado.
const accents = { beige: "#b9a486", olive: "#6f7d5c", rose: "#b07f7a" };
const quickLinks = [
  { label: "Freud", href: catalogHref({ corriente: "Freud y tradición freudiana" }) },
  { label: "Lacan", href: catalogHref({ corriente: "Lacan y orientación lacaniana" }) },
  { label: "Winnicott", href: catalogHref({ corriente: "Winnicott" }) },
  { label: "Klein", href: catalogHref({ corriente: "Melanie Klein y postkleinianos" }) },
  { label: "Bion", href: catalogHref({ corriente: "Bion y desarrollos bionianos" }) },
  { label: "Clínica con niños", href: catalogHref({ etapa: "Infancia" }) },
];

export default function Hero({ settings, books }: { settings: SiteSettings["hero"]; books: Book[] }) {
  const covers = books.slice(0, 3);
  return (
    <section aria-labelledby="hero-title" className="border-b border-line">
      <div className="container-page grid items-center gap-10 py-12 md:py-16 lg:grid-cols-[1.1fr_.9fr] lg:py-20">
        <div>
          <p className="eyebrow flex items-center gap-3">
            <span aria-hidden="true" className="h-px w-10" style={{ backgroundColor: accents[settings.accent] }} />
            Librería especializada en psicoanálisis
          </p>
          <h1 id="hero-title" className="mt-5 max-w-[16ch] text-display">{settings.title}</h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-text">{settings.description}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href="/catalogo" size="lg">Explorar el catálogo</ButtonLink>
            <ButtonLink href={catalogHref({ novedades: "1", orden: "novedades" })} variant="secondary" size="lg">Ver novedades</ButtonLink>
          </div>
          <nav aria-label="Accesos rápidos" className="mt-8">
            <p className="text-sm text-muted">Empieza por un autor o una clínica:</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {quickLinks.map((link) => (
                <li key={link.label}><Link href={link.href} className="inline-flex min-h-10 items-center rounded-full border border-line-strong/60 bg-surface px-4 text-[0.9375rem] text-ink transition-colors hover:border-ink">{link.label}</Link></li>
              ))}
            </ul>
          </nav>
        </div>

        {covers.length > 0 && (
          <div aria-hidden="true" className="relative mx-auto hidden h-[26rem] w-full max-w-md sm:block">
            {covers.map((book, index) => (
              <div key={book.id} className={["absolute w-44 lg:w-48", index === 0 ? "left-0 top-10 -rotate-6" : index === 1 ? "left-1/2 top-0 z-10 -translate-x-1/2" : "right-0 top-12 rotate-6"].join(" ")}>
                <BookCover title={book.title} author={book.author} src={book.coverImage} sizes="192px" preload={index === 1} />
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
