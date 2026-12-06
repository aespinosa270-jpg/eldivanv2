import WaveDecoration from "@/components/nosotros/wave-decoration";

/** Cita destacada sobre fondo azul marino, con comillas doradas y ondas de esquina. */
export default function PullQuote({ children }: { children: string }) {
  return (
    <figure data-on-ink className="grain relative overflow-hidden rounded-card bg-ink px-6 py-10 text-on-ink shadow-raised sm:px-12 sm:py-14">
      <WaveDecoration corner="bottom-left" tone="on-ink" className="!w-32 sm:!w-44" />
      <span aria-hidden="true" className="block font-serif text-7xl leading-none text-gold sm:text-8xl">“</span>
      <blockquote className="relative -mt-6 max-w-3xl font-serif text-[1.375rem] italic leading-snug text-on-ink sm:-mt-8 sm:text-[1.75rem]">
        <p>{children}</p>
      </blockquote>
    </figure>
  );
}
