"use client";

import { Check, ShoppingBag } from "lucide-react";
import { useState } from "react";
import { useCart } from "@/components/cart-provider";
import { Button } from "@/components/ui/button";

/** Agrega el libro y abre el carrito lateral para confirmar visualmente. */
export default function AddToCartButton({ bookId, title, quantity = 1, size = "md", full = false, className }: { bookId: string; title: string; quantity?: number; size?: "sm" | "md" | "lg"; full?: boolean; className?: string }) {
  const { add, openDrawer } = useCart();
  const [added, setAdded] = useState(false);
  return (
    <Button
      variant="primary"
      size={size}
      full={full}
      className={className}
      onClick={() => {
        add(bookId, quantity);
        setAdded(true);
        openDrawer();
        window.setTimeout(() => setAdded(false), 1600);
      }}
    >
      {added ? <Check size={18} aria-hidden="true" /> : <ShoppingBag size={18} aria-hidden="true" />}
      {added ? "Agregado" : "Agregar"}
      <span className="sr-only"> {title} al carrito</span>
    </Button>
  );
}
