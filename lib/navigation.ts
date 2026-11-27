import { clinicalTopics, lifeStages, theoreticalOrientations } from "@/data/catalog-taxonomy";
import { catalogHref } from "@/lib/catalog-links";

export type NavLink = { label: string; href: string };
export type NavGroup = { label: string; href: string; groups: { title?: string; links: NavLink[] }[] };

/** Navegación principal compartida por el encabezado de escritorio y el menú móvil. */
export const navigation: (NavLink | NavGroup)[] = [
  { label: "Catálogo", href: "/catalogo" },
  { label: "Novedades", href: catalogHref({ novedades: "1", orden: "novedades" }) },
  { label: "Corrientes teóricas", href: "/catalogo", groups: [{ links: theoreticalOrientations.map((name) => ({ label: name, href: catalogHref({ corriente: name }) })) }] },
  { label: "Temas clínicos", href: "/catalogo", groups: [{ links: clinicalTopics.map((name) => ({ label: name, href: catalogHref({ tema: name }) })) }] },
  { label: "Etapas de la vida", href: "/catalogo", groups: [{ links: lifeStages.map(({ name }) => ({ label: name, href: catalogHref({ etapa: name }) })) }] },
  { label: "Noticias", href: "/noticias" },
];
