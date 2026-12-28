# Manual de uso de la web — dueño, encargado y vendedor

> **Última actualización:** 2026-12-28 — MrCasuela (creado: uso diario de la web por rol, verificado contra el código de Develop)
> (actualizar esta línea cada vez que se edite el documento)

> **Alcance:** cómo se usa la web de AUNARO día a día, según el rol de cada persona. Describe lo que hay hoy en `Develop` contra Backend V2. El superadmin tiene su propio manual: [`MANUAL_GESTOR_NEGOCIOS.md`](MANUAL_GESTOR_NEGOCIOS.md).
>
> La caja funciona de **dos formas**, según la bandera `cajaFisicaManda`:
> - **Apagada:** es lo que hay hoy en producción, y la que describe este manual.
> - **Encendida («la caja física manda»):** donde cambia algo se marca con **[Caja física]**.
>
> El detalle de la caja está en [`../proceso/PROCESO_CAJA_APERTURA_CIERRE.md`](../proceso/PROCESO_CAJA_APERTURA_CIERRE.md), y el de la venta en [`../proceso/PROCESO_VENTA.md`](../proceso/PROCESO_VENTA.md).

---

## 1. Antes de empezar

### 1.1 Qué rol tienes

| En la lista de Usuarios se llama | Qué hace en la web |
|---|---|
| **Dueño de negocio** | Ve todos sus locales: crea locales, usuarios y máquinas de cobro, y conecta Mercado Pago. Puede entrar a cualquier local y hacer todo lo que hace un encargado. |
| **Encargado de local** | Maneja un solo local: Dashboard, Administración (ventas, caja, mesas no cobradas, fondo de emergencia), Inventario y los vendedores de su local. **En un local con mesas no vende:** no abre ni cobra pedidos. |
| **Vendedor** | Solo el punto de venta de su local (mesas o venta directa) y «Mis turnos». Necesita un turno abierto para vender. |

Un encargado o un vendedor puede tener más de un local asignado. En ese caso aparece **«Cambiar de local»** en la barra de arriba. Si tiene un turno abierto, la web le avisa antes de cambiar. El dueño no lo necesita: entra a cualquiera de sus locales desde «Inicio».

### 1.2 Entrar

1. Escribe tu correo y tu contraseña. El ojo de la derecha muestra u oculta la contraseña.
2. Si el sistema te pide **«Cambia tu contraseña»** (pasa la primera vez, o cuando alguien te restableció la clave), escribe la actual y dos veces la nueva. La nueva lleva al menos 8 caracteres, una letra y un número, y no puede ser de las más comunes ni igual a la actual.
3. Cada rol llega a un lugar distinto:
   - el dueño, a **«Inicio»**, con sus locales;
   - el encargado, al **Dashboard** de su local;
   - el vendedor, a la pregunta **«¿Iniciar turno?»** (ver §4.1).

La primera vez se abre un **tour guiado** con los pasos según tu rol. Puedes avanzar con «Siguiente» o saltarlo. Hoy no hay botón para repetirlo.

### 1.3 La pantalla

- **Menú lateral, a la izquierda:**
  - arriba, la parte «Descubrir»: Inicio, Usuarios, Máquinas POS, Dashboard (lo que te toque según tu rol);
  - dentro de un local, «Gestión del local», con Administración, Punto de venta (o POS Restaurante) e Inventario;
  - abajo, **«Cerrar sesión»**.
  - En teléfonos y tablets (menos de 1024 px de ancho), el menú se abre con el botón **«Abrir menú»**.
- **Barra de arriba:** «Cambiar de local» (si tienes más de uno), la barra de tu turno (si eres vendedor), el engranaje de **Configuración** y el cambio entre **modo claro y oscuro**.
- **Sin conexión:** si se cae la conexión con el servidor, la web muestra «No hay conexión con el servidor» y vuelve a intentar cada 10 segundos. **No cierra tu sesión.** Cuando aparece «Comprobar conexión», solo revisa si ya hay conexión: después tienes que repetir lo que estabas haciendo.

---

## 2. Dueño de negocio

### 2.1 Inicio

El menú «Inicio» muestra el resumen del negocio y la lista **«Mis locales»**: nombre, dirección, tipo de local (con mesas o al paso) y **flujo de venta**.

El flujo indica cuántas ventas tuvo cada local en el período que elijas: verde es bajo, amarillo medio y rojo alto. Se actualiza solo cada minuto. Una flecha compara la última hora con la anterior.

- **Buscar local** y el filtro por flujo: para encontrar un local rápido.
- **«Umbral de flujo»:** elige el período en horas y desde cuántas ventas el flujo es medio o alto. Es uno solo para todo el negocio.
- **«Usuarios»:** abre la lista de las personas de todos tus locales (ver §2.4).
- **«Crear local»:** ver §2.2.
- **«¿Cómo funciona esta pantalla?»:** una guía corta de cada parte.
- **Entrar a un local:** haz clic en su fila y se abre el Dashboard de ese local.

Para volver al resumen del negocio desde dentro de un local, usa **«Inicio»** en el menú. Si escribes a mano la dirección de un local que no es tuyo, vuelves a Inicio con el aviso «Ese local no existe o no es tuyo».

### 2.2 Crear un local

1. En Inicio, pulsa **«Crear local»**. Si todavía no tienes locales, el botón dice «Crear primer local».
2. Escribe el **nombre** (obligatorio).
3. Escribe la **dirección** y pulsa **«Buscar dirección»** para elegirla en el mapa. La web no busca mientras escribes, porque las reglas de uso del mapa no lo permiten. Si no encuentra la dirección, el local se crea igual, pero no aparece en el mapa.
4. Si quieres, agrega un **teléfono**.
5. Elige el **tipo de local**:
   - **«Con mesas (restaurante)»:** se atiende con mesas, pedidos por mesa y comanda;
   - **«Comida al paso (caja + menú, sin mesas)»:** se vende en el mostrador con un carrito.

   El tipo decide qué pantalla de venta usa el local.
6. Pulsa **«Crear local»**.

Después, el local necesita algunas cosas para poder vender:
- una caja física (Administración → Caja y turnos);
- productos en venta (Inventario);
- mesas, si es restaurante (POS Restaurante → «Crear mesa»);
- vendedores (§2.4);
- para cobrar con tarjeta, máquinas de cobro y Mercado Pago (§2.5).

Para editar el nombre, el teléfono o la dirección, usa el lápiz de la fila del local en «Mis locales». Mercado Pago pide la dirección completa (calle, comuna y región) para crear la sucursal del local.

### 2.3 Dentro de un local

Al entrar a un local ves su **Dashboard**:
- ventas de hoy y de 7 días;
- ticket promedio;
- pedidos cancelados;
- estado del inventario;
- gráficos;
- si está encendido, la tarjeta del **fondo de emergencia**.

Desde el menú tienes **Administración**, **POS Restaurante** o **Punto de venta**, e **Inventario**. Lo que haces ahí es lo mismo que hace el encargado: ver §3.

### 2.4 Usuarios

En «Usuarios» se ve a la gente de todos tus locales: nombre, correo, rol, local y estado. Puedes filtrar por local y por estado.

**Crear un usuario:**
1. Pulsa **«Nuevo usuario»**.
2. Escribe nombre (obligatorio), apellido, correo y contraseña. La contraseña sigue la misma regla de §1.2.
3. Elige el rol: **Encargado de local** o **Vendedor**.
4. Elige el **local asignado**: el usuario solo tendrá acceso a ese local.
5. Guarda. Copia la contraseña antes de guardar, porque no se vuelve a mostrar.

**Acciones de cada usuario:**
- **«Editar»:** cambia nombre, apellido, rol y local.
- **«Sesiones»:** muestra los dispositivos donde tiene la cuenta abierta, y permite cerrar uno con un motivo (por ejemplo, «Perdió el celular»).
- **«Restablecer clave»:** genera una clave temporal y cierra sus sesiones. La clave se muestra **una sola vez** y también se envía por correo. Al entrar, la persona tiene que cambiarla.
- **«Desactivar» / «Reactivar»:** un usuario desactivado no puede entrar. No se borra.

### 2.5 Máquinas de cobro y Mercado Pago

**«Máquinas POS»**, en el menú, muestra los lectores de cobro de todo el negocio, por local. Desde ahí:
- registras una máquina: local, caja física y nombre (por ejemplo, «Point barra»);
- la mueves a otro local;
- ves las terminales que Mercado Pago tiene en tu cuenta pero GestFlow todavía no registró («Sin registrar»);
- conectas o desconectas la **cuenta de Mercado Pago**. Es una sola para todos tus locales y se administra solo aquí. Si la desconectas, ningún local puede cobrar con las máquinas Point hasta que conectes una cuenta y vuelvas a vincular cada caja.

**Solo el dueño conecta la cuenta de Mercado Pago**, porque cobra para todo el negocio. El encargado sí administra los lectores de su local, con el botón «POS» de la pantalla de mesas o «Configurar POS» en venta directa.

El detalle está en [`../proceso/PROCESO_CAJA_MP_PAIRING.md`](../proceso/PROCESO_CAJA_MP_PAIRING.md).

### 2.6 Vender como dueño

El dueño puede vender, pero, como cualquiera, necesita **su propio turno**:
- **Caja de turnos (hoy):** abre su turno en Administración → Caja y turnos → **«+ Abrir turno de caja»**, con el efectivo inicial.
- **[Caja física]** En un local al paso, Venta directa le ofrece **«Iniciar mi turno»** sobre una caja ya abierta. Después aparece **«Terminar mi turno»**, que hay que pulsar antes de cerrar la caja.

---

## 3. Encargado de local

Entras directo al **Dashboard** de tu local (ver §2.3). En el menú tienes:
- **Usuarios**, con los de tu local;
- **Dashboard**;
- **Administración**: Ventas, Caja y turnos, Mesas no cobradas (en un local al paso, «Pedidos no cobrados») y Fondo de emergencia;
- **POS Restaurante** (Gestión de Mesas) o **Punto de venta** (Venta directa);
- **Inventario**.

### 3.1 La caja del día

**Caja de turnos (hoy):**
- Cada vendedor abre su propio turno al entrar al punto de venta (§4.1).
- En un local al paso, tú también puedes abrir el tuyo con **«+ Abrir turno de caja»**, en Administración → Caja y turnos. En un restaurante el encargado no tiene turno propio, así que ese botón no aparece.
- Durante el día, en el detalle de cada turno:
  - registras **retiros, gastos e ingresos** con «Registrar movimiento»;
  - liberas la máquina de un vendedor;
  - con un motivo, usas «Forzar término».
- Al final, cierras cada turno con **«Cerrar turno»**:
  1. Revisas el resumen: fondo, ventas por medio de pago, propinas, movimientos y efectivo esperado.
  2. Cuentas los billetes y las monedas.
  3. Si no cuadra, escribes una nota (es obligatoria).
  4. Imprimes o descargas el comprobante.

**[Caja física]:**
- Abres la caja contando el fondo, en Hoy → La caja del día → «Abrir caja».
- Los vendedores inician su turno sobre esa caja.
- La caja se cierra en dos pasos:
  1. **Revisar:** se termina el turno de quien siga trabajando.
  2. **Contar:** se cuenta el cajón.

Todo el detalle está en [`../proceso/PROCESO_CAJA_APERTURA_CIERRE.md`](../proceso/PROCESO_CAJA_APERTURA_CIERRE.md).

### 3.2 Vendedores de tu local

En «Usuarios» ves a la gente de tu local. Con **«Nuevo usuario»** puedes crear **vendedores**, solo para tu local; encargados no. Las acciones de cada usuario son las mismas de §2.4.

### 3.3 Mesas (local con mesas)

En **POS Restaurante → Gestión de Mesas** ves el plano del salón:
- cada mesa con su estado: Disponible, Ocupada, En cobro o Inactiva;
- arriba, los números del salón: total de mesas, ocupadas y disponibles;
- filtros por estado y por zona, y un buscador.

El encargado **no abre ni cobra pedidos** en un restaurante: eso lo hace el mesero con su turno. Lo que sí puede hacer:
- **«Crear mesa»:** nombre, capacidad y una zona opcional, como «Terraza». Con el lápiz se edita y con el tacho se da de baja. Las mesas dadas de baja se ven con **«Ver dadas de baja»** y se pueden reactivar.
- **«Traspasar mesas»:** pasa mesas de un mesero a otro. Si el traspaso sale a medias, quedan marcadas solo las que fallaron.
- **«Agrupar mesas»:** junta dos o más mesas libres en un grupo. Al cobrar la mesa principal, el grupo se libera.
- **«Liberar mesa»:** deja disponible una mesa sin cobrarla, con un motivo de 3 a 300 caracteres. **Cancela lo que quedó sin cobrar.**

### 3.4 Inventario

Inventario tiene tres partes: **Resumen**, **Productos** y **Platos preparados**. Para que un producto aparezca en el punto de venta tiene que estar **«En venta»** en tu local. Mientras no exista el manual de Inventario, ver [`../referencia/FUNCIONALIDADES.md`](../referencia/FUNCIONALIDADES.md) §5.

---

## 4. Vendedor

### 4.1 Empezar el turno

Al entrar, la web revisa si tienes un turno abierto hoy. Si no lo tienes, pregunta **«¿Iniciar turno?»**:

1. Pulsa **«Iniciar turno»**. Si tienes más de un local, antes puedes elegir el local con «Cambiar de local».
2. **En un restaurante**, elige tu **máquina de cobro** («Elige tu máquina de cobro»):
   - con «Compartir esta máquina» la usas junto con otra persona;
   - con «Volver» puedes seguir **sin máquina**, y ese turno solo cobra en efectivo;
   - si el local no tiene ninguna máquina, aparece «Tu local no tiene máquinas de cobro registradas: tu turno quedará solo para cobros en efectivo.» y el botón **«Iniciar turno sin tarjeta»**.
3. Pulsa **«Abrir turno»**. Si el local tiene más de una caja física, antes elige **dónde trabajarás**; si tiene una sola, se elige sola. El turno no lleva plata: el efectivo inicial lo pone el encargado.

**[Caja física]** Si nadie abrió la caja todavía, verás **«El encargado todavía no abre la caja»**. Avísale y pulsa «Volver a revisar».

Si ya terminaste tu turno hoy, verás **«Tu turno terminó»**. No puedes vender de nuevo en ese turno: si sigues trabajando, pide al encargado que te abra uno nuevo.

### 4.2 La barra de tu turno

Arriba se ve:
- «Turno abierto desde las …»;
- con qué máquina cobras («Cobrarás con …», o «Compartes la máquina …» si la compartes);
- el botón **«Terminar mi turno»**.

Si tu turno quedó sin máquina, desde ahí puedes elegir una.

### 4.3 Vender en un restaurante (mesas)

1. En **Gestión de Mesas**, toca una mesa del plano.
2. Si es nueva, la mesa dice «Esta mesa todavía no tiene pedido». Busca los productos en la carta (por categoría) y súmalos con **«+»**; con «−» los quitas. Algunos platos preparados (como completos o sándwiches) piden elegir una opción, por ejemplo la proteína, y permiten sumar agregados.
3. Pulsa **«Agregar al pedido»**. El precio lo pone el sistema, no se escribe a mano.
4. Si quieres, anota la cantidad de **comensales** y una **nota** por producto (por ejemplo, «Ej: sin cebolla»).
5. Con **«Comanda»** ves e imprimes lo que va a cocina. Solo lleva lo que se prepara: si el pedido es solo de bebidas, la comanda lo explica.
6. Puedes volver a la mesa y agregar más productos las veces que haga falta.
7. Para cobrar, pulsa **«Cobrar»** (ver §4.5). Al terminar se imprime la boleta y la mesa queda disponible.

Además:
- **«Agrupar mesas»:** junta mesas libres; también la puede usar el vendedor.
- **Una mesa con dos pedidos:** pasa si dos personas la abrieron a la vez. La pantalla lo avisa, y «Cobrar» los cobra de a uno.
- **Traspasar y liberar mesas** lo hacen el encargado y el dueño (§3.3).

### 4.4 Vender al paso (venta directa)

1. En **Venta directa** ves los productos del local con su precio y su stock.
2. Suma cada producto con **«+»** (tocar la tarjeta no hace nada) y réstalo con «−».
3. Si el sistema tiene menos stock que lo que vendes, la tarjeta avisa «faltarán …». **La venta no se bloquea**: solo indica que hay que volver a contar ese producto.
4. Abajo aparece el total. Pulsa **«Cobrar · $…»** (ver §4.5).
5. Al terminar verás «Venta registrada correctamente.» y la **boleta**, para imprimirla con «Imprimir».

Si cierras la ventana de cobro sin cobrar, el pedido se cancela. El carrito **no se pierde si recargas la página**: se guarda por local y por turno. Pero no pasa a otra pestaña, y se pierde si cierras la pestaña.

**Pedidos sin cobrar:** si una venta quedó a medias (falló, o el cobro con tarjeta siguió en la máquina), arriba aparece **«Tienes 1 pedido sin cobrar»**, con «Cobrar» y «Cancelar». **Mientras haya pedidos sin cobrar no puedes terminar tu turno.**

### 4.5 Cobrar

En la ventana **«Método de Pago»**:

1. **Propina (opcional):** «Sin propina», 10 %, 15 %, 20 %, o un monto escrito en «Monto de propina» (solo números enteros). Se muestra «Consumo + propina = total». Una propina mayor que el consumo no deja cobrar: «La propina no puede ser mayor que el consumo: revísala.» En efectivo, la propina queda en la caja; con tarjeta, se cobra en la máquina.
2. **Efectivo:**
   1. Escribe el **monto recibido**. La web calcula el **vuelto**.
   2. Pulsa **«Confirmar pago en efectivo»**.

   Si el monto no alcanza, la web te lo dice antes de enviar nada.
3. **Tarjeta (MercadoPago Point):**
   1. Elige «MercadoPago Point». El cobro se envía solo a tu máquina.
   2. La pantalla dice «Esperando que el cliente pase la tarjeta...».
   3. Cuando el pago se aprueba, la venta se cierra sola.

   Mientras el cobro está en la máquina, no se puede cobrar en efectivo, cancelar el pedido ni liberar la mesa, y el navegador avisa antes de recargar.
   - **Para anular el cobro:** «Cancelar pago en terminal». Si la máquina ya lo está procesando, la web sigue esperando. «Ya lo cancelé en la máquina» vuelve a consultar.
   - **Si la máquina no recibe el pago:** después de un rato aparece «No detectamos el pago en la terminal…»; revisa el monto y vuelve a enviarlo. Un cobro que nadie cancela vence a los 16 minutos.
   - Si tu turno no tiene máquina, solo aparece efectivo: «Tu turno no tiene máquina de cobro: solo puedes cobrar en efectivo.»

### 4.6 Terminar el turno

Al terminar tu jornada, pulsa **«Terminar mi turno»** en la barra de arriba y confirma con «Terminar turno». La máquina queda libre y ya no puedes vender en ese turno. **La caja queda abierta:** la cuenta y la cierra el encargado o el dueño.

No se puede terminar el turno si tienes pedidos sin cobrar (en venta directa) o mesas abiertas. Cóbralos, cancélalos o pide al encargado que traspase tus mesas.

### 4.7 Mis turnos

En **«Mis turnos»** ves cuándo abrió y cerró cada uno de tus turnos y cuánto vendiste. Puedes filtrar por fecha y abrir el **resumen** de cada turno. Es solo para consultar.

---

## 5. Configuración (todos)

El engranaje de la barra de arriba abre **Configuración**:
- **Perfil:** nombre y apellido (se pueden editar), correo, plan y cargo.
- **Contraseña:** escribe la actual y dos veces la nueva (regla de §1.2).
- **Mis sesiones:** los dispositivos donde tu cuenta está abierta.

---

## 6. Problemas frecuentes

| Ves | Qué pasa | Qué hacer |
|---|---|---|
| «No hay conexión con el servidor» | Se cayó la conexión o el servidor no responde | Espera: la web vuelve a intentar sola cada 10 segundos y no cierra tu sesión. |
| «El encargado todavía no abre la caja» **[Caja física]** | Nadie abrió la caja del local | Avisa al encargado o al dueño y pulsa «Volver a revisar». |
| «Tu turno terminó» | Ya terminaste tu turno de hoy | Si sigues trabajando, pide al encargado un turno nuevo. |
| «En un restaurante los pedidos los abre el mesero con su turno: el encargado no abre pedidos.» | Un encargado intentó abrir un pedido en un restaurante | Que el pedido lo tome un mesero con su turno. |
| «Solo el administrador del local o el dueño cierran la caja. Termina tu turno y avísales.» | Un vendedor intentó cerrar la caja | Termina tu turno; la caja la cierra el encargado o el dueño. |
| «Tienes 1 pedido sin cobrar» | Una venta al paso quedó a medias | Cóbrala o cancélala antes de terminar tu turno. |
| «La máquina todavía tiene el cobro activo…» | El cobro con tarjeta sigue en el lector | Cancélalo en el lector o espera a que venza (16 minutos). |
| «No hay productos en venta para este local» | Ningún producto está «En venta» en el local | El encargado o el dueño los activa en Inventario → Productos. |
| «Ese local no existe o no es tuyo» | Se abrió a mano la dirección de un local ajeno | Vuelve a Inicio y entra desde la lista. |

---

## 7. Ficha técnica

| Pantalla | Ruta | Componente |
|---|---|---|
| Entrar / cambio de contraseña | (antes de iniciar sesión) | `App.jsx` → `LoginPage.jsx`, `CambioContrasenaObligatorio.jsx` |
| Menú lateral y barra superior | — | `AppShell.jsx`, `CambiarLocal.jsx`, `turno/TurnoVendedorBarra.jsx` |
| Inicio (dueño) | `/admin` | `AdminDashboard.jsx`, `LocalsGrid.jsx`, `CreateLocalDrawer.jsx`, `EditarLocalDialog.jsx` |
| Dashboard del local | `/local/:localId/dashboard` | `LocalDashboard.jsx` |
| Usuarios | `/usuarios`, `/local/:localId/usuarios` | `UsersListPage.jsx`, `EditarUsuarioDialog.jsx`, `ClaveTemporalDialog.jsx`, `SesionesEmpleadoDialog.jsx` (reglas en `src/lib/altaUsuario.js`) |
| Máquinas POS | `/maquinas` | `MaquinasNegocioPage.jsx`, `pos/MPConfigDrawer.jsx` |
| Inicio de turno del vendedor | (antes del router) | `turno/InicioDeTurno.jsx`, `turno/ElegirMaquina.jsx` |
| Gestión de Mesas | `/local/:localId/pos` | `pos/POSModule.jsx`, `pos/MesaWorkspace.jsx`, `pos/MesasVisualization.jsx` |
| Venta directa | `/local/:localId/pos/venta-directa` | `pos/VentaDirectaView.jsx`, `pos/PedidosSinCobrar.jsx`, `caja/IniciarMiTurno.jsx` |
| Cobro | — | `pos/MercadoPagoModal.jsx` |
| Mis turnos | `/local/:localId/pos/mis-turnos` | `turno/MisTurnos.jsx` |
| Configuración | `/configuracion` | `ConfiguracionPage.jsx`, `MisSesiones.jsx` |

Las rutas de cada rol se arman en `src/routes/AuthenticatedRoutes.jsx` (`OwnerRoutes`, `AdminRoutes`, `WorkerRoutes`). Quién vende y quién cierra la caja se define en `src/lib/rolesCaja.js`.
