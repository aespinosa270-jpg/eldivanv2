# Control de calidad (bloque 9)

## Cómo correr las pruebas

| Comando | Qué revisa |
|---|---|
| `npm test` | 173 pruebas unitarias y de integración (base de datos en memoria; no tocan servicios reales). |
| `E2E_BASE_URL=https://eldivan-mundopsicoanalitico.com.mx npm run test:e2e` | 32 pruebas de punta a punta contra la tienda en marcha. Solo leen: no compran, no escriben datos y no mandan correos. Sirven también contra `http://localhost:3000`. |
| `npm run lint` y `npm run typecheck` | Estilo y tipos. |

Las pruebas de punta a punta revisan:

- Cada página de la tienda responde, tiene un solo `h1`, título, descripción, imagen para redes e idioma `es-MX`.
- En los textos de la tienda no aparecen las palabras que la tienda no usa.
- Las fichas de libro tienen URL canónica y datos estructurados.
- Una página inexistente responde 404 con `noindex`; `robots.txt` y `sitemap.xml` son correctos.
- Se envían las cabeceras de seguridad.
- El panel y las API de administración rechazan peticiones sin sesión, y Mercado Pago no acepta avisos sin firma válida.

## Lighthouse (7 de diciembre de 2026, servidor local de producción)

| Página | Rendimiento (celular / escritorio) | Accesibilidad | Buenas prácticas | SEO |
|---|---|---|---|---|
| Portada | 92 / 100 | 100 / 97* | 100 | 100 |
| Catálogo | 91 / 100 | 100 | 100 | 100 |
| Ficha de libro | 93 / 100 | 100 | 100 | 100 |
| Editoriales | 93 / 100 | 100 | 100 | 100 |
| Aviso de privacidad | 92 / 100 | 100 | 100 | 100 |
| Contacto, Nosotros | 96 y 91 / 100 | 100 | 100 | 100 |

\* El 97 viene de la animación de aparición al hacer scroll: Lighthouse mide el contraste de una sección que está entrando en pantalla, todavía semitransparente. Al terminar de entrar el contraste es correcto.

**Sobre el LCP en celular (≈3.3 s):** es una estimación de Lighthouse con red lenta simulada. Medido, el LCP es de 0.12 s, igual al primer pintado.

**Arreglado en este bloque:** el aviso de cookies aparecía hasta que cargaba JavaScript, y en celular eso lo convertía en el contenido principal más tardío. Ahora llega en el HTML y se muestra antes del primer pintado.

## Qué se corrigió además

- **Íconos propios** (diván rojo sobre azul marino): `favicon.ico`, `icon.svg` y el ícono para iPhone. Antes era el ícono genérico de Next.
- **Imagen para compartir en redes:** `opengraph-image`. Las fichas de libro usan su portada y, si no tienen, esta imagen.
- **Errores:** página de error global (`global-error.tsx`) por si falla el layout. La página de error normal ahora vuelve a pedir los datos al reintentar.
- **Páginas legales reescritas** con lo que la tienda hace hoy: Mercado Pago, Skydropx, Facturapi, Resend, Vercel y Neon, boletín con confirmación, reseñas y recordatorio de carrito. Ya no muestran textos entre corchetes.
  - Los datos de quien opera la tienda salen de variables de entorno: `LEGAL_NAME`, `LEGAL_ADDRESS`, `LEGAL_RFC` (opcional) y `PRIVACY_EMAIL` (opcional; si falta se usa `CONTACT_EMAIL`).
  - Administración → Diagnóstico avisa si faltan.
- Se borraron los archivos de ejemplo de Next que quedaban en `public/`.

## Decisiones pendientes de la dueña

- **Datos legales:** capturar `LEGAL_NAME` y `LEGAL_ADDRESS` en Vercel antes de vender. La ley pide identificar al responsable y su domicilio en el aviso de privacidad.
- **Cancelaciones y devoluciones** (en Términos, propuesta a aprobar):
  - cancelación sin costo antes del envío, con reembolso total;
  - libro dañado, defectuoso o equivocado: avisar en 5 días hábiles con fotos; se repone o se reembolsa, y la tienda paga el envío.
- **Revisión legal:** conviene que un abogado o la persona contadora revise el aviso de privacidad y los términos una vez.
