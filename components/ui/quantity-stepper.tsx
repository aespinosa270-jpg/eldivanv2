"use client";

import { Minus, Plus } from "lucide-react";

/** Selector de cantidad con botones de 44px y anuncio para lectores de pantalla. */
export function QuantityStepper({ title, quantity, max, onChange, min = 1 }: { title: string; quantity: number; max: number; onChange: (value: number) => void; min?: number }) {
  return (
    <div role="group" aria-label={`Cantidad de ${title}`} className="inline-flex items-center rounded-full border border-line-strong/70 bg-surface shadow-sm">
      <button type="button" onClick={() => onChange(quantity - 1)} disabled={quantity <= min} aria-label="Quitar uno" className="grid size-11 place-items-center rounded-l-full text-ink transition-colors hover:bg-paper-2 disabled:text-muted/50">
        <Minus size={16} aria-hidden="true" />
      </button>
      <output aria-live="polite" className="min-w-8 text-center font-semibold tabular-nums text-ink">{quantity}</output>
      <button type="button" onClick={() => onChange(quantity + 1)} disabled={quantity >= max} aria-label="Agregar uno" className="grid size-11 place-items-center rounded-r-full text-ink transition-colors hover:bg-paper-2 disabled:text-muted/50">
        <Plus size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
