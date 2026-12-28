# CI/CD — Frontend

> **Última actualización:** 2026-12-28 — MrCasuela (CI también en los PR a `Develop` y lint completo bloqueante, auditoría A-03 / #189)

Pipeline en [`.github/workflows/deploy.yml`](../../.github/workflows/deploy.yml). Corre en GitHub Actions.

## Resumen del flujo

```
PR/push → job "test" (lint completo + tests + cobertura + build)
                │
                ▼ (solo si pasa, y solo en push/dispatch sobre main)
          job "deploy" (Tailscale + SSH a aunaro → docker compose rebuild del frontend)
```

## Disparadores (`on:`)

- `pull_request` hacia `main` o `Develop` → corre el job `test` (gate del PR). Los PR a `Develop` se revisan desde la auditoría A-03 (#189); antes solo se revisaban los PR a `main`.
- `push` a `main` → corre `test` y, si pasa, `deploy`.
- `workflow_dispatch` → permite relanzar el pipeline a mano desde la pestaña Actions (útil para reintentar un deploy sin hacer un commit nuevo).

## Job `test`

1. `npm ci`
2. **Lint (bloqueante)**: `npm run lint` sobre todo el repo. El repo está en 0 errores, así que cualquier error nuevo, en cualquier archivo, hace fallar el pipeline.
3. **Tests con cobertura**: `npx vitest run --coverage`. Falla si la cobertura cae bajo los umbrales definidos en `vitest.config.js` (`lines: 40`, `branches: 35`).
4. **Build**: `npm run build`, para detectar errores de build antes de llegar a producción.

## Job `deploy`

Depende de que `test` haya pasado (`needs: test`) y solo corre si el evento es `push` a `main` o `workflow_dispatch`.

Producción es **aunaro** (`https://aunaro.mardev.cl`, `100.109.30.79` en la tailnet). El frontend corre como servicio `frontend` del stack docker compose `/opt/mardev/compose/aunaro.compose.yaml`, construido desde el checkout `/opt/mardev/src/Gestflow-Frontend` con el [`Dockerfile`](../../Dockerfile) y el [`nginx.conf`](../../nginx.conf) de este repo. El dominio sale por Cloudflare Tunnel; el server no expone puertos web.

1. Se conecta a la tailnet con `tailscale/github-action` (cliente OAuth si existen sus secrets, si no la auth key).
2. Carga la SSH key de deploy y espera a que el host responda por la tailnet (`tailscale ping` con reintentos + `nc -zv` al 22). Si no responde, falla mostrando `tailscale status` y la causa probable.
3. Corre [`scripts/deploy-remote.sh`](../../scripts/deploy-remote.sh) en el server por SSH: `git reset --hard` al commit del run, guarda la imagen actual como `aunaro-frontend:previous` y hace `docker compose up -d --no-deps --build frontend` (no toca backend ni db). Si el contenedor nuevo no responde en `127.0.0.1:8080`, vuelve solo a la imagen anterior y el job falla.
4. Health check contra `SITE_URL` (`https://aunaro.mardev.cl`).

El build no se repite en el runner de deploy: lo hace el server al construir la imagen (el job `test` ya validó que compila).

Tiene `concurrency` con `cancel-in-progress: false`: si se dispara dos veces, los deploys se encolan en vez de pisarse.

## Branch protection en `main`

Configurada a nivel de repo (GitHub → Settings → Branches), no en el workflow:

- El check `test` debe estar en verde y la rama debe estar actualizada con `main` (`strict: true`) para poder mergear un PR.
- Se requiere al menos **1 aprobación** de otro colaborador (`required_approving_review_count: 1`), y una review vieja se descarta si se sube un commit nuevo (`dismiss_stale_reviews: true`).
- La regla aplica también a administradores (`enforce_admins: true`) — nadie puede mergear sin pasar el gate.
- No se permite `force-push` ni borrar la rama `main`.

## Decisiones y por qué

| Decisión | Motivo |
|---|---|
| Lint completo bloqueante (desde #189) | Entre el 2026-09-22 y el #189 el lint solo bloqueaba los `.js`/`.jsx` que tocaba el PR, y el lint completo corría como informativo: al activar la regla había **102 errores** preexistentes y bloquear todo el repo habría frenado cualquier PR. Esa deuda se fue limpiando hasta llegar a 0 errores; desde ahí el lint completo bloquea (auditoría A-03), para que no vuelva a crecer. |
| Umbral de cobertura en 40% líneas / 35% branches | La cobertura real al momento de configurar esto era ~45%/38%. El piso se puso levemente por debajo de la base real para no romper el pipeline el mismo día, pero sí evitar que la cobertura empeore con código nuevo sin tests. Se puede subir el umbral progresivamente a medida que se agregan tests. |
| Branch protection con 1 aprobación + check `test` obligatorio | Antes no había ninguna regla — un PR podía mergearse a `main` aunque el check de tests estuviera en rojo. Ahora el merge queda bloqueado hasta que el pipeline pase y alguien más lo revise. |
| `enforce_admins: true` | Para que la regla no tenga una puerta trasera — si un admin necesita saltarla en una emergencia, debe desactivar la protección explícitamente (visible en el audit log de GitHub), no simplemente ignorarla. |

## Pendiente (fuera de alcance de este cambio)

- **Tests E2E** (Playwright/Cypress): no hay ningún framework instalado todavía. Se decidió dejarlo para una iteración siguiente porque es una integración nueva de mayor tamaño (instalar el framework, definir qué flujos cubrir — login, POS, inventario — y correrlos contra un build levantado en el runner), no un ajuste de configuración como el resto de estos cambios.
- **Ambiente de staging para `Develop`**: los PR a `Develop` corren el job `test`, pero el deploy solo reacciona a `main`. No hay deploy automático para la rama de desarrollo.

## Guía de uso para desarrollo

### Si vas a tocar `package.json`/`package-lock.json` (agregar o actualizar una dependencia)

Usa **npm 10.9.2** localmente antes de commitear el lockfile — es la versión fijada en el workflow (steps "Fijar versión de npm"), independiente de la versión de npm que trae Node 22 en el runner de GitHub Actions. `npm ci` es estricto entre versiones de npm para paquetes opcionales por plataforma (ej. `@emnapi/*`, usados por lightningcss/Tailwind): un lockfile escrito con una versión de npm distinta puede fallar en CI con `Missing: X from lock file` aunque el lockfile sea perfectamente válido y funcione en tu máquina. Esto ya pasó una vez (2026-09-22, ver PR #50) al generar el lockfile con npm 11.

Para verificar antes de subir:
```bash
npm install -g npm@10.9.2   # una vez, o usa nvm/corepack para alternar
rm -rf node_modules
npm ci                      # debe terminar sin errores, igual que en CI
```

### Si tu PR falla en el check `test`

1. **Falla el step "Lint"**: corre `npm run lint` localmente y corrige los errores. Como el repo está en 0 errores, lo que aparezca lo introdujo tu PR. No puedes mergear con este check en rojo.
2. **Falla "Run tests (con cobertura)"**:
   - Si es un test roto: `npx vitest run` localmente para reproducir y arreglarlo.
   - Si es el umbral de cobertura: agrega tests para el código nuevo que agregaste. Corre `npm run test:coverage` localmente para ver el detalle por archivo.
3. **Falla "Build"**: `npm run build` localmente reproduce el error (típicamente un import roto o un error de sintaxis que vitest no detecta).

### Cómo mergear a `main`

1. Abre un PR de `Develop` contra `main` (los PR de features y fixes van a `Develop`, no a `main`). El check `test` corre automático.
2. Espera a que el check esté en verde **y** consigas 1 aprobación de otro colaborador — GitHub no deja mergear sin ambas cosas.
3. Al mergear (o hacer push directo a `main`, si tuvieras permiso para saltarte el PR), se dispara el job `deploy` automáticamente. No hay que hacer nada manual.

### Relanzar un deploy sin hacer un commit nuevo

Si el deploy falló por una causa transitoria (ej. la tailnet no estaba lista) y el código en `main` ya es el correcto:

1. Ir a la pestaña **Actions** del repo en GitHub.
2. Seleccionar el workflow **CI/CD** → **Run workflow** (`workflow_dispatch`).
3. Elegir la rama `main` y ejecutar. Va a correr `test` y, si pasa, `deploy` de nuevo.

### Si el CI está caído y hay que deployar sí o sí

Usar [`deploy.sh`](../../deploy.sh) desde tu máquina (`./deploy.sh` despliega `origin/main`, o `./deploy.sh <ref>`). Corre el mismo `scripts/deploy-remote.sh` que el job `deploy`. Requiere estar en la tailnet y acceso SSH a `matias@100.109.30.79`.

### Rollback manual

Si un deploy quedó arriba pero hay que volver atrás, en el server:

```bash
docker image tag aunaro-frontend:previous aunaro-frontend:latest
docker compose -p aunaro -f /opt/mardev/compose/aunaro.compose.yaml --env-file /opt/mardev/aunaro/config/compose.env --env-file /opt/mardev/aunaro/config/runtime.env up -d --no-deps --no-build frontend
```

O redeployar un commit anterior con `./deploy.sh <sha>`.

### Secrets y variables (GitHub → Settings → Environments → `production`)

Secrets:
- `DEPLOY_SSH_KEY` — clave privada SSH dedicada al deploy, autorizada en `matias@aunaro`.
- `TS_OAUTH_CLIENT_ID` + `TS_OAUTH_SECRET` — cliente OAuth de Tailscale (recomendado: no vence). Necesita el scope `auth_keys` y el tag de `TS_TAGS`.
- `TS_AUTHKEY` — auth key de Tailscale (reusable + ephemeral). Solo se usa si no está el cliente OAuth; vence a los 90 días como máximo.

Las claves de Tailscale deben ser de la tailnet donde está aunaro (`tailaff3e4`), no de otra cuenta.

Variables (todas opcionales, con estos valores por defecto):
- `DEPLOY_HOST` = `100.109.30.79`
- `DEPLOY_USER` = `matias`
- `SITE_URL` = `https://aunaro.mardev.cl`
- `TS_TAGS` = `tag:ci` (solo con OAuth)

Ninguno de estos secrets es visible en logs ni en el código; están inyectados por GitHub Actions al momento de correr el job `deploy`.
