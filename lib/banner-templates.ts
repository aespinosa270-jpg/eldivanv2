// Plantillas precargadas para el banner de promoción. Llenan el formulario; nada se publica hasta «Guardar banner».
// Los textos son genéricos a propósito: no prometen descuentos ni fechas que la tienda no haya decidido.
import { catalogHref } from "@/lib/catalog-links";
import type { SiteSettings } from "@/lib/admin-data";

export type BannerPalette = SiteSettings["promotion"]["palette"];
export const BANNER_PALETTES: { value: BannerPalette; label: string }[] = [
  { value: "navy", label: "Azul marino" }, { value: "rojo", label: "Rojo diván" }, { value: "beige", label: "Beige" }, { value: "olive", label: "Oliva" },
];
type Banner = Omit<SiteSettings["promotion"], "enabled">;
export type BannerContext = { freeThreshold?: number; couponCode?: string; couponPercent?: number };
export type BannerTemplate = { id: string; name: string; needs?: string; build: (context: BannerContext) => Banner | null };

const pesos = (value: number) => `$${value.toLocaleString("es-MX", { maximumFractionDigits: 0 })}`;

export const BANNER_TEMPLATES: BannerTemplate[] = [
  { id: "envio", name: "Envío gratis", needs: "Activa el envío gratis primero", build: ({ freeThreshold }) => freeThreshold ? { eyebrow: "ENVÍO GRATIS", title: `Envío gratis desde ${pesos(freeThreshold)}`, description: `En compras desde ${pesos(freeThreshold)} enviamos sin costo a todo México.`, buttonLabel: "Ver catálogo", href: "/catalogo", palette: "navy" } : null },
  { id: "novedades", name: "Novedades", build: () => ({ eyebrow: "NOVEDADES", title: "Llegaron libros nuevos", description: "Descubre los títulos más recientes en nuestros libreros.", buttonLabel: "Ver novedades", href: catalogHref({ novedades: "1", orden: "novedades" }), palette: "beige" }) },
  { id: "cupon", name: "Cupón activo", needs: "Crea un cupón vigente primero", build: ({ couponCode, couponPercent }) => couponCode ? { eyebrow: "CUPÓN", title: `${couponPercent ? `${couponPercent}% de descuento` : "Descuento"} con el código ${couponCode}`, description: "Escríbelo en el carrito antes de pagar. Consulta la vigencia en la tienda.", buttonLabel: "Elegir libros", href: "/catalogo", palette: "rojo" } : null },
  { id: "regalos", name: "Temporada de regalos", build: () => ({ eyebrow: "TEMPORADA DE REGALOS", title: "Regala un buen libro", description: "Haz tu pedido con anticipación para que llegue a tiempo.", buttonLabel: "Elegir un libro", href: "/catalogo", palette: "rojo" }) },
  { id: "disponibles", name: "Disponibles hoy", build: () => ({ eyebrow: "LISTOS PARA ENVÍO", title: "Libros disponibles hoy", description: "Títulos con existencias que salen en el siguiente envío.", buttonLabel: "Ver disponibles", href: catalogHref({ disponible: "1" }), palette: "navy" }) },
  { id: "congreso", name: "Congreso", build: () => ({ eyebrow: "NOS VEMOS EN EL CONGRESO", title: "Encuéntranos en el congreso", description: "Visita nuestra mesa de libros o aparta tus títulos en línea.", buttonLabel: "Ver catálogo", href: "/catalogo", palette: "olive" }) },
];
