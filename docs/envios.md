# Envíos con Skydropx y envío gratis

## Cómo funciona

1. **Cotización en el carrito**: con el código postal del cliente se cotiza en Skydropx usando el **peso y las medidas de cada libro** (ficha del libro en el panel). Si un libro no las tiene, se estima: 0.5 kg (`BOOK_WEIGHT_KG`) y 23 × 16 × 3 cm. Todo el pedido va en una caja.
2. **Sin cobertura**: si ninguna paquetería llega a ese C.P., el cliente lo ve en el carrito («Las paqueterías no tienen cobertura…») y queda registrado en *Diagnóstico*. Si Skydropx no responde a tiempo, se ofrece la tarifa fija (`SHIPPING_FLAT_RATE`) para no perder la venta; la guía se genera después.
3. **Cobro**: el precio del envío se vuelve a consultar a Skydropx en el servidor; nunca se confía en lo que manda el navegador.
4. **Guía automática al pagarse** (`SKYDROPX_AUTO_LABEL=on`): se compra con la paquetería y servicio que eligió el cliente (o la más barata si ya no está disponible). La tienda recibe un correo «Guía lista» con la etiqueta. Se descuenta del saldo de Skydropx.
5. **Reintentos**: si Skydropx falla, se reintenta solo (5 min, 30 min, 2 h, 6 h, 12 h y luego diario). Si rechaza los datos (dirección inválida, carta porte), se detiene, avisa por correo y el pedido muestra *Guía detenida* con el botón **Reintentar guía**.
6. **Rastreo**: el cron diario y cada visita del cliente a su pedido (máximo una vez por hora) consultan el envío:
   - En camino → pedido **Enviado** y correo «Tu pedido va en camino» con el número de guía.
   - Entregado → pedido **Entregado** (cuenta para el cupón de lealtad de cada 5 libros).
   - Incidencia → se marca en el pedido y en la bitácora para que la tienda contacte al cliente.
7. Las ventas de Mercado Libre se envían desde Mercado Libre, no aquí.

## Envío gratis

En **Administración → Promociones → Envío gratis**: activar y elegir el monto (por defecto $500).

- Se aplica **en el servidor** al crear el pedido, sobre el total de libros **ya con descuento de cupón** (sin contar el envío).
- Muestra la franja superior «Envío gratis en compras desde $500», la barra «Te faltan $X» en el carrito y el carrito lateral, y «Gratis» en las opciones de paquetería.
- La tienda paga la guía de esos pedidos.
- **Viene apagado**: falta confirmar con la dueña quién absorbe el costo y el monto.

## Poner las credenciales (lo hace la dueña)

1. Skydropx PRO → **Conexiones → API** → crear credenciales.
2. En Vercel: `SKYDROPX_CLIENT_ID`, `SKYDROPX_CLIENT_SECRET` y la dirección de origen completa (`SHIPPING_ORIGIN_*`, incluido teléfono y C.P.).
3. Confirmar con Skydropx o el contador los códigos de carta porte: `SKYDROPX_CONSIGNMENT_NOTE` (55101500, publicaciones impresas) y `SKYDROPX_PACKAGE_TYPE` (4G, caja de cartón).
4. Recargar saldo en Skydropx.
5. **Administración → Diagnóstico** debe mostrar Envíos en verde.
