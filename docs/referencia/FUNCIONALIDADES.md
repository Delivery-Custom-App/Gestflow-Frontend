# Funcionalidades del Sistema Web — AUNARO

> **Última actualización:** 2026-12-28 — MrCasuela (arreglos de la auditoría de noviembre / #189: propina, boleta de la mesa, carrito guardado, cobro sin máquina, propinas en la caja, locales del dueño, contraseña, errores y conexión, menú en tablet)

Sistema de gestión para restaurantes y locales gastronómicos. Multi-local, multi-rol, con cobro con tarjeta vía MercadoPago Point. Este listado describe lo que **hoy** hace la web contra Backend V2 (rama Develop). Lo apagado se lista al final, en «Apagado o eliminado».

---

## Módulos principales

### 1. Punto de Venta — Restaurante (mesas)

Para locales con mesas (`sales_model = RESTAURANT`). Menú «POS Restaurante → Gestión de Mesas».

- **Grilla de mesas** con su estado (disponible / ocupada), números arriba (KPIs) y filtros. Se actualiza sola cada 30 segundos y al volver a la pestaña.
- **Crear, editar y dar de baja mesas**; las dadas de baja se ven aparte («Mesas dadas de baja») y se pueden reactivar.
- **Juntar mesas** en un grupo y **separarlas**; al cobrar la mesa principal, el grupo se libera.
- **Traspasar mesas** de un mesero a otro (si el traspaso sale a medias, se refresca y quedan solo las que fallaron).
- **Pedido por mesa**: agregar productos, ver e imprimir la **comanda** desde la mesa. La comanda solo lleva lo que se prepara en cocina; si el pedido no tiene platos de cocina, lo explica.
- **Cobro** en efectivo o con tarjeta (MercadoPago Point), con propina opcional (solo enteros y no mayor que el consumo). Si la mesa tiene dos pedidos, se cobran de a uno. La boleta la arma el backend con los datos del negocio; si no responde, se imprime una plantilla local.
- **Liberar mesa** sin cobrar, con motivo (cancela lo no cobrado).
- En restaurante, el encargado no abre pedidos: los abre el mesero con su turno.

---

### 2. Punto de Venta — Venta directa (mostrador)

Para locales al paso (`sales_model = AL_PASO`). Menú «Punto de venta → Venta directa».

- Listado de productos del local, **carrito** y cobro en un paso. El carrito sobrevive a una recarga de la pestaña (se guarda por local y turno).
- El stock **no bloquea** la venta: si el sistema tiene menos, se avisa que habrá que recontar y el faltante queda en el historial del stock.
- **Pedidos sin cobrar** del turno (ventas que fallaron o cobros que siguieron en la máquina), para cobrarlos o cancelarlos.
- Boleta generada por el backend e impresa desde el navegador.

---

### 3. Cobro con tarjeta (MercadoPago Point)

- El cobro se envía al lector físico apenas se elige «MercadoPago Point» (débito o crédito).
- La pantalla espera y consulta el estado cada 3 segundos; también confirma el webhook de MercadoPago en el backend.
- Mientras el cobro está en la máquina no se puede cobrar en efectivo, cancelar el pedido ni liberar la mesa, y el navegador avisa antes de recargar.
- Si cancelar no se puede (409), el cobro sigue vivo y se sigue esperando. Si no hay conexión para confirmar la cancelación, tampoco se da por cancelado: se avisa y se sigue esperando.
- Si el turno no tiene máquina de cobro, solo se ofrece efectivo.
- Idempotencia: los reintentos no duplican pedidos.

---

### 4. Turnos y caja

Ver el detalle en [`../proceso/PROCESO_CAJA_APERTURA_CIERRE.md`](../proceso/PROCESO_CAJA_APERTURA_CIERRE.md).

- Cada vendedor **inicia su turno** al entrar al punto de venta (sin efectivo inicial) y lo **termina** al irse. En restaurante elige con qué máquina POS cobra; si el local no tiene ninguna, inicia el turno solo para efectivo («Iniciar turno sin tarjeta»).
- **Caja y turnos** (Administración): abrir turnos de caja, registrar retiros, gastos e ingresos, supervisar (liberar máquina, forzar término) y **cerrar con arqueo** (conteo por billetes y monedas, nota si no cuadra, comprobante). El cierre, el comprobante y los resúmenes muestran las **propinas** por medio de pago. Un turno ya terminado se ve como «Terminado», no como abierto.
- **«La caja física manda»** (bandera `cajaFisicaManda`, apagada por defecto): el encargado o el dueño abre y cierra la caja física contando el efectivo y el cierre va en dos pasos. Avisa si una caja quedó abierta desde un día anterior, y los turnos viejos sin apertura se cierran desde su resumen.
- **Mis turnos**: el vendedor ve sus turnos y su resumen (solo lectura).
- **Mesas no cobradas** (o pedidos no cobrados, en al paso): lo que quedó sin cobrar al cerrar, filtrado por días.

---

### 5. Inventario

Menú «Inventario», en una sola sección con tres partes:

- **Resumen**: KPIs, por reponer, mermas de la semana, distribución del stock, «Hay que reponer» (con «Sumar unidades»), movimientos del día y los más vendidos.
- **Productos**: tabla con precio, costo, stock actual, mínimo, máximo, nivel crítico, valor total, estado (Óptimo / Bajo / Crítico) y **«En venta» por local**. Filtros con su cantidad, búsqueda y categoría. «Nuevo producto» y «Editar producto» con **precio de venta** aparte del costo; si el precio queda bajo el costo, se avisa sin bloquear. Historial del stock por producto.
- **Platos preparados**: tarjetas con precio, costo, margen y «En venta»; nuevo, editar y quitar del menú. No llevan stock por unidades.

---

### 6. Administración del local

- **Ventas**: ventas de hoy por medio de pago, tendencia de 7 días, top de productos, resumen del día de las cajas y **detalle de órdenes** cobradas (solo las de hoy), con boleta.
- **Caja y turnos** (ver módulo 4).
- **Mesas no cobradas**.
- **Fondo de emergencia** (bandera `fondoEmergencia`): monto fijo, saldo, gastos y reposiciones con fecha, correcciones e historial. Solo dueño y encargado escriben.

---

### 7. Dashboard

- **Dashboard del local**: ventas de hoy, de los últimos 7 días, ticket promedio, pedidos cancelados, totales de inventario por estado, ventas por día, comparativo semanal y distribución por medio de pago.
- **Inicio del dueño** (`/admin`): sus locales y los indicadores del negocio.

---

### 8. Máquinas POS y MercadoPago

- **Máquinas POS** (solo el dueño): máquinas agrupadas por local con su caja física, proveedor, terminal y ocupación; terminales que MercadoPago ve y AUNARO no («Sin registrar»), registrarlas en un local y moverlas de local.
- **Configurar POS**: administrar los lectores del local y ver si el negocio tiene la cuenta de MercadoPago conectada. La cuenta es una sola por negocio y se conecta (OAuth o token) y desconecta solo en **Máquinas POS**, que ve el dueño.
- **Vincular una caja física con MercadoPago Point** (ver [`../proceso/PROCESO_CAJA_MP_PAIRING.md`](../proceso/PROCESO_CAJA_MP_PAIRING.md)).

---

### 9. Usuarios y roles

| Rol (como se ve) | Qué hace |
|---|---|
| **Superadmin** | Plataforma completa (`/gestor/*`): negocios, resumen global, usuarios, auditoría y observabilidad. |
| **Admin Negocio** (dueño) | Todos sus locales: Inicio, Usuarios, Máquinas POS, Administración, Inventario, punto de venta. |
| **Admin** (encargado) | Un solo local asignado: Administración, Inventario, Usuarios de su local, punto de venta (en restaurante no vende). |
| **Empleado / Cajero** | Solo el punto de venta de su local (mesas o venta directa) y «Mis turnos». |

- Alta de usuarios con rol y local; cambio de contraseña obligatorio cuando corresponde. La contraseña nueva sigue la regla del backend (al menos 8 caracteres, una letra y un número, no de las más comunes, distinta de la actual) y se avisa antes de enviarla.
- Un Admin o un vendedor no puede entrar a otro local cambiando la URL (`LocalIdGuard`), y el dueño solo abre los suyos: otro id vuelve a «Inicio» (`/admin`) con «Ese local no existe o no es tuyo» (`OwnerLocalGuard`). Es defensa en el cliente; la autoridad real es el backend.

---

### 10. Gestión multi-local y plataforma (Superadmin)

Ver [`../manuales/MANUAL_GESTOR_NEGOCIOS.md`](../manuales/MANUAL_GESTOR_NEGOCIOS.md): negocios y sus locales, resumen global, usuarios de la plataforma, auditoría global y observabilidad.

---

### 11. Onboarding y configuración

- Tour guiado al primer ingreso, adaptado por rol (superadmin, dueño/encargado, vendedor). Hoy no hay botón para repetirlo.
- **Configuración**: nombre y apellido editables, cambio de contraseña.

---

## Apagado o eliminado

| Qué | Estado | Dónde se controla |
|---|---|---|
| Cocina (KDS) | Apagado; la comanda se ve desde la mesa | `kitchenView: false` |
| Recetas | Apagado; el inventario se lleva por unidades | `recipes: false` |
| RRHH (fichas, turnos, permisos) | Apagado por decisión de producto | `hrModule: false` |
| Proveedores | Apagado (falta en Backend V2) | `suppliers: false` |
| Pedidos / Compras semanales | Apagado (falta en Backend V2) | `weeklyPurchases: false` |
| Pagos divididos | Apagado (falta en Backend V2) | `splitPayments: false` |
| Cobro con tarjeta unificado (MercadoPago o Haulmer) | Apagado | `cobroTarjetaUnificado: false` |
| Rendiciones, gastos y transferencias, alertas, metas y bonos | Eliminados de la web (2026-09-13) | — |
| Impresoras configurables, Checkout Pro, promociones | No existen en la web | — |

Las banderas viven en `src/lib/v2Features.js`.

---

## Características técnicas y de experiencia

| Característica | Detalle |
|---|---|
| **Modo oscuro / claro** | Interruptor en la barra, guardado en el navegador |
| **Responsive** | Desktop, tablet y móvil. Bajo 1024 px el menú lateral es desplegable |
| **Carga rápida** | Code-splitting y lazy-loading por módulo |
| **Autenticación** | JWT de Backend V2 con renovación automática de sesión (el token de renovación vive solo en memoria). Una caída breve del servidor no cierra la sesión: se muestra «No hay conexión con el servidor» y se reintenta sola cada 10 segundos |
| **Errores** | Los errores de validación (422) se muestran en castellano y por campo; una página de error del proxy no se muestra tal cual. «Comprobar conexión» avisa si ya hay conexión |
| **Accesibilidad** | El error del login se anuncia a los lectores de pantalla |
| **Idempotencia** | Reintentos sin pedidos duplicados |
| **CSP y cabeceras** | Política de seguridad de contenido inyectada en el build de producción, con la huella del script inline calculada en cada build; nginx agrega cabeceras de seguridad (ver [`../seguridad/PROPUESTA_HEADERS_NGINX.md`](../seguridad/PROPUESTA_HEADERS_NGINX.md)) |
