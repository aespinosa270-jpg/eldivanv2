import { clinicalTopics, lifeStages, theoreticalOrientations } from "@/data/catalog-taxonomy";
import { catalogHref } from "@/lib/catalog-links";

export type NavLink = { label: string; href: string };
export type NavGroup = { label: string; href: string; groups: { title?: string; links: NavLink[] }[] };

export const VALORES_MEXICANOS_HREF = "/valores-mexicanos";

/** Índices temáticos del catálogo (menús desplegables). */
export const topicGroups: NavGroup[] = [
  { label: "Corrientes teóricas", href: "/catalogo", groups: [{ links: theoreticalOrientations.map((name) => ({ label: name, href: catalogHref({ corriente: name }) })) }] },
  { label: "Temas clínicos", href: "/catalogo", groups: [{ links: clinicalTopics.map((name) => ({ label: name, href: catalogHref({ tema: name }) })) }] },
  { label: "Etapas de la vida", href: "/catalogo", groups: [{ links: lifeStages.map(({ name }) => ({ label: name, href: catalogHref({ etapa: name }) })) }] },
];

/** «Explorar»: accesos al catálogo. Los usan el pie de página y el menú móvil. */
export const exploreLinks: NavLink[] = [
  { label: "Catálogo completo", href: "/catalogo" },
  { label: "Novedades", href: catalogHref({ novedades: "1", orden: "novedades" }) },
  { label: "Disponibles hoy", href: catalogHref({ disponible: "1" }) },
  { label: "Valores mexicanos", href: VALORES_MEXICANOS_HREF },
  { label: "Editoriales", href: "/editoriales" },
  { label: "Noticias y lecturas", href: "/noticias" },
];

/** Sobre la tienda. */
export const aboutLinks: NavLink[] = [
  { label: "Nosotros", href: "/nosotros" },
  { label: "Contacto", href: "/contacto" },
];

/** Barra principal de escritorio. */
export const navigation: (NavLink | NavGroup)[] = [
  { label: "Catálogo", href: "/catalogo" },
  { label: "Novedades", href: catalogHref({ novedades: "1", orden: "novedades" }) },
  { label: "Valores mexicanos", href: VALORES_MEXICANOS_HREF },
  ...topicGroups,
  { label: "Noticias", href: "/noticias" },
];
