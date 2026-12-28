# Proceso — Apertura y Cierre de Caja

> **Última actualización:** 2026-12-28 — MrCasuela (auditoría de noviembre / #189: propinas en el cierre, turno sin máquinas solo en efectivo, turnos terminados, turno viejo sin apertura, caja abierta de un día anterior, otros medios en el resumen, build de Docker con la bandera)
> (actualizar esta línea cada vez que se edite el documento)

> **⚠️ Nota de alcance — leer antes de seguir:** la web tiene **dos formas** de abrir y cerrar la caja, y cuál se ve depende de la bandera `cajaFisicaManda` (`src/lib/v2Features.js`), que se lee de la variable de entorno `VITE_CAJA_FISICA_MANDA` **al compilar**:
>
> - **Bandera apagada (por defecto, y lo que hay hoy en producción):** el **turno de caja**. Cada persona que vende abre su turno sobre una caja física; el encargado o el dueño lo cuenta y lo cierra con arqueo. Ver §3.1.
> - **Bandera encendida («la caja física manda», #133 y #140):** el encargado o el dueño **abre y cierra la caja física** contando billetes y monedas; los empleados inician su turno sin plata sobre una caja ya abierta, y el turno se cierra con su caja. Ver §3.2. Se enciende junto con el interruptor `CAJA_FISICA_MANDA` del backend.
>
> Las dos formas tienen apertura **y cierre** en la web. La versión anterior de este documento decía que no había cierre: eso ya no es así.

---

## 1. Descripción del proceso

### 1.1 Objetivo

Dejar una caja abierta para que el local pueda vender (toda venta necesita un turno abierto — ver [`PROCESO_VENTA.md`](PROCESO_VENTA.md) §1.3) y, al final del día, cerrarla contando el efectivo y comparándolo con lo que el sistema espera.

### 1.2 Actores

| Actor | Rol |
|---|---|
| **Dueño (Admin Negocio) / Encargado (Admin)** | Abren y cierran: con la bandera apagada cierran los turnos con arqueo; con la bandera encendida abren y cierran la caja física. Registran retiros e ingresos, liberan máquinas y terminan turnos a la fuerza. En un local **restaurante** el encargado no vende: no abre turno propio ni abre o cobra pedidos (`puedeVender`, `src/lib/rolesCaja.js`). |
| **Vendedor (Empleado / Cajero)** | Inicia **su propio turno** al entrar al punto de venta (sin efectivo inicial) y lo termina al irse. No cierra cajas: si lo intenta, el backend responde 403. |
| **Backend V2** | Valida quién puede hacer qué, calcula lo esperado y la diferencia, y exige nota si no cuadra. |

### 1.3 Precondiciones

- El local tiene al menos una **caja física** creada (Administración → Caja y turnos; con la bandera encendida, en la parte «Cajas y máquinas»).
- Restaurante: para cobrar con tarjeta, el vendedor elige una máquina POS al iniciar su turno (bandera `eleccionMaquinaVendedor`, encendida). Puede seguir sin máquina y cobrar solo sin tarjeta. Si el local no tiene ninguna máquina registrada, ve «Iniciar turno sin tarjeta» y el turno queda solo para efectivo (auditoría B-01; requiere el backend que deja de exigir máquina en ese caso).
- Con la bandera encendida: el vendedor solo puede iniciar turno si el encargado o el dueño ya abrió una caja física.

### 1.4 Resultado esperado

- **Apertura:** un turno abierto (bandera apagada) o una caja física abierta con su fondo contado (bandera encendida), lista para vender.
- **Cierre:** la caja cerrada, con lo esperado, lo contado, la diferencia (y su nota si no cuadra) y un comprobante para imprimir o descargar.

### 1.5 Alcance y fuera de alcance

Dentro: apertura, movimientos de efectivo, término de turnos y cierre con arqueo, en las dos formas. Fuera: conciliación contable posterior, vinculación con Mercado Pago (ver [`PROCESO_CAJA_MP_PAIRING.md`](PROCESO_CAJA_MP_PAIRING.md)), fondo de emergencia (Administración → Fondo de emergencia, bandera `fondoEmergencia`).

---

## 2. Diagrama BPMN (Mermaid)

### 2.1 Bandera apagada — turno de caja (hoy en producción)

```mermaid
flowchart TD
    Start(("Empieza el día")) --> Open["Encargado/dueño:
    «+ Abrir turno de caja»
    con el efectivo inicial"]
    Start --> Seller["Vendedor entra al POS:
    «¿Iniciar turno?»
    (sin efectivo)"]
    Open --> Sell["Ventas del día
    (ver PROCESO_VENTA.md)"]
    Seller --> Sell
    Sell -.retiros, gastos, ingresos.-> Sell
    Sell --> End["Vendedor:
    «Terminar turno»"]
    End --> Close["Encargado/dueño abre el turno
    en Caja y turnos → «Cerrar turno»:
    resumen, quién sigue en turno,
    mesas no cobradas"]
    Close --> Count["Contar billetes y monedas
    (caja física) — nota si no cuadra"]
    Count --> Done(("Turno cerrado
    + comprobante"))
```

### 2.2 Bandera encendida — la caja física manda

```mermaid
flowchart TD
    Start(("Empieza el día")) --> Open["Encargado/dueño:
    «Abrir caja» en La caja del día
    contando billetes y monedas"]
    Open --> Shift["Cada vendedor inicia
    su turno sobre la caja abierta
    (sin plata)"]
    Shift --> Sell["Ventas del día"]
    Sell -.retiros e ingresos del cajón.-> Sell
    Sell --> Review["Cerrar caja — paso 1, Revisar:
    pedidos que quedarán no cobrados,
    cobro con tarjeta en curso,
    empleados en turno"]
    Review -->|cobro con tarjeta en curso| Wait["Esperar a que termine"]
    Wait --> Review
    Review -->|puede contar| Count["Paso 2, Contar a ciegas:
    billetes y monedas —
    nota si no cuadra"]
    Count --> Done(("Caja cerrada
    + resumen y comprobante"))
```

---

## 3. Detalle de actividades

### 3.1 Bandera apagada — turno de caja

| Actividad | Qué hace el usuario/sistema | Componente técnico | API / Evento | Datos principales |
|---|---|---|---|---|
| Abrir turno (encargado/dueño) | Administración → Caja y turnos → «+ Abrir turno de caja». Elige la caja física (si hay una sola, se elige sola) y escribe el efectivo inicial; si lo deja vacío, se abre en $0 después de confirmar. Se muestra la diferencia con lo que dejó el último cierre de esa caja | `NuevaCajaModal` (`AdministrativeModule.jsx`) → `createCaja` | `POST /cajas` | `caja_fisica_id`, `cashier_user_id` (quien abre), `monto_apertura` |
| Iniciar turno (vendedor) | Al entrar al punto de venta sin turno abierto hoy se le pregunta «¿Iniciar turno?». No pide efectivo. En restaurante elige antes su máquina POS (o la comparte con una persona más). Si el local no tiene máquinas: «Tu local no tiene máquinas de cobro registradas: tu turno quedará solo para cobros en efectivo.» y «Iniciar turno sin tarjeta»; con el turno ya abierto sin máquina no se le vuelve a preguntar en cada carga (auditoría B-01) | `InicioDeTurno`, `ElegirMaquina` | `POST /cajas` | `monto_apertura: 0`, `pos_machine_id` (vacío sin máquinas), `compartir` |
| Registrar movimiento | En el detalle del turno: «Registrar movimiento» (retiro, gasto o ingreso). No se edita ni se borra: un error se compensa con otro | `RegistrarMovimientoCaja` | `POST /cajas/{id}/movimientos` | tipo, método, monto, nota |
| Supervisar | En el detalle del turno: liberar la máquina del vendedor o «Forzar término» del turno, siempre con motivo; si tiene mesas abiertas hay que pasarlas a otro empleado con turno | `SupervisionTurno`, `ForzarTerminoForm` | `POST /pos-machines/{id}/liberar`, `POST /cajas/{id}/forzar-termino` | `motivo`, `reasignar_a_user_id` |
| Terminar turno (vendedor) | Desde la barra del turno, al terminar la jornada. Suelta la máquina; la caja queda abierta para que la cierren | `TurnoVendedorBarra` → `terminarTurno` | `POST /cajas/{id}/terminar-turno` | — |
| Cerrar turno con arqueo | El encargado o el dueño abre el turno en Caja y turnos → «Cerrar turno». Ve en una pantalla el resumen (fondo, ventas por medio de pago, propinas por medio de pago, ingresos, retiros y gastos, efectivo esperado), quién sigue en turno (con «Forzar término») y qué mesas quedarán «no cobradas». En caja física cuenta billetes y monedas; en caja digital se cierra sin arqueo. Si no cuadra, la nota es obligatoria. Al cerrar se ofrece el comprobante | `CerrarTurno`, `ResumenCierre`, `ConteoEfectivo`, `TrabajadoresSinTerminar` | `GET /cajas/{id}/resumen`, `PATCH /cajas/{id}` | `status=closed`, `monto_cierre_declarado`, `nota_cierre` |
| Resumen del día | En Administración → Ventas, el consolidado de todos los turnos del local, con «Propinas de hoy» por medio de pago | `ResumenDiarioTurnos` | `GET /cajas/resumen-diario` | `business_date`, `por_caja_fisica`, `propinas_por_medio` |

### 3.2 Bandera encendida — la caja física manda

Caja y turnos se ve en tres partes para el encargado y el dueño: **Hoy** (tarjetas de números, «La caja del día», «Quién está trabajando» y, si los hay, «Turnos viejos sin cerrar»), **Historial** (aperturas y turnos) y **Cajas y máquinas**.

Un turno que el vendedor ya terminó sigue `open` hasta que se cierra su caja, pero ya no vende: no se cuenta en «Turnos abiertos» ni «En turno», ni en el número de turnos de cada caja, y la tabla de turnos lo muestra como «Terminado» (auditoría B-03).

| Actividad | Qué hace el usuario/sistema | Componente técnico | API / Evento | Datos principales |
|---|---|---|---|---|
| Abrir caja física | Hoy → La caja del día → «Abrir caja». Cuenta billetes y monedas del fondo (hasta 99.999 unidades por denominación, auditoría B-15). Se compara con el último cierre de esa caja; si no coincide, la nota es obligatoria | `AperturaCierreCajas`, `AbrirCajaFisica` | `POST /cajas-fisicas/{id}/abrir` | `apertura_desglose`, `nota_apertura` |
| Caja abierta de un día anterior | Si una caja quedó abierta desde otro día (hora de Chile), la tarjeta de la caja avisa «Abierta desde un día anterior: ciérrala antes de seguir vendiendo.» (auditoría B-12) | `AperturaCierreCajas` | — | `apertura_actual.abierta_at` |
| Iniciar turno (vendedor) | Solo se ofrecen las cajas abiertas; si no hay ninguna: «El encargado todavía no abre la caja». En restaurante la caja sale de la máquina elegida (solo máquinas de una caja abierta). El turno no lleva plata. Una máquina la comparten hasta 3 personas | `InicioDeTurno`, `ElegirMaquina` | `POST /cajas` | `caja_fisica_id`, `pos_machine_id` |
| Turno propio del dueño/encargado (al paso) | Si vende en un local al paso, Venta directa le ofrece iniciar su turno sobre una caja abierta, y después «Terminar mi turno» | `IniciarMiTurno`, `MiTurnoDeVenta` | `POST /cajas`, `POST /cajas/{id}/terminar-turno` | — |
| Retiro o ingreso del cajón | «⋯» de una caja abierta → retiro o ingreso. Siempre en efectivo. La caja no tiene gastos: salen del fondo de emergencia | `MovimientoCajaFisica` | `POST /cajas-fisicas/{id}/movimientos` | tipo, monto, nota |
| Cerrar caja — paso 1, Revisar | No cierra nada. Muestra, en orden: pedidos que quedarán «no cobrados» (no impiden contar), si hay un cobro con tarjeta en curso (hay que esperar) y los empleados en turno (se les termina el turno y se cierra su sesión, sin reasignar). Si el turno abierto es de quien cierra, se termina con «Terminar mi turno» | `CerrarCajaFisica` | `GET /cajas-fisicas/{id}/cierre`, `POST /cajas/{id}/forzar-termino` (`para_cerrar_la_caja`), `POST /cajas/{id}/terminar-turno` | `puede_contar` |
| Cerrar caja — paso 2, Contar | Cuenta a ciegas billetes y monedas; el backend calcula lo esperado y la diferencia. Si no cuadra pide nota. Si algo cambió desde la revisión (409), vuelve a revisar. El resumen y el comprobante muestran las propinas por medio de pago: la de efectivo queda en la caja y ya está sumada en lo esperado; la de tarjeta llega con el cobro (auditoría B-02) | `CerrarCajaFisica`, `ConteoEfectivo` | `POST /cajas-fisicas/{id}/cerrar` | `cierre_desglose`, `nota_cierre` |
| Turno viejo sin apertura | Los turnos de antes de «la caja física manda» no cuelgan de ninguna apertura, así que no se cierran con la caja. Su resumen dice «Este turno es de antes de la caja física: no se cierra con la caja, ciérralo aquí.» y ofrece «Cerrar turno», con confirmación y sin arqueo. Solo con la bandera encendida: apagada, ningún turno tiene apertura y el cierre correcto es el arqueo de §3.1 (auditoría B-04) | `SupervisionTurno` → `closeCaja` | `PATCH /cajas/{id}` | `status=closed` |
| Historial | Historial → «Apertura de caja»: cada apertura y cierre, con fondo, quién abrió y cerró, lo contado y «Ver turnos» | `RegistroAperturas`, `HistorialAperturas`, `TurnosDeLaApertura` | `GET /cajas-fisicas/{id}/aperturas`, `GET /cajas-fisicas/aperturas/{id}/resumen` | — |
| Resumen del día | En Administración → Ventas: suma de las aperturas de hoy de todas las cajas. Las ventas se muestran en efectivo, tarjeta, transferencia y, si las hay, otros medios (auditoría B-09); también las propinas por medio de pago (B-02) | `ResumenDelDiaCajas` | resumen de cada apertura | fondo, ventas por medio, propinas, ingresos, retiros, esperado, contado, diferencia |

---

## 4. Errores y excepciones

| Error | Causa | Qué ve el usuario | Cómo responde el sistema |
|---|---|---|---|
| Segundo turno el mismo día | Quien abre ya tiene un turno abierto hoy en esa caja física | «Ya tienes un turno abierto hoy en esa caja física. Ciérralo antes de abrir otro.» | 409 |
| Vendedor intenta cerrar | Solo el encargado, el dueño o el superadmin cierran (`puedeCerrarCaja`) | «Solo el administrador del local o el dueño cierran la caja. Termina tu turno y avísales.» | 403 |
| Encargado de restaurante intenta vender | En restaurante los pedidos los abre el mesero con su turno | «En un restaurante los pedidos los abre el mesero con su turno: el encargado no abre pedidos.» | 403 |
| Terminar turno con pedidos abiertos | El vendedor tiene mesas o pedidos sin cerrar | El motivo del backend | 409 |
| Forzar término sin destino | El turno tiene mesas abiertas y no se eligió a quién pasarlas | Se pide elegir un empleado con turno hoy | 409 |
| Cierre sin nota | Lo contado no coincide con lo esperado | Se enfoca la nota sin perder lo escrito | 400 (turno) / 422 (caja física) |
| Apertura de caja física sin nota | El fondo contado no coincide con el último cierre | Se pide la nota | 422 |
| Vendedor sin caja abierta (bandera encendida) | Nadie abrió todavía una caja física | «El encargado todavía no abre la caja» | No se ofrece iniciar turno |

---

## 5. Trazabilidad: Actividad BPMN → Componente técnico → API/Evento → Datos

| Actividad BPMN | Componente técnico | API / Evento | Datos involucrados |
|---|---|---|---|
| Abrir turno de caja (bandera apagada) | `NuevaCajaModal` → `createCaja` → `createCajaV2` | `POST /cajas` | `caja_fisica_id`, `cashier_user_id`, `monto_apertura` |
| Iniciar turno del vendedor | `InicioDeTurno` → `createCajaV2` | `POST /cajas` | `monto_apertura: 0`, `pos_machine_id` |
| Abrir caja física (bandera encendida) | `AbrirCajaFisica` → `abrirCajaFisica` | `POST /cajas-fisicas/{id}/abrir` | `apertura_desglose`, `nota_apertura` |
| Movimiento del turno | `RegistrarMovimientoCaja` | `POST /cajas/{id}/movimientos` | tipo, monto |
| Movimiento del cajón | `MovimientoCajaFisica` | `POST /cajas-fisicas/{id}/movimientos` | tipo, monto |
| Terminar turno | `terminarTurno` | `POST /cajas/{id}/terminar-turno` | — |
| Forzar término | `forzarTermino` | `POST /cajas/{id}/forzar-termino` | `motivo`, `reasignar_a_user_id`, `para_cerrar_la_caja` |
| Cerrar turno (bandera apagada) | `CerrarTurno` → `closeCaja` | `PATCH /cajas/{id}` | `status=closed`, `monto_cierre_declarado`, `nota_cierre` |
| Cerrar turno viejo sin apertura (bandera encendida) | `SupervisionTurno` → `closeCaja` | `PATCH /cajas/{id}` | `status=closed` |
| Revisar y cerrar caja física | `CerrarCajaFisica` → `revisarCierreCajaFisica`, `cerrarCajaFisica` | `GET /cajas-fisicas/{id}/cierre`, `POST /cajas-fisicas/{id}/cerrar` | `puede_contar`, `cierre_desglose`, `nota_cierre` |

---

## 6. Brechas funcionales conocidas

- [x] ~~**6.1 — No existe forma de cerrar una caja desde la aplicación.**~~ Resuelta: con la bandera apagada se cierra cada turno con arqueo (`CerrarTurno`); con la bandera encendida se cierra la caja física en dos pasos (`CerrarCajaFisica`).
- [x] ~~**6.2 — Un cajero no puede autoabrirse una caja.**~~ Ya no aplica: el vendedor inicia su propio turno al entrar al punto de venta. Lo que sigue sin poder hacer es **cerrar** la caja.
- [ ] **6.3 — «La caja física manda» está apagada en producción.** Desde la auditoría A-01 el `Dockerfile` recibe `VITE_CAJA_FISICA_MANDA` como argumento de build, pero con valor por defecto `false`. Para encenderla en producción hay que pasar `VITE_CAJA_FISICA_MANDA=true` al build de la imagen (en el compose del servidor, fuera de este repo) y encender a la vez el interruptor `CAJA_FISICA_MANDA` del backend.

---

## 7. Referencias de archivo

- `src/components/AdministrativeModule.jsx` (sección «Caja y turnos»: `NuevaCajaModal`, `FlujoCajaContent`, detalle del turno; `ResumenDelDiaVentas` en Ventas).
- `src/components/turno/*` (`InicioDeTurno`, `ElegirMaquina`, `TurnoVendedorBarra`, `CerrarTurno`, `ResumenCierre`, `ConteoEfectivo`, `TrabajadoresSinTerminar`, `SupervisionTurno`, `ForzarTerminoForm`, `RegistrarMovimientoCaja`, `MisTurnos`).
- `src/components/caja/*` (caja física: `AperturaCierreCajas`, `AbrirCajaFisica`, `CerrarCajaFisica`, `MovimientoCajaFisica`, `RegistroAperturas`, `ResumenDelDiaCajas`, `IniciarMiTurno`, `MiTurnoDeVenta`, `MaquinasDeLasCajas`).
- `src/lib/salesApi.js` (`createCajaV2`, `terminarTurno`, `closeCaja`, `getCajaResumen`, `getResumenDiario`), `src/lib/cajaFisica.js`, `src/lib/supervision.js`, `src/lib/movimientosCaja.js`, `src/lib/rolesCaja.js`, `src/lib/v2Features.js`, `src/lib/propinas.js` (propinas por medio de pago en los resúmenes), `src/lib/comprobanteCierre.js`.
- Backend (`Gestflow-Backend-V2`): `app/api/routes/cajas.py`, `app/services/cajas.py`.
