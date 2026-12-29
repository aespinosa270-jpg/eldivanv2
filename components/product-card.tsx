import Link from "next/link";
import AddToCartButton from "@/components/add-to-cart-button";
import BookCover from "@/components/book-cover";
import Stars from "@/components/reviews/stars";
import RestockForm from "@/components/restock-form";
import { Badge } from "@/components/ui/badge";
import { Price } from "@/components/ui/price";
import { StockBadge } from "@/components/ui/stock-badge";
import { canOrder } from "@/lib/format";
import type { Book } from "@/lib/types";

export const CARD_IMAGE_SIZES = "(min-width: 1280px) 220px, (min-width: 768px) 30vw, 45vw";

/** Tarjeta de libro: portada 2:3, título, autor, precio, existencias y acción principal. */
export default function ProductCard({ book, preload = false, headingLevel = 3 }: { book: Book; preload?: boolean; headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const href = `/libro/${book.slug}`;
  return (
    <article className="group relative flex h-full flex-col rounded-card transition-transform duration-300 ease-out-soft hover:-translate-y-1 motion-reduce:transform-none">
      <Link href={href} tabIndex={-1} aria-hidden="true" className="relative block rounded-card bg-[radial-gradient(120%_90%_at_50%_0%,var(--color-paper-2),rgb(239_232_220/0.35))] px-[12%] pb-[9%] pt-[10%] transition-colors duration-300 group-hover:bg-[radial-gradient(120%_90%_at_50%_0%,var(--color-sand),rgb(239_232_220/0.5))]">
        <BookCover title={book.title} author={book.author} src={book.coverImage} sizes={CARD_IMAGE_SIZES} preload={preload} className="transition-[transform,box-shadow] duration-300 ease-out-soft group-hover:scale-[1.03] group-hover:-rotate-1 motion-reduce:transform-none" />
        {book.isNew && <Badge tone="accent" className="absolute left-2.5 top-2.5 uppercase tracking-wider shadow-sm">Novedad</Badge>}
      </Link>
      <div className="flex flex-1 flex-col px-1 pt-3.5">
        <Heading className="font-serif text-[1.0625rem] font-normal leading-snug tracking-normal text-ink">
          <Link href={href} className="line-clamp-2 transition-colors after:absolute after:inset-x-0 after:top-0 after:h-[calc(100%-6.5rem)] hover:text-accent">{book.title}</Link>
        </Heading>
        <p className="mt-1 line-clamp-1 text-sm text-muted">{book.author}</p>
        {book.rating && <p className="mt-1.5 flex items-center gap-1.5 text-sm text-muted"><Stars value={book.rating.average} size={14} /><span aria-hidden="true">({book.rating.count})</span><span className="sr-only">{book.rating.count} {book.rating.count === 1 ? "reseña" : "reseñas"}</span></p>}
        <div className="relative z-10 mt-auto grid gap-2.5 pt-3.5">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <Price amount={book.price} className="text-base" />
            <StockBadge stock={book.stock} onDemand={book.onDemand} />
          </div>
          {canOrder(book) ? <AddToCartButton bookId={book.id} title={book.title} full /> : <RestockForm bookId={book.id} title={book.title} full short />}
        </div>
      </div>
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col">
      <div className="aspect-[2/3] w-full animate-pulse rounded-card bg-paper-2" />
      <div className="mt-3 h-4 w-4/5 animate-pulse rounded bg-paper-2" />
      <div className="mt-2 h-3.5 w-1/2 animate-pulse rounded bg-paper-2" />
      <div className="mt-4 h-5 w-2/5 animate-pulse rounded bg-paper-2" />
      <div className="mt-3 h-11 w-full animate-pulse rounded-control bg-paper-2" />
    </div>
  );
}
