# Funciones de la tienda (bloque 6)

Qué hay en el admin y en la tienda, y qué configurar.

## Estadísticas (Administración → Estadísticas)

- **Libros más vendidos** en 30 días, 90 días, 12 meses o todo el historial, con piezas de la tienda y de Mercado Libre, importe y existencias. Se descarga en CSV.
- **Demanda de resurtido:** agotados con personas esperando aviso, agotados que se vendían, y libros que se acaban en menos de 30 días al ritmo de venta del periodo.
- Solo cuentan ventas reales: pedidos pagados, no cancelados ni reembolsados.

## Boletín con doble confirmación

1. Quien se suscribe recibe un correo con un enlace (vence en 7 días). Abrir el enlace muestra un botón «Confirmar suscripción»; así, los filtros de correo que abren enlaces solos no confirman a nadie.
2. Hasta confirmar, aparece como «Pendiente de confirmar» en Administración → Correos y no recibe campañas. La administración no puede activarlo a mano.
3. Todas las campañas llevan enlace de baja y cabecera de baja en un clic.

Requiere `RESEND_API_KEY` y `EMAIL_FROM` con dominio verificado en Resend. Sin eso, nadie puede confirmar.

## WhatsApp, redes y contacto

| Variable (Vercel) | Para qué |
|---|---|
| `CONTACT_PHONE` | Botón flotante de WhatsApp, pie de página, /ayuda y /contacto (10 dígitos). |
| `CONTACT_EMAIL` | Correo visible en pie, /ayuda y /contacto. |
| `INSTAGRAM_URL`, `FACEBOOK_URL`, `TIKTOK_URL` | Enlaces a redes en pie, /contacto y /noticias (dirección https completa del perfil). |
| `ADMIN_NOTIFY_EMAIL` | Recibe los mensajes del formulario de /contacto (y los avisos de pedidos). |

- Lo que falte simplemente no se muestra: no se inventan datos de contacto.
- **Formulario de /contacto:** llega al Gmail de la tienda. Al responder ese correo se le contesta directo a quien escribió. Tiene límite de 5 mensajes por hora por conexión y una trampa antispam; no le envía nada a la dirección que escriben.

## Banners (Administración → Promociones)

- **Plantillas precargadas:** envío gratis (solo si está activo), novedades, cupón activo (solo si hay uno vigente), temporada de regalos, disponibles hoy y congreso.
- **Uso:** la plantilla llena el formulario; se revisa y se guarda.
- **Paletas:** azul marino, rojo diván, beige y oliva, todas con contraste AA.

## Novedades automáticas

- **Alta en el admin:** un libro nuevo viene marcado como **Novedad** y entra solo al carrusel de la portada durante 30 días. Se puede desmarcar antes; volver a marcar uno viejo le da otros 30 días.
- **Importados de Mercado Libre:** no entran solos, para no llenar las novedades con 1,000 títulos.
- **Carrusel:** hasta 12 libros, lo más reciente primero, con flechas. No avanza solo.

## Reseñas, comentarios y testimonios (Administración → Reseñas)

- **Quién puede opinar:** cualquier persona con cuenta. Una reseña por libro y cuenta; mientras está en revisión se puede corregir. Si la cuenta **compró el libro** en un pedido pagado y enviado o entregado, la reseña lleva la etiqueta **«Compra verificada»**.
- **En la ficha:** promedio y desglose por estrellas (al tocar una barra se filtra), orden por más útiles o más recientes, botón «Útil» (un voto por cuenta, nadie vota la suya) y comentarios. Las tarjetas del catálogo muestran las estrellas cuando el libro tiene reseñas publicadas.
- **Comentarios:** solo con cuenta y sobre reseñas publicadas. Se revisan en la pestaña *Comentarios*.
- **Moderación:** ninguna reseña ni comentario se publica sin aprobación. Se puede publicar, rechazar, responder públicamente o borrar. La ficha muestra nombre e inicial del apellido, nunca el correo.
- **Buscadores:** la calificación promedio se publica para Google solo con reseñas aprobadas.
- **Mi cuenta:** invita a reseñar los libros recibidos.
- **Testimonios:** los escribe la tienda, de personas reales y con su permiso. En la portada se muestran solo los visibles; sin testimonios, la sección no aparece.

## Portada (bloque 7)

- **Bienvenida animada:** el diván rojo y el sillón del analista con una frase de Freud. Dura unos 3.5 s, aparece solo la primera vez en cada visita (sesión del navegador) y se salta con el botón «Saltar intro», con un clic o con Esc. No aparece a quien tiene activado «reducir movimiento» ni sin JavaScript, y no afecta el SEO: el contenido de la portada está debajo desde el inicio.
- **Collage de editoriales (4 × 4):** las 15 editoriales con más títulos y un círculo «Otras editoriales» que lleva a `/editoriales` (índice A–Z con el número de títulos de cada una). Se arma solo con el catálogo real; un mismo sello escrito distinto («LETRA VIVA», «Letra Viva», «Editorial Letra Viva») cuenta como uno, también en el filtro del catálogo.
- **Logotipos:** mientras no haya logo, cada círculo muestra las iniciales del sello. Para poner logos, copiar los archivos (SVG o PNG cuadrado con fondo transparente) a `public/editoriales/` y registrarlos en `PUBLISHER_LOGOS` de `lib/publishers.ts`.
- **Categorías:** pendiente del PDF de la propuesta de categorías.
