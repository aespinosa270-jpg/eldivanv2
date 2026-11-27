import Image from "next/image";
import { cn } from "@/lib/cn";

/**
 * Portada con proporción fija 2:3. Sin imagen, muestra una portada tipográfica
 * con título y autor para que el diseño no salte.
 */
export default function BookCover({ title, author, src, sizes, preload = false, className, framed = true }: { title: string; author?: string; src?: string; sizes: string; preload?: boolean; className?: string; framed?: boolean }) {
  return (
    <div className={cn("@container relative aspect-[2/3] w-full overflow-hidden rounded-[3px]", framed && "shadow-[0_1px_2px_rgb(29_45_76/0.12),0_6px_18px_rgb(29_45_76/0.10)]", src ? "bg-paper-2" : "bg-ink", className)}>
      {src ? (
        <Image src={src} alt={`Portada de ${title}`} fill sizes={sizes} preload={preload} className="object-contain" />
      ) : (
        <div role="img" aria-label={`Portada de ${title}`} className="absolute inset-0 flex flex-col justify-between p-[9%] text-on-ink">
          <span aria-hidden="true" className="block h-px w-8 bg-sand/70" />
          <span aria-hidden="true" className="grid gap-[0.5em]">
            <span className="font-serif text-[clamp(0.75rem,10cqw,1.75rem)] leading-[1.05]">{title}</span>
            {author && <span className="text-[clamp(0.625rem,5.5cqw,0.875rem)] leading-tight text-sand">{author}</span>}
          </span>
        </div>
      )}
    </div>
  );
}
