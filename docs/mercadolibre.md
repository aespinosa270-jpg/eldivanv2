# Catálogo y Mercado Libre

La tienda funciona como una integración dentro de la cuenta de Mercado Libre de El Diván: comparte las existencias y lee el catálogo, pero **nunca crea publicaciones ni cambia precios en ML**.

## Puesta en marcha (una sola vez)

1. En el [DevCenter de Mercado Libre](https://developers.mercadolibre.com.mx/devcenter), en la aplicación de la tienda:
   - URL de redirección: `https://eldivan-mundopsicoanalitico.com.mx/api/admin/mercadolibre/callback`
   - URL de notificaciones: `https://eldivan-mundopsicoanalitico.com.mx/api/webhooks/mercadolibre`, tópico `orders_v2`
   - Permisos de lectura y escritura.
2. En Vercel agregar `ML_APP_ID` y `ML_CLIENT_SECRET` (nombres solamente; los valores los pone la dueña).
3. En `/administracion` → **Mercado Libre** → *Conectar Mercado Libre*, con la cuenta de la tienda.
4. **Probar conexión**: confirma la cuenta y cuenta publicaciones activas y pausadas. Si todo sale pausado, la tienda sigue en modo vacaciones en ML (estuvo así el 26 de noviembre y se reactivó el 27).

## Importar el catálogo (1,000+ libros)

*Revisar catálogo* lee todas las publicaciones activas y pausadas. Usa la búsqueda por scroll de ML, que no se corta en 1,000. Las separa en cuatro pestañas:

| Pestaña | Qué hay | Qué hacer |
|---|---|---|
| **Vincular** | Publicaciones que coinciden con un libro que ya está en la tienda (por ISBN, SKU o título idéntico) | Revisar (sobre todo las que coinciden por título) y *Vincular*. Elegir si manda el stock de ML (recomendado) o el de la tienda. |
| **Importar** | Publicaciones nuevas que no están en la tienda | *Importar*. Se crean con título, fotos, descripción, ISBN, idioma y existencias de ML, en tandas de 40 con barra de avance. Si se corta, volver a importar: nunca duplica. |
| **Solo en ML** | Libros **usados** (automático) y los marcados «Solo ML» | Nada. Si un usado sí debe venderse en la tienda: *Vender también en la tienda*. |
| **No están en ML** | Libros de la tienda sin publicación activa | Aquí se borran los **productos de prueba**: seleccionar, escribir BORRAR y confirmar. Los libros con pedidos no se borran. |

Después de importar, el resumen avisa:

- **Sin autor, editorial o año.** ML no siempre trae esos datos, así que hay que completarlos en *Catálogo*. Mientras faltan, la ficha pública simplemente no los muestra.
- **Con «psicología» o «filosofía»** en el título o la descripción, para revisar la ficha. Los títulos reales de los libros no se cambian solos.
- **Peso y medidas.** Se toman del «paquete» que la publicación tiene capturado en ML (peso, largo, ancho y alto). Si faltan, el envío se cotiza con la estimación por libro (`BOOK_WEIGHT_KG`); se pueden completar en *Catálogo* para cotizaciones exactas.
- **Categorías.** Las categorías de la tienda (etapas, temas clínicos, corrientes) se asignan a mano; ML no las tiene.

## Existencias

- **Venta en la tienda:** baja el stock y se envía a ML al terminar la respuesta. Lo mismo pasa con un cambio desde el admin o un lote del escáner.
- **Venta en ML:** llega por notificación, se registra como pedido `ML-…` y baja el stock de la tienda. Si se cancela en ML, el stock regresa.
- **Revisión diaria:** el cron revisa las ventas de los últimos 3 días por si se perdió alguna notificación.
- **Dónde corregir el stock:** en la tienda (admin o escáner), no en ML. Un cambio hecho directamente en ML se sobrescribe la próxima vez que cambie el stock de la tienda.
- **«Sincroniza» apagado:** el libro sigue vinculado, pero sus existencias son independientes. Ni la tienda las manda a ML ni las ventas de ML las descuentan.

## Precio (decisión pendiente)

- El precio de las publicaciones de ML **no se toca nunca**.
- **Regla opcional, apagada por defecto:** precio de la tienda = precio de ML − X %, redondeado al peso. Se activa en *Precio en la tienda* y se aplica con *Traer precios de ML*. Mientras está activa, se vuelve a aplicar sola una vez al día.
- **Por libro:** *General*, *Manual* (la regla no lo toca), *Igual que ML* o un porcentaje propio.
- **Ficha editada a mano:** si se cambia el precio en la ficha de un libro, ese libro pasa a *Manual*.
- **Pendiente:** confirmar con la dueña que la política de Mercado Libre permite vender más barato en la tienda propia antes de activarla.

## Cómo probarlo en producción

1. *Probar conexión* → debe mostrar la cuenta y el número de publicaciones.
2. *Revisar catálogo* → importar 2 o 3 libros y revisar sus fichas en la tienda.
3. Comprar 1 pieza de un libro vinculado en la tienda (o bajar su stock en el admin) → en ML la publicación debe mostrar 1 menos en unos segundos.
4. Vender (o simular con una compra de prueba) en ML → el pedido `ML-…` aparece en *Pedidos* y el stock de la tienda baja.
