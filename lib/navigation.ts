import { clinicalTopics, lifeStages, theoreticalOrientations } from "@/data/catalog-taxonomy";
import { catalogHref } from "@/lib/catalog-links";

export type NavLink = { label: string; href: string };
/** `showAll`: el desplegable termina con «Ver todo el catálogo». */
export type NavGroup = { label: string; href: string; groups: { title?: string; links: NavLink[] }[]; showAll?: boolean };

export const VALORES_MEXICANOS_HREF = "/valores-mexicanos";

/*
 * Una sola fuente para los tres menús (barra de escritorio, menú móvil y pie de página):
 * todos muestran las mismas opciones, solo agrupadas según el espacio.
 */

/** Accesos al catálogo (en escritorio, el desplegable «Catálogo»). */
export const catalogLinks: NavLink[] = [
  { label: "Catálogo completo", href: "/catalogo" },
  { label: "Novedades", href: catalogHref({ novedades: "1", orden: "novedades" }) },
  { label: "Disponibles hoy", href: catalogHref({ disponible: "1" }) },
  { label: "Editoriales", href: "/editoriales" },
];
const valoresLink: NavLink = { label: "Valores mexicanos", href: VALORES_MEXICANOS_HREF };
const newsLink: NavLink = { label: "Noticias", href: "/noticias" };

/** Índices temáticos del catálogo (menús desplegables). */
export const topicGroups: NavGroup[] = [
  { label: "Corrientes teóricas", href: "/catalogo", showAll: true, groups: [{ links: theoreticalOrientations.map((name) => ({ label: name, href: catalogHref({ corriente: name }) })) }] },
  { label: "Temas clínicos", href: "/catalogo", showAll: true, groups: [{ links: clinicalTopics.map((name) => ({ label: name, href: catalogHref({ tema: name }) })) }] },
  { label: "Etapas de la vida", href: "/catalogo", showAll: true, groups: [{ links: lifeStages.map(({ name }) => ({ label: name, href: catalogHref({ etapa: name }) })) }] },
];

/** «Explorar» del pie de página y del menú móvil. */
export const exploreLinks: NavLink[] = [...catalogLinks.slice(0, 3), valoresLink, catalogLinks[3], newsLink];

/** Sobre la tienda. */
export const aboutLinks: NavLink[] = [
  { label: "Nosotros", href: "/nosotros" },
  { label: "Contacto", href: "/contacto" },
];

/** Ayuda y cuenta (en escritorio, Ayuda va a la derecha y la cuenta es el ícono del encabezado). */
export const helpLink: NavLink = { label: "Ayuda, envíos y devoluciones", href: "/ayuda" };
export const accountLink: NavLink = { label: "Mi cuenta y pedidos", href: "/cuenta" };

/** Barra principal de escritorio. */
export const navigation: (NavLink | NavGroup)[] = [
  { label: "Catálogo", href: "/catalogo", groups: [{ links: catalogLinks }] },
  valoresLink,
  ...topicGroups,
  newsLink,
];
