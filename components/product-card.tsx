import Link from "next/link";
import AddToCartButton from "@/components/add-to-cart-button";
import BookCover from "@/components/book-cover";
import RestockForm from "@/components/restock-form";
import { Badge } from "@/components/ui/badge";
import { Price } from "@/components/ui/price";
import { StockBadge } from "@/components/ui/stock-badge";
import type { Book } from "@/lib/types";

export const CARD_IMAGE_SIZES = "(min-width: 1280px) 220px, (min-width: 768px) 30vw, 45vw";

/** Tarjeta de libro: portada 2:3, título, autor, precio, existencias y acción principal. */
export default function ProductCard({ book, preload = false, headingLevel = 3 }: { book: Book; preload?: boolean; headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const href = `/libro/${book.slug}`;
  return (
    <article className="group relative flex h-full flex-col">
      <Link href={href} tabIndex={-1} aria-hidden="true" className="relative block">
        <BookCover title={book.title} author={book.author} src={book.coverImage} sizes={CARD_IMAGE_SIZES} preload={preload} className="transition-transform duration-300 group-hover:-translate-y-1 motion-reduce:transform-none" />
        {book.isNew && <Badge tone="ink" className="absolute left-2 top-2">Novedad</Badge>}
      </Link>
      <div className="flex flex-1 flex-col pt-3">
        <Heading className="font-sans text-[0.9375rem] font-semibold leading-snug tracking-normal text-ink">
          <Link href={href} className="line-clamp-2 hover:underline">{book.title}</Link>
        </Heading>
        <p className="mt-0.5 line-clamp-1 text-sm text-muted">{book.author}</p>
        <div className="mt-auto grid gap-2.5 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <Price amount={book.price} className="text-base" />
            <StockBadge stock={book.stock} />
          </div>
          {book.stock > 0 ? <AddToCartButton bookId={book.id} title={book.title} full /> : <RestockForm bookId={book.id} title={book.title} full short />}
        </div>
      </div>
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col">
      <div className="aspect-[2/3] w-full animate-pulse rounded-[3px] bg-paper-2" />
      <div className="mt-3 h-4 w-4/5 animate-pulse rounded bg-paper-2" />
      <div className="mt-2 h-3.5 w-1/2 animate-pulse rounded bg-paper-2" />
      <div className="mt-4 h-5 w-2/5 animate-pulse rounded bg-paper-2" />
      <div className="mt-3 h-11 w-full animate-pulse rounded-control bg-paper-2" />
    </div>
  );
}
