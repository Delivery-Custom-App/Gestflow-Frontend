# Integración Frontend ↔ GestFlow Backend V2

> **Última actualización:** 2026-12-27 — MrCasuela (rama y arranque actuales, auth con refresh, tabla de banderas, adaptadores al día)

Rama de integración: `Develop` (la rama `integration/backend-v2` ya se integró; producción sale de `main`).  
Backend: repo `Gestflow-Backend-V2` (FastAPI + RLS, puerto **8000**).

## Objetivo

Conectar el frontend (antes apuntado a INGSW2 legacy) al Backend V2 canónico.
Hoy la web habla **solo** con Backend V2; lo que V2 todavía no expone se oculta con
banderas (ver «Banderas de integración» más abajo).

## Arranque local

### 1. Backend V2

Los comandos exactos del backend viven en su propio README; esto es lo que usaba esta guía:

```bash
cd Gestflow-Backend-V2
docker compose up -d
python -m scripts.apply_schema --drop   # solo primera vez / reset
python -m scripts.seed_superadmin
uvicorn app.main:app --reload --port 8000
```

Credencial seed: `admin@gestflow.dev` / `admin123`

### 2. Frontend

```bash
cd Gestflow-Frontend
git checkout Develop
cp .env.local.example .env.local   # VITE_API_URL=http://localhost:8000
npm run dev
```

Abre http://localhost:5173 e inicia sesión con el seed del V2. En `dev`, Vite hace de proxy de `/api` y `/health` hacia `VITE_DEV_PROXY_TARGET` (por defecto `:8000`). Para probar «la caja física manda», agrega `VITE_CAJA_FISICA_MANDA=true` a `.env.local` (y enciende `CAJA_FISICA_MANDA` en el backend).

## Compatibilidad auth

| Legacy INGSW2 | Backend V2 |
|---|---|
| Login con `session.user` embebido | `{ access_token }` + `GET /api/auth/me` |
| `/auth/refresh` | `POST /auth/refresh`: el `refresh_token` vive solo en memoria (no en localStorage) y rota en cada uso; ante un 401, `apiRequest` refresca una vez y reintenta |
| `/auth/logout` | No existe aún — el logout lo intenta, ignora el 404 y limpia la sesión local |
| Cambio de local | `POST /auth/switch-local` |
| Cambio de contraseña | `/auth/change-password` (también el obligatorio del primer ingreso) |
| User con `app_metadata.role` | User plano `{ id, email, role, business_id, local_id }` |
| Health `/api/health` | `/health` |

Cambios clave: `src/lib/authClient.js`, `src/lib/apiClient.js`, `src/utils/jwt.js`, `NetworkErrorModal`.

## Qué falta

Lo que V2 todavía no expone está apagado por bandera (proveedores, compras semanales, pagos divididos) o se eliminó de la web (rendiciones, alertas, impresoras configurables). Ver la tabla de banderas. Los roles `EMPLEADO` / `CAJERO` / `ADMIN` / `ADMIN_NEGOCIO` / `SUPERADMIN` se formatean vía `formatRoleLabel` y todas las comparaciones usan el label formateado (`src/constants/roles.js`).

### Adaptadores ventas/POS

| Área | Adaptación |
|---|---|
| `salesApi.js` | orders+items (con `Idempotency-Key`), mesas (`nombre`/`status`), turnos (`/cajas`), menú POS compuesto |
| `cajaFisica.js`, `supervision.js`, `movimientosCaja.js` | caja física (`/cajas-fisicas/*`), supervisión de turnos, movimientos de caja |
| `cobroTarjeta.js` | cobro con tarjeta: `/payments/point/orders/{id}/…` (o `/payments/card/…` con `cobroTarjetaUnificado`) |
| Hooks POS | `useMesas*`, `useGruposDeMesas`, `useCajaActiva`, `useKitchenOrders`, `useMenuPOS`, `useOrder*` |
| Cobro efectivo | `completeOrderCash` → `completeOrder` (camina estados en RESTAURANT) |
| Comanda y boleta | `GET /orders/{id}/comanda` y `/orders/{id}/boleta`, impresas desde el navegador |
| Apagado | pagos divididos (`splitPayments`) |

### RRHH (Backend V2)

| Pieza | Detalle |
|---|---|
| `hrApi.js` | employees, shifts, payroll-periods, leave-requests |
| `HrModule.jsx` | `/local/:id/rrhh` — fichas, turnos, permisos |
| Nav | Item **RRHH** (dueño/encargado; flag `hrModule`). **Apagado desde el 2026-10-04** (`hrModule: false`): sin ítem ni ruta para ningún rol; con `true` reaparecen |
| Flujo usuario | Alta en `/usuarios` → ficha en RRHH con `user_id` |

### Gestor superadmin (`/gestor/*`)

Adaptador: `src/lib/v2SuperAdminAdapter.js` — compone snapshot paralelo de V2.

| Pantalla | Fuente V2 |
|---|---|
| `/gestor` (lista franquicias) | `GET /businesses` directo |
| `/gestor/resumen` | Adaptador: `/businesses` + `/users` + `/locals` + `/orders` |
| `/gestor/usuarios` | Adaptador: `/users` + mapa de `/businesses` |
| `/gestor/negocios/:id` | Adaptador filtrado por negocio |
| `/gestor/auditoria` | `GET /audit` (tabla `audit_log`) |
| `/gestor/observabilidad` | `GET /tenant-manager/observability?business_id=` (métricas in-memory por tenant) |

Notas gestor:
- `name` sale de `first_name` + `last_name` del usuario; si no los cargó, se deriva del email (`displayNameFromEmail`).
- `is_active` en users/businesses es persistido; login bloquea usuarios o franquicias inactivas.
- Control de usuarios: `PATCH /users/:id` (rol, is_active) desde `/gestor/usuarios`.
- `DELETE /businesses` — borrado en cascada (SUPERADMIN); registra `business.delete` en auditoría.
- Observabilidad: middleware in-memory + `GET /metrics` (Prometheus) con label `tenant_id`.

## Banderas de integración (`src/lib/v2Features.js`)

Mapa estático (no remoto). Cada bandera documenta en el código qué endpoint de V2 falta o por qué está apagada.

| Bandera | Valor | Qué controla |
|---|---|---|
| `hrModule` | `false` | RRHH (apagado por decisión de producto; V2 sí tiene los endpoints) |
| `kitchenView` | `false` | Pantalla de Cocina (KDS); la comanda se ve desde la mesa |
| `recipes` | `false` | Recetas; el inventario se lleva por unidades |
| `userRut` | `false` | RUT del usuario en el alta (V2 no tiene dónde guardarlo) |
| `eleccionMaquinaVendedor` | `true` | El vendedor elige su máquina POS al iniciar turno (restaurante) |
| `cajaFisicaManda` | `VITE_CAJA_FISICA_MANDA === 'true'` | «La caja física manda»; se lee al compilar, apagada por defecto y en el build de deploy |
| `fondoEmergencia` | `true` | Fondo de emergencia del local (`/locals/{id}/fondo-emergencia`) |
| `cobroTarjetaUnificado` | `false` | Cobro por el punto único `/payments/card/…` (MercadoPago o Haulmer) |
| `mercadopagoPoint` | `true` | Cobro con MercadoPago Point |
| `mpConfig` | `true` | «Configurar POS» (cuenta MP y lectores) |
| `cajaMpPairing` | `true` | Vincular caja física con MercadoPago |
| `comandas` | `true` | Comanda desde la mesa (`GET /orders/{id}/comanda`) |
| `splitPayments` | `false` | Pagos divididos (no existen en V2) |
| `suppliers` | `false` | Proveedores (no existen en V2) |
| `weeklyPurchases` | `false` | Compras semanales / Pedidos (no existen en V2); sus rutas solo se montan encendida |
| `receiptPrint` | `true` | Boleta impresa desde el navegador |
| `superAdminAudit` | `true` | Auditoría del gestor |
| `superAdminObservability` | `true` | Observabilidad del gestor |
| `movimientosCaja` | `true` | Resumen de caja (total esperado y desglose por método) y su lista de movimientos |
| `mpPosWebhooks` | `true` | Descubrir y vincular lectores de MercadoPago (`/webhooks/mercadopago-pos`, implementado en V2) |

Antes de asumir que una función está disponible, chequear `isV2FeatureEnabled()`.

## Notas

- Postgres V2: `localhost:5436` (no confundir con INGSW2 en 5433).
- CORS V2: `http://localhost:5173` en `Gestflow-Backend-V2` `.env` / defaults.
- No mezclar `VITE_API_URL` apuntando a INGSW2 mientras se trabaja en esta rama.
