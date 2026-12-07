# El Diván v2

Librería en línea de psicoanálisis. Next.js 16 · React 19 · Tailwind 4 · Neon Postgres · Vercel Blob.

Integraciones: **Mercado Pago** (pagos), **Resend** (correo), **Skydropx PRO** (envíos) y **Facturapi** (CFDI).
Todas son opcionales en desarrollo: sin llaves la tienda funciona en modo manual (pago pendiente, tarifa fija, sin correos ni facturas).

## Entrega

| Documento | Para quién |
|---|---|
| [docs/salida-a-produccion.md](docs/salida-a-produccion.md) | Abrir la tienda: claves que hay que cambiar, variables por servicio, prueba real de compra y qué revisar después. |
| [docs/manual-administracion.md](docs/manual-administracion.md) | La dueña: rutina diaria y para qué sirve cada sección del panel. |
| **Administración → Diagnóstico → «¿Lista para vender?»** | Revisa sola lo que falta antes de vender: credenciales en producción, datos legales, libros de demostración, portadas, etc. |

## Desarrollo local

```bash
npm install
cp .env.example .env.local   # llena al menos ADMIN_USERNAME, ADMIN_PASSWORD (12+ caracteres) y ADMIN_SESSION_SECRET (openssl rand -base64 48)
npm run dev                  # http://localhost:3000  ·  administración en /administracion
```

Sin `DATABASE_URL` la tienda guarda sus datos en `data/admin-store.json` (ignorado por git) y arranca con libros y pedidos de demostración.
Con `DATABASE_URL` (producción) arranca **con el catálogo vacío**: carga tus libros desde `/administracion`.

```bash
npm run lint        # ESLint
npm run typecheck   # TypeScript
npm test            # pruebas (concurrencia del store, pagos, envíos, facturas, correos)
npm run build
```

## Sistema de diseño

- **Tokens** en `app/globals.css` (`@theme` de Tailwind 4): papel (`paper`, `surface`), tinta (`ink`, `text`, `muted`), un acento (`accent`, el rojo del diván oscurecido para contraste AA) y estados (`success`, `warning`, `danger`). Tipografías: Newsreader (títulos) e Inter (texto) vía `next/font`.
- **Componentes** en `components/ui`: `Button`/`ButtonLink`, `Input`/`Select`/`Textarea`/`Checkbox` (con etiqueta, ayuda y error ligados por `aria-describedby`), `Badge`, `StockBadge`, `Price`, `Card`, `Drawer`, `Dialog`, `QuantityStepper`, `Skeleton`.
- Precios siempre con `formatMXN` (`$1,234.00 MXN`) y existencias con `stockLevel` (Disponible / Últimas piezas / Agotado) de `lib/format.ts`.
- El catálogo filtra en el servidor (`lib/catalog.ts`); los filtros viven en la URL (`?q=&corriente=&tema=&etapa=&autor=&editorial=&min=&max=&disponible=1&novedades=1&orden=&pagina=`).
- El CSS del panel de administración está aparte, en `app/admin.css`.
- Datos de contacto opcionales para el pie y `/ayuda`: `CONTACT_EMAIL` y `CONTACT_PHONE`.

## Cómo funciona una compra

1. El cliente inicia sesión, captura dirección, **calcula el envío** (Skydropx) y, si quiere, sus datos fiscales.
2. `POST /api/checkout` valida todo en el servidor (precios, existencias, cupón, **tarifa de envío re-consultada a Skydropx**), crea el pedido, reserva existencias 24 h y lleva al cliente a `/pedido/[id]#pago`.
3. Ahí está el **Payment Brick** de Mercado Pago (tarjetas de crédito/débito, cuenta de Mercado Pago, OXXO/PayCash y ventanilla Banamex/BBVA) y un botón propio de **transferencia SPEI** (el Brick no ofrece SPEI en México). El Brick solo tokeniza la tarjeta; `POST /api/account/orders/pay` cobra con la **Orders API** usando el total guardado en el servidor.
   - Tarjeta aprobada → el pedido queda *Pagado* al instante. Rechazada → el cliente ve el motivo y puede reintentar.
   - OXXO / ventanilla / SPEI → se muestra la ficha o la CLABE (vigencia 24 h); el pedido no se cancela mientras la ficha esté vigente.
   - Cuenta de Mercado Pago → usa una preferencia de Checkout Pro creada para el pedido.
4. Mercado Pago avisa a `/api/webhooks/mercadopago` (tópicos `order` y `payment`). Se valida la firma, se vuelve a consultar la orden/pago a su API y solo si el monto coincide el pedido pasa a *Pagado*. Es idempotente: avisos repetidos, el regreso del cliente y el webhook al mismo tiempo pagan y envían correos una sola vez. Un segundo pago aprobado para un pedido ya pagado se marca como **PAGO DUPLICADO** (bitácora + correo a la tienda) para reembolsarlo.
5. **Factura automática**: al confirmarse el pago se timbra el CFDI 4.0 en Facturapi (al RFC del cliente o a público en general), se guarda en el pedido y Facturapi envía PDF y XML al cliente. Si falla se reintenta solo (5 min, 30 min, 2 h…); si el SAT rechaza los datos se detiene y avisa a la tienda. Detalles en **[docs/facturacion.md](docs/facturacion.md)**. **Guía automática**: también al pagarse, se compra la guía en Skydropx con la paquetería que eligió el cliente, usando peso y medidas de cada libro; el rastreo mueve el pedido a *Enviado* (correo al cliente) y *Entregado*. Detalles en **[docs/envios.md](docs/envios.md)**. En **Administración → Pedidos**: *Reintentar guía* y *Reintentar factura*.
6. Un cron diario (`vercel.json`) cancela pedidos sin pago tras 24 h (devuelve existencias), envía recordatorios de carrito abandonado y avisos de reposición.

Configuración y paso de prueba a producción: **[docs/mercado-pago.md](docs/mercado-pago.md)**.

## Inventario con escáner (teléfono)

`/administracion/inventario`: app instalable en Android (Chrome) para registrar entradas de libros, salidas a congresos y regresos escaneando el código de barras, con historial y CSV. Guía de uso: **[docs/inventario.md](docs/inventario.md)**.

## Diagnóstico y correos que no llegan

**Administración → Diagnóstico** muestra qué variables de cada integración tienen valor (solo el nombre, nunca el valor), el modo prueba/producción de Mercado Pago y Facturapi, y una **bitácora** con cada aviso de pago, correo, factura, guía y sincronización con Mercado Libre. El botón *Enviar correo de prueba* manda un mensaje a `ADMIN_NOTIFY_EMAIL` y muestra la respuesta de Resend en lenguaje claro.

Si una compra no envió correos, la bitácora dice en cuál de estos pasos se quedó:

| Lo que ves en la bitácora | Causa | Qué hacer |
|---|---|---|
| Nada de «pagos» tras pagar | Mercado Pago no está llamando al webhook | Registrar `{SITE_URL}/api/webhooks/mercadopago` (eventos *Order (Mercado Pago)* y *Pagos*) en el modo correcto (prueba/productivo); `SITE_URL` debe ser `https` |
| «Firma inválida» | `MP_WEBHOOK_SECRET` es de otro modo | La clave secreta de prueba y la productiva son distintas |
| «falta MP_WEBHOOK_SECRET» | Variable vacía en producción | Copiarla de *Tus integraciones → Webhooks* |
| «rechazó MP_ACCESS_TOKEN» | Token de otra cuenta o de otro modo | Revisar credenciales |
| «faltan RESEND_API_KEY…» / «ADMIN_NOTIFY_EMAIL está vacía» | Correo sin configurar | Agregar las variables en Vercel |
| «dominio … no está verificado» / «modo prueba» | Resend no puede enviar desde ese remitente | Verificar el dominio en Resend (registros DNS en Hostinger) |
| «Enviado …» pero no llegó | Filtro de Gmail | Revisar Spam/Promociones y marcar «No es spam» |

## Despliegue en Vercel

1. Crea la base **Neon** y el **Blob** desde la pestaña *Storage* del proyecto (inyectan `DATABASE_URL` y `BLOB_READ_WRITE_TOKEN`).
2. Carga las variables de `.env.example` en *Settings → Environment Variables*. `SITE_URL` debe ser tu dominio final con `https`.
3. **Mercado Pago**: sigue [docs/mercado-pago.md](docs/mercado-pago.md). En producción el webhook **rechaza** avisos si falta `MP_WEBHOOK_SECRET`.
4. **Resend**: verifica el dominio del remitente (`EMAIL_FROM`).
5. **Skydropx**: crea credenciales API en *Conexiones → API* y llena la dirección de origen.
6. **Facturapi**: sube tu CSD en el panel y usa `sk_test_…` hasta validar una factura de prueba.
7. Define `CRON_SECRET` (Vercel Cron lo envía solo). En el plan Hobby el cron corre una vez al día.

## Antes de vender (revisión humana necesaria)

Lista completa y orden de pasos: [docs/salida-a-produccion.md](docs/salida-a-produccion.md).


- **Claves SAT** (`FACTURAPI_*_PRODUCT_KEY`, `SKYDROPX_CONSIGNMENT_NOTE`): los libros se facturan con clave **60102300** e **IVA exento**, el envío con IVA 16 %. Lo que debe confirmar el contador está en [docs/facturacion.md](docs/facturacion.md).
- **Peso y medidas**: captúralos en la ficha de cada libro (peso, alto, ancho, lomo). Los que falten se estiman (`BOOK_WEIGHT_KG`, 23×16×3 cm).
- **Avisos legales** (privacidad, términos, cookies): revísalos con quien lleve lo legal; ahora incluyen pagos, envíos y datos fiscales.
- **Almacenamiento:** libros (`eldivan_books`) y pedidos (`eldivan_orders`) viven en tablas propias, una fila por registro con su versión; cupones, cuentas, ajustes y campañas siguen en un documento JSON (`eldivan_app_store`). Cada operación lee solo las filas que necesita y guarda solo las que cambiaron, en una transacción con control de versión por fila. La primera vez que arranca con una base anterior, mueve sola los libros y pedidos del documento a sus tablas (idempotente).


## Funciones de la tienda

Estadísticas, boletín con doble confirmación, WhatsApp y redes, contacto, banners con plantillas, novedades automáticas y reseñas verificadas: ver [docs/funciones.md](docs/funciones.md).

Pruebas de punta a punta, Lighthouse y páginas legales: ver [docs/qa.md](docs/qa.md). Cargar el inventario real (CSV/Excel, Mercado Libre, editor, escáner): ver [docs/inventario-csv.md](docs/inventario-csv.md).

## Mercado Libre

La tienda y Mercado Libre comparten una sola existencia por libro.

- **Stock del sitio → ML:** cuando se vende, se cancela o se edita el stock aquí, se actualiza `available_quantity` de la publicación vinculada. Si llega a 0, ML pausa la publicación sola.
- **Ventas de ML → sitio:** cada venta pagada llega por notificación (`orders_v2`), se registra como pedido `ML-<id>` y baja el stock. Si se cancela en ML, el stock regresa. Un cron diario revisa los últimos 3 días por si falló alguna notificación.
- **Importar el catálogo:** en `/administracion` → Mercado Libre → *Revisar catálogo*. Lee todas las publicaciones activas y pausadas (sin el tope de 1,000) y las separa en: para **vincular** con libros que ya existen (por ISBN, SKU o título idéntico; tú confirmas), para **importar** como libros nuevos (con fotos, descripción, ISBN y existencias de ML; por tandas con barra de avance), **solo ML** (las usadas, o las que marques) y libros de la tienda que **no están en ML** (para borrar productos de prueba).
- **Usados:** se quedan solo en Mercado Libre de forma automática. Cualquier publicación se puede marcar «solo ML» o incluir aunque sea usada. Un libro vinculado puede dejar de sincronizar existencias sin desvincularse.
- **Precio:** el de Mercado Libre nunca se toca. Opcional (apagado por defecto, decisión pendiente según la política de ML): precio de la tienda = precio de ML − X %, general o por libro. Un precio editado a mano en la ficha queda como «manual» y la regla no lo cambia.
- Los pedidos de ML no tienen correo del comprador (ML no lo entrega): no reciben correos ni cuentan para cupones de lealtad. La guía y el envío se gestionan en Mercado Libre.
- No crea publicaciones nuevas: asume que ya existen en ML.

Guía completa (puesta en marcha, importación, precios y cómo probar): [docs/mercadolibre.md](docs/mercadolibre.md). Configuración: bloque *Mercado Libre* de `.env.example`.
