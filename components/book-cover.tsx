import Image from "next/image";
import { cn } from "@/lib/cn";

// Portadas tipográficas: pocas combinaciones sobrias, elegidas de forma estable por título.
const plainCovers = [
  { bg: "bg-ink", text: "text-on-ink", sub: "text-sand", rule: "bg-sand/70" },
  { bg: "bg-[#5a2a20]", text: "text-[#f7efe6]", sub: "text-[#e6c9b8]", rule: "bg-[#e6c9b8]/70" },
  { bg: "bg-sand", text: "text-ink", sub: "text-ink/80", rule: "bg-ink/50" },
  { bg: "bg-[#2f3b33]", text: "text-[#f1efe6]", sub: "text-[#cfd6c4]", rule: "bg-[#cfd6c4]/70" },
];
const pick = (title: string) => plainCovers[[...title].reduce((sum, char) => sum + char.charCodeAt(0), 0) % plainCovers.length];

/**
 * Portada con proporción fija 2:3. Sin imagen, muestra una portada tipográfica
 * con título y autor para que el diseño no salte.
 */
export default function BookCover({ title, author, src, sizes, preload = false, className, framed = true }: { title: string; author?: string; src?: string; sizes: string; preload?: boolean; className?: string; framed?: boolean }) {
  const plain = pick(title);
  return (
    <div className={cn("@container relative aspect-[2/3] w-full overflow-hidden rounded-[3px]", framed && "shadow-[0_1px_2px_rgb(29_45_76/0.12),0_6px_18px_rgb(29_45_76/0.10)]", src ? "bg-paper-2" : plain.bg, className)}>
      {src ? (
        <Image src={src} alt={`Portada de ${title}`} fill sizes={sizes} preload={preload} className="object-contain" />
      ) : (
        <div role="img" aria-label={`Portada de ${title}`} className={cn("absolute inset-0 flex flex-col justify-between p-[9%]", plain.text)}>
          <span aria-hidden="true" className={cn("block h-px w-8", plain.rule)} />
          <span aria-hidden="true" className="grid gap-[0.5em]">
            <span className="font-serif text-[clamp(0.75rem,10cqw,1.75rem)] leading-[1.05]">{title}</span>
            {author && <span className={cn("text-[clamp(0.625rem,5.5cqw,0.875rem)] leading-tight", plain.sub)}>{author}</span>}
          </span>
        </div>
      )}
    </div>
  );
}
