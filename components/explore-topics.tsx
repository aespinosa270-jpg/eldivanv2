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
    <section aria-labelledby="explorar" className="reveal relative my-6 bg-surface py-16 md:py-20">
      <div className="container-page">
        <div className="mx-auto max-w-2xl text-center">
          <p className="eyebrow">Índice</p>
          <h2 id="explorar" className="mt-2 text-title">Encuentra tu próxima lectura</h2>
          <div className="ornament mx-auto mt-5 max-w-xs"><span /></div>
        </div>
        <div className="mt-12 grid gap-8 md:grid-cols-3">
          {columns.map((column) => (
            <nav key={column.id} aria-labelledby={`explorar-${column.id}`} className="rounded-card border border-line bg-paper/60 p-5 transition-shadow hover:shadow-card md:p-6">
              <h3 id={`explorar-${column.id}`} className="flex items-center gap-2 border-b border-ink/80 pb-3 font-sans text-xs font-semibold uppercase tracking-[0.16em] text-ink"><span aria-hidden="true" className="size-1.5 rotate-45 bg-accent" />{column.title}</h3>
              <ul className="divide-y divide-line">
                {column.items.filter((item) => item.n > 0 || books.length === 0).map((item) => (
                  <li key={item.name}>
                    <Link href={catalogHref({ [column.param]: item.name })} className="group flex min-h-11 items-center justify-between gap-4 py-2 text-[0.9375rem] text-text transition-transform hover:translate-x-1">
                      <span className="font-serif text-lg text-ink transition-colors group-hover:text-accent">{item.name}</span>
                      {item.n > 0 && <span className="rounded-full bg-paper-2 px-2 py-0.5 text-xs tabular-nums text-muted transition-colors group-hover:bg-accent-soft group-hover:text-accent-strong">{item.n}<span className="sr-only"> {item.n === 1 ? "título" : "títulos"}</span></span>}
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
