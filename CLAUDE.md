# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Comandos

```bash
npm run dev            # vite dev server, localhost:5173 (VITE_DEV_HOST=0.0.0.0 para exponerlo, p. ej. en Docker), proxy /api y /health -> VITE_DEV_PROXY_TARGET (default :8000)
npm run build          # build de producción (dist/) — único momento en que se inyecta la CSP (ver vite.config.js)
npm run preview        # sirve dist/ ya compilado — sin proxy: /api no funciona salvo que VITE_API_URL apunte a un backend real accesible
npm run lint           # eslint .
npm test               # vitest (watch)
npm run test:ui        # vitest --ui
npm run test:coverage  # vitest --coverage (thresholds: lines 40 / branches 35 — piso, no meta)
npx vitest run path/to/archivo.test.jsx   # un solo archivo
npx vitest run -t "nombre del test"        # un solo test por nombre
```

Backend requerido para `dev`: [Gestflow-Backend-V2](../Gestflow-Backend-V2) corriendo en `:8000` (`uvicorn app.main:app --reload --port 8000`), o `VITE_API_URL` apuntando a otro backend en `.env.local` (no existe por defecto, no se sube al repo). Login seed V2: `admin@gestflow.dev` / `admin123`.

CI (`.github/workflows/deploy.yml`, push a `main` y PR a `main` o `Develop`, Node 22.23.4): `npm run lint` completo y bloqueante (el repo está en 0 errores, cualquier error nuevo frena el PR), `vitest run --coverage`, `npm run build`. En push a `main` además hace deploy real al server de producción vía Tailscale.

Con Node ≥ 25 en local, ~79 tests fallan con `localStorage.* is not a function` (el `localStorage` global de Node tapa el de jsdom). No es un bug del código: en CI con Node 22 pasan.

## Arquitectura

### Auth y RBAC (cliente, defense-in-depth — la autoridad real es el JWT en el backend)

- `src/lib/authClient.js` — login/logout/refresh contra el backend. El `access_token` y `user` se guardan en `localStorage`; el `refresh_token` vive solo en una variable de módulo en memoria (no sobrevive a un full reload ni se comparte entre pestañas — mitigación XSS, ver `docs/seguridad/`).
- `src/lib/apiClient.js` — `apiRequest()` es el wrapper de fetch: agrega `Authorization: Bearer`, y si la respuesta es 401 refresca sesión una vez y reintenta; si el refresh también falla, limpia la sesión y dispara `auth:session-expired` (evento global, no excepción — quien necesite reaccionar debe escuchar el evento). Un error de red real (offline/DNS/CORS) dispara `api:network-error` en vez de tirar el error de HTTP.
- `src/context/AuthContext.jsx` — expone `useAuth()` (`userRole`, `assignedLocalId`, etc.) formateando el rol crudo del JWT vía `formatRoleLabel()`. **Todas las comparaciones de rol en el resto del código usan el label formateado** (`src/constants/roles.js`: `WORKER_ROLES`, `ADMIN_ROLES`), no el valor crudo.
- `src/routes/AuthenticatedRoutes.jsx` — el router se arma distinto por rol (`SuperadminRoutes`, `OwnerRoutes`, `AdminRoutes`, `WorkerRoutes`), no con un único árbol + guards por ruta. `AdminRoutes`/`WorkerRoutes` reciben `assignedLocalId` y montan `LocalIdGuard` sobre las rutas `/local/:localId/*` para bloquear que un Admin/Worker acceda a un local que no es el suyo cambiando la URL a mano — es solo defensa en el cliente, el enforcement real depende de que el backend valide `local_id` contra el JWT en cada endpoint.
- Roles: Superadmin (`/gestor/*`, plataforma completa) → Admin Negocio/Owner (`/admin`, `/usuarios`, todos sus locales) → Admin (un solo local asignado) → Cajero/Empleado (`WORKER_ROLES`, solo POS + RRHH de su local).

### CSP compensatoria (`vite.config.js`)

`cspPlugin()` inyecta una `<meta http-equiv="Content-Security-Policy">` en `index.html` **solo en build** (`apply: 'build'`) — en `dev` no corre, porque bloquearía los `<script type="module">` inline que Vite inyecta para HMR. Esto tiene una consecuencia práctica: un dominio externo nuevo que se agregue en el código (fetch, imagen, tile de mapa) no se nota como bloqueado hasta que alguien prueba el **build compilado** (`npm run build && npm run preview`), nunca en `dev`. Si agregás una llamada a un dominio externo nuevo, sumalo a la directiva correspondiente acá. Limitación de spec: al ser `<meta>` y no header HTTP, `frame-ancestors`/`report-uri`/`sandbox` se ignoran — esos necesitan configurarse en nginx (ver `docs/seguridad/`).

### Modelo de venta por local (`src/lib/salesModel.js`)

Un local es `RESTAURANT` (con mesas, `sales_model` del backend) o `AL_PASO` (mostrador). Varios componentes bifurcan su UI/rutas según esto (p. ej. `/pos` redirige a `/pos/venta-directa` si el local es `AL_PASO` — ver `RestaurantPosOrRedirect` en `AuthenticatedRoutes.jsx`).

### Feature flags de integración Backend V2 (`src/lib/v2Features.js`)

`V2_FEATURES` es un mapa estático (no remoto) que oculta/degrada funcionalidad en la UI. Estado en `Develop`: apagadas por decisión de producto `hrModule`, `kitchenView`, `recipes`; apagadas por falta de backend `userRut`, `splitPayments`, `suppliers`, `weeklyPurchases`; apagada mientras Haulmer esté en pausa `cobroTarjetaUnificado`; encendidas `comandas`, `receiptPrint`, `eleccionMaquinaVendedor`, `fondoEmergencia`, `movimientosCaja`, `mercadopagoPoint`, `mpConfig`, `cajaMpPairing`, `mpPosWebhooks`, `superAdminAudit`, `superAdminObservability`. `cajaFisicaManda` sale de `VITE_CAJA_FISICA_MANDA` (apagada en `Develop` y en el build de deploy) y va junto con `CAJA_FISICA_MANDA` del backend. Cada flag documenta en comentario por qué está así y cómo retomarla. Antes de asumir que una feature está disponible, chequear `isV2FeatureEnabled()`.

### Capa de datos

- Un módulo `src/lib/*Api.js` por dominio (`inventoryApi`, `hrApi`, `salesApi`, `localsApi`...), todos sobre `apiRequest()`; los hooks de `src/hooks/` los consumen con `useEffect`. No hay react-query/SWR.
- `src/lib/apiCache.js` — `cachedRequest(key, fn, ttl)`: caché TTL + dedupe de requests en vuelo. Usar para GETs repetitivos.
- Adaptadores V2: `v2CatalogApi.js` y `v2SuperAdminAdapter.js` traducen la forma de V2 a la que esperaba la UI legacy. Si un endpoint cambia de forma, el ajuste va ahí, no en los componentes.
- `src/constants/demoMode.js` — recorte por email (`rustik.demo@gestflow.dev`) que fuerza solo venta directa + finanzas. Es un hack temporal; no extenderlo a otros usuarios.

### Impresión térmica (comandas, comprobantes)

`src/lib/ticketPrint.js` (`imprimirEnNavegador`, usado para boleta y comanda) y `src/components/pos/order-panel/orderPrint.js` (`openPrintWindow`, la cuenta de la mesa y respaldo de la boleta) imprimen creando un `<iframe>` oculto, escribiendo el HTML del ticket con `doc.write()` y llamando `iframe.contentWindow.print()` desde el `load` del iframe (no depende de scripts inline dentro del documento escrito — esos quedarían bloqueados por la CSP de producción). Todo texto que venga de datos (nombres de producto, mesa, comensales) pasa por `esc()` de `ticketPrint.js` antes de escribirse (auditoría S-02).

## Convenciones

- Alias `@` → `src/` (vite y vitest). Tests colocados junto al código (`foo.test.js`), entorno jsdom, `globals: true`, setup en `vitest.setup.js`.
- `src/components/ui/` es estilo shadcn/Radix (`components.json`); Tailwind v4 vía `@tailwindcss/vite`.
- Variables de entorno: `VITE_API_URL`, `VITE_RECETAS_API_URL`, `VITE_LOGIN_REDIRECT`, `VITE_DEV_PROXY_TARGET` (ver `.env.example`), `VITE_DEV_HOST` (solo dev server, default `localhost`).
- `docker-compose.yml` solo levanta un Postgres legacy (volumen `gestflow_postgres_data`); el desarrollo normal contra Backend V2 no lo necesita.

## Estructura

```
src/
├── components/
│   ├── pos/          # POS, mesas, órdenes, MercadoPago (modal + Point + webhooks)
│   ├── inventory/    # Stock, recetas, proveedores, compras semanales
│   └── hr/           # RRHH
├── routes/
│   └── AuthenticatedRoutes.jsx  # árbol de rutas por rol + LocalIdGuard
├── context/          # AuthContext, OnboardingContext
├── hooks/            # Data fetching (useEffect + apiClient)
├── lib/
│   ├── apiClient.js          # fetch wrapper: auth, retry 401, parseo de error
│   ├── authClient.js         # login/logout/refresh, storage de sesión
│   ├── recetasApiClient.js
│   ├── inventoryApi.js / administrativeApi.js / weeklyPurchasesApi.js
│   ├── v2Features.js         # feature flags Backend V2
│   └── salesModel.js         # RESTAURANT vs AL_PASO
├── constants/roles.js         # WORKER_ROLES / ADMIN_ROLES (sobre el label formateado)
└── auth/roleLabel.js          # formatRoleLabel(), isSuperAdminRole(), isAdminNegocioRole()
```

Documentación funcional/técnica completa en [`docs/`](docs/) — ver `docs/README.md` para el índice (BPMN de venta, manuales por módulo, guía de integración Backend V2, `docs/seguridad/` para auditoría OWASP y tareas de seguridad en curso).

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
