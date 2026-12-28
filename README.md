# AUNARO — Frontend

> **Última actualización:** 2026-12-28 — MrCasuela (servidor de desarrollo solo en localhost y `VITE_DEV_HOST`, variables del servidor de desarrollo van en la terminal, `VITE_CAJA_FISICA_MANDA` en el build de Docker, tests con Node 25)

Sistema de gestión para restaurantes. Frontend React (web del dueño, el encargado y el vendedor).

**Backend:** [Gestflow-Backend-V2](../Gestflow-Backend-V2) (único backend en uso).
Guía: [`docs/referencia/INTEGRATION_BACKEND_V2.md`](docs/referencia/INTEGRATION_BACKEND_V2.md) · rama de integración `Develop`, producción sale de `main`.

## Stack

| | |
|---|---|
| Framework | React 19 + Vite 8 |
| Router | React Router 7 |
| Estilos | Tailwind v4 (`@tailwindcss/vite`) + componentes estilo shadcn/Radix (`src/components/ui/`) |
| Auth | JWT emitido por Backend V2 |
| Charts | Recharts |
| Tests | Vitest + Testing Library |
| Node | 22 (`.nvmrc`) |

## Módulos

| Módulo | Ruta | Roles |
|--------|------|-------|
| Punto de venta | `/local/:id/pos` (mesas) · `/local/:id/pos/venta-directa` (al paso) | Cajero, Empleado, Admin, Admin Negocio |
| Mis turnos | `/local/:id/pos/mis-turnos` | Cajero, Empleado |
| Inventario | `/local/:id/inventario` (Resumen · Productos · Platos preparados) | Admin, Admin Negocio |
| Administración | `/local/:id/administrativo` (Ventas, Caja y turnos, Mesas no cobradas, Fondo de emergencia) | Admin, Admin Negocio |
| Dashboard | `/local/:id/dashboard` | Admin, Admin Negocio |
| Usuarios | `/usuarios` (dueño) · `/local/:id/usuarios` (encargado) | Admin Negocio, Admin |
| Máquinas POS | `/maquinas` | Admin Negocio |
| Inicio (tus locales) | `/admin` | Admin Negocio (dueño de franquicia) |
| Gestor de Negocios | `/gestor/*` | Superadmin (ver `docs/manuales/MANUAL_GESTOR_NEGOCIOS.md`) |

Apagados por bandera en `src/lib/v2Features.js` (código conservado): RRHH (`hrModule`), Cocina (`kitchenView`), Recetas (`recipes`), Proveedores (`suppliers`), Compras semanales (`weeklyPurchases`), pagos divididos (`splitPayments`). Ver [`docs/referencia/FUNCIONALIDADES.md`](docs/referencia/FUNCIONALIDADES.md).

## Roles

- **Superadmin** — plataforma completa, gestiona todos los negocios (`/gestor/*`)
- **Admin Negocio** (Owner) — dueño de una franquicia, gestiona sus locales, usuarios y máquinas POS (`/admin`, `/usuarios`, `/maquinas`)
- **Admin** — gestiona un solo local asignado (en un local con mesas no vende)
- **Cajero** / **Empleado** — operan el punto de venta de su local asignado

## Desarrollo local (Backend V2)

```bash
# Terminal 1 — Backend V2 (ver su README)
cd ../Gestflow-Backend-V2
docker compose up -d
uvicorn app.main:app --reload --port 8000

# Terminal 2 — Frontend
npm install
cp .env.example .env.local   # VITE_API_URL=http://localhost:8000
npm run dev                  # http://localhost:5173
```

El servidor de desarrollo escucha solo en `localhost` (auditoría S-12). Para probarlo desde una tablet de la red, o dentro de Docker: `VITE_DEV_HOST=0.0.0.0 npm run dev`.

Login seed V2: `admin@gestflow.dev` / `admin123`

> **Ojo:** `.env.local.example` apunta al backend de **producción** (`VITE_API_URL=https://gestflow.mardev.cl`). Para desarrollo local copia `.env.example`, no ese.

En `dev`, Vite hace de proxy de `/api` y `/health` hacia `VITE_DEV_PROXY_TARGET` (por defecto `http://127.0.0.1:8000`). `npm run preview` sirve `dist/` sin proxy.

> **Importante:** si cambias de rama (`main` ↔ `Develop`), vuelve a ejecutar `npm install`
> porque las dependencias pueden variar entre ramas.

### Variables de entorno

Las `VITE_*` de la app se leen al compilar (Vite) y van en `.env.local` (no se sube al repo). Las dos del servidor de desarrollo (`VITE_DEV_PROXY_TARGET`, `VITE_DEV_HOST`) las lee `vite.config.js` de `process.env`, así que van en la terminal (`VITE_DEV_HOST=0.0.0.0 npm run dev`): puestas en `.env.local` no tienen efecto.

| Variable | Para qué |
|---|---|
| `VITE_API_URL` | URL del Backend V2 (ej. `http://localhost:8000`) |
| `VITE_RECETAS_API_URL` | Recetas; las sirve el mismo Backend V2 — vacío o igual a `VITE_API_URL` |
| `VITE_LOGIN_REDIRECT` | Redirección opcional luego del login (path relativo, ej. `/admin`) |
| `VITE_DEV_PROXY_TARGET` | Destino del proxy de `dev` (por defecto `http://127.0.0.1:8000`). Va en la terminal, no en `.env.local` |
| `VITE_DEV_HOST` | Dirección donde escucha `npm run dev` (por defecto `localhost`; `0.0.0.0` para abrirlo a la red). Va en la terminal, no en `.env.local` |
| `VITE_CAJA_FISICA_MANDA` | `true` enciende «la caja física manda» (abrir/cerrar la caja física separado de los turnos). Apagada por defecto. Se enciende junto con `CAJA_FISICA_MANDA` del backend. El `Dockerfile` la recibe como argumento de build con valor por defecto `false` (auditoría A-01), así que en producción sigue apagada mientras el compose del servidor no pase `true` |

### Postgres legacy (opcional)

`docker-compose.yml` solo levanta un Postgres legacy (volumen `gestflow_postgres_data`); el desarrollo normal contra Backend V2 no lo necesita.

```bash
cp .env.db.example .env.db
docker compose --env-file .env.db up -d postgres
docker compose --env-file .env.db down      # -v borra también el volumen
```

## Tests

```bash
npm test              # watch mode
npm run test:ui       # UI visual (Vitest)
npm run test:coverage # cobertura
npm run lint
```

Con Node 25 o más nuevo, unos 79 tests fallan con `localStorage.* is not a function`: el `localStorage` global de Node tapa el de jsdom. No es un error del código; con Node 22 (`.nvmrc`, el mismo de la CI) pasan.

## Estructura

```
src/
├── components/
│   ├── pos/          # POS: mesas, órdenes, venta directa, cobro MercadoPago
│   ├── caja/         # Caja física: abrir, cerrar, aperturas, máquinas de cada caja
│   ├── turno/        # Turnos: inicio, cierre con arqueo, supervisión, mis turnos
│   ├── inventory/    # Inventario unificado (unificado/) y pantallas apagadas
│   ├── hr/           # RRHH (apagado)
│   ├── charts/       # Recharts wrappers
│   ├── onboarding/   # Tour guiado
│   └── ui/           # Componentes base estilo shadcn
├── routes/           # Árbol de rutas por rol + LocalIdGuard
├── context/          # AuthContext, OnboardingContext, ThemeContext
├── hooks/            # Data fetching (useEffect + apiClient)
├── lib/
│   ├── apiClient.js  # Fetch wrapper: auth, retry 401, error parsing
│   ├── authClient.js
│   ├── salesApi.js / cajaFisica.js / cobroTarjeta.js
│   ├── inventoryApi.js / administrativeApi.js
│   └── v2Features.js # Banderas de integración
├── constants/        # roles.js (WORKER_ROLES / ADMIN_ROLES)
└── auth/             # roleLabel.js
```

## Auth flow

1. Login contra Backend V2 → JWT con `role`, `business_id` y `local_id`
2. `apiClient.js` inyecta el token en cada request (`Authorization: Bearer ...`)
3. En 401, refresca sesión una vez (`/auth/refresh`, el refresh token vive solo en memoria) y reintenta; si falla, limpia la sesión
4. El backend extrae el rol del JWT y aplica RBAC (la web solo oculta lo que el rol no puede usar)

## Documentación

Toda la documentación funcional y técnica vive en [`docs/`](docs/) — ver [docs/README.md](docs/README.md) para el índice completo (procesos de venta y de caja, manuales por módulo, guía de integración con Backend V2, CI/CD y seguridad).
