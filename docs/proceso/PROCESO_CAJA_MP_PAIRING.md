# Proceso — Vinculación de Caja con MercadoPago

> **Última actualización:** 2026-12-27 — MrCasuela (caja física en vez de caja, rutas /cajas-fisicas, solo el dueño conecta la cuenta, paso needs_account)
> (actualizar esta línea cada vez que se edite el documento)

> **Nota de alcance:** proceso vivo hoy contra **Gestflow-Backend-V2** (a diferencia de otros documentos en esta carpeta, no hay ambigüedad de backend acá). Complementa a [`PROCESO_VENTA.md`](PROCESO_VENTA.md) — este documento cubre cómo una caja llega a poder cobrar con MercadoPago Point; una vez vinculada, el cobro en sí sigue el subproceso de pago de ese documento (§2.3).

---

## 1. Descripción del proceso

### 1.1 Objetivo

Vincular una **caja física** de un local (el puesto permanente donde está la terminal) con un dispositivo/cuenta de MercadoPago (POS físico Point Smart), para que esa caja pueda cobrar con tarjeta. Se hace desde Administración → Caja y turnos, en la fila de cada caja física (con la bandera `cajaFisicaManda` encendida, en la parte «Cajas y máquinas»), con la bandera `cajaMpPairing` encendida.

### 1.2 Actores

| Actor | Rol |
|---|---|
| **Dueño (Admin Negocio) / Encargado (Admin)** | Ejecutan la vinculación desde el módulo Administrativo. **Solo el dueño puede conectar la cuenta de MercadoPago** del negocio, en Máquinas POS (#151, `puedeConectarMercadoPago` en `src/lib/rolesCaja.js`): si falta la cuenta, el encargado ve «La cuenta de MercadoPago la conecta el dueño del negocio, en Máquinas POS.» en vez del botón. Con la cuenta ya conectada, el encargado sí vincula cajas y administra los lectores de su local. |
| **Sistema Web** | `Gestflow-Frontend` — modal de vinculación. |
| **Backend V2** | Orquesta la conversación con la API de MercadoPago. |
| **MercadoPago** | Plataforma externa — dueña de las Cajas/POS registrados en la cuenta del negocio. |

### 1.3 Precondiciones

- La caja física ya existe (se crea en Administración → Caja y turnos — ver [`PROCESO_CAJA_APERTURA_CIERRE.md`](PROCESO_CAJA_APERTURA_CIERRE.md)).
- El negocio tiene una cuenta de MercadoPago conectada (OAuth). Es una sola para todos sus locales y la conecta el dueño, solo desde Máquinas POS (`CuentaMercadoPagoDrawer`). Si falta, el modal pasa al paso `needs_account`: al dueño le ofrece «Ir a Máquinas POS»; al encargado le dice que la conecta el dueño.

### 1.4 Resultado esperado

La caja física queda con `pairing_status = paired` y un `terminal_id` asociado — a partir de ahí, el cobro con MercadoPago Point en esa caja funciona (`PROCESO_VENTA.md` §2.3). Qué máquina POS va en qué caja física se decide aparte (`MaquinasDeLasCajas` en Caja y turnos, y la página Máquinas POS del dueño); en restaurante el vendedor elige su máquina al iniciar el turno.

### 1.5 Alcance y fuera de alcance

Dentro: los caminos de vinculación (crear caja nueva en MP, usar POS existente, resolver falta de dirección, falta de cuenta). Fuera: el detalle de la conexión OAuth de la cuenta MercadoPago del negocio (`CuentaMercadoPagoDrawer`), el panel «Máquinas POS» de Caja y turnos, cobro en sí (cubierto en `PROCESO_VENTA.md`).

---

## 2. Diagrama BPMN (Mermaid)

Máquina de estados literal del componente (comentario en el código, `CajaMpPairingModal.jsx:16-17`): `choose_method → loading_available → choose_existing → provisioning → needs_account → needs_oauth → needs_location → awaiting_pairing → verifying → paired → error`.

```mermaid
flowchart TD
    Start(("Admin abre
    Vincular máquina de cobro")) --> Gw{Elige método}

    Gw -->|Elegir una máquina que ya tengo| Load["Buscando máquinas:
    sin caja, en otra caja y,
    para el dueño, sin registrar"]
    Load --> List{"Hay alguna
    máquina?"}
    List -->|Sí| Choose[Elegir una de la lista]
    List -->|No| NoneMsg["Mensaje: revisar o agregar
    en Máquinas POS"]
    Choose --> Assign["Ponerla en esta caja
    (registrarla antes si hace falta)"]
    Assign --> AssignResult{Resultado}
    AssignResult -->|paired de inmediato| Paired(("✅ Vinculada"))
    AssignResult -->|pendiente| Waiting

    Gw -->|Vincular una nueva con código QR| Provision[Provisionar en MercadoPago]
    Provision --> ProvResult{Resultado}
    ProvResult -->|falta cuenta MP| NeedsAcc["Conectar cuenta MP
    (solo el dueño; al encargado
    se le avisa)"]
    NeedsAcc --> Gw
    ProvResult -->|cuenta conectada con token| NeedsOauth["Reconectar con
    «Conectar con MercadoPago»"]
    NeedsOauth --> Gw
    ProvResult -->|OK| Waiting["Esperando emparejar:
    escanear QR / elegir Caja
    en la terminal física"]
    ProvResult -->|"falta dirección del local"| NeedsAddr["Completar dirección
    del local (calle/comuna/
    región/lat/long)"]
    NeedsAddr --> Provision
    ProvResult -->|otro error| Err(["❌ Error, reintentar"])

    Waiting --> Verify["Admin confirma:
    'Ya la escaneé, comprobar'"]
    Verify --> VerResult{Verificación}
    VerResult -->|paired| Paired
    VerResult -->|todavía no| Waiting
    VerResult -->|error| Err

    NoneMsg --> Gw
    Err --> Gw
```

---

## 3. Detalle de actividades

| Actividad | Qué hace el usuario/sistema | Componente técnico | API / Evento | Datos principales |
|---|---|---|---|---|
| Elegir método | El admin decide entre «Elegir una máquina que ya tengo» y «Vincular una nueva con código QR» | `CajaMpPairingModal.jsx` (`choose_method`) | — | — |
| Buscar máquinas | Lista las del local sin caja o en otra caja y, para el dueño, las que Mercado Pago ve y GestFlow no (se suman cuando responden) | `handleShowExisting` → `lib/maquinasParaCaja.js` | `GET /locals/{localId}/mp/available-pos`, `GET /pos-machines?local_id=`, `GET /pos-machines/negocio` | nombre, caja actual, terminal |
| Poner la máquina en la caja | Sin caja: la asigna. En otra caja: la mueve. Sin registrar: la agrega al local y la asigna | `handleSelectExisting` → `ponerMaquinaEnCaja` | `POST /cajas-fisicas/{id}/mp/assign-existing`, `PATCH /pos-machines/{id}`, `POST /webhooks/mercadopago-pos` | `mercadopago_pos_id`, `caja_fisica_id` |
| Provisionar Caja nueva | Crea una Caja nueva del lado de MercadoPago para esta caja física | `handleProvision` | `POST /cajas-fisicas/{cajaFisicaId}/mp/provision` | — |
| Falta la cuenta MP | Si el backend dice que el negocio no tiene cuenta conectada, el dueño puede conectarla desde el mismo modal; el encargado ve el aviso | `needs_account` | — | — |
| Completar dirección del local | Si MP rechaza el provisioning por falta de dirección, se pide completarla | `handleSaveLocation` | `PUT /locals/{localId}/mp-location` | `street_name`, `city_name`, `state_name`, `latitude`, `longitude` |
| Esperar emparejamiento | El operador escanea el QR / selecciona la Caja directamente en la terminal física Point | pantalla de instrucciones (`awaiting_pairing`) | — | — |
| Verificar emparejamiento | El admin confirma manualmente que ya emparejó, y el sistema chequea contra MP | `handleVerify` | `POST /cajas-fisicas/{cajaFisicaId}/mp/verify-pairing` | `pairing_status`, `terminal_id` |

---

## 4. Errores y excepciones

| Error | Causa | Qué ve el usuario | Cómo responde el sistema |
|---|---|---|---|
| Falta dirección del local | MercadoPago rechaza el provisioning porque el local no tiene dirección cargada | Formulario de dirección | Pide completar y reintenta el provisioning automáticamente al guardar |
| Sin máquinas para elegir | No hay ninguna sin caja, en otra caja ni sin registrar | «No hay otra máquina para poner en esta caja.» | Dueño: «Ir a Máquinas POS». Encargado: que la agregue el dueño |
| Cuenta conectada con token | El provisioning exige la conexión OAuth | «La cuenta está conectada con un token…» | Paso `needs_oauth`, con «Volver» |
| Verificación sin éxito | El operador todavía no eligió esta Caja en la terminal física | «Todavía no vemos la máquina. Revisa que en ella hayas elegido «Caja xxxxxxxx» y vuelve a comprobar.» | Se queda en `awaiting_pairing`, permite reintentar verificar |
| Falta la cuenta de MercadoPago | El negocio no tiene cuenta conectada | Dueño: «Ir a Máquinas POS». Encargado: «La cuenta de MercadoPago la conecta el dueño del negocio, en Máquinas POS.» | Paso `needs_account`, con «Volver» |
| Error genérico de API (provisioning, asignación, verificación) | Fallo de red o de MercadoPago | Mensaje de error + botón "Reintentar" | Vuelve a `choose_method` |

---

## 5. Trazabilidad: Actividad BPMN → Componente técnico → API/Evento → Datos

| Actividad BPMN | Componente técnico | API / Evento | Datos involucrados |
|---|---|---|---|
| Buscar máquinas | `handleShowExisting` → `listarMaquinasParaCaja`, `listarMaquinasSinRegistrar` | `GET .../mp/available-pos`, `GET /pos-machines`, `GET /pos-machines/negocio` | máquinas y su caja |
| Poner la máquina en la caja | `handleSelectExisting` → `ponerMaquinaEnCaja` | `assign-existing`, `PATCH /pos-machines/{id}`, `POST /webhooks/mercadopago-pos` | `caja_fisica_id` |
| Provisionar Caja nueva | `handleProvision` → `provisionCajaFisicaMp` | `POST /cajas-fisicas/{id}/mp/provision` | — |
| Completar dirección | `handleSaveLocation` | `PUT /locals/{id}/mp-location` | dirección + coordenadas |
| Verificar emparejamiento | `handleVerify` → `verifyCajaFisicaMpPairing` | `POST /cajas-fisicas/{id}/mp/verify-pairing` | `pairing_status`, `terminal_id` |

---

## 6. Brechas funcionales conocidas

- [ ] **6.1 — Detección de "falta dirección" por coincidencia de texto.** `handleProvision` (`CajaMpPairingModal.jsx:38-45`) decide si mostrar el formulario de dirección buscando la palabra `"direccion"` (sin importar tildes) dentro del mensaje de error que devuelve el backend, en vez de un código de error estructurado. **Implicación:** si el backend cambia la redacción del mensaje, este camino se rompe silenciosamente y el usuario ve un error genérico en lugar del formulario de dirección.

---

## 7. Referencias de archivo

- `src/components/pos/CajaMpPairingModal.jsx` — modal completo, máquina de estados.
- `src/lib/administrativeApi.js` — `provisionCajaFisicaMp`, `verifyCajaFisicaMpPairing`, `putLocalMpLocation`, `getAvailableMpPos`, `assignExistingMpPos`.
- `src/lib/rolesCaja.js` — `puedeConectarMercadoPago`, `MENSAJE_SOLO_DUENO_CONECTA_MP`.
- `src/components/pos/CuentaMercadoPagoDrawer.jsx` — cuenta del negocio (OAuth o token), solo desde Máquinas POS.
- `src/components/pos/MPConfigDrawer.jsx` — lectores del local y estado de la cuenta.
- Backend (`Gestflow-Backend-V2`): rutas `/cajas-fisicas/{id}/mp/*`, `/locals/{id}/mp/*`, `/locals/{id}/mp-location`.
