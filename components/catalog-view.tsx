"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import type { ReactNode } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Checkbox, Select, controlClass } from "@/components/ui/field";
import { PRICE_RANGES, SORT_OPTIONS } from "@/lib/catalog";
import { catalogHref, type CatalogParams } from "@/lib/catalog-links";
import { clinicalTopics, lifeStages, theoreticalOrientations } from "@/data/catalog-taxonomy";

type Facets = { authors: string[]; publishers: string[] };
type FilterKey = Exclude<keyof CatalogParams, "pagina" | "orden">;

const labels: Partial<Record<FilterKey, string>> = { autor: "Autor", editorial: "Editorial", etapa: "Etapa", tema: "Tema", corriente: "Corriente" };

function priceLabel(params: CatalogParams) {
  const range = PRICE_RANGES.find((item) => item.min === (params.min ?? "") && item.max === (params.max ?? ""));
  if (range) return range.label;
  if (params.min && params.max) return `$${params.min} a $${params.max}`;
  return params.min ? `Desde $${params.min}` : `Hasta $${params.max}`;
}

/** Filtros, orden y chips activos. Todo vive en la URL (`router.replace`), así que se puede compartir. */
export default function CatalogView({ params, facets, total, children }: { params: CatalogParams; facets: Facets; total: number; children: ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [drawer, setDrawer] = useState(false);

  const navigate = (next: CatalogParams, mode: "push" | "replace" = "replace") =>
    startTransition(() => router[mode](catalogHref({ ...next, pagina: undefined }), { scroll: false }));
  const set = (patch: Partial<CatalogParams>) => navigate({ ...params, ...patch });

  const chips: { label: string; clear: Partial<CatalogParams> }[] = [];
  if (params.q) chips.push({ label: `“${params.q}”`, clear: { q: undefined } });
  for (const key of ["corriente", "tema", "etapa", "autor", "editorial"] as const) {
    if (params[key]) chips.push({ label: `${labels[key]}: ${params[key]}`, clear: { [key]: undefined } });
  }
  if (params.min || params.max) chips.push({ label: priceLabel(params), clear: { min: undefined, max: undefined } });
  if (params.disponible) chips.push({ label: "Solo disponibles", clear: { disponible: undefined } });
  if (params.novedades) chips.push({ label: "Solo novedades", clear: { novedades: undefined } });
  if (params.mexicanos) chips.push({ label: "Valores mexicanos", clear: { mexicanos: undefined } });
  const activeCount = chips.length;

  const fields = <FilterFields params={params} facets={facets} set={set} navigate={navigate} />;
  const resultLabel = `${total} ${total === 1 ? "título" : "títulos"}`;

  return (
    <div className="container-page grid gap-8 pb-16 lg:grid-cols-[16rem_1fr]">
      <aside aria-labelledby="filtros-titulo" className="hidden lg:block">
        <div className="sticky top-32 grid gap-5">
          <h2 id="filtros-titulo" className="font-sans text-sm font-semibold uppercase tracking-[0.14em] text-muted">Filtrar</h2>
          {fields}
        </div>
      </aside>

      <section aria-labelledby="resultados-titulo">
        <h2 id="resultados-titulo" className="sr-only">Resultados</h2>
        <div className="flex flex-wrap items-center gap-3 border-b border-line pb-4">
          <p aria-live="polite" className="mr-auto text-[0.9375rem] text-muted"><span className="font-semibold text-ink">{resultLabel}</span>{pending && <span className="ml-2">· actualizando…</span>}</p>
          <Button variant="secondary" className="lg:hidden" onClick={() => setDrawer(true)} aria-haspopup="dialog">
            <SlidersHorizontal size={17} aria-hidden="true" /> Filtros{activeCount > 0 && <span className="grid size-5 place-items-center rounded-full bg-ink text-xs text-on-ink">{activeCount}</span>}
          </Button>
          <label className="flex items-center gap-2 text-sm text-muted">
            <span className="hidden whitespace-nowrap sm:inline">Ordenar por</span>
            <span className="sr-only sm:hidden">Ordenar por</span>
            <select value={params.orden ?? "relevancia"} onChange={(event) => set({ orden: event.target.value === "relevancia" ? undefined : event.target.value })} className={`${controlClass} w-auto min-w-44 text-[0.9375rem]`}>
              {SORT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
        </div>

        {chips.length > 0 && (
          <ul aria-label="Filtros activos" className="flex flex-wrap items-center gap-2 pt-4">
            {chips.map((chip) => (
              <li key={chip.label}>
                <button type="button" onClick={() => set(chip.clear)} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line-strong bg-surface pl-3 pr-2 text-sm text-ink hover:border-ink">
                  {chip.label}<X size={15} aria-hidden="true" /><span className="sr-only">(quitar filtro)</span>
                </button>
              </li>
            ))}
            <li><button type="button" onClick={() => navigate({ orden: params.orden })} className="min-h-9 px-2 text-sm font-medium text-accent underline-offset-2 hover:underline">Limpiar todo</button></li>
          </ul>
        )}

        <div aria-busy={pending} className={pending ? "pt-6 opacity-60 transition-opacity" : "pt-6 transition-opacity"}>{children}</div>
      </section>

      <Drawer open={drawer} onClose={() => setDrawer(false)} side="left" title="Filtros" footer={
        <div className="grid grid-cols-[auto_1fr] gap-3">
          <Button variant="ghost" onClick={() => navigate({ orden: params.orden })} disabled={!activeCount}>Limpiar</Button>
          <Button onClick={() => setDrawer(false)}>{pending ? "Actualizando…" : `Ver ${resultLabel}`}</Button>
        </div>
      }>
        <div className="grid gap-5 p-5">{fields}</div>
      </Drawer>
    </div>
  );
}

function FilterFields({ params, facets, set, navigate }: { params: CatalogParams; facets: Facets; set: (patch: Partial<CatalogParams>) => void; navigate: (next: CatalogParams, mode?: "push" | "replace") => void }) {
  const priceValue = params.min || params.max ? `${params.min ?? ""}-${params.max ?? ""}` : "";
  const id = useId();
  return (
    <>
      <form role="search" onSubmit={(event) => { event.preventDefault(); const q = String(new FormData(event.currentTarget).get("q") || "").trim(); navigate({ ...params, q: q || undefined }, "push"); }} className="relative">
        <label className="sr-only" htmlFor={`${id}-q`}>Buscar en el catálogo</label>
        <input key={params.q ?? ""} id={`${id}-q`} name="q" type="search" defaultValue={params.q} placeholder="Título, autor o tema" className={`${controlClass} pr-11`} />
        <button type="submit" aria-label="Buscar" className="absolute inset-y-0 right-0 grid w-11 place-items-center text-ink"><Search size={18} aria-hidden="true" /></button>
      </form>

      <fieldset className="grid">
        <legend className="mb-1 text-sm font-medium text-text">Disponibilidad</legend>
        <Checkbox label="Solo disponibles" checked={Boolean(params.disponible)} onChange={(event) => set({ disponible: event.target.checked ? "1" : undefined })} />
        <Checkbox label="Solo novedades" checked={Boolean(params.novedades)} onChange={(event) => set({ novedades: event.target.checked ? "1" : undefined })} />
        <Checkbox label="Valores mexicanos" checked={Boolean(params.mexicanos)} onChange={(event) => set({ mexicanos: event.target.checked ? "1" : undefined })} />
      </fieldset>

      <Select label="Corriente teórica" value={params.corriente ?? ""} onChange={(event) => set({ corriente: event.target.value || undefined })}>
        <option value="">Todas</option>
        {theoreticalOrientations.map((item) => <option key={item}>{item}</option>)}
      </Select>
      <Select label="Tema clínico" value={params.tema ?? ""} onChange={(event) => set({ tema: event.target.value || undefined })}>
        <option value="">Todos</option>
        {clinicalTopics.map((item) => <option key={item}>{item}</option>)}
      </Select>
      <Select label="Etapa de la vida" value={params.etapa ?? ""} onChange={(event) => set({ etapa: event.target.value || undefined })}>
        <option value="">Todas</option>
        {lifeStages.map((item) => <option key={item.name}>{item.name}</option>)}
      </Select>
      <Select label="Autor" value={params.autor ?? ""} onChange={(event) => set({ autor: event.target.value || undefined })}>
        <option value="">Todos</option>
        {facets.authors.map((item) => <option key={item}>{item}</option>)}
      </Select>
      <Select label="Editorial" value={params.editorial ?? ""} onChange={(event) => set({ editorial: event.target.value || undefined })}>
        <option value="">Todas</option>
        {facets.publishers.map((item) => <option key={item}>{item}</option>)}
      </Select>

      <fieldset className="grid">
        <legend className="mb-1 text-sm font-medium text-text">Precio</legend>
        {[{ label: "Cualquier precio", min: "", max: "" }, ...PRICE_RANGES].map((range) => {
          const value = range.min || range.max ? `${range.min}-${range.max}` : "";
          return (
            <label key={range.label} className="flex min-h-11 cursor-pointer items-center gap-3 text-[0.9375rem] text-text">
              <input type="radio" name={`${id}-precio`} className="size-5 accent-ink" checked={priceValue === value} onChange={() => set({ min: range.min || undefined, max: range.max || undefined })} />
              {range.label}
            </label>
          );
        })}
      </fieldset>
    </>
  );
}
