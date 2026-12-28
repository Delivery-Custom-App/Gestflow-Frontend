# Auditoría de noviembre 2026 — registro reconstruido

> **Última actualización:** 2026-12-28 — MrCasuela (creado: registro reconstruido desde los commits del #189)
> (actualizar esta línea cada vez que se edite el documento)

> **⚠️ El informe original no está disponible.** No está en este repo ni en otro lugar conocido. Este registro se armó desde los 43 commits del PR #189 (`fix/auditoria-graves`, del 13 al 18 de noviembre de 2026), que citan el código de cada hallazgo en el mensaje. Cada arreglo se comprobó contra el código de `Develop` (`a7857d1`): lo que agregó cada commit sigue en el código.
>
> Por eso:
> - **Solo se sabe qué se arregló, no qué decía cada hallazgo.** La columna «Arreglo» describe el cambio en el código, no el texto del informe.
> - **Los códigos que no aparecen en ningún commit quedan en «estado desconocido»**, no como resueltos ni como abiertos (ver §3).
> - **Cubre solo el frontend.** Si la auditoría también revisó el backend o la app móvil, esos hallazgos se arreglaron (o no) en sus repos.
> - El nombre de cada grupo se dedujo de los arreglos; no viene del informe.

---

## 1. Resumen

| Grupo (deducido) | Códigos con arreglo | Huecos en la numeración |
|---|---|---|
| **S** — Seguridad | S-01, S-02, S-04, S-06, S-08, S-09, S-10, S-12 | S-03, S-05, S-07, S-11 |
| **A** — Build, CI e infraestructura | A-01, A-03, A-04 | A-02 |
| **B** — Reglas de negocio (caja, cobro, mesas, rutas) | B-01 a B-13, B-15, B-16 | B-14 |
| **C** — Errores, red y sesión | C-01 a C-05, C-07 | C-06 |
| **E** — Rendimiento | E-01, E-05, E-06, E-08 | E-02, E-03, E-04, E-07 |
| **F** — Pantallas, textos y accesibilidad | F-01, F-05, F-06, F-08 | F-02, F-03, F-04, F-07 |

40 códigos tienen arreglo. Como no se conoce el último número de cada grupo, puede haber más hallazgos después de S-12, A-04, B-16, C-07, E-08 y F-08.

---

## 2. Hallazgos con arreglo

Fecha de los commits: 2026-11-13, salvo los marcados.

### S — Seguridad

| Código | Arreglo | Commit |
|---|---|---|
| S-01 | Un pedido ya no se da por pagado con Mercado Pago abriendo una dirección. `MercadoPagoReturn` cerraba como cobrado cualquier pedido abierto con solo abrir `/?mp_status=approved&mp_order_id=<id>`, sin consultar ningún pago; era del checkout por enlace del backend anterior. Se quitó el componente y `completeOrderMercadoPago`; el cobro con tarjeta sigue por Point, que consulta el estado al backend. | `0aa946a` |
| S-02 | La cuenta de la mesa escapa los nombres que imprime (producto, mesa, comensales). Antes un nombre con HTML se ejecutaba en el iframe de impresión; en el build solo lo frenaba la CSP. | `98e1d43` |
| S-04 | El formulario de contraseña aplica la misma regla que el backend: al menos 8 caracteres, una letra y un número, que no sea de las más comunes y que no sea la actual. Se avisa antes de enviar, en el cambio obligatorio y en Configuración. | `1ac2a85` |
| S-06 | Cabeceras de seguridad en las páginas del frontend (`nginx/security-headers.conf`). Ver [`PROPUESTA_HEADERS_NGINX.md`](PROPUESTA_HEADERS_NGINX.md). | `0352815` |
| S-08 | `npm audit fix`; `tailwindcss`, `@tailwindcss/vite` y `terser` pasan a `devDependencies`. | `efa753e` |
| S-09 | La dirección del local se busca una vez en Nominatim con «Buscar dirección» (o al guardar), sin autocompletar mientras se escribe, porque las reglas de uso de Nominatim lo prohíben. | `235eb35` |
| S-10 | La huella sha256 del script inline de `index.html` (el que evita el parpadeo del tema) se calcula en cada build (`scripts/cspHtml.js`); antes estaba escrita a mano en `vite.config.js`. El 18-11 se corrigió para calcularla con saltos de línea LF, como el navegador: en un build hecho en Windows bloqueaba el script. | `f9ff872`, `ebef827` (18-11) |
| S-12 | El servidor de desarrollo escucha solo en `localhost`, salvo que se defina `VITE_DEV_HOST`. | `1508c16` |

### A — Build, CI e infraestructura

| Código | Arreglo | Commit |
|---|---|---|
| A-01 | El `Dockerfile` recibe `VITE_CAJA_FISICA_MANDA` como argumento de build (por defecto `false`). Antes la imagen de producción dejaba la bandera siempre apagada. | `55e0168` |
| A-03 | La CI corre también en los PR a `Develop`, y el lint completo pasa a ser bloqueante (el repo está en 0 errores). Ver [`../referencia/CI_CD.md`](../referencia/CI_CD.md). | `88da937` |
| A-04 | `client_max_body_size 6m` en `/api/` de nginx: las planillas pesan hasta 5 MB y el límite por defecto es 1 MB. | `9269e4d` |

### B — Reglas de negocio

| Código | Arreglo | Commit |
|---|---|---|
| B-01 | Un restaurante sin máquinas de cobro inicia el turno solo para efectivo («Iniciar turno sin tarjeta»). Antes el vendedor no podía vender. El 18-11 se agregó que no se le vuelva a preguntar por la máquina en cada carga. | `4d9c81f`, `9ccef27` (18-11) |
| B-02 | Las propinas se ven por medio de pago en el cierre (turno y caja física), el comprobante, Ventas → Hoy, el resumen del día y el resumen del turno. La ventana de cobro explica a dónde va la propina. | `a83941e` (15-11), `2d0efd9` (18-11) |
| B-03 | Un turno terminado (sigue `open` hasta que se cierra su caja) ya no se cuenta en «Turnos abiertos» ni «En turno», y la tabla lo muestra como «Terminado». | `806cf97` |
| B-04 | Un turno viejo sin apertura se cierra desde su resumen. El 18-11 se limitó a cuando la caja física manda: con la bandera apagada ningún turno tiene apertura y el cierre correcto es el arqueo. | `bdb1ed4`, `630d39f` (18-11) |
| B-05 | El estado del pedido de la mesa se muestra con su etiqueta (se usa el estado del backend, `status_v2`). | `4d6dac8` |
| B-06 | La boleta del cobro de la mesa sale del backend, con los datos del negocio; si el backend no responde, se imprime la plantilla local. | `4e057f3` |
| B-07 | «Valor total inv.» del dashboard lee el campo que calcula `inventoryApi`. | `c1599cc` |
| B-08 | Un turno sin máquina de cobro no ofrece la tarjeta, solo efectivo. | `b43ca80` |
| B-09 | El resumen del día de las cajas muestra las ventas en otros medios. | `b8a7548` |
| B-10 | Rutas que seguían abiertas aunque su pantalla ya no corresponde: `/local/:localId/pos/mesa/:mesaId` lleva al plano de mesas (`/local/:localId/pos`), que la reemplazó en el #170; Proveedores solo existe con la bandera `suppliers`, y venta directa solo en un local al paso. El commit junta B-10 y B-11; esta división sale de los comentarios del código. | `b2f7f1e` |
| B-11 | El dueño solo abre sus locales (`OwnerLocalGuard`): un id escrito a mano que no está en su lista vuelve a `/admin` con el aviso «Ese local no existe o no es tuyo», en vez de mostrar pantallas vacías con $0. Si la lista no se pudo cargar, no se bloquea. | `b2f7f1e` |
| B-12 | La caja física avisa cuando quedó abierta desde un día anterior. | `9c0e7e7` |
| B-13 | Aviso, sin bloquear, cuando el precio de venta queda bajo el costo; el nombre del producto se muestra como está guardado («iPhone», «IPA»). | `34a46da` |
| B-15 | La propina va solo en enteros y no puede superar el consumo; el conteo de efectivo acepta hasta 5 dígitos por denominación. | `c7f78f6` |
| B-16 | La comanda explica por qué está vacía: solo lleva lo que se prepara en cocina. | `9c0d9f0` |

### C — Errores, red y sesión

| Código | Arreglo | Commit |
|---|---|---|
| C-01 | Una caída breve del servidor ya no cierra la sesión al recargar. Solo un 401, 403 o 404 la cierra; sin red, con 5xx o con 429 la app muestra «No hay conexión con el servidor», conserva la sesión y reintenta cada 10 segundos. | `a2d849f` |
| C-02 | Si no se puede confirmar la cancelación del cobro con tarjeta (sin red, 5xx o 429), se sigue esperando el pago en vez de volver a ofrecer efectivo. | `b3e35a7` |
| C-03 | Cobrar una mesa en efectivo ya no empieza con un error 400: el pedido pasa antes por los estados que faltan. | `c548099` |
| C-04 | Los errores 422 de validación se muestran en castellano y por campo; un 502/503/504 del proxy ya no muestra el HTML de nginx; el botón de cerrar los avisos tiene etiqueta en castellano. | `1377416` |
| C-05 | «Comprobar conexión» dice que solo comprueba la conexión (no repite la acción que falló) y avisa el resultado. | `b537d3a` |
| C-07 | El carrito de venta directa sobrevive a una recarga, guardado por local y turno. | `1b5f7a6` |

### E — Rendimiento

| Código | Arreglo | Commit |
|---|---|---|
| E-01 | La foto del login baja de 8,7 MB a 144 KB, en WebP y con carga perezosa. | `0528f3e` |
| E-05 | Compresión gzip de JS, CSS, JSON y SVG en nginx. | `9269e4d` |
| E-06 | Sin la espera fija de 600 ms al abrir la app: aparece apenas se sabe quién es. | `17673cc` |
| E-08 | El gráfico de stock tiene tamaño fijo; antes medía 0 al montar y dejaba un aviso en la consola. | `ae9e70c` |

### F — Pantallas, textos y accesibilidad

| Código | Arreglo | Commit |
|---|---|---|
| F-01 | El menú lateral es desplegable bajo 1024 px (teléfono y tablet); en tablet vertical los botones bajan de línea. | `45334f4` |
| F-05 | La lista del menú lateral se desplaza en vez de quedar tapada por el pie. | `45334f4` |
| F-06 | La app habla de tú en vez de vos; tildes, plurales e idioma de la página. El 18-11 se corrigió el voseo que quedaba y se agregó una prueba que lo detecta (`src/test/textosEnTu.test.js`). | `14cae9c`, `51d929a` (18-11) |
| F-08 | El error del login se anuncia a los lectores de pantalla. | `8dccef0` |

### Sin código de la auditoría

Dos commits del mismo PR no citan ningún código: `748adf3` (18-11; el nombre en la carta de la mesa ya no se parte letra por letra y las acciones de usuarios bajan de línea) y `9ccef27` (18-11; completa B-01, ver arriba).

---

## 3. Estado desconocido

Estos códigos faltan en la numeración y no aparecen en ningún commit del #189. Sin el informe no se puede saber si:
- se descartaron,
- eran del backend o de la app móvil,
- se arreglaron antes con otro nombre,
- o siguen abiertos.

**S-03, S-05, S-07, S-11, A-02, B-14, C-06, E-02, E-03, E-04, E-07, F-02, F-03, F-04, F-07.**

> **Ojo con buscar estos códigos en el código.** Los comentarios de `src/` usan además **otra numeración, anterior**, con las mismas letras: tareas del plan de integración con Backend V2, como «A-02: física o digital» en `CajaFisicaModal.jsx`, «A-05 (B-19)» en las zonas de mesas o «A-09 (B-14)» en `useCurrentBusiness.js`. Un `A-02` o un `B-14` en un comentario **no** es el hallazgo de esta auditoría. Solo cuentan los que el código o el commit citan como «auditoría X-NN».

---

## 4. Cómo seguir

- Si aparece el informe original, hay que reemplazar la columna «Arreglo» por el texto del hallazgo y resolver la §3.
- Hallazgo nuevo arreglado: se agrega a su tabla con el commit y se cita en el mensaje como `(auditoría X-NN)`, igual que en el #189.
