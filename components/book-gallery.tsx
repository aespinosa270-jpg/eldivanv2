"use client";

import Image from "next/image";
import { useState } from "react";
import BookCover from "@/components/book-cover";
import { cn } from "@/lib/cn";
import type { Book } from "@/lib/types";

const MAIN_SIZES = "(min-width: 1024px) 420px, (min-width: 640px) 60vw, 80vw";

export default function BookGallery({ book }: { book: Book }) {
  const images = [book.coverImage, ...(book.productImages ?? [])].filter((image): image is string => Boolean(image));
  const [active, setActive] = useState(0);
  if (images.length <= 1) return <div className="mx-auto w-full max-w-[14rem] sm:max-w-[20rem] lg:max-w-[26rem]"><BookCover title={book.title} author={book.author} src={images[0]} sizes={MAIN_SIZES} preload /></div>;
  return (
    <div className="mx-auto grid w-full max-w-[14rem] sm:max-w-[20rem] lg:max-w-[26rem] gap-3">
      <div className="relative aspect-[2/3] overflow-hidden rounded-[3px] bg-paper-2 shadow-[0_1px_2px_rgb(29_45_76/0.12),0_6px_18px_rgb(29_45_76/0.10)]">
        <Image key={images[active]} src={images[active]} alt={active === 0 ? `Portada de ${book.title}` : `Imagen ${active + 1} de ${book.title}`} fill sizes={MAIN_SIZES} preload={active === 0} className="object-contain" />
      </div>
      <ul className="flex flex-wrap gap-2" aria-label="Imágenes del libro">
        {images.map((image, index) => (
          <li key={image}>
            <button type="button" onClick={() => setActive(index)} aria-pressed={active === index} aria-label={`Ver imagen ${index + 1} de ${images.length}`} className={cn("relative block h-[4.5rem] w-12 overflow-hidden rounded-[3px] border-2 bg-paper-2", active === index ? "border-ink" : "border-transparent hover:border-line-strong")}>
              <Image src={image} alt="" fill sizes="48px" className="object-contain" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
