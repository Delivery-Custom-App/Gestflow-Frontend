# AUNARO — Funcionalidades Activas del Sistema Web

> **Versión:** 2.0 · **Última actualización:** 2026-12-28 — MrCasuela (arreglos de la auditoría de noviembre / #189: sesión ante caídas del servidor, locales del dueño, regla de contraseña, propina, boleta de la mesa, carrito guardado, propinas en la caja, precio bajo el costo, menú bajo 1024 px)
> Este documento describe las funcionalidades disponibles hoy en la web (rama Develop, contra Backend V2). Lo apagado se lista en §10. El resumen de módulos está en [`FUNCIONALIDADES.md`](FUNCIONALIDADES.md).

---

## Índice

1. [Acceso y Roles](#1-acceso-y-roles)
2. [Inicio y selección de local](#2-inicio-y-selección-de-local)
3. [Dashboard](#3-dashboard)
4. [Punto de venta](#4-punto-de-venta)
5. [Turnos y caja](#5-turnos-y-caja)
6. [Inventario](#6-inventario)
7. [Administración](#7-administración)
8. [Usuarios y máquinas POS](#8-usuarios-y-máquinas-pos)
9. [Onboarding e interfaz](#9-onboarding-e-interfaz)
10. [Apagado o eliminado](#10-apagado-o-eliminado)
11. [Matriz de Acceso por Rol](#11-matriz-de-acceso-por-rol)

---

## 1. Acceso y Roles

Autenticación con correo y contraseña contra Backend V2 (JWT). Cinco roles; en pantalla se ven con estos nombres:

| Rol | Descripción |
|---|---|
| **Superadmin** | Plataforma completa (`/gestor/*`): negocios, resumen global, usuarios, auditoría, observabilidad. No entra a las pantallas de un local (su árbol de rutas solo tiene `/gestor/*` y Configuración). |
| **Admin Negocio** (dueño) | Todos los locales de su negocio: Inicio, Usuarios, Máquinas POS y cada local completo. |
| **Admin** (encargado) | Un solo local asignado: Dashboard, Administración, Inventario, Usuarios de su local y punto de venta. En un local con mesas no vende (no abre ni cobra pedidos). |
| **Empleado** | Solo el punto de venta de su local: Gestión de Mesas (local con mesas) o Venta directa (comida al paso), y «Mis turnos». No ve Administración ni Inventario. |
| **Cajero** | Igual que Empleado. |

**El usuario puede:**
- Iniciar y cerrar sesión con email y contraseña
- Acceder solo a las secciones habilitadas para su rol (un Admin o un vendedor que cambia la URL a otro local vuelve al suyo; un dueño que escribe el id de un local que no es suyo vuelve a «Inicio» con «Ese local no existe o no es tuyo»)
- Mantener la sesión activa entre visitas (la renovación de sesión se pierde al recargar la página, por seguridad). Una caída breve del servidor no cierra la sesión: solo la cierra un 401, 403 o 404; sin conexión se muestra «No hay conexión con el servidor» y se reintenta sola cada 10 segundos
- Cambiar su contraseña en Configuración, y cambiarla obligatoriamente cuando el sistema lo pide. La nueva lleva al menos 8 caracteres, una letra y un número, no puede ser de las más comunes ni la actual, y se avisa antes de enviarla

---

## 2. Inicio y selección de local

- **Admin Negocio:** «Inicio» (`/admin`) con la grilla de sus locales y los indicadores del negocio; entra a un local para gestionarlo. Puede crear locales.
- **Superadmin:** «Gestor de Negocios» (`/gestor`) con los negocios y sus locales (ver [`../manuales/MANUAL_GESTOR_NEGOCIOS.md`](../manuales/MANUAL_GESTOR_NEGOCIOS.md)).
- **Admin, Empleado y Cajero** entran directo al local que tienen asignado.

---

## 3. Dashboard

> Disponible para: **Admin Negocio, Admin** (ítem «Dashboard» dentro de un local)

**Indicadores:**
- Ventas de hoy y de los últimos 7 días
- Ticket promedio
- Pedidos cancelados
- Total de productos y cuántos están en estado óptimo, bajo y crítico
- Valor total del inventario

**Gráficos:** resumen financiero, inventario, ventas por día, comparativo semanal y distribución por medio de pago.

---

## 4. Punto de venta

> Disponible para: **Admin Negocio, Admin, Empleado, Cajero** (en un local con mesas, el Admin no abre ni cobra pedidos)

Ver el proceso completo en [`../proceso/PROCESO_VENTA.md`](../proceso/PROCESO_VENTA.md).

### 4.1 Gestión de Mesas (local con mesas)

- Grilla de mesas con su estado (disponible / ocupada), números arriba y filtros; se actualiza sola cada 30 segundos
- Crear mesas (nombre, capacidad, zona), editarlas y darlas de baja; las dadas de baja se ven aparte y se pueden reactivar
- Juntar mesas en un grupo y separarlas
- Traspasar mesas de un mesero a otro
- Abrir una mesa, agregar productos y ver o imprimir la comanda (solo lleva lo que se prepara en cocina; si no hay nada que preparar, lo explica)
- Cobrar en efectivo o con tarjeta (MercadoPago Point: débito o crédito), con propina opcional (solo enteros, no mayor que el consumo); si la mesa tiene dos pedidos se cobran de a uno. Si el turno no tiene máquina de cobro, solo se ofrece efectivo
- Al cobrar se imprime la boleta que arma el backend con los datos del negocio; si no responde, una plantilla local
- Liberar una mesa sin cobrar, con motivo (cancela lo no cobrado)

### 4.2 Venta directa (comida al paso)

- Productos del local, carrito y cobro en un paso; el carrito sobrevive a una recarga de la pestaña (se guarda por local y turno)
- El stock no bloquea la venta: si no alcanza, se avisa que habrá que recontar
- «Pedidos sin cobrar» del turno, para cobrarlos o cancelarlos
- Boleta impresa desde el navegador

### 4.3 Configurar POS

- Administrar los lectores del local. La cuenta de MercadoPago es del negocio: el dueño la conecta o desconecta en «Máquinas POS»

---

## 5. Turnos y caja

> Abrir y cerrar: **Admin Negocio, Admin**. Iniciar y terminar el propio turno: quien vende.

Ver el detalle en [`../proceso/PROCESO_CAJA_APERTURA_CIERRE.md`](../proceso/PROCESO_CAJA_APERTURA_CIERRE.md).

- El vendedor inicia su turno al entrar al punto de venta (sin efectivo) y lo termina al irse; en restaurante elige con qué máquina POS cobra, y si el local no tiene ninguna inicia el turno solo para efectivo
- Administración → **Caja y turnos**: abrir turno de caja con el efectivo inicial, registrar retiros, gastos e ingresos, liberar la máquina de un vendedor o forzar el término de su turno, y cerrar con arqueo (conteo por billetes y monedas, nota si no cuadra, comprobante). El cierre, el comprobante y los resúmenes muestran las propinas por medio de pago; un turno ya terminado se ve como «Terminado»
- Con la bandera `cajaFisicaManda` encendida (apagada por defecto): el encargado o el dueño abre y cierra la caja física contando el efectivo; el cierre va en dos pasos; Caja y turnos se divide en Hoy · Historial · Cajas y máquinas. Avisa si una caja quedó abierta desde un día anterior, y los turnos viejos sin apertura se cierran desde su resumen
- **Mis turnos** (vendedor): sus turnos con fecha, horas y total vendido, y el resumen de cada uno

---

## 6. Inventario

> Disponible para: **Admin Negocio, Admin**

Una sola sección con tres partes:

### 6.1 Resumen
- KPIs, por reponer y mermas de la semana, distribución del stock
- «Hay que reponer», con «Sumar unidades»
- Movimientos del día y los más vendidos de la semana

### 6.2 Productos
- Tabla con producto (y categoría), precio, costo, stock actual, mínimo, máximo, nivel crítico, valor total, estado y «En venta»
- Filtros Todos · Óptimo · Bajo · Crítico con su cantidad, búsqueda y categoría, de a 10 por página
- «Nuevo producto» y «Editar producto», con precio de venta aparte del costo; si el precio queda bajo el costo, se avisa sin bloquear
- «En venta» cambia solo el local actual
- Historial del stock de cada producto (incluye lo que faltó en una venta sin stock)

### 6.3 Platos preparados
- Tarjetas con precio, costo, margen y «En venta»
- Nuevo plato preparado, editar y quitar del menú
- No llevan stock por unidades

---

## 7. Administración

> Disponible para: **Admin Negocio, Admin**

### 7.1 Ventas
- Ventas de hoy por medio de pago, tendencia de 7 días y top de productos
- Resumen del día de las cajas, con las propinas de hoy por medio de pago (con la caja física mandando, también las ventas en otros medios)
- Detalle de órdenes de hoy (solo las cobradas), con su boleta

### 7.2 Caja y turnos
- Ver §5

### 7.3 Mesas no cobradas
- Lo que quedó sin cobrar al cerrar la caja, los pedidos de mostrador que vencieron y las mesas liberadas por el administrador
- Filtro por días (por defecto hoy) y total del rango; el dueño puede cambiar de local

### 7.4 Fondo de emergencia
- Monto fijo, saldo, gastos y reposiciones con fecha, correcciones e historial por páginas
- Lo manejan el dueño y el encargado

### 7.5 Reportes POS
- Producto más vendido, ventas y top 5 del mes en curso, en `/local/:localId/pos/reportes` (sin ítem en el menú; ver [`../manuales/MANUAL_POS_COMPLEMENTARIO.md`](../manuales/MANUAL_POS_COMPLEMENTARIO.md))

---

## 8. Usuarios y máquinas POS

> Usuarios: **Admin Negocio** (todos sus locales) y **Admin** (su local). Usuarios de la plataforma: **Superadmin** (`/gestor/usuarios`). Máquinas POS: **Admin Negocio**.

- **Crear usuario:** nombre, email, contraseña, rol y local asignado
- **Listar usuarios** con nombre, correo, rol y estado; desactivar y reactivar
- **Máquinas POS:** máquinas por local con su caja física, proveedor, terminal y ocupación; terminales sin registrar; registrar en un local y mover a otro local

---

## 9. Onboarding e interfaz

Al ingresar por primera vez se activa un tour paso a paso adaptado al rol:

| Rol | Pasos del tour |
|---|---|
| **Superadmin** | Inicio → Dashboard del Local → Gestión de Usuarios → Administración → POS Restaurante → Inventario |
| **Admin Negocio / Admin** | Administración → POS Restaurante → Inventario |
| **Empleado / Cajero** | Mesas del Local |

- Se puede avanzar con «Siguiente» o saltar el tour. Hoy no hay botón para repetirlo
- **Modo oscuro / claro** con interruptor, guardado en el navegador
- **Menú lateral por secciones**; bajo 1024 px (teléfono y tablet) se abre con el botón de menú, y la lista se desplaza si no cabe
- **Diseño responsive** para escritorio, tablet y móvil
- **Navegación contextual:** el menú muestra solo las secciones del local activo y del rol
- **Errores:** los de validación (422) se muestran en castellano y por campo, sin el HTML del proxy; ante un error de red, «Comprobar conexión» avisa si ya hay conexión (no repite la acción que falló)
- **Accesibilidad:** el error del login se anuncia a los lectores de pantalla

---

## 10. Apagado o eliminado

| Qué | Estado | Bandera (`src/lib/v2Features.js`) |
|---|---|---|
| Vista Cocina (KDS) | Apagada; la comanda se ve desde la mesa | `kitchenView: false` |
| Recetas | Apagadas; el inventario se lleva por unidades | `recipes: false` |
| RRHH | Apagado por decisión de producto | `hrModule: false` |
| Proveedores | Apagado (falta en Backend V2) | `suppliers: false` |
| Pedidos de compra semanales | Apagado (falta en Backend V2) | `weeklyPurchases: false` |
| Pagos divididos | Apagado (falta en Backend V2) | `splitPayments: false` |
| Rendiciones, Flujo de caja antiguo, Alertas, Metas y Bonos | Eliminados de la web el 2026-09-13; sus direcciones llevan a Ventas | — |

---

## 11. Matriz de Acceso por Rol

| Módulo / Funcionalidad | Superadmin | Admin Negocio | Admin | Empleado / Cajero |
|---|:---:|:---:|:---:|:---:|
| Gestor de negocios (`/gestor/*`) | ✅ | — | — | — |
| Inicio con sus locales | — | ✅ | — | — |
| Dashboard del local | — | ✅ | ✅ | — |
| Punto de venta (mesas o venta directa) | — | ✅ | ✅ (en restaurante no vende) | ✅ |
| Mis turnos | — | — | — | ✅ |
| Caja y turnos (abrir, cerrar, arqueo) | — | ✅ | ✅ | — |
| Inventario | — | ✅ | ✅ | — |
| Ventas, Mesas no cobradas, Fondo de emergencia | — | ✅ | ✅ | — |
| Usuarios | ✅ (plataforma) | ✅ (su negocio) | ✅ (su local) | — |
| Máquinas POS | — | ✅ | — | — |
| Conectar cuenta de MercadoPago | — | ✅ | — | — |
| Tutorial interactivo | ✅ | ✅ | ✅ | ✅ |

---

*AUNARO — Sistema de Gestión para Restaurantes*
