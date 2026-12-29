# Manual del panel de administración

Para el día a día de la tienda. Se entra en **eldivan-mundopsicoanalitico.com.mx/administracion** con el usuario y la contraseña del panel. La sesión dura 8 horas.

## Rutina diaria (10 minutos)

1. **Pedidos:** los nuevos aparecen arriba.
   - **Pendiente:** todavía no se paga. Los libros quedan apartados 24 horas. Si no se paga, la revisión diaria cancela el pedido y los libros vuelven al catálogo.
   - **Procesando:** ya está pagado. Al pagarse se emiten solas la factura (si la pidieron) y la guía de Skydropx, y te llega un aviso al Gmail de la tienda.
2. **Envíos:** el número junto al menú indica cuántos paquetes faltan por mandar.
   - *Descargar etiqueta*, imprimirla y pegarla en el paquete.
   - Al cambiar el pedido a **Enviado**, el cliente recibe un correo con su número de rastreo.
3. **Entregado:** márcalo cuando la paquetería confirme la entrega. Desde ese momento el cliente puede reseñar los libros.

**Si algo falló:**
- **Guía o factura:** el pedido muestra *Reintentar guía con Skydropx* o *Reintentar factura (CFDI)*.
- **Un pago sin correo:** **Diagnóstico → Bitácora** dice en qué paso se quedó.

## Secciones del panel

| Sección | Para qué |
|---|---|
| **Resumen** | Ventas, pedidos por atender y avisos. |
| **Estadísticas** | Libros más vendidos (tienda y Mercado Libre) y qué resurtir. Se descarga en CSV. |
| **Catálogo** | Agregar o editar libros: precio, existencias, portada, categorías, novedad, destacado y **Autores mexicanos** (aparecen en la página Valores mexicanos). Aquí está también **Importar inventario desde CSV o Excel** ([guía](inventario-csv.md)). |
| **Pedidos** | Estado, pago, guía, factura y notas de cada pedido. Los de Mercado Libre aparecen como `ML-…`, pero su envío se gestiona en ML. |
| **Envíos** | Paquetes por mandar, etiquetas y rastreo. |
| **Clientes** | Historial de compras y programa de lealtad (cada 5 libros, un cupón). |
| **Cupones** | Cupones del programa de lealtad que ya ganaron los clientes. |
| **Promociones** | Cupones de promoción (descuento, vigencia y límite de usos), **envío gratis** (desde $500; aquí se cambia el monto), banner de la portada con plantillas listas y textos de la portada. |
| **Contenido** | Noticias y entradas del blog. |
| **Reposición** | Personas que pidieron aviso de un libro agotado. Al subir las existencias, el aviso sale solo. |
| **Reseñas** | Publicar, rechazar o responder reseñas y comentarios de personas con cuenta. Testimonios de la portada. |
| **Correos** | Suscriptores del boletín (solo cuentan los confirmados), campañas y carritos abandonados. |
| **Mercado Libre** | Conexión, importación del catálogo y regla de precio ([guía](mercadolibre.md)). |
| **Diagnóstico** | **¿Lista para vender?**, estado de cada integración, correo de prueba y bitácora. |
| **Inventario (escáner)** | App para el celular: entradas, congresos y regresos con el código de barras ([guía](inventario.md)). |

## Tareas frecuentes

**Dar de alta un libro**
1. *Catálogo → Agregar libro*. Captura título, autor, editorial, precio, existencias y portada.
2. Elige las categorías. Si quieres que lo encuentren rápido, márcalo como *Novedad*: sale 30 días en el carrusel de la portada.
3. Si es de autor mexicano, marca *Autores mexicanos*: aparecerá en la página Valores mexicanos.
4. **Peso y medidas** (opcional): hacen exacta la cotización del envío.

**Muchos libros a la vez:** prepara un Excel con la plantilla, guárdalo como *CSV UTF-8* e impórtalo en *Catálogo*. Antes de aplicar ves qué se crea y qué se actualiza. Repetir el mismo archivo no duplica nada.

**Llegó mercancía:** usa el escáner (*Inventario*) o edita las existencias en *Catálogo*. Si el libro está vinculado a Mercado Libre, la existencia se actualiza allá sola. Corrige siempre las existencias aquí, no en ML.

**Una promoción:** en *Promociones* crea el cupón y, si quieres anunciarlo, usa la plantilla «Cupón» del banner.

**Responder una reseña:** en *Reseñas*, escribe la respuesta y publícala. Se muestra debajo de la reseña.

**Un libro agotado que la gente pide:** revisa *Reposición* y *Estadísticas → Demanda de resurtido*.

## Lo que la tienda hace sola

- **Al pagarse un pedido:** emite la factura y la guía, y avisa al cliente y a la tienda.
- **Mercado Libre:** le envía las existencias que cambian y registra las ventas que llegan de ML.
- **Novedades:** dejan de serlo a los 30 días.
- **Una vez al día:**
  - cancela los pedidos con más de 24 horas sin pagar y devuelve sus libros al catálogo;
  - revisa ventas de ML que se hayan perdido;
  - reintenta facturas y guías que fallaron, y actualiza el rastreo;
  - manda los avisos de reposición y el recordatorio de carrito abandonado.

## Textos que se cambian en el código

Estos textos no se editan desde el panel. Pídeselos a quien mantiene el sitio:
- La página **Nosotros** (`content/nosotros.ts`).
- **Valores mexicanos** (`content/valores-mexicanos.ts`).
- Las páginas legales.
- La frase de la bienvenida.

## Seguridad

- No compartas la contraseña del panel. Si alguien la conoce, cámbiala en Vercel (`ADMIN_PASSWORD`) y vuelve a desplegar.
- Las claves de Mercado Pago, Facturapi y demás servicios van solo en Vercel. Nunca por correo ni chat.
- El panel nunca muestra los valores de las claves, solo si están configuradas.
