import type { ReactNode } from "react";
import StoreShell from "@/components/store-shell";

export type LegalSection = { title: string; paragraphs?: string[]; bullets?: string[]; content?: ReactNode };

const slug = (text: string) => text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export default function LegalPage({ title, intro, sections, updated = "7 de diciembre de 2026" }: { title: string; intro: string; sections: LegalSection[]; updated?: string }) {
  return (
    <StoreShell>
      <article className="container-page max-w-3xl py-10 md:py-14">
        <header className="border-b border-line pb-8">
          <p className="eyebrow !text-accent">Información legal</p>
          <h1 className="mt-2 text-display">{title}</h1>
          <div className="ornament mt-6 max-w-xs"><span /></div>
          <p className="mt-4 text-lg leading-relaxed text-text">{intro}</p>
          <p className="mt-3 text-sm text-muted">Última actualización: {updated}</p>
        </header>
        <div className="divide-y divide-line">
          {sections.map((section, index) => (
            <section key={`${section.title}-${index}`} id={slug(section.title)} aria-labelledby={`${slug(section.title)}-t`} className="scroll-mt-32 py-7">
              <h2 id={`${slug(section.title)}-t`} className="text-heading">{section.title}</h2>
              <div className="mt-3 grid gap-3 text-[1.0625rem] leading-relaxed text-text">
                {section.paragraphs?.map((paragraph, i) => <p key={i}>{paragraph}</p>)}
                {section.bullets && <ul className="grid list-disc gap-1.5 pl-5">{section.bullets.map((bullet, i) => <li key={i}>{bullet}</li>)}</ul>}
                {section.content}
              </div>
            </section>
          ))}
        </div>
      </article>
    </StoreShell>
  );
}
