# Documentación — Gestflow-Frontend

> **Última actualización:** 2026-12-28 — MrCasuela (nuevo manual de uso de la web por rol, #192)

Índice de toda la documentación funcional y técnica del frontend web. Para desarrollo local, stack y estructura del proyecto, ver el [README de la raíz](../README.md).

```
docs/
├── proceso/       ← procesos de negocio, BPMN + técnico
├── manuales/      ← manuales de usuario por módulo
├── referencia/    ← funcionalidades, integración con Backend V2, CI/CD
└── seguridad/     ← auditoría OWASP y tareas de seguridad
```

## `proceso/` — Procesos de negocio (BPMN)

Cada documento sigue la misma estructura: descripción (objetivo/actores/precondiciones), diagrama BPMN en Mermaid, detalle técnico por actividad, errores, tabla de trazabilidad y brechas funcionales conocidas.

- **[proceso/PROCESO_VENTA.md](proceso/PROCESO_VENTA.md)** — el proceso de venta completo (mesas + mostrador + cobro en efectivo o con MercadoPago Point, propina, pedidos sin cobrar y descuento de stock). Vivo hoy en Backend V2. Documento espejo (recortado a lo que cada uno implementa) en `Gestflow-Backend-V2/docs/PROCESO_VENTA.md` (versión completa) y `GestFLow_APPMovil/docs/PROCESO_VENTA.md` (solo mostrador).
- **[proceso/PROCESO_CAJA_APERTURA_CIERRE.md](proceso/PROCESO_CAJA_APERTURA_CIERRE.md)** — apertura **y cierre con arqueo**, en sus dos formas: turno de caja (hoy en producción) y «la caja física manda» (bandera `cajaFisicaManda`, apagada por defecto).
- **[proceso/PROCESO_CAJA_MP_PAIRING.md](proceso/PROCESO_CAJA_MP_PAIRING.md)** — cómo se vincula una caja física con MercadoPago Point para poder cobrar con tarjeta. Solo el dueño conecta la cuenta de MercadoPago. Vivo hoy en Backend V2.
- **[proceso/PROCESO_COMPRAS_SEMANALES.md](proceso/PROCESO_COMPRAS_SEMANALES.md)** — órdenes de compra a proveedores. 🔴 Pantalla apagada (`weeklyPurchases: false`): sin menú ni rutas. Solo existió contra el backend legacy.
- **[proceso/PROCESO_RENDICIONES.md](proceso/PROCESO_RENDICIONES.md)** — gastos y transferencias con aprobación. 🔴 Eliminado de la web desde el 2026-09-13; los gastos del local van hoy al Fondo de emergencia. Se conserva como referencia histórica.

## `manuales/` — Manuales de usuario por módulo

Estilo manual de usuario (pasos concretos) con ficha técnica breve al final de cada pantalla:

- **[manuales/MANUAL_USO_WEB.md](manuales/MANUAL_USO_WEB.md)** — uso diario de la web por rol: dueño (Inicio, crear local, usuarios, máquinas y Mercado Pago), encargado (caja del día, vendedores, mesas) y vendedor (iniciar turno, vender en mesas o al paso, cobrar, terminar turno, Mis turnos), más Configuración y problemas frecuentes.

- **[manuales/MANUAL_GESTOR_NEGOCIOS.md](manuales/MANUAL_GESTOR_NEGOCIOS.md)** — las 6 pantallas exclusivas de Superadmin (`/gestor/*`): franquicias, resumen global, detalle de negocio, auditoría, usuarios globales, observabilidad.
- **[manuales/MANUAL_RRHH.md](manuales/MANUAL_RRHH.md)** — módulo de Recursos Humanos (`/local/:localId/rrhh`): empleados, turnos, permisos — incluye quién puede hacer qué según el rol. 🔴 Apagado (`hrModule: false`): sin menú ni ruta para ningún rol, código conservado para retomarlo.
- **[manuales/MANUAL_POS_COMPLEMENTARIO.md](manuales/MANUAL_POS_COMPLEMENTARIO.md)** — Cocina (KDS, 🔴 apagada con `kitchenView: false`; la comanda se ve desde la mesa) y Reportes POS (funciona contra Backend V2, sin ítem en el menú).

Pendiente (#192): manuales de Inventario, Administración del local, Máquinas POS y Fondo de emergencia; mientras tanto, ver `referencia/FUNCIONALIDADES_SISTEMA.md`.

## `referencia/` — Funcionalidades, integración y CI/CD

- **[referencia/FUNCIONALIDADES.md](referencia/FUNCIONALIDADES.md)** — listado de los módulos de la web a nivel de funcionalidad, con lo apagado o eliminado al final.
- **[referencia/FUNCIONALIDADES_SISTEMA.md](referencia/FUNCIONALIDADES_SISTEMA.md)** — descripción más detallada por módulo y matriz de acceso por rol.
- **[referencia/INTEGRATION_BACKEND_V2.md](referencia/INTEGRATION_BACKEND_V2.md)** — integración del frontend con Backend V2: auth, adaptadores, gestor superadmin y tabla de banderas (`src/lib/v2Features.js`).
- **[referencia/CI_CD.md](referencia/CI_CD.md)** — pipeline de GitHub Actions: qué corre en cada etapa, branch protection en `main`, decisiones tomadas (lint completo bloqueante, umbral de cobertura, etc.) y guía de uso para desarrollo.

## `seguridad/` — Seguridad

- **[seguridad/AUDITORIA_OWASP_2026-09-13.md](seguridad/AUDITORIA_OWASP_2026-09-13.md)** — auditoría OWASP del frontend.
- **[seguridad/TAREAS_SECURITY_2026-09-16.md](seguridad/TAREAS_SECURITY_2026-09-16.md)** — tareas derivadas de la auditoría.
- **[seguridad/PROPUESTA_HEADERS_NGINX.md](seguridad/PROPUESTA_HEADERS_NGINX.md)** — cabeceras de seguridad de nginx: cómo quedaron aplicadas en el repo (auditoría S-06) y la propuesta original.
- **[seguridad/AUDITORIA_2026-11.md](seguridad/AUDITORIA_2026-11.md)** — auditoría de noviembre 2026, reconstruida desde los commits del #189 porque el informe original no está: qué se arregló de cada código, en qué commit, y qué códigos quedan en estado desconocido.
