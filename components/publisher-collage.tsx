import Image from "next/image";
import Link from "next/link";
import { catalogHref } from "@/lib/catalog-links";
import { publisherCollage, publisherMonogram } from "@/lib/publishers";
import type { Book } from "@/lib/types";

const circle = "relative mx-auto flex aspect-square w-full max-w-28 items-center justify-center overflow-hidden rounded-full border transition-all duration-300 group-hover:-translate-y-1 group-hover:shadow-card group-focus-visible:-translate-y-1";

/** Collage de editoriales (4 × 4 círculos): las de más títulos en el catálogo y, si sobran, «Otras». */
export default function PublisherCollage({ books }: { books: Book[] }) {
  const { shown, others } = publisherCollage(books);
  if (shown.length < 4) return null;
  return (
    <section aria-labelledby="editoriales" className="reveal container-page py-16 md:py-20">
      <div className="mx-auto max-w-2xl text-center">
        <p className="eyebrow">Sellos</p>
        <h2 id="editoriales" className="mt-2 text-title">Editoriales</h2>
        <p className="mt-3 text-muted">Las casas editoriales que más leemos y recomendamos.</p>
      </div>
      <ul className="mx-auto mt-10 grid max-w-3xl grid-cols-4 gap-x-3 gap-y-6 sm:gap-x-6 sm:gap-y-8">
        {shown.map((publisher, index) => (
          <li key={publisher.key}>
            <Link href={catalogHref({ editorial: publisher.name })} className="group block rounded-card text-center">
              {publisher.logo ? (
                <span className={`${circle} border-line bg-surface p-3`}><Image src={publisher.logo} alt="" fill sizes="112px" className="object-contain p-[18%]" /></span>
              ) : (
                <span aria-hidden="true" className={`${circle} ${index % 3 === 1 ? "border-accent/30 bg-accent-soft text-accent-strong" : index % 3 === 2 ? "border-line bg-paper-2 text-ink" : "border-ink bg-ink text-paper"} font-serif text-[clamp(1.1rem,5vw,1.9rem)] tracking-wide`}>{publisherMonogram(publisher.name)}</span>
              )}
              <span className="mt-2 block text-[0.72rem] leading-tight text-ink group-hover:text-accent sm:text-sm">{publisher.name}</span>
              <span className="sr-only">, {publisher.count} {publisher.count === 1 ? "título" : "títulos"}</span>
            </Link>
          </li>
        ))}
        {others > 0 && (
          <li>
            <Link href="/editoriales" className="group block rounded-card text-center">
              <span aria-hidden="true" className={`${circle} border-dashed border-ink/40 bg-transparent font-serif text-[clamp(1rem,4.5vw,1.6rem)] text-ink`}>+{others}</span>
              <span className="mt-2 block text-[0.72rem] leading-tight text-ink group-hover:text-accent sm:text-sm">Otras editoriales</span>
            </Link>
          </li>
        )}
      </ul>
    </section>
  );
}
