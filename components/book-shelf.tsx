import Link from "next/link";
import { ArrowRight } from "lucide-react";
import ProductCard from "@/components/product-card";
import ShelfCarousel from "@/components/shelf-carousel";
import type { Book } from "@/lib/types";

/**
 * Anaquel del inicio: desplazamiento horizontal con "snap" en móvil, cuadrícula de 5 en escritorio.
 * Con `carousel`, muestra hasta 12 libros en un carrusel con flechas también en escritorio.
 */
export default function BookShelf({ id, title, description, books, href, linkLabel = "Ver todos", carousel = false }: { id: string; title: string; description?: string; books: Book[]; href: string; linkLabel?: string; carousel?: boolean }) {
  if (!books.length) return null;
  return (
    <section aria-labelledby={id} className="reveal py-12 md:py-16">
      <div className="container-page">
        <div className="flex items-end justify-between gap-6">
          <div>
            <p className="eyebrow flex items-center gap-2"><span aria-hidden="true" className="size-1.5 rotate-45 bg-accent" />El Diván</p>
            <h2 id={id} className="mt-2 text-title">{title}</h2>
            {description && <p className="mt-2 max-w-xl text-muted">{description}</p>}
          </div>
          <Link href={href} className="group inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-line-strong/50 bg-surface px-4 text-[0.9375rem] font-semibold text-ink transition-all hover:border-ink hover:shadow-card">
            {linkLabel}<span className="sr-only">: {title}</span><ArrowRight size={16} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
      {carousel && books.length > 5 ? (
        <ShelfCarousel label={title}>
          {books.slice(0, 12).map((book) => <li key={book.id} className="snap-start"><ProductCard book={book} /></li>)}
        </ShelfCarousel>
      ) : (
        <ul className="container-page mt-8 grid snap-x snap-mandatory auto-cols-[56%] grid-flow-col gap-4 overflow-x-auto pb-4 [scrollbar-width:thin] sm:auto-cols-[34%] sm:gap-6 lg:grid-flow-row lg:grid-cols-5 lg:overflow-visible lg:pb-0">
          {books.slice(0, 5).map((book) => <li key={book.id} className="snap-start"><ProductCard book={book} /></li>)}
        </ul>
      )}
    </section>
  );
}
