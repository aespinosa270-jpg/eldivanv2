/** Parámetros de URL del catálogo (se comparten tal cual en los enlaces). */
export type CatalogParams = {
  q?: string;
  autor?: string;
  editorial?: string;
  etapa?: string;
  tema?: string;
  corriente?: string;
  min?: string;
  max?: string;
  disponible?: string;
  novedades?: string;
  /** "1" = solo la colección Valores mexicanos. */
  mexicanos?: string;
  orden?: string;
  pagina?: string;
};

export const CATALOG_PARAM_KEYS = ["q", "autor", "editorial", "etapa", "tema", "corriente", "min", "max", "disponible", "novedades", "mexicanos", "orden", "pagina"] as const;

export function catalogHref(params: CatalogParams = {}) {
  const search = new URLSearchParams();
  for (const key of CATALOG_PARAM_KEYS) {
    const value = params[key];
    if (value) search.set(key, value);
  }
  const query = search.toString();
  return query ? `/catalogo?${query}` : "/catalogo";
}
