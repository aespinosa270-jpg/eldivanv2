import Star from "@/components/nosotros/star";

/** Tarjeta de un valor o principio: estrella dorada, título y una frase. Se renderiza dentro de un <li>. */
export default function ValueCard({ title, text, index }: { title: string; text: string; index?: number }) {
  return (
    <article className="group relative h-full rounded-card border border-line bg-white p-6 shadow-card transition-[transform,box-shadow] duration-300 ease-out-soft hover:-translate-y-1 hover:shadow-lift motion-reduce:transform-none sm:p-7">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-gold">
          {index === undefined ? <Star className="size-4" /> : <span className="font-sans text-sm font-bold tabular-nums">{String(index).padStart(2, "0")}</span>}
        </span>
        <h3 className="font-sans text-lg font-bold leading-snug tracking-tight text-ink">{title}</h3>
      </div>
      <p className="mt-4 text-[1.0625rem] leading-relaxed text-text">{text}</p>
      <span aria-hidden="true" className="absolute inset-x-6 bottom-0 h-0.5 origin-left scale-x-0 bg-gold transition-transform duration-300 ease-out-soft group-hover:scale-x-100 sm:inset-x-7" />
    </article>
  );
}
