"use client";

import { useState } from "react";
import AddToCartButton from "@/components/add-to-cart-button";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import RestockForm from "@/components/restock-form";
import { Price } from "@/components/ui/price";
import { StockBadge } from "@/components/ui/stock-badge";
import { ON_DEMAND_DELIVERY_TEXT } from "@/config/site";
import { LOW_STOCK_THRESHOLD, canOrder, maxOrderable } from "@/lib/format";

/** Precio, existencias, cantidad y botón. En móvil, además, una barra fija con el botón siempre visible. */
export default function BookPurchase({ book }: { book: { id: string; title: string; price: number; stock: number; onDemand?: boolean } }) {
  const [quantity, setQuantity] = useState(1);
  const max = maxOrderable(book);
  const soldOut = !canOrder(book);
  return (
    <>
      <div className="grid gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Price amount={book.price} className="text-3xl" />
          <StockBadge stock={book.stock} onDemand={book.onDemand} />
          {book.onDemand && ON_DEMAND_DELIVERY_TEXT && <span className="text-sm text-muted">{ON_DEMAND_DELIVERY_TEXT}</span>}
        </div>
        {!book.onDemand && book.stock > 0 && book.stock <= LOW_STOCK_THRESHOLD && <p className="text-sm text-warning">Quedan {book.stock} {book.stock === 1 ? "pieza" : "piezas"}.</p>}
        {soldOut ? (
          <div className="grid gap-2">
            <p className="text-text">Este libro está agotado por ahora. Déjanos tu correo y te avisamos en cuanto vuelva.</p>
            <div className="max-w-sm"><RestockForm bookId={book.id} title={book.title} full size="lg" /></div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <QuantityStepper title={book.title} quantity={quantity} max={max} onChange={(value) => setQuantity(Math.max(1, Math.min(max, value)))} />
            <AddToCartButton bookId={book.id} title={book.title} quantity={quantity} size="lg" className="min-w-52 flex-1 sm:flex-none" />
          </div>
        )}
      </div>

      {!soldOut && (
        <div data-bottom-bar className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgb(29_45_76/0.08)] backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-xl items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm text-muted">{book.title}</p>
              <Price amount={book.price * quantity} className="text-lg" />
            </div>
            <AddToCartButton bookId={book.id} title={book.title} quantity={quantity} size="lg" />
          </div>
        </div>
      )}
    </>
  );
}
