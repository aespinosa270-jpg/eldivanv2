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
        className="h-11 w-full rounded-control border border-transparent bg-surface pl-4 pr-12 text-base text-text placeholder:text-muted focus:border-sand focus:outline-none"
      />
      <button type="submit" aria-label="Buscar" className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-control text-ink hover:bg-paper-2">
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
