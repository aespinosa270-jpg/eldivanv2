"use client";

import { ShoppingBag } from "lucide-react";
import { useCart } from "@/components/cart-provider";

export default function CartButton() {
  const { count, openDrawer } = useCart();
  return (
    <button type="button" onClick={openDrawer} aria-haspopup="dialog" className="relative flex min-h-11 items-center gap-2 rounded-control px-2.5 text-sm font-medium hover:bg-white/10 sm:px-3">
      <span className="relative">
        <ShoppingBag size={21} aria-hidden="true" />
        {count > 0 && <span aria-hidden="true" className="absolute -right-2 -top-1.5 grid h-[1.125rem] min-w-[1.125rem] place-items-center rounded-full bg-sand px-1 text-[0.6875rem] font-bold text-ink">{count}</span>}
      </span>
      <span className="sr-only lg:not-sr-only">Carrito</span>
      <span className="sr-only">{count === 1 ? ", 1 libro" : `, ${count} libros`}</span>
    </button>
  );
}
