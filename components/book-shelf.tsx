import Link from "next/link";
import { ArrowRight } from "lucide-react";
import ProductCard from "@/components/product-card";
import type { Book } from "@/lib/types";

/** Anaquel del inicio: desplazamiento horizontal con "snap" en móvil, cuadrícula en escritorio. */
export default function BookShelf({ id, title, description, books, href, linkLabel = "Ver todos" }: { id: string; title: string; description?: string; books: Book[]; href: string; linkLabel?: string }) {
  if (!books.length) return null;
  return (
    <section aria-labelledby={id} className="py-10 md:py-14">
      <div className="container-page">
        <div className="flex items-end justify-between gap-6 border-b border-line pb-4">
          <div>
            <h2 id={id} className="text-heading">{title}</h2>
            {description && <p className="mt-1 text-muted">{description}</p>}
          </div>
          <Link href={href} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-[0.9375rem] font-semibold text-accent hover:underline">
            {linkLabel}<span className="sr-only">: {title}</span><ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </div>
      <ul className="container-page mt-6 grid snap-x snap-mandatory auto-cols-[44%] grid-flow-col gap-4 overflow-x-auto pb-2 [scrollbar-width:thin] sm:auto-cols-[30%] sm:gap-6 lg:grid-flow-row lg:grid-cols-5 lg:overflow-visible">
        {books.slice(0, 5).map((book) => <li key={book.id} className="snap-start"><ProductCard book={book} /></li>)}
      </ul>
    </section>
  );
}
