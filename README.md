# El Diván v2

Librería en línea de psicoanálisis. Next.js 16 · React 19 · Tailwind 4 · Neon Postgres · Vercel Blob.

Integraciones: **Mercado Pago** (pagos), **Resend** (correo), **Skydropx PRO** (envíos) y **Facturapi** (CFDI).
Todas son opcionales en desarrollo: sin llaves la tienda funciona en modo manual (pago pendiente, tarifa fija, sin correos ni facturas).

## Desarrollo local

```bash
npm install
cp .env.example .env.local   # al menos ADMIN_USERNAME, ADMIN_PASSWORD y ADMIN_SESSION_SECRET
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
2. `POST /api/checkout` valida todo en el servidor (precios, existencias, cupón, **tarifa de envío re-consultada a Skydropx**), crea el pedido, reserva existencias 24 h y abre Mercado Pago.
3. Mercado Pago avisa a `/api/webhooks/mercadopago`. Se valida la firma **y** se vuelve a consultar el pago a su API; solo si el monto coincide el pedido pasa a *Pagado*. Al regresar el cliente a `/pedido/[id]` se verifica igual, por si el webhook tarda.
4. En **Administración → Pedidos**: *Generar guía* (Skydropx) y *Emitir factura* (Facturapi, se envía al cliente).
5. Un cron diario (`vercel.json`) cancela pedidos sin pago tras 24 h (devuelve existencias), envía recordatorios de carrito abandonado y avisos de reposición.

## Despliegue en Vercel

1. Crea la base **Neon** y el **Blob** desde la pestaña *Storage* del proyecto (inyectan `DATABASE_URL` y `BLOB_READ_WRITE_TOKEN`).
2. Carga las variables de `.env.example` en *Settings → Environment Variables*. `SITE_URL` debe ser tu dominio final con `https`.
3. **Mercado Pago**: registra `{SITE_URL}/api/webhooks/mercadopago` (evento *Pagos*) y copia la clave secreta a `MP_WEBHOOK_SECRET`. Prueba primero con credenciales de prueba.
4. **Resend**: verifica el dominio del remitente (`EMAIL_FROM`).
5. **Skydropx**: crea credenciales API en *Conexiones → API* y llena la dirección de origen.
6. **Facturapi**: sube tu CSD en el panel y usa `sk_test_…` hasta validar una factura de prueba.
7. Define `CRON_SECRET` (Vercel Cron lo envía solo). En el plan Hobby el cron corre una vez al día.

## Antes de vender (revisión humana necesaria)

- **Claves SAT** (`FACTURAPI_*_PRODUCT_KEY`, `SKYDROPX_CONSIGNMENT_NOTE`): están en valores razonables pero **confírmalas con tu contador**. Los libros se facturan a IVA tasa 0 % y el envío a 16 %.
- **Peso y medidas**: los libros no tienen dimensiones; el paquete se estima (`BOOK_WEIGHT_KG`). Ajusta si las tarifas no cuadran.
- **Avisos legales** (privacidad, términos, cookies): revísalos con quien lleve lo legal; ahora incluyen pagos, envíos y datos fiscales.
- Los datos viven en un solo documento JSON en Postgres con control de versiones: sobra para una librería pequeña. Si el volumen crece mucho, conviene migrar pedidos y clientes a tablas propias.
