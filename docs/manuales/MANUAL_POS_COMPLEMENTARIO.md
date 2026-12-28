# Manual — POS Complementario (Cocina, Reportes)

> **Última actualización:** 2026-12-27 — MrCasuela (Cocina apagada, Reportes funciona con /reports, sin la pantalla Registrar producto)
> (actualizar esta línea cada vez que se edite el documento)

> **A quién sirve:** pantallas operativas alrededor del POS que **no** están cubiertas en [`../proceso/PROCESO_VENTA.md`](../proceso/PROCESO_VENTA.md) (ese documento cubre solo venta + cobro). Rutas bajo `/local/:localId/pos/*`.
>
> Backend: **Gestflow-Backend-V2**.
>
> **⚠️ Estado actual:** **Cocina está apagada** por decisión de producto (bandera `kitchenView: false`): no tiene ítem en el menú ni ruta. **Reportes POS funciona** contra Backend V2, pero no tiene ítem en el menú: se abre escribiendo su dirección. La pantalla «Registrar producto rápido» que describía la versión anterior de este manual **ya no existe**: los productos se crean en Inventario → Productos.

---

## 1. Cocina (KDS — Kitchen Display System) — apagada

**Ruta:** `/local/:localId/pos/cocina`, **solo con la bandera `kitchenView` encendida** (`src/lib/v2Features.js`). Con la bandera apagada (hoy) no hay ítem «Cocina» en el menú (`AppShell.jsx`, `pos-kitchen`) ni ruta: quien escribe la dirección cae en el inicio de su rol. El código se conserva; para retomarla basta poner la bandera en `true`.

**Mientras tanto:** la comanda de cada pedido se ve e imprime desde la mesa (`ComandaActions` en `MesaWorkspace`, `GET /orders/{id}/comanda`, bandera `comandas`).

**Qué es (si se enciende):** una pantalla de cola de comandas para la cocina — muestra cada orden con su estado y un cronómetro, para que el personal de cocina sepa qué preparar y en qué orden.

**Cómo se usa (si se enciende):**
1. Cada orden aparece como una tarjeta agrupada por estado: **Nueva Orden** (pendiente), **En Cocina** (en preparación), **Demorada** (en preparación hace más de 20 minutos), **Lista**.
2. El cronómetro de cada tarjeta arranca cuando la orden pasa a "En Cocina" — a los 13 minutos la barra se pone amarilla, a los 20 minutos roja y la tarjeta pasa a "Demorada".
3. Desde la tarjeta, el personal marca el avance de la orden (ej. pasar de "En Cocina" a "Lista").
4. Las órdenes "Listas" se pueden buscar/filtrar; después de 2 minutos en ese estado, se ocultan solas de la vista principal para no saturar la pantalla.
5. La lista se actualiza sola cada 30 segundos (no hace falta recargar la página).

**Ficha técnica:** componente `src/components/pos/KitchenDisplay.jsx`, montado dentro de `POSModule.jsx` cuando la ruta termina en `/cocina`. Hook `useKitchenOrders` (`src/hooks/useKitchenOrders.js`, polling cada 30s). Endpoints: `GET /orders` + `GET /orders/{id}/items` (listar), `PATCH /orders/{id}` (cambiar estado — mismas transiciones `open→preparing→ready→completed` de [`../proceso/PROCESO_VENTA.md`](../proceso/PROCESO_VENTA.md)). Datos: `orders.status`, `orders.updated_at` (usado como inicio del cronómetro de cocción).

---

## 2. Reportes POS

**Ruta:** `/local/:localId/pos/reportes`. **Rol:** Superadmin, Owner, Admin (no workers). **No tiene ítem en el menú lateral:** se llega escribiendo la dirección.

**Qué es:** estadísticas rápidas de ventas del local del **mes en curso** (desde el día 1 hasta hoy): el producto más vendido, el total vendido con la cantidad de órdenes completadas, y un top 5 de productos con sus unidades e ingresos.

**Cómo se usa:** pantalla de solo lectura — una tarjeta con el producto más vendido, otra con las ventas del período y una lista con los 5 productos más vendidos, con una barra que compara cada uno contra el primero. El botón de guía («Guía — Reportes POS») explica cada bloque. Si no hay ventas en el mes, se ve vacía.

**Ficha técnica:** componente `src/components/pos/ReportesPage.jsx`, hook `useReportesPOS` (`src/hooks/useReportesPOS.js`), que usa `getSalesReport` y `getProductsReport` de `src/lib/reportsApi.js`. Endpoints: `GET /reports/sales` y `GET /reports/products` con el rango del mes. Antes pedía `/dashboard/pos-reportes`, que no existe en Backend V2; ya no.

---

## Errores comunes

| Situación | Qué ves | Qué causa / qué hacer |
|---|---|---|
| Reportes POS no carga | «No pudimos cargar los reportes del período.» | Falla de red o del backend (el detalle queda en la consola del navegador) — reintentar |
| Reportes POS vacío | Sin producto destacado ni top 5 | No hay ventas completadas en el mes en curso |
| No encuentro «Cocina» en el menú | — | Está apagada (`kitchenView: false`). La comanda se ve e imprime desde la mesa |
| No encuentro «Registrar producto» | — | La pantalla ya no existe. Crear el producto en Inventario → Productos → «Nuevo producto» |

---

## Referencias de archivo

- `src/components/pos/KitchenDisplay.jsx`, `POSModule.jsx`, `src/hooks/useKitchenOrders.js` (Cocina, con la bandera `kitchenView`).
- `src/components/pos/ComandaActions.jsx` (comanda desde la mesa).
- `src/components/pos/ReportesPage.jsx`, `src/hooks/useReportesPOS.js`, `src/lib/reportsApi.js`.
- `src/lib/v2Features.js` (`kitchenView`, `comandas`).
- Backend (`Gestflow-Backend-V2`): `app/api/routes/orders.py` (órdenes y comanda), rutas `/reports/*` (Reportes POS).
