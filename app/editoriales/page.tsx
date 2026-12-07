import type { Metadata } from "next";
import Link from "next/link";
import StoreShell from "@/components/store-shell";
import { getCatalogBooks } from "@/lib/admin-data";
import { catalogHref } from "@/lib/catalog-links";
import { listPublishers } from "@/lib/publishers";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Editoriales",
  description: "Todas las editoriales de libros de psicoanálisis en El Diván, de la A a la Z, con el número de títulos de cada una.",
  alternates: { canonical: "/editoriales" },
};

const letterOf = (name: string) => {
  const letter = name.normalize("NFD").replace(/[̀-ͯ]/g, "").charAt(0).toUpperCase();
  return /[A-Z]/.test(letter) ? letter : "#";
};

export default async function PublishersPage() {
  const publishers = listPublishers(await getCatalogBooks()).sort((a, b) => a.name.localeCompare(b.name, "es"));
  const groups = new Map<string, typeof publishers>();
  for (const publisher of publishers) groups.set(letterOf(publisher.name), [...(groups.get(letterOf(publisher.name)) || []), publisher]);
  return (
    <StoreShell>
      <div className="container-page max-w-4xl py-10 md:py-14">
        <p className="eyebrow !text-accent">Catálogo</p>
        <h1 className="mt-2 text-title">Editoriales</h1>
        <div className="ornament mt-4"><span /></div>
        {publishers.length === 0 ? <p className="mt-6 text-muted">Pronto verás aquí las editoriales del catálogo.</p> : (
          <>
            <nav aria-label="Ir a la letra" className="mt-6 flex flex-wrap gap-1">
              {Array.from(groups.keys()).map((letter) => <a key={letter} href={`#letra-${letter}`} className="flex size-11 items-center justify-center rounded-control border border-line font-serif text-lg text-ink hover:border-ink">{letter}</a>)}
            </nav>
            <div className="mt-8 grid gap-8">
              {Array.from(groups, ([letter, items]) => (
                <section key={letter} aria-labelledby={`letra-${letter}`}>
                  <h2 id={`letra-${letter}`} className="scroll-mt-24 border-b border-ink/80 pb-2 font-serif text-2xl text-ink">{letter}</h2>
                  <ul className="mt-2 grid gap-x-8 sm:grid-cols-2">
                    {items.map((publisher) => (
                      <li key={publisher.key}>
                        <Link href={catalogHref({ editorial: publisher.name })} className="group flex min-h-11 items-center justify-between gap-4 border-b border-line py-2">
                          <span className="text-ink group-hover:text-accent">{publisher.name}</span>
                          <span className="rounded-full bg-paper-2 px-2 py-0.5 text-xs tabular-nums text-muted">{publisher.count}<span className="sr-only"> {publisher.count === 1 ? "título" : "títulos"}</span></span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </>
        )}
      </div>
    </StoreShell>
  );
}
