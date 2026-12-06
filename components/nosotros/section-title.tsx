import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import Star from "@/components/nosotros/star";

/**
 * Título de sección institucional: azul marino en negritas, con un filete fino que termina en una estrella de cuatro puntas.
 * `as="h1"` solo para el encabezado principal de la página.
 */
export default function SectionTitle({ id, children, as: Tag = "h2", align = "start", eyebrow, onInk = false, className }: {
  id: string; children: ReactNode; as?: "h1" | "h2"; align?: "start" | "center"; eyebrow?: string; onInk?: boolean; className?: string;
}) {
  return (
    <div className={cn(align === "center" && "text-center", className)}>
      {eyebrow && <p className={cn("eyebrow mb-3", onInk ? "!text-sand" : "!text-accent")}>{eyebrow}</p>}
      <Tag id={id} className={cn("font-sans font-bold tracking-tight", Tag === "h1" ? "text-display" : "text-title", onInk ? "!text-on-ink" : "text-ink")}>
        {children}
      </Tag>
      <div aria-hidden="true" className={cn("mt-5 flex w-full max-w-[14rem] items-center gap-2 text-gold", align === "center" && "mx-auto")}>
        <span className="h-px flex-1 bg-gradient-to-r from-transparent to-current" />
        <Star className="size-3.5 shrink-0" />
        {align === "center" && <span className="h-px flex-1 bg-gradient-to-l from-transparent to-current" />}
      </div>
    </div>
  );
}
