# Salida a producción

Lista para abrir la tienda en **eldivan-mundopsicoanalitico.com.mx**. **Administración → Diagnóstico → «¿Lista para vender?»** revisa sola casi todo lo de abajo. Cuando no queden puntos en rojo, se puede vender.

> **Regla de seguridad:** ninguna clave va en el código, en un commit, en un correo ni en un chat. Todas se capturan en **Vercel → Settings → Environment Variables** (entorno *Production*). Después de cambiar variables hay que **volver a desplegar** (*Deployments → … → Redeploy*).

## 0. Urgente: cambiar dos claves que fueron públicas

Hasta el 7 de diciembre de 2026, el archivo `.env.example` del repositorio público tenía valores en `ADMIN_PASSWORD` y `ADMIN_SESSION_SECRET`, iguales a los de desarrollo. Ya se quitaron, pero quedan en el historial de GitHub. Hay que suponer que cualquiera los vio.

1. **En Vercel**, poner una contraseña nueva en `ADMIN_PASSWORD`: mínimo 12 caracteres, que no se use en otro sitio.
2. **En Vercel**, poner un `ADMIN_SESSION_SECRET` nuevo, generado con `openssl rand -base64 48`. Cerrará las sesiones abiertas.
3. **En `.env.local`** (desarrollo), cambiar también ambos valores.
4. **Volver a desplegar.**

Borrar esos valores del historial de git no sirve de nada: el repositorio ya era público. Lo que protege es cambiarlos.

## 1. Infraestructura (Vercel)

| Qué | Cómo |
|---|---|
| Dominio | *Settings → Domains*: `eldivan-mundopsicoanalitico.com.mx` (y `www`, que redirija al principal). DNS en Hostinger según indique Vercel. |
| Base de datos | *Storage → Neon* conectada al proyecto (crea `DATABASE_URL`). |
| Imágenes | *Storage → Blob* conectado (crea `BLOB_READ_WRITE_TOKEN`). |
| Tarea diaria | `vercel.json` ya la programa (14:00 UTC). Requiere `CRON_SECRET`, una cadena larga aleatoria. |
| `SITE_URL` | `https://eldivan-mundopsicoanalitico.com.mx`, exacto y sin `/` al final. |

## 2. Variables de entorno

Solo se anotan los nombres. Los valores los pone quien administra cada cuenta.

| Bloque | Obligatorias | Opcionales | Guía |
|---|---|---|---|
| Sitio y panel | `SITE_URL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`, `CRON_SECRET` | | Este documento |
| Almacenamiento | `DATABASE_URL`, `BLOB_READ_WRITE_TOKEN` (las crea Vercel) | | |
| Mercado Pago | `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET` | `MP_PUBLIC_KEY` | [mercado-pago.md](mercado-pago.md) |
| Correo (Resend) | `RESEND_API_KEY`, `EMAIL_FROM`, `ADMIN_NOTIFY_EMAIL` | `EMAIL_REPLY_TO` | README → Diagnóstico |
| Envíos (Skydropx) | `SKYDROPX_CLIENT_ID`, `SKYDROPX_CLIENT_SECRET`, `SHIPPING_ORIGIN_*` (calle, colonia, ciudad, estado, C.P., teléfono) | `SKYDROPX_AUTO_LABEL`, `SHIPPING_FLAT_RATE`, `BOOK_WEIGHT_KG`, `SKYDROPX_PACKAGE_TYPE`, `SKYDROPX_CONSIGNMENT_NOTE`, `SHIPPING_ORIGIN_NAME`, `SHIPPING_ORIGIN_COMPANY`, `SHIPPING_ORIGIN_EMAIL` | [envios.md](envios.md) |
| Facturación (Facturapi) | `FACTURAPI_KEY` | `FACTURAPI_BOOK_PRODUCT_KEY`, `FACTURAPI_BOOK_IVA`, `FACTURAPI_SHIPPING_PRODUCT_KEY`, `FACTURAPI_PUBLIC_INVOICE`, `FACTURAPI_EXPEDITION_ZIP` | [facturacion.md](facturacion.md) |
| Mercado Libre | `ML_APP_ID`, `ML_CLIENT_SECRET` | | [mercadolibre.md](mercadolibre.md) |
| Datos legales | `LEGAL_NAME`, `LEGAL_ADDRESS` | `LEGAL_RFC`, `PRIVACY_EMAIL` | [qa.md](qa.md) |
| Contacto y redes | | `NEXT_PUBLIC_WHATSAPP_VENTAS` (botón de WhatsApp), `CONTACT_EMAIL`, `CONTACT_EVENTS_NAME`, `CONTACT_EVENTS_EMAIL`, `CONTACT_EVENTS_WHATSAPP`, `INSTAGRAM_URL`, `FACEBOOK_URL`, `TIKTOK_URL`, `CONTACT_PHONE` | [funciones.md](funciones.md) |

## 3. Servicios externos (una vez)

1. **Resend:** verificar el dominio con los registros DNS que da Resend (en Hostinger). `EMAIL_FROM` debe usar ese dominio, por ejemplo `El Diván <pedidos@eldivan-mundopsicoanalitico.com.mx>`. Probar con *Diagnóstico → Enviar correo de prueba*.
2. **Mercado Pago (la dueña):** credenciales de producción y webhook en modo productivo a `https://eldivan-mundopsicoanalitico.com.mx/api/webhooks/mercadopago`. Ver [mercado-pago.md](mercado-pago.md) §3.
3. **Facturapi:** subir el CSD, completar los datos fiscales y usar la clave `sk_live_…` solo después de validar una factura de prueba. Confirmar con la persona contadora las decisiones de [facturacion.md](facturacion.md).
4. **Skydropx:** credenciales API y dirección de origen. Ver [envios.md](envios.md).
5. **Mercado Libre:** crear la app, conectar e importar el catálogo. Ver [mercadolibre.md](mercadolibre.md).

## 4. Contenido

- [ ] **Catálogo real** cargado desde Mercado Libre o CSV ([inventario-csv.md](inventario-csv.md)), con portadas y, de preferencia, peso.
- [ ] **Libros de demostración borrados** (Mercado Libre → «No están en ML», o el editor).
- [ ] **Texto de Valores mexicanos** en `content/valores-mexicanos.ts`, cambiando `draft: true` a `false`. Libros mexicanos marcados.
- [ ] **Política de cancelaciones y devoluciones** aprobada por la dueña (en Términos).
- [ ] **Frase de Freud** de la bienvenida confirmada con su edición.
- [ ] **Logos de editoriales** (opcional) y testimonios reales (opcional).
- [ ] **Aviso de privacidad y términos** revisados una vez por quien lleve lo legal.

## 5. Prueba real antes de anunciar

Con todo en producción, hacer **una compra real y barata** de punta a punta:

1. Crear un libro de prueba de $10, **sin** marcar novedad y con existencias 1.
2. Comprarlo con una tarjeta propia, pidiendo factura con un RFC real.
3. Revisar:
   - correo de confirmación al cliente y aviso al Gmail de la tienda;
   - pedido «Pagado» en el admin y existencias en 0;
   - factura timbrada (PDF y XML);
   - guía de Skydropx;
   - si el libro está vinculado, que Mercado Libre bajó la existencia.
4. **Diagnóstico → Bitácora:** cada paso debe aparecer sin errores.
5. Cancelar el pedido, reembolsar desde Mercado Pago, cancelar la factura en Facturapi y borrar el libro de prueba.
6. Correr las pruebas de punta a punta contra producción (solo leen):
   `E2E_BASE_URL=https://eldivan-mundopsicoanalitico.com.mx npm run test:e2e`.

## 6. Después de abrir

- **Diario:** revisar *Pedidos* y *Envíos*. El admin marca cuántos envíos faltan.
- **Semanal:**
  - *Diagnóstico → Bitácora* para ver errores de pagos, correos o facturas;
  - *Reseñas* pendientes;
  - *Estadísticas → Demanda de resurtido*.
- **Si un pago no envió correo:** la tabla del README («Diagnóstico y correos que no llegan») dice qué revisar.
- **Respaldos:** Neon guarda historial de la base (*Restore* en su panel; el plazo depende del plan). Antes de una importación grande, crear una *branch* de respaldo en Neon.
- **Volver atrás un despliegue:** Vercel → *Deployments* → el despliegue anterior → *Promote to Production*.
- **Dependencias:** `npm audit --omit=dev` daba 0 vulnerabilidades el 7 de diciembre de 2026, con Next 16.4.6. Revisar cada mes. Al actualizar, usar versiones con al menos dos semanas de publicadas.
