import type { Metadata } from "next";
import Link from "next/link";
import CatalogView from "@/components/catalog-view";
import ProductCard from "@/components/product-card";
import StoreShell from "@/components/store-shell";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { getStorefrontBooks } from "@/lib/admin-data";
import { PAGE_SIZE, catalogFacets, queryCatalog, readCatalogParams } from "@/lib/catalog";
import { catalogHref, type CatalogParams } from "@/lib/catalog-links";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

function heading(params: CatalogParams) {
  if (params.q) return { eyebrow: "Búsqueda", title: `Resultados para “${params.q}”` };
  if (params.corriente) return { eyebrow: "Corriente teórica", title: params.corriente };
  if (params.tema) return { eyebrow: "Tema clínico", title: params.tema };
  if (params.etapa) return { eyebrow: "Etapa de la vida", title: params.etapa };
  if (params.autor) return { eyebrow: "Autor", title: params.autor };
  if (params.editorial) return { eyebrow: "Editorial", title: params.editorial };
  if (params.novedades) return { eyebrow: "Catálogo", title: "Novedades" };
  if (params.mexicanos) return { eyebrow: "Categoría", title: "Autores mexicanos" };
  return { eyebrow: "El Diván", title: "Catálogo" };
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const params = readCatalogParams(await searchParams);
  const { title } = heading(params);
  const filtered = Object.keys(params).some((key) => key !== "orden");
  return { title: title === "Catálogo" ? "Catálogo de psicoanálisis" : title, alternates: { canonical: "/catalogo" }, robots: filtered ? { index: false, follow: true } : undefined };
}

export default async function CatalogoPage({ searchParams }: Props) {
  const params = readCatalogParams(await searchParams);
  const books = await getStorefrontBooks();
  const result = queryCatalog(books, params);
  const { eyebrow, title } = heading(params);
  const shown = result.items.length;

  return (
    <StoreShell>
      <header className="relative mb-8 overflow-hidden border-b border-line bg-gradient-to-b from-paper-2/70 to-paper"><div className="container-page pb-8 pt-6 md:pb-10 md:pt-8">
        <nav aria-label="Ruta de navegación" className="text-sm text-muted">
          <ol className="flex flex-wrap items-center gap-x-1.5"><li><Link href="/" className="inline-flex min-h-11 items-center hover:text-ink hover:underline">Inicio</Link></li><li aria-hidden="true">/</li><li aria-current="page" className="py-3">Catálogo</li></ol>
        </nav>
        <p className="eyebrow mt-6 !text-accent">{eyebrow}</p>
        <h1 className="mt-2 text-display">{title}</h1>
        <div className="ornament mt-6 max-w-xs"><span /></div>
      </div></header>

      <CatalogView params={params} facets={catalogFacets(books)} total={result.total}>
        {books.length === 0 ? (
          <div className="grid justify-items-center gap-3 rounded-card border border-dashed border-line-strong px-6 py-16 text-center">
            <p className="font-serif text-2xl text-ink">Estamos acomodando los libreros</p>
            <p className="max-w-md text-muted">Muy pronto publicaremos el catálogo. Mientras tanto, puedes suscribirte a las novedades desde el inicio.</p>
            <ButtonLink href="/" variant="secondary">Volver al inicio</ButtonLink>
          </div>
        ) : result.total === 0 ? (
          <div className="grid justify-items-center gap-3 rounded-card border border-dashed border-line-strong px-6 py-16 text-center">
            <p className="font-serif text-2xl text-ink">No encontramos libros con esos filtros</p>
            <p className="max-w-md text-muted">Prueba con menos filtros o con otra palabra. La búsqueda ignora acentos y mayúsculas.</p>
            <div className="mt-2 flex flex-wrap justify-center gap-3">
              <ButtonLink href={catalogHref({ q: params.q })} variant="secondary" scroll={false}>{params.q ? "Quitar otros filtros" : "Quitar filtros"}</ButtonLink>
              <ButtonLink href="/catalogo" variant="ghost">Ver todo el catálogo</ButtonLink>
            </div>
          </div>
        ) : (
          <>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-3 xl:grid-cols-4">
              {result.items.map((book, index) => <li key={book.id}><ProductCard book={book} preload={index < 2} /></li>)}
            </ul>
            <div className="mt-12 grid justify-items-center gap-3 text-center">
              <p className="text-sm text-muted">Mostrando {shown} de {result.total}</p>
              {result.hasMore && (
                <Link href={catalogHref({ ...params, pagina: String(result.page + 1) })} scroll={false} className={buttonClass({ variant: "secondary", size: "lg" })}>
                  Cargar {Math.min(PAGE_SIZE, result.total - shown)} más
                </Link>
              )}
            </div>
          </>
        )}
      </CatalogView>
    </StoreShell>
  );
}
