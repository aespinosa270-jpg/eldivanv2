import Link from "next/link";
import { clinicalTopics, lifeStages, theoreticalOrientations } from "@/data/catalog-taxonomy";
import { catalogHref } from "@/lib/catalog-links";
import type { Book } from "@/lib/types";

/** Índice editorial del catálogo: corrientes, temas y etapas con el número de títulos de cada una. */
export default function ExploreTopics({ books }: { books: Book[] }) {
  const count = (pick: (book: Book) => string[], name: string) => books.filter((book) => pick(book).includes(name)).length;
  const columns = [
    { id: "corrientes", title: "Corrientes teóricas", param: "corriente" as const, items: theoreticalOrientations.map((name) => ({ name, n: count((b) => b.theoreticalOrientations, name) })) },
    { id: "temas", title: "Temas clínicos", param: "tema" as const, items: clinicalTopics.map((name) => ({ name, n: count((b) => b.clinicalTopics, name) })) },
    { id: "etapas", title: "Etapas de la vida", param: "etapa" as const, items: lifeStages.map(({ name }) => ({ name, n: count((b) => b.lifeStages, name) })) },
  ];
  return (
    <section aria-labelledby="explorar" className="bg-surface py-12 md:py-16">
      <div className="container-page">
        <p className="eyebrow">Índice</p>
        <h2 id="explorar" className="mt-1 text-title">Encuentra tu próxima lectura</h2>
        <div className="mt-8 grid gap-10 md:grid-cols-3">
          {columns.map((column) => (
            <nav key={column.id} aria-labelledby={`explorar-${column.id}`}>
              <h3 id={`explorar-${column.id}`} className="border-b border-ink pb-2 font-sans text-sm font-semibold uppercase tracking-[0.14em] text-ink">{column.title}</h3>
              <ul className="divide-y divide-line">
                {column.items.filter((item) => item.n > 0 || books.length === 0).map((item) => (
                  <li key={item.name}>
                    <Link href={catalogHref({ [column.param]: item.name })} className="group flex min-h-11 items-center justify-between gap-4 py-2 text-[0.9375rem] text-text">
                      <span className="font-serif text-lg text-ink group-hover:text-accent group-hover:underline">{item.name}</span>
                      {item.n > 0 && <span className="text-sm tabular-nums text-muted">{item.n}<span className="sr-only"> {item.n === 1 ? "título" : "títulos"}</span></span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </div>
    </section>
  );
}
