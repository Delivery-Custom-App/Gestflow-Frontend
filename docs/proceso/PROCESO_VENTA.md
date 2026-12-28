# Proceso de Venta — Sistema Web (GestFlow POS)

> **Última actualización:** 2026-12-28 — MrCasuela (auditoría de noviembre / #189: carrito que sobrevive a la recarga, reglas de la propina, cobro sin máquina solo en efectivo, boleta de la mesa desde el backend, cobro de mesa sin 400, cancelación sin confirmar, sin regreso de Mercado Pago por enlace)
> (actualizar esta línea cada vez que se edite el documento)

> **Nota de alcance:** este documento describe el proceso de venta tal como lo implementa el **sistema web** (`Gestflow-Frontend`), que soporta ambos modelos de venta: mesas (`RESTAURANT`) y mostrador (`AL_PASO`). El backend detrás de este flujo es **Gestflow-Backend-V2** (FastAPI) — el repo legacy `Gestflow-backend` no está en uso. Existe una versión equivalente de este documento en `Gestflow-Backend-V2/docs/PROCESO_VENTA.md` (versión completa, incluye también la app móvil) y en `GestFLow_APPMovil/docs/PROCESO_VENTA.md` (recortada a lo que esa app implementa — solo mostrador, sin mesas).
>
> Las referencias `archivo:línea` sin prefijo corresponden a este repo (`Gestflow-Frontend`); se marca `[Backend]` lo que corresponde a `Gestflow-Backend-V2`.

---

## 1. Descripción del proceso

### 1.1 Objetivo

Permitir que un cajero o mesero registre la venta de productos a un cliente desde el POS web (mesas o mostrador), cobre esa venta (en efectivo o con tarjeta de débito o crédito vía MercadoPago Point, con propina opcional) y deje el inventario y la caja del local actualizados.

### 1.2 Actores

| Actor | Rol |
|---|---|
| **Cajero / Mesero** | Persona que opera el POS web, arma el pedido y cobra. |
| **Cliente** | Recibe el producto y paga (en efectivo o con tarjeta). No interactúa directamente con el sistema. |
| **Sistema Web** | Este frontend (`Gestflow-Frontend`) — POS de mesas y de mostrador. |
| **Backend V2** | API FastAPI (`Gestflow-Backend-V2`) — dueño de la lógica de negocio, estados de la orden, stock y caja. |
| **MercadoPago** | Pasarela de pago externa — terminal Point físico + webhook de confirmación. |

### 1.3 Precondiciones

- El local tiene definido su `sales_model`: `RESTAURANT` (atiende con mesas) o `AL_PASO` (venta de mostrador).
- Quien vende tiene **su propio turno abierto hoy** (ver [`PROCESO_CAJA_APERTURA_CIERRE.md`](PROCESO_CAJA_APERTURA_CIERRE.md)). Cada persona vende solo en su turno, nunca en el de otra. En un local `RESTAURANT` el encargado (rol Admin) no vende: los pedidos los abre el mesero con su turno.
- Los productos a vender están activos y habilitados para ese local.
- Si se va a cobrar con MercadoPago Point, el local tiene un dispositivo/terminal vinculado y con conexión OAuth vigente, y el turno tiene una máquina (en restaurante la elige el vendedor al iniciar su turno; al paso va anclada a la caja física). Si el turno no tiene máquina, la pantalla de cobro solo ofrece efectivo (auditoría B-08).

### 1.4 Resultado esperado

- La orden queda en estado `completed`.
- Se registra un ingreso en caja por el total de la orden.
- Si el producto vendido descuenta stock directo, el inventario del local se reduce en la cantidad vendida. Si el sistema tenía menos de lo vendido, la venta **no se bloquea**: el backend deja el stock en 0 y anota el faltante en el historial del stock (#147).
- Si el local es `RESTAURANT`, la mesa asociada queda liberada.
- El cliente recibe su producto; la boleta la arma el backend (`/orders/{id}/boleta`, con nombre y RUT del negocio, dirección del local, propina y medio de pago) y se imprime desde el navegador (bandera `receiptPrint`). Al cobrar una mesa, si el backend no responde, se imprime la plantilla local para no dejar a la mesa sin papel (auditoría B-06).

### 1.5 Alcance y fuera de alcance

**Dentro de alcance:** creación y cobro de una orden de venta desde el sistema web, ambos caminos (`RESTAURANT` y `AL_PASO`), ambos métodos de pago (efectivo y MercadoPago Point), propina, descuento de stock, liberación de mesa, pedidos que quedaron sin cobrar, errores esperables de cada paso.

**Fuera de alcance:** la app móvil (tiene su propia copia de este documento), el backend legacy `Gestflow-backend`, promociones/descuentos (no existen en la web), pagos divididos (bandera `splitPayments` apagada), cobro por enlace de Mercado Pago (checkout web: no existe en Backend V2; el regreso `/?mp_status=approved&mp_order_id=…` que cerraba el pedido como pagado sin consultar ningún pago se eliminó en la auditoría S-01, y el único cobro con tarjeta es Point), apertura/cierre de caja (ver [`PROCESO_CAJA_APERTURA_CIERRE.md`](PROCESO_CAJA_APERTURA_CIERRE.md)), pantalla de Cocina (bandera `kitchenView` apagada), recetas (bandera `recipes` apagada), gestión de inventario fuera del momento de venta, onboarding de locales/dispositivos MercadoPago.

---

## 2. Diagrama BPMN (Mermaid)

### 2.1 Cómo leer los diagramas

- `((...))` → **círculo**: evento de inicio/fin.
- `[...]` → **rectángulo**: actividad simple (una acción de una persona o un paso del sistema).
- `[[...]]` → **rectángulo de doble borde**: subproceso (tiene su propio detalle, sea en otro diagrama o en §3).
- `{...}` → **rombo**: gateway de decisión (compuerta exclusiva — el flujo toma una sola rama).
- `/.../` → **paralelogramo**: dato/entrada (no usado en los diagramas actuales; convención estándar de Mermaid si se agrega un nodo de este tipo a futuro).
- Los recuadros punteados (`-.->`) representan relaciones que ocurren "por fuera" del camino principal (ej. un webhook que llega en paralelo).
- Los `subgraph` agrupan actividades por actor/sistema, simulando los carriles (swimlanes) de un BPMN clásico — Mermaid no soporta swimlanes nativos.

### 2.2 Vista general

Gateway inicial según el `sales_model` del local. Ambos caminos convergen en el subproceso de cobro (ver §2.3), luego en el descuento de stock, y terminan liberando la mesa (solo `RESTAURANT`) o cerrando la venta (`AL_PASO`).

```mermaid
flowchart TD
    Start((Cliente llega / mesero atiende))
    Start --> GwModel{sales_model del local}

    subgraph LANE_REST["Camino RESTAURANT (mesa)"]
        direction LR
        R1[Seleccionar mesa disponible]
        R2["Construir pedido:
        agregar productos"]
        R3["Abrir comanda
        (se ve e imprime desde la mesa)"]
        R4["Cobrar: la web recorre
        open → preparing → ready
        si el backend lo exige"]
        R1 --> R2 --> R3 --> R4
    end

    subgraph LANE_ALPASO["Camino AL_PASO (mostrador)"]
        direction LR
        P1[Explorar catálogo]
        P2[Armar carrito]
        P3["Crear orden al cobrar
        (carrito → orden real)"]
        P1 --> P2 --> P3
    end

    GwModel -->|RESTAURANT| R1
    GwModel -->|AL_PASO| P1

    R4 --> Cobrar[["Subproceso: Cobrar
    ver Diagrama 2.3"]]
    P3 --> Cobrar

    Cobrar --> GwStock{stock_deduction_mode del producto}
    GwStock -->|DIRECT_STOCK| Deduct["Descuenta stock del local
    (bloqueo de fila en el backend)"]
    GwStock -->|RECIPE_BASED| Gap[["Producto que se prepara:
    no lleva stock por unidades
    (sin descuento de ingredientes)"]]

    Deduct --> Ingreso[Registra ingreso en caja]
    Gap --> Ingreso

    Ingreso --> GwLiberar{sales_model}
    GwLiberar -->|RESTAURANT| Liberar["Liberar mesa
    PATCH /mesas/{id} status=available
    (si era el último pedido de la mesa)"]
    GwLiberar -->|AL_PASO| Boleta[Imprimir boleta / cerrar venta]

    Liberar --> End((Orden completed))
    Boleta --> End
```

### 2.3 Zoom — subproceso de cobro

Ambos caminos del diagrama anterior desembocan aquí. Antes de elegir el método, el cajero puede sumar una propina (opcional: sin propina, un porcentaje o un monto). Luego elige método de pago; efectivo se resuelve en un solo paso, MercadoPago Point involucra un ida-y-vuelta con la terminal física y una confirmación asíncrona (webhook) que corre en paralelo al sondeo (polling) del frontend.

```mermaid
flowchart TD
    In(["Entrada: orden con total > 0
    (desde Diagrama 2.2)"]) --> GwMethod{Método elegido por el cajero}

    subgraph LANE_CASH["Efectivo"]
        direction LR
        C1[Cajero ingresa monto recibido]
        C2["App calcula el vuelto
        (SOLO en pantalla del cajero,
        NUNCA se envía ni se guarda
        en el servidor)"]
        C3["PATCH /orders/{id}
        status=completed
        payment_method=cash"]
        C1 --> C2 --> C3
    end

    subgraph LANE_POINT["MercadoPago Point (tarjeta)"]
        direction LR
        M1["POST /payments/point/orders/{id}/charge"]
        M2["Polling: GET .../status
        cada 3s, hasta que el backend
        avisa que el cobro venció"]
        M3{Resultado}
        M4["Orden se completa sola
        (open→preparing→ready→completed
        en RESTAURANT, o directo en AL_PASO)"]
        M5["Cajero cancela: DELETE .../charge
        (si responde 409, el cobro sigue
        vivo y se sigue esperando)"]
        M1 --> M2 --> M3
        M3 -->|APROBADO| M4
        M3 -->|"RECHAZADO / CANCELADO / EXPIRADO"| Reintentar[Vuelve a elegir método]
        M2 -. cajero puede cancelar .-> M5
        M5 --> Reintentar
    end

    subgraph LANE_MP["MercadoPago (externo)"]
        direction LR
        W1[Terminal Point procesa el pago]
        W2["Webhook al backend
        (confirma en paralelo al polling)"]
        W1 --> W2
    end

    GwMethod -->|Efectivo| C1
    GwMethod -->|Point| M1
    M1 -. dispara cobro en .-> W1
    W2 -. también puede marcar aprobado .-> M4

    C3 --> Out(["Salida: orden completed
    (continúa en Diagrama 2.2)"])
    M4 --> Out
```

**Sobre la carrera webhook-vs-polling:** el webhook de MercadoPago (procesado en el backend) y el polling de este frontend son dos caminos independientes que intentan confirmar el mismo pago. El que llegue primero marca la orden como `completed`; el que llega después no tiene efecto. Esto es intencional: si el webhook se demora o falla, el polling igual completa la orden; si el polling se corta (el cajero cierra la pestaña), el webhook la completa igual en segundo plano.

---

## 3. Detalle de actividades

### 3.1 Camino RESTAURANT (mesa)

| Actividad | Qué hace el usuario/sistema | Componente técnico | API / Evento | Datos principales |
|---|---|---|---|---|
| Seleccionar mesa | El mesero ve las mesas del local y elige una disponible | `MesaWorkspace.jsx` | `GET /mesas?local_id=`, `GET /mesas/{id}` | `mesas.id`, `nombre`, `status` |
| Construir pedido | El mesero agrega productos al pedido de la mesa, uno por uno. Cada envío lleva una clave de idempotencia (`Idempotency-Key`) que se renueva al cambiar el carrito | `handleAgregarAlPedido` en `MesaWorkspace.jsx`; `[Backend]` `OrderService.add_item` | `POST /orders` (primera vez), `POST /orders/{id}/items` (siguientes) | `orders.local_id/caja_id/mesa_id/source`, `order_items.product_id/quantity`. El **precio siempre lo calcula el servidor** desde el catálogo — nunca se confía en el precio que manda el cliente. |
| Comanda | Desde la mesa se abre la comanda del pedido: se ve en pantalla y se imprime desde el navegador (bandera `comandas`). La pantalla de Cocina está apagada (`kitchenView: false`) | `ComandaActions.jsx` | `GET /orders/{id}/comanda` | ítems del pedido |
| Mesa con dos pedidos | Si dos equipos abrieron la mesa a la vez quedan dos pedidos activos: la pantalla lo avisa y «Cobrar» los cobra de a uno, cada uno por su monto. La mesa se libera recién con el último (#156) | `MesaWorkspace.jsx` | — | pedidos activos de la mesa |
| Boleta al cobrar | Tras cobrar la mesa se imprime la boleta que arma el backend. Si el backend no responde, se imprime la plantilla local con los datos de la mesa (auditoría B-06) | `imprimirBoletaDelPedido` en `MesaWorkspace.jsx` → `getBoleta`, `ticketPrint.js` | `GET /orders/{id}/boleta` | datos del negocio y del local, ítems, propina, medio de pago |
| Liberar mesa sin cobrar | «Liberar mesa» deja registro con motivo y cancela los pedidos abiertos sin cobrar. Se bloquea mientras hay un cobro con tarjeta en la máquina (#160) | `LiberarMesaModal.jsx` → `liberarMesa` | `POST /mesas/{id}/liberar` | `motivo` |

### 3.2 Camino AL_PASO (mostrador)

| Actividad | Qué hace el usuario/sistema | Componente técnico | API / Evento | Datos principales |
|---|---|---|---|---|
| Explorar catálogo | El cajero ve los productos disponibles del local, con su stock | catálogo de mostrador | `GET /products`, `GET /local-products`, `GET /categories` | `products`, `local_products.is_active/price`, stock del local |
| Armar carrito | El cajero suma/resta cantidades de cada producto (carrito local, sin llamadas al backend). El stock no bloquea la venta: si el sistema tiene menos, solo se avisa que habrá que recontar (#147). El carrito sobrevive a una recarga de la pestaña: se guarda en `sessionStorage` por local y turno, así que otro turno empieza con su propio carrito. No pasa a otra pestaña ni sobrevive a cerrarla (auditoría C-07) | `VentaDirectaView.jsx`, `useCarritoGuardado.js` | — | cantidades por producto, en `sessionStorage` con clave `gestflow-carrito:<local>:<turno>` |
| Crear orden (al cobrar) | Al presionar "Cobrar", el carrito completo se convierte en una orden real de una sola vez — a diferencia de RESTAURANT, aquí la orden no existe hasta este momento. Si un producto falla, el pedido recién creado se cancela y el reintento va con una clave nueva (#159) | `handleCobrar` en `VentaDirectaView.jsx`; `[Backend]` `OrderService.create` + `add_item` | `POST /orders` (`source='mostrador'`, `mesa_id=null`), `POST /orders/{id}/items` por cada línea del carrito | `orders.local_id/caja_id/source`, `order_items.product_id/quantity` |
| Pedidos sin cobrar | Venta directa lista los pedidos del turno que quedaron sin cobrar (por ejemplo, una venta que falló o un cobro con tarjeta que siguió en la máquina) para cobrarlos o cancelarlos. Mientras existan, no dejan terminar el turno (#159) | `VentaDirectaView.jsx` → `listPedidosSinCobrarDelTurno` | pedidos abiertos del turno | — |

### 3.3 Subproceso de cobro (compartido por ambos caminos)

| Actividad | Qué hace el usuario/sistema | Componente técnico | API / Evento | Datos principales |
|---|---|---|---|---|
| Abrir cobro | Con la orden ya creada, se abre la pantalla de cobro. Si la máquina ya tiene el cobro con tarjeta de ese pedido (se recargó la página u otra tablet lo envió), vuelve directo a la espera y no ofrece Efectivo (#160). Si el turno del vendedor no tiene máquina de cobro, no se ofrece la tarjeta: «Tu turno no tiene máquina de cobro: solo puedes cobrar en efectivo.» Si no se pudo consultar las máquinas, se ofrece igual y el backend explica (auditoría B-08) | `MercadoPagoModal.jsx`, `maquinasCobro.js` | `GET /payments/point/orders/{id}/status`, máquinas del local | `order.total`, `order.id`, máquina del turno |
| Propina | Opcional: «Sin propina», un porcentaje o un monto. Se muestra «Consumo + propina = total». El monto acepta solo números enteros, y una propina mayor que el consumo bloquea el cobro con «La propina no puede ser mayor que el consumo: revísala.» (auditoría B-15). Con propina, la ventana explica a dónde va: «En efectivo, la propina queda en la caja y se suma al cierre. Con tarjeta, se cobra en la máquina.» (B-02) | `MercadoPagoModal.jsx` | viaja con el cobro | monto de propina |
| Cobro en efectivo | El cajero ingresa el monto recibido; la app calcula y muestra el vuelto. En una mesa, la pantalla conoce el estado del pedido y lo lleva antes por los estados que faltan (`preparing`, `ready`), así el cobro no empieza con un error 400 (auditoría C-03) | `handleConfirmCash` en `MercadoPagoModal.jsx` → `completeOrderCash` en `salesApi.js` | `PATCH /orders/{id}` con `status=completed`, `payment_method=cash` | `orders.payment_method='cash'`. El monto recibido y el vuelto **no se envían al servidor** (ver §6.1). |
| Cobro con Point — enviar cobro | El sistema envía el cobro a la terminal física apenas se elige el método (débito o crédito en el lector). El monto lo pone el servidor (total + propina) | `handleSendToTerminal` → `cobroTarjeta.js`; `[Backend]` `create_point_charge` | `POST /payments/point/orders/{id}/charge` | `terminal_id`, `orders.payment_method='MERCADOPAGO_POINT'` |
| Cobro con Point — esperar confirmación | La pantalla muestra "Esperando que el cliente pase la tarjeta..." y consulta el estado cada 3 segundos. Mientras espera, avisa antes de recargar o cerrar la pestaña, y «Cancelar orden» / «Liberar mesa» quedan bloqueados (#160) | `MercadoPagoModal.jsx`; `[Backend]` `get_point_order_status` | `GET /payments/point/orders/{id}/status`, cada 3s hasta que el backend marca el cobro como vencido (`point_charge_expired`) | estado del cobro (pendiente/aprobado/rechazado/cancelado/expirado) |
| Cobro con Point — confirmación asíncrona | MercadoPago notifica el resultado del pago de forma independiente al polling | `[Backend]` webhook | `POST /payments/point/webhook` (en el backend) | `payment_id` de MercadoPago |
| Cobro con Point — cancelar | El cajero cancela un cobro que quedó pendiente (cliente se arrepintió, terminal no responde, etc.). Si el backend responde 409 (el cobro ya está en curso en la terminal), la pantalla lo avisa y **sigue esperando** (#131). Sin conexión, con un 5xx o con un 429 tampoco se da por cancelado: avisa que no se pudo confirmar y sigue esperando el pago (auditoría C-02). Un 404 (ya no había cobro) cuenta como cancelado. «Ya lo cancelé en la máquina» vuelve a consultar | `MercadoPagoModal.jsx` → `cancelarCobroEnTerminal`; `[Backend]` `cancel_point_charge` | `DELETE /payments/point/orders/{id}/charge` | estado del cobro pasa a cancelado |

### 3.4 Descuento de stock (compartido, automático — ocurre en el backend)

| Actividad | Qué hace el usuario/sistema | Componente técnico | API / Evento | Datos principales |
|---|---|---|---|---|
| Descontar stock directo | Al completarse la orden, se descuenta automáticamente el stock de los productos con descuento directo. Si no alcanza, el stock queda en 0 y el faltante se anota en el historial del stock (#147) | `[Backend]` `OrderService._deduct_stock_for_order` | Disparado internamente por el mismo `PATCH /orders/{id}` que completa la orden | stock del local, con bloqueo de fila para evitar carreras entre dos ventas simultáneas del mismo producto |
| (No aplica) producto que se prepara | Un producto `RECIPE_BASED` se vende igual, pero no descuenta ingredientes — ver §6.2 | `[Backend]` mismo método, rama que omite el producto | — | sin efecto en el inventario |
| Registrar ingreso en caja | Se registra el monto cobrado como ingreso de la caja | `[Backend]` mismo `PATCH /orders/{id}` | efecto colateral | monto, método de pago |
| Liberar mesa (solo RESTAURANT) | Si era el último pedido de la mesa, vuelve a estar disponible; si la mesa estaba juntada con otras, el grupo se separa | `handlePaymentSuccess` → `setMesaLibre`, `liberarGrupoAlCobrar` | `PATCH /mesas/{id}` con `status=available` | `mesas.status` |

---

## 4. Errores y excepciones

| Error | Causa | Qué ve el usuario | Cómo responde el sistema |
|---|---|---|---|
| Transición de estado inválida | Se intenta pasar la orden a un estado que no está permitido desde el estado actual (ej. saltar directo a `completed` en una mesa sin pasar por `preparing`/`ready`) | Nada, si se resuelve solo | En una mesa, la pantalla recorre antes los estados que faltan, así que el 400 no aparece; si la cocina ya había avanzado el pedido, ese paso se salta (auditoría C-03). Si no se conoce el estado, se intenta completar y, ante el 400 por «transición inválida» (`err.status`), se recorren los estados intermedios y se reintenta |
| Stock insuficiente | El sistema tiene menos stock que lo vendido | Venta directa avisa que habrá que recontar | La venta **no se bloquea** (#147): el backend deja el stock en 0 y anota el faltante en el historial |
| Orden no encontrada | Se referencia una orden que no existe o ya no es visible para el usuario actual | La orden no aparece / error genérico | El backend responde 404 |
| Sin turno propio | Quien vende no tiene su turno abierto hoy | Al entrar al punto de venta se le pide «¿Iniciar turno?»; si igual intenta crear la orden: "No hay caja abierta en este local. Abre una caja antes de vender." | Se rechaza la operación antes de crear/cobrar la orden |
| Encargado de restaurante abre un pedido | En restaurante los pedidos los abre el mesero con su turno | "En un restaurante los pedidos los abre el mesero con su turno: el encargado no abre pedidos." | 403, antes de llamar al backend |
| Clave de reintento ya usada | Se reintenta con otros datos una operación ya enviada | "Esta operación ya se había enviado con otros datos. Vuelve a intentarlo: se enviará como una nueva." | 409; la clave se renueva |
| Agregar ítem a orden cerrada | Se intenta sumar un producto a una orden ya completada o cancelada | No debería ocurrir desde la UI normal (los botones de agregar se deshabilitan) | El backend rechaza la operación |
| Propina mayor que el consumo | Se escribió una propina mayor que el consumo (casi siempre un cero de más) | "La propina no puede ser mayor que el consumo: revísala." | El botón de cobrar queda deshabilitado hasta corregirla (auditoría B-15) |
| Monto insuficiente en efectivo | El monto ingresado por el cajero es menor al total de la orden | "El monto recibido debe ser al menos $X" | Se bloquea antes de llamar al backend — no se genera ninguna solicitud |
| Pago con Point rechazado | La terminal informa que el pago fue rechazado | "Pago rechazado por la terminal. Puedes intentar de nuevo." | Vuelve a la pantalla de selección de método de pago |
| Cobro Point vencido | El backend marca el cobro como vencido (`point_charge_expired`) sin confirmación de pago | "No detectamos el pago en la terminal. Verifica que cobraste exactamente $X y vuelve a enviar el cobro." | Deja de sondear (polling) y vuelve a selección de método |
| Cobro Point cancelado durante la espera | El cajero cancela manualmente un cobro pendiente | Vuelve a la pantalla de selección, sin mensaje de error | Si el backend responde 409 (el cobro sigue vivo en la terminal), la pantalla no lo da por cancelado: avisa y sigue esperando el resultado |
| Cancelación sin confirmar | Se cancela un cobro con tarjeta, pero no hay conexión o el servidor responde 5xx/429 | "No se pudo confirmar la cancelación (sin conexión o el servidor no respondió). El cobro puede seguir en la máquina: revísala; seguimos esperando el pago." | Sigue esperando el pago; no vuelve a ofrecer Efectivo (auditoría C-02) |
| Cobro todavía en la máquina | Se pulsa «Ya lo cancelé en la máquina» pero el lector sigue con el cobro | "La máquina todavía tiene el cobro activo. Cancélalo en el lector o espera a que venza (16 minutos)." | Sigue esperando |
| Orden cancelada durante el cobro | La orden fue cancelada (por otro usuario u otro proceso) mientras se esperaba el pago | "La orden fue cancelada durante el cobro." | Deja de sondear (polling) |

---

## 5. Trazabilidad: Actividad BPMN → Componente técnico → API/Evento → Datos

| Actividad BPMN | Componente técnico | API / Evento | Datos involucrados |
|---|---|---|---|
| Determinar `sales_model` del local (gateway inicial) | redirección según tipo de local | resuelto al crear la orden | `locals.sales_model` (`RESTAURANT` \| `AL_PASO`) |
| Seleccionar mesa | `MesaWorkspace.jsx` | `GET /mesas`, `GET /mesas/{id}` | `mesas.id`, `nombre`, `status` |
| Construir pedido — RESTAURANT | `handleAgregarAlPedido` | `POST /orders`, `POST /orders/{id}/items` | `orders.*`, `order_items.product_id/quantity/unit_price` |
| Avanzar estado al cobrar (RESTAURANT) | `completeOrder` en `salesApi.js` (con el estado del pedido recorre antes los que faltan; sin él, ante un 400 por transición inválida recorre los intermedios) | `PATCH /orders/{id}` | `orders.status` (`open`→`preparing`→`ready`→`completed`) |
| Comanda | `ComandaActions.jsx` | `GET /orders/{id}/comanda` | ítems del pedido |
| Crear orden — AL_PASO (carrito → orden de una vez, al cobrar) | `handleCobrar` en `VentaDirectaView.jsx` | `POST /orders` (`source='mostrador'`), `POST /orders/{id}/items` | `orders.*`, `order_items.product_id/quantity` |
| Abrir cobro | `MercadoPagoModal.jsx` | — | `order.total`, `order.id` |
| Cobro en efectivo | `handleConfirmCash` → `completeOrderCash` | `PATCH /orders/{id}` `status=completed&payment_method=cash` | monto recibido (solo cliente, no se envía) |
| Cobro Point — enviar a terminal | `handleSendToTerminal` | `POST /payments/point/orders/{id}/charge` | monto, `terminal_id` |
| Cobro Point — sondeo de estado | `MercadoPagoModal.jsx` (cada 3s) | `GET /payments/point/orders/{id}/status`, hasta que el cobro vence | estado del cobro |
| Cobro Point — cancelar cobro pendiente | `cancelarCobroEnTerminal` | `DELETE /payments/point/orders/{id}/charge` | estado del cobro pasa a cancelado (o sigue vivo, si responde 409) |
| Pedidos sin cobrar del turno | `VentaDirectaView.jsx` → `listPedidosSinCobrarDelTurno` | pedidos abiertos del turno | — |
| Descuento de stock (DIRECT_STOCK) | `[Backend]` | disparado por el `PATCH /orders/{id}` que completa la orden | stock del local |
| Registrar ingreso en caja | `[Backend]` | efecto colateral del `PATCH /orders/{id}` | monto, método de pago |
| Boleta al cobrar (RESTAURANT) | `imprimirBoletaDelPedido` en `MesaWorkspace.jsx` | `GET /orders/{id}/boleta` (respaldo: plantilla local) | datos del negocio, ítems, propina, medio de pago |
| Liberar mesa (solo RESTAURANT) | `handlePaymentSuccess` → `setMesaLibre` | `PATCH /mesas/{id}` `status=available` | `mesas.status` |

---

## 6. Brechas funcionales conocidas

- [ ] **6.1 — El vuelto en efectivo no se persiste en el servidor.** El monto recibido y el cambio calculado se muestran solo en la pantalla del cajero. El `PATCH` que completa la orden solo envía `status` y `payment_method='cash'` — el backend no guarda cuánto efectivo recibió el cajero ni cuánto vuelto dio. **Implicación:** hoy no hay forma de auditar montos de efectivo recibidos después del hecho.

- [ ] **6.2 — Los productos que se preparan (`RECIPE_BASED`) no descuentan ingredientes al vender.** Solo se descuenta inventario para productos con descuento directo. Hoy es una decisión de producto: el inventario se lleva por unidades y Recetas está apagado (bandera `recipes`). Un producto que se prepara se vende igual; el backend solo omite el descuento de ingredientes.

---

## 7. Referencias de archivo

**Este repo** (`Gestflow-Frontend`):
- `src/routes/AuthenticatedRoutes.jsx` — rutas del POS.
- `src/components/pos/MesaWorkspace.jsx` — flujo de mesa (agregar ítems, comanda, cobrar, liberar).
- `src/components/pos/VentaDirectaView.jsx` — flujo de mostrador y pedidos sin cobrar.
- `src/components/pos/MercadoPagoModal.jsx` — modal de cobro compartido (propina, efectivo y Point).
- `src/components/pos/ComandaActions.jsx`, `src/components/pos/LiberarMesaModal.jsx`.
- `src/lib/cobroTarjeta.js` — envío, consulta y cancelación del cobro con tarjeta.
- `src/hooks/useCarritoGuardado.js` — carrito de venta directa guardado por local y turno.
- `src/lib/salesApi.js` — capa de adaptación hacia Backend V2.
- `src/lib/apiClient.js` — cliente HTTP base.

**Backend** (`Gestflow-Backend-V2`, repo separado — ver su `docs/PROCESO_VENTA.md` para el detalle completo del lado servidor):
- `app/services/orders.py` — transiciones de estado, cobro, descuento de stock.
- `app/api/routes/mp_point_charging.py` — cobro, sondeo, cancelación y webhook de MercadoPago Point.
