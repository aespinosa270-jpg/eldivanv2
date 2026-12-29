import type { Metadata } from "next";
import Link from "next/link";
import ProductCard from "@/components/product-card";
import StoreShell from "@/components/store-shell";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { valoresMexicanos as content } from "@/content/valores-mexicanos";
import { getStorefrontBooks } from "@/lib/admin-data";
import { PAGE_SIZE, queryCatalog, readCatalogParams } from "@/lib/catalog";
import { catalogHref } from "@/lib/catalog-links";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: content.seo.title,
  description: content.seo.description,
  alternates: { canonical: "/valores-mexicanos" },
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Colección «Valores mexicanos»: encabezado propio y los libros marcados, con las mismas tarjetas del catálogo. */
export default async function ValoresMexicanosPage({ searchParams }: Props) {
  const { pagina } = readCatalogParams(await searchParams);
  const result = queryCatalog(await getStorefrontBooks(), { mexicanos: "1", pagina });
  const shown = result.items.length;
  return (
    <StoreShell>
      <header data-on-ink className="grain relative overflow-hidden bg-ink text-on-ink">
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r from-[#1f7a4d] via-paper to-accent opacity-80" />
        <div className="container-page max-w-3xl py-14 md:py-20">
          <nav aria-label="Ruta de navegación" className="text-sm text-on-ink-muted">
            <ol className="flex flex-wrap items-center gap-x-1.5"><li><Link href="/" className="inline-flex min-h-11 items-center hover:text-on-ink hover:underline">Inicio</Link></li><li aria-hidden="true">/</li><li aria-current="page" className="py-3">{content.title}</li></ol>
          </nav>
          <p className="mt-6 font-sans text-xs font-semibold uppercase tracking-[0.16em] text-sand">{content.eyebrow}</p>
          <h1 className="mt-2 text-display !text-on-ink">{content.title}</h1>
          <div className="mt-6 grid gap-4 text-lg leading-relaxed text-on-ink-muted">
            {content.intro.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
          </div>
        </div>
      </header>

      <section aria-labelledby="coleccion-libros" className="container-page py-12 md:py-16">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
          <h2 id="coleccion-libros" className="text-title">Libros de la colección</h2>
          {result.total > 0 && <p className="text-sm text-muted">{result.total} {result.total === 1 ? "título" : "títulos"} · <Link className="text-accent underline" href={catalogHref({ mexicanos: "1" })}>Ver «Autores mexicanos» en el catálogo</Link></p>}
        </div>
        {result.total === 0 ? (
          <div className="mt-8 grid justify-items-center gap-3 rounded-card border border-dashed border-line-strong px-6 py-16 text-center">
            <p className="font-serif text-2xl text-ink">{content.empty.title}</p>
            <p className="max-w-md text-muted">{content.empty.text}</p>
            <ButtonLink href="/catalogo" variant="secondary">Ver el catálogo</ButtonLink>
          </div>
        ) : (
          <>
            <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-3 xl:grid-cols-4">
              {result.items.map((book, index) => <li key={book.id}><ProductCard book={book} preload={index < 2} /></li>)}
            </ul>
            <div className="mt-12 grid justify-items-center gap-3 text-center">
              <p className="text-sm text-muted">Mostrando {shown} de {result.total}</p>
              {result.hasMore && <Link href={`/valores-mexicanos?pagina=${result.page + 1}`} scroll={false} className={buttonClass({ variant: "secondary", size: "lg" })}>Cargar {Math.min(PAGE_SIZE, result.total - shown)} más</Link>}
            </div>
          </>
        )}
      </section>
    </StoreShell>
  );
}
