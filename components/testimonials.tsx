import type { Testimonial } from "@/lib/reviews";

/** Testimonios escritos por la tienda (de personas reales, con su permiso). Sin testimonios, la sección no aparece. */
export default function Testimonials({ items }: { items: Testimonial[] }) {
  if (!items.length) return null;
  return (
    <section aria-labelledby="testimonios" className="reveal border-t border-line bg-gradient-to-b from-paper-2/60 to-paper py-14 md:py-20">
      <div className="container-page">
        <p className="eyebrow flex items-center gap-2"><span aria-hidden="true" className="size-1.5 rotate-45 bg-accent" />Lectores de El Diván</p>
        <h2 id="testimonios" className="mt-2 text-title">Lo que dicen de nosotros</h2>
        <ul className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {items.slice(0, 6).map((item) => (
            <li key={item.id}>
              <figure className="flex h-full flex-col rounded-card border border-line bg-surface p-6 shadow-card">
                <span aria-hidden="true" className="font-serif text-5xl leading-none text-gold">“</span>
                <blockquote className="mt-1 flex-1 font-serif text-lg leading-relaxed text-ink">{item.quote}</blockquote>
                <figcaption className="mt-4 text-sm"><b className="block text-ink">{item.author}</b>{item.role && <span className="text-muted">{item.role}</span>}</figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
