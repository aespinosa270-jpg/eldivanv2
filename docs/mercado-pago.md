# Mercado Pago: configuración, pruebas y paso a producción

La tienda cobra con **Checkout API (Orders API) + Payment Brick**. Todo el dinero cae en la cuenta de Mercado Pago de la tienda. El cambio entre **prueba** y **producción** se hace **solo cambiando variables de entorno en Vercel**: no hay que tocar código ni volver a desplegar a mano (Vercel redepliega al guardar si se lo pides).

| Variable | Qué es | Dónde se obtiene |
|---|---|---|
| `MP_ACCESS_TOKEN` | Clave privada del servidor | Tus integraciones → tu aplicación → Credenciales |
| `MP_PUBLIC_KEY` | Clave pública del formulario de pago | Mismo lugar, mismo modo que el Access Token |
| `MP_WEBHOOK_SECRET` | Clave para verificar los avisos de pago | Tus integraciones → tu aplicación → Webhooks → «Clave secreta» |

> Nunca pegues estas claves en correos, chats ni en el código. Solo van en Vercel → Settings → Environment Variables.
> Las tres deben ser **del mismo modo** (las tres de prueba o las tres de producción).

## 1. Configurar el webhook (una vez por modo)

1. Entra a <https://www.mercadopago.com.mx/developers/panel/app> y abre la aplicación de la tienda.
2. Menú **Webhooks → Configurar notificaciones**.
3. Elige la pestaña del modo: **Modo de prueba** o **Modo productivo** (hay que hacerlo en los dos).
4. URL: `https://eldivan-mundopsicoanalitico.com.mx/api/webhooks/mercadopago`
5. Eventos: marca **Order (Mercado Pago)** y **Pagos**.
6. Guarda y copia la **Clave secreta** de ese modo a `MP_WEBHOOK_SECRET` en Vercel.
7. En la tienda: **Administración → Diagnóstico** debe mostrar Mercado Pago en verde y el modo correcto.

## 2. Probar con credenciales de prueba

1. En Vercel pon `MP_ACCESS_TOKEN` y `MP_PUBLIC_KEY` **de prueba** y la clave secreta del **modo de prueba**.
2. Haz una compra en la tienda. En el formulario usa las tarjetas de prueba de Mercado Pago (Tus integraciones → Cuentas y tarjetas de prueba):

| Tarjeta | Número | CVV | Vencimiento |
|---|---|---|---|
| Mastercard | 5474 9254 3267 0366 | 123 | 11/30 |
| Visa | 4075 5957 1648 3764 | 123 | 11/30 |
| American Express | 3711 803032 57522 | 1234 | 11/30 |
| Mastercard débito | 5579 0534 6148 2647 | 123 | 11/30 |
| Visa débito | 4189 1412 2126 7633 | 123 | 11/30 |

   El **nombre del titular** decide el resultado:

| Nombre del titular | Resultado esperado en la tienda |
|---|---|
| `APRO` | Pago aprobado: pedido *Pagado*, correos al cliente y a la tienda |
| `OTHE` | Rechazado: el cliente ve el motivo y puede reintentar |
| `FUND` | Rechazado por fondos insuficientes |
| `CONT` | Pendiente: el pedido sigue pendiente hasta que Mercado Pago confirme |
| `CALL` | Rechazado: pide autorizar con el banco |
| `SECU` / `EXPI` | Rechazado: código de seguridad o vencimiento incorrectos |

   Fuente: documentación de Mercado Pago (Checkout API vía Orders → tarjetas de prueba). Confírmalas en el panel; pueden cambiar.
3. Para **OXXO / SPEI** en prueba: se genera la ficha o la CLABE; el pedido queda pendiente y no se cancela mientras la ficha esté vigente (24 h).
4. Revisa **Administración → Diagnóstico → Bitácora**: cada aviso de pago y cada correo aparece ahí, con el motivo si algo falló.

## 3. Pasar a producción (lo hace la dueña)

Mercado Pago exige verificación de identidad para ver las credenciales productivas, por eso este paso es manual.

1. En el panel de Mercado Pago, aplicación de la tienda → **Credenciales de producción** (pedirá verificación).
2. En Vercel → Settings → Environment Variables (entorno *Production*) reemplaza:
   - `MP_ACCESS_TOKEN` → Access Token de producción (`APP_USR-…`)
   - `MP_PUBLIC_KEY` → Public Key de producción (`APP_USR-…`)
   - `MP_WEBHOOK_SECRET` → Clave secreta del **Modo productivo** (paso 1, pestaña productivo)
3. Vercel → Deployments → el último → **Redeploy** (para que tome las variables).
4. **Administración → Diagnóstico**: Mercado Pago debe decir **producción**.
5. Compra real de prueba con un libro de $1 y revisa: pago aprobado, correo al cliente y al Gmail de la tienda, factura y guía. Después reembolsa ese pago desde Mercado Pago y elimina el libro.

## 4. Si algo falla

La bitácora de **Diagnóstico** dice en qué paso se quedó. Las causas más comunes:

- «Firma inválida»: `MP_WEBHOOK_SECRET` es de otro modo que el Access Token.
- «rechazó MP_ACCESS_TOKEN»: clave equivocada, de otra cuenta o de otro modo.
- «PAGO DUPLICADO»: el cliente pagó dos veces (por ejemplo, tarjeta y además la ficha de OXXO). Reembolsa el segundo pago desde Mercado Pago.
- Apple Pay / PayPal: no se ofrecen; Mercado Pago no los habilita en este tipo de integración.
- **Cuenta de Mercado Pago** como medio de pago usa una preferencia de Checkout Pro; si falla, el resto de medios sigue disponible y la bitácora lo indica.

## Rotar claves

Si una clave se expone: en Mercado Pago → Credenciales → **Renovar**; pega la nueva en Vercel y redepliega. La clave secreta del webhook se renueva en Webhooks → Clave secreta → Restablecer.
