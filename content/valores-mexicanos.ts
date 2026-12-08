/**
 * Textos de la página /valores-mexicanos. Se editan aquí sin tocar los componentes.
 *
 * El texto introductorio definitivo sale de la presentación de Giuly. El de abajo es provisional,
 * describe la colección sin afirmar datos que no tengamos. Reglas de marca: sin «psicología» ni «filosofía».
 *
 * TODO(Giuly): reemplazar `intro` con el texto de su presentación y cambiar `draft` a false.
 * Para que un libro aparezca aquí: Administración → Catálogo → editar libro → casilla «Autores mexicanos»
 * (o columna autor_mexicano = sí en el CSV).
 */
export const valoresMexicanos = {
  /** true mientras el texto sea provisional (Diagnóstico → «¿Lista para vender?» lo avisa). Cambiar a false al poner el definitivo. */
  draft: true,
  seo: {
    title: "Valores mexicanos",
    description: "Libros de psicoanálisis de autoras y autores mexicanos, reunidos en una colección de El Diván.",
  },
  eyebrow: "Colección",
  title: "Valores mexicanos",
  intro: [
    "Una colección dedicada al pensamiento psicoanalítico hecho en México: libros de autoras y autores mexicanos que escriben desde nuestra clínica, nuestras instituciones y nuestra lengua.",
    "Aquí reunimos sus obras para que sea más fácil encontrarlas, leerlas y recomendarlas.",
  ],
  empty: {
    title: "Estamos reuniendo la colección",
    text: "Muy pronto encontrarás aquí los libros de autoras y autores mexicanos. Mientras tanto, explora el catálogo completo.",
  },
};
