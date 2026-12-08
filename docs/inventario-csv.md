# Cargar el inventario real

## Cómo se alimenta el catálogo hoy

Los libros viven en la base de datos (Neon, tabla `eldivan_books`). Hay cuatro formas de cargarlos y todas escriben en el mismo lugar:

| Forma | Para qué | Dónde |
|---|---|---|
| **Mercado Libre** | Traer las ~1,000 publicaciones de la tienda de ML con fotos, precio y existencias, y mantener el stock sincronizado. | Administración → Mercado Libre (ver `docs/mercadolibre.md`). |
| **CSV / Excel** | Cargar o actualizar muchos libros desde una hoja de cálculo. | Administración → Catálogo → «Importar inventario desde CSV o Excel». |
| **Editor** | Dar de alta o corregir un libro a mano, con portada. | Administración → Catálogo → Agregar libro. |
| **Escáner** | Entradas de mercancía, congresos y regresos con el código de barras. | `/administracion/inventario`. |

Si los libros ya están publicados en Mercado Libre, conviene empezar por ML: trae fotos y existencias reales y deja los libros vinculados. El CSV sirve para lo que no está en ML y para corregir datos en masa (precios, existencias, autor mexicano, categorías).

## Formato del CSV

En Excel: **Archivo → Guardar como → CSV UTF-8 (delimitado por comas)**. También se aceptan archivos separados por punto y coma o tabulador, y el CSV «normal» de Excel. Plantilla vacía: `/plantilla-inventario.csv` (o el enlace «Descargar plantilla» del panel).

La primera fila es el encabezado. No importan mayúsculas, acentos ni el orden de las columnas.

| Columna | Obligatoria | Formato | Ejemplo |
|---|---|---|---|
| `titulo` | Sí, para libros nuevos | Texto | Nacemos para siempre |
| `autor` | Recomendada | Texto | Silvia Bleichmar |
| `editorial` | Recomendada | Texto | Paidós |
| `precio` | Sí, para libros nuevos | Pesos, con o sin `$` y comas | 1,250.00 |
| `existencias` | No (0 si falta) | Número entero | 3 |
| `isbn` | Recomendada | ISBN-10 o 13, con o sin guiones | 978-950-12-5418-6 |
| `categoria` | No | Varias separadas con `\|`, con los nombres exactos de la tienda | Infancia\|Winnicott |
| `imagen` | No | Enlace https público a JPG, PNG o WebP. Sirven los enlaces para compartir de Google Drive («Cualquier persona con el enlace») y Dropbox. | https://drive.google.com/file/d/…/view |
| `autor_mexicano` | No | sí / no | sí |
| `descripcion`, `anio`, `paginas`, `idioma` | No | Texto / número | |

- **Categorías válidas:** las de los menús «Corrientes teóricas», «Temas clínicos» y «Etapas de la vida» (están en `data/catalog-taxonomy.ts`). Una categoría que no existe se avisa y se ignora; no se inventan categorías nuevas.
- **Autor mexicano = sí:** el libro aparece en `/valores-mexicanos` y en la categoría «Autores mexicanos» del catálogo.
- **Imágenes:** se copian a Vercel Blob, así la tienda no depende del enlace original. Si una portada no se puede copiar (enlace privado, no es imagen o pesa más de 4 MB), el libro se importa sin portada y el panel dice en qué línea pasó.

## Cómo decide qué hacer con cada fila

1. **Si ya existe el libro, se actualiza.** Se busca primero por ISBN y, si no hay ISBN, por título y autor exactos (sin importar acentos ni mayúsculas).
   - Solo cambian las columnas que traen dato; una celda vacía deja el valor como estaba.
   - Si trae categorías, reemplazan las anteriores.
   - Si cambian las existencias de un libro vinculado a Mercado Libre, se mandan a ML.
2. **Si no existe, se crea.** Necesita título y precio.
3. **Se omite** la fila con errores: precio o existencias inválidos, sin título, o el mismo libro repetido en el archivo. La vista previa dice la línea y el motivo antes de aplicar nada.

**Repetir la importación es seguro:** el mismo archivo actualiza, no duplica. **Nunca se borra ningún libro**, tampoco los de demostración; esos se quitan a mano cuando se confirme (Mercado Libre → «No están en ML», o el editor).

## Límites

3 MB y 5,000 filas por archivo. Se aplica en tandas de 50 con barra de avance. Si se corta, se vuelve a aplicar el mismo archivo.
