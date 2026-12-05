# Facturación automática (CFDI 4.0 con Facturapi)

## Cómo funciona

1. Cuando Mercado Pago confirma un pago, la tienda timbra el CFDI en Facturapi **sin intervención**:
   - **Con datos fiscales** (el cliente capturó RFC, razón social, régimen, C.P. y uso): factura a su RFC.
   - **Sin datos fiscales**: factura a **PUBLICO EN GENERAL** (RFC `XAXX010101000`, régimen 616, uso S01) con la información global diaria que pide el SAT. Se puede desactivar con `FACTURAPI_PUBLIC_INVOICE=off`.
2. Conceptos:
   - Libros: clave SAT **60102300**, unidad H87 (pieza), **IVA exento**.
   - Envío: clave 78102200, unidad E48, **IVA 16 %**.
   - Descuentos (cupones) repartidos entre los libros para que la factura sume exactamente lo cobrado.
   - Forma de pago según el medio: 04 crédito, 28 débito, 01 efectivo (OXXO/ventanilla), 03 transferencia (SPEI y saldo MP). Método PUE.
3. La factura queda guardada en el pedido (UUID, serie y folio) y **Facturapi envía PDF y XML al correo del cliente**. El cliente también la descarga desde *Mi cuenta → pedido*, y la tienda desde *Administración → Pedidos*.
4. **Reintentos**: si Facturapi no responde, se reintenta solo a los 5 min, 30 min, 2 h, 6 h y 12 h; luego una vez al día (hasta 8 intentos). Cada intento queda en *Diagnóstico → Bitácora*.
5. **Datos rechazados por el SAT** (RFC inexistente, nombre o régimen que no coincide con la constancia): no se reintenta. La tienda recibe un correo y el pedido muestra *Factura detenida*. Corrige con el cliente y pulsa **Reintentar factura**.
6. **Nunca se duplica**: cada pedido usa una clave de idempotencia (`cfdi-<pedido>`); si un intento ya había timbrado, se recupera esa factura en vez de crear otra.
7. **Reembolsos**: si se reembolsa un pedido que ya tenía factura, la tienda recibe un aviso para cancelarla o emitir nota de crédito en Facturapi (decisión fiscal, no se hace sola).
8. Las ventas de Mercado Libre no se facturan aquí (las gestiona Mercado Libre).

## Poner la llave (lo hace la dueña)

1. En <https://dashboard.facturapi.io> abre la organización de la tienda → **Desarrolladores → Llaves de API**.
2. Copia la **llave secreta** (`sk_test_…` para probar, `sk_live_…` para producción) y pégala en Vercel como `FACTURAPI_KEY`. Redepliega.
3. Abre **Administración → Diagnóstico → Facturación**. Debe mostrar:
   - Razón social, **RFC**, régimen y C.P. del emisor.
   - **CSD cargado** y su fecha de vencimiento.
   - *Pasos pendientes en Facturapi*, si los hay (por ejemplo, firmar el manifiesto con la e.firma).
   Si dice **FALTA el CSD** o hay pasos pendientes, termínalos en el panel de Facturapi antes de vender.

## Pendiente con el SAT

La facturación se aprobó el 29 de octubre; queda pendiente que el SAT pida autorizar la vinculación. Mientras no aparezca en Diagnóstico como lista (CSD cargado y sin pasos pendientes), las facturas de producción fallarán y quedarán en reintento: no se pierden, se emitirán solas cuando la cuenta quede lista (o con *Reintentar factura*). **Estado al cierre de este bloque: sin verificar**, porque todavía no hay llave cargada.

## Decisiones para confirmar con el contador

| Tema | Valor actual | Cómo cambiarlo |
|---|---|---|
| IVA de libros | Exento | `FACTURAPI_BOOK_IVA=tasa0` si corresponde tasa 0 % |
| Clave SAT de libros | 60102300 | `FACTURAPI_BOOK_PRODUCT_KEY` |
| Ventas sin RFC | Una factura a público en general por pedido (global diaria) | `FACTURAPI_PUBLIC_INVOICE=off` si prefiere una factura global mensual hecha a mano |
| Envío | 78102200, IVA 16 % | `FACTURAPI_SHIPPING_PRODUCT_KEY` |
| Pago con saldo de Mercado Pago | Forma 03 | Avísanos si debe ser 06 (dinero electrónico) |
| Cliente que pide factura a su nombre después de comprar | Hay que cancelar la de público en general y emitir una nueva en Facturapi | Manual |
