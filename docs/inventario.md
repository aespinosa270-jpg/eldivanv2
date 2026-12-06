# App de inventario con escáner

Pantalla para el teléfono en **`/administracion/inventario`**. Pide la misma sesión del administrador
y se puede instalar como app.

## Instalarla en Android

1. Abre `https://<dominio>/administracion/inventario` en **Chrome** y entra con el usuario del admin.
2. Menú ⋮ → **Agregar a la pantalla principal** (o «Instalar app»). Queda como «Inventario», con el ícono del diván.
3. La primera vez que toques «Escanear con la cámara», Chrome pide permiso para la cámara: acéptalo.

La lectura con cámara usa el detector de códigos integrado en Chrome para Android. No necesita ninguna librería.
En iPhone o Firefox no existe ese detector. Ahí se usa un **lector Bluetooth tipo pistola**, que escribe el código en el
campo «ISBN, código o título» y lo envía con Enter, o se captura el ISBN a mano.

## Uso

| Modo | Qué hace con las existencias |
|---|---|
| **Entrada** | Suma al inventario lo que llegó. |
| **Salida a congreso** | Resta del inventario principal en el momento de registrarla. Así la tienda y Mercado Libre no venden lo que va en la caja. |
| **Regreso** | Suma de nuevo lo que volvió de un congreso. No deja regresar más de lo que salió. |
| **Consulta** | Solo muestra existencias, precio y cuántas piezas siguen en congresos abiertos. |

- Cada escaneo agrega +1 al lote. Las cantidades se pueden ajustar y las líneas se pueden quitar. El lote se registra con
  «Registrar…» y luego «Confirmar». Se aplica **todo o nada**: si una línea no se puede (por ejemplo, sacar más de lo que hay),
  no se aplica ninguna y se marca la línea con el problema.
- **Código que no está en el catálogo:** el botón «Dar de alta el libro» abre la ficha nueva en Administración con el ISBN
  ya escrito. Nunca se crea ni publica un libro automáticamente.
- **Congresos** (pestaña Congresos):
  - Se crean con nombre y fechas.
  - El detalle muestra, por libro, cuántos se llevaron, cuántos regresaron y cuántos siguen allá.
  - Al **cerrar** el congreso, lo que no regresó queda como **vendido**, y se muestra el importe estimado a precio de cuando salió.
    Se puede reabrir si hubo un error.
- **Historial** (pestaña Historial): cada movimiento con fecha, cantidad, existencias resultantes, congreso y nombre del teléfono.
  Se descarga en **CSV** (abre bien en Excel, con acentos).

## Garantías

- **Sin sobreventa ni piezas perdidas:** cada lote usa la misma concurrencia optimista que los pedidos. Si alguien compra en
  línea mientras escaneas, el lote se repite con datos frescos. Las existencias nunca bajan de cero.
- **Sin duplicados:** cada lote lleva una clave única generada en el teléfono. Si se reenvía (corte de red, doble toque),
  el servidor devuelve el resultado original y no lo aplica dos veces.
- **Sin señal:**
  - El lote escaneado y la cola de envíos se guardan en el teléfono. Se reintentan solos al volver la conexión y cada 30 s.
  - Los libros ya escaneados antes en ese teléfono se reconocen sin conexión.
  - Un libro nuevo sí necesita conexión para identificarse.
  - La pantalla tiene que haberse abierto con conexión, porque no hay modo totalmente fuera de línea.
- Después de cada lote se sincronizan existencias con Mercado Libre (si está conectado). Tras entradas y regresos se avisa a
  quien pidió aviso de reposición.
- Cada lote queda también en Administración → Diagnóstico (fuente «inventario»).

## Técnico

- Tablas:
  - `eldivan_inventory_batches`: lotes, uno por clave.
  - `eldivan_inventory_moves`: historial de solo inserción.
  - `eldivan_congresses`.
  - Índice por ISBN normalizado en `eldivan_books`.
  - Se crean solas en el primer uso.
- API (todas exigen sesión de admin):
  - `GET /api/admin/inventory/lookup?code=|q=`
  - `POST /api/admin/inventory/batch`
  - `GET|POST /api/admin/inventory/congresses`
  - `GET /api/admin/inventory/moves[?format=csv]`
- La cámara solo está permitida en esta ruta: el sitio la bloquea en el resto, vía `Permissions-Policy`.
- Necesita `DATABASE_URL`. Sin base de datos la pantalla permite consultar, pero no guarda lotes.

## Pendiente / decisiones

- Las ventas en el congreso se calculan como «llevados − regresados» al cerrar (decisión aprobada). Si después quieren
  registrar cada venta en el momento, se puede agregar un modo «Venta en congreso».
- Por ahora solo la cuenta de administración. Si se suman ayudantes, conviene un acceso propio solo para inventario.
