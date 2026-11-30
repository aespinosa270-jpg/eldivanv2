"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Search } from "lucide-react";

function SearchFields({ compact }: { compact?: boolean }) {
  // Mantiene el término buscado visible al llegar al catálogo.
  const query = useSearchParams().get("q") ?? "";
  return <SearchForm compact={compact} defaultValue={query} key={query} />;
}

function SearchForm({ compact, defaultValue = "" }: { compact?: boolean; defaultValue?: string }) {
  return (
    <form action="/catalogo" role="search" className="relative">
      <label htmlFor={compact ? "buscar-movil" : "buscar"} className="sr-only">Buscar en la librería</label>
      <input
        id={compact ? "buscar-movil" : "buscar"}
        type="search"
        name="q"
        defaultValue={defaultValue}
        enterKeyHint="search"
        autoComplete="off"
        placeholder={compact ? "Buscar título, autor o tema" : "Busca por título, autor, editorial o tema clínico"}
        className="h-11 w-full rounded-full border border-transparent bg-surface/95 pl-5 pr-12 text-base text-text shadow-[0_1px_0_rgb(255_255_255/0.5)_inset] transition-shadow placeholder:text-muted focus:border-sand focus:shadow-[0_0_0_4px_rgb(216_201_179/0.25)] focus:outline-none"
      />
      <button type="submit" aria-label="Buscar" className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-full text-ink transition-colors hover:text-accent">
        <Search size={19} aria-hidden="true" />
      </button>
    </form>
  );
}

export default function HeaderSearch({ compact }: { compact?: boolean }) {
  return (
    <Suspense fallback={<SearchForm compact={compact} />}>
      <SearchFields compact={compact} />
    </Suspense>
  );
}
