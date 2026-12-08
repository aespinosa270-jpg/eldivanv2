import { describe, expect, it } from "vitest";
import { aboutLinks, accountLink, exploreLinks, helpLink, navigation, topicGroups, VALORES_MEXICANOS_HREF, type NavGroup, type NavLink } from "@/lib/navigation";

const flat = (items: (NavLink | NavGroup)[]) => items.flatMap((item) => ("groups" in item ? item.groups.flatMap((group) => group.links) : [item])).map((link) => link.href);

describe("menus", () => {
  it("desktop and mobile offer exactly the same destinations", () => {
    // Escritorio: barra principal + Nosotros/Contacto/Ayuda a la derecha + ícono de cuenta.
    const desktop = new Set([...flat(navigation), ...aboutLinks.map((l) => l.href), helpLink.href, accountLink.href]);
    // Móvil: Explorar + Por tema + El Diván.
    const mobile = new Set([...exploreLinks.map((l) => l.href), ...flat(topicGroups), ...aboutLinks.map((l) => l.href), helpLink.href, accountLink.href]);
    expect([...mobile].sort()).toEqual([...desktop].sort());
  });

  it("includes Valores mexicanos, Nosotros, Contacto, Noticias, Editoriales and Disponibles hoy", () => {
    const all = new Set([...flat(navigation), ...aboutLinks.map((l) => l.href)]);
    for (const href of [VALORES_MEXICANOS_HREF, "/nosotros", "/contacto", "/noticias", "/editoriales", "/catalogo?disponible=1"]) expect(all.has(href)).toBe(true);
  });
});
