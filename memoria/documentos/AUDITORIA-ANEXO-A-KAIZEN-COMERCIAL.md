# Auditoría técnica de Zentralia para «Kaizen Comercial» (Anexo A)

| | |
|---|---|
| Empresa | **Kaizen Consulting IA** (el documento de origen dice «Kaizer»; el dueño confirmó **Kaizen** el 4 dic) |
| Encargo | «Orden de trabajo — Auditoría técnica de Zentralia / Kaizer Comercial», Anexo A del documento técnico v1.0 (4 dic 2026) |
| Modo | **Solo lectura.** No se cambió código, datos, configuración ni servicios. No se hicieron llamadas reales a APIs externas. |
| Código revisado | Repositorio `Memory-Claude--Nube`, rama `claude/intelligent-bell-t2ku4q`, commit `073a4b4` (4 dic 2026). Ramas `claude/wonderful-keller-4c8hoe` (ya incluida) y `claude/great-bohr-mrxk2c` (antigua, ver §2.4). |
| Servidor de producción | **No inspeccionado todavía.** Se entrega una herramienta de solo lectura (`herramientas/inspeccion-servidor/`) para obtenerlo (ver §7). |
| Marcas | **CONFIRMADO** = visto en el código (archivo:línea). **INFERIDO** = deducción razonable del código. **NO VERIFICADO** = solo el servidor lo puede confirmar. |
| Secretos | Ningún valor secreto aparece en este documento. Las rutas a archivos se dan relativas a la raíz del repositorio. |

Este informe **completa** la auditoría anterior (`memoria/documentos/AUDITORIA-KAIZEN-COMERCIAL.md`, 10 preguntas y matriz P0–P3). Aquella responde *qué hay y qué falta para vender*; esta da la **evidencia técnica** que pide el Anexo A: inventario, datos, APIs, permisos, hallazgos por severidad y plan.

---

## 1. Resumen ejecutivo

1. **Los «tres productos» son en realidad un solo repositorio con dos programas Node.js** sobre un mismo servidor Linux y un mismo PostgreSQL (en Docker):
   - `panel/servidor.js` es a la vez **Oficina** (modo central) y el **Panel de Correo IA con Reservas & Operaciones** (un proceso y una base por empresa).
   - `panel-cliente/servidor.js` es **Zentralia Desk** (un solo proceso y **una sola base para todas las empresas**, separadas por `cuenta_id`).
   - Chatwoot y n8n corren al lado, en Docker. Todo sale a internet por **Cloudflare Tunnel**. CONFIRMADO.
2. **No hay CRÍTICOS.** No se encontró ninguna vulnerabilidad explotable desde internet sin credenciales, y **no hay inyección SQL** (todas las consultas usan parámetros).
3. **Hay 6 hallazgos ALTOS** que conviene cerrar antes de construir Kaizen Comercial (§6):
   - **A-1:** claves guardadas en texto plano (token de Chatwoot, clave de IA, clave de correo).
   - **A-2:** una sola cabecera fija entrega la clave de IA de cualquier cliente a n8n.
   - **A-3:** todo entra a la base con el superusuario `postgres`.
   - **A-4:** en el Desk, quien tiene el módulo «Equipo» puede subirse permisos y cambiar la clave de un gerente.
   - **A-5:** una sola clave de Programador abre el Desk de todas las empresas y no pide un segundo paso (código) para entrar.
   - **A-6:** el respaldo nocturno **no guarda la llave del Desk**; tras restaurar, sus claves cifradas no se podrían leer.
4. **Para la parte comercial, los datos ya existen pero están repartidos** (§5):
   - Una misma persona puede estar en 3 CRM distintos (`crm_contactos`, los clientes del Desk y la tabla antigua `clientes`), además de en las tablas de origen.
   - No existe una entidad «oportunidad» aparte: el contacto lleva la etapa y la venta.
   - **Los WhatsApp que entran directo se guardan pero nadie los pasa al CRM.**
5. **Recomendación (§8):** una integración mínima y reversible **dentro de Oficina**. Usar `crm_contactos` como CRM maestro, agregar una tabla de eventos de integración con clave de idempotencia y dos conectores primero (WhatsApp entrante y formulario web). Sin servidor nuevo ni base nueva. Antes: cerrar A-1 a A-6 y probar una restauración de respaldo.
6. **Pendiente para cerrar la auditoría:** el informe del servidor (procesos, puertos, túnel, bases reales, respaldos) y una **prueba de restauración en un entorno aislado** (AUD-04).

---

## 2. Inventario por aplicación

### 2.1 Repositorio y versiones

| Dato | Valor | Estado |
|---|---|---|
| Repositorios | **1** (`Memory-Claude--Nube`). Los «tres productos» viven en él. | CONFIRMADO |
| Historia | 177 commits, del 27 nov 2026 al 4 dic 2026 | CONFIRMADO |
| Ramas remotas | `claude/intelligent-bell-t2ku4q` (trabajo actual), `claude/wonderful-keller-4c8hoe` (incluida en la actual), `claude/great-bohr-mrxk2c` (antigua, **sin historia común**, ver §2.4) | CONFIRMADO |
| Lenguaje | JavaScript (Node.js ≥ 18), HTML/CSS/JS sin frameworks, SQL (PostgreSQL), Bash y PowerShell para instalar | CONFIRMADO |
| Tamaño | ≈ 59 000 líneas en `.js` y `.html`; 115 archivos `.js` | CONFIRMADO |
| Dependencias externas | Pocas: `pg`, `bcryptjs`, `imapflow`, `mailparser`, `nodemailer`, `pdf-parse` (y `playwright` solo en pruebas). PDF, QR, Excel y sello son código propio. | CONFIRMADO |
| `package.json` | Solo en `panel-cliente/`. **`panel/` no tiene** `package.json` (las dependencias se instalan a mano en el servidor). | CONFIRMADO |
| Pruebas | 46 archivos: 40 `*.prueba.js` de integración y 6 `*.test.js` unitarios. Hoy pasan todos los de la suite (informe del 4 dic). | CONFIRMADO |

### 2.2 Aplicaciones

| Aplicación (nombre del documento) | Código | Proceso y puerto | Base de datos | Pantallas |
|---|---|---|---|---|
| **Oficina** (centro de Kaizen) | `panel/servidor.js` con `central.activo`; `panel/plataforma/*.js` (65 módulos) | `zentralia-central` (systemd). Puerto de Oficina: NO VERIFICADO (las pruebas de instalación consultan 3001 y 3090, `panel/servidor/actualizar-paneles.sh:47`) | Base central (`kaizen_central`; la de correo de ejemplo se llama `correos`, `panel/config.example.js:9`) | `panel/oficina.html` |
| **Panel de Correo IA** | `panel/servidor.js` (modo empresa) + `panel/motor/` (lectura IMAP o Microsoft Graph y clasificación con IA) | Un proceso por empresa (`zentralia-somosviajes`, y los que lanza Oficina desde el 3101) | Una por empresa: `panel_<slug>` (`panel/plataforma/central.js:1060-1064`) | `panel/index.html`, `control.html`, `asistente.html`, `facturas.html`, `crm.html` |
| **Reservas & Operaciones App** | `panel/plataforma/operaciones.js` (dentro del panel de cada empresa) | El mismo proceso del panel de correo | La misma `panel_<slug>` (tablas `op_*`, `clasificacion`) | `panel/operaciones.html`, `asesor.html`, `chofer.html` |
| **Zentralia Desk** | `panel-cliente/servidor.js`, `desk.js`, `redes.js`, `woocommerce.js` | Un solo proceso, `127.0.0.1:3110` (`panel-cliente/servidor.js:1510`) | **Una sola**: `panel_cliente`, separada por `cuenta_id` (`panel-cliente/esquema.sql`, 38 tablas) | `panel-cliente/desk.html`, `index.html` (panel clásico) |
| **Zentralia WB** (IA en redes) | `panel/plataforma/redes.js`, `whatsapp-auto.js`, `bajas.js`, `central.js` (webhook de Meta) | Dentro de Oficina | Base central | Dentro de `oficina.html` |
| Apoyo | Chatwoot (bandeja multicanal), n8n (flujos de correo y redes, `n8n/*.json`) | Docker (contenedores NO VERIFICADOS) | Chatwoot comparte el contenedor `chatwoot-postgres-1` (`panel/servidor/respaldo-servidor.js:23`) | — |
| Web pública | `web-kaizenia/` (5 páginas: inicio, servicios, términos, privacidad, eliminación de datos) | Hosting NO VERIFICADO | — | — |

### 2.3 Herramientas de instalación y respaldo

| Archivo | Qué hace | Estado |
|---|---|---|
| `herramientas/armar-paquete.sh` | Arma `zentralia-actualizacion.zip` | CONFIRMADO |
| `panel/servidor/actualizar-servidor.ps1` | Desde la PC del dueño: `ssh zentralia`, sube y llama a `actualizar-paneles.sh` | CONFIRMADO |
| `panel/servidor/actualizar-paneles.sh` | Copia el código a `/srv/zentralia/apps/{panel-correos,kaizen-pruebas}`, guarda la versión anterior en `/srv/zentralia/datos/codigo-anterior/` y reinicia con systemd | CONFIRMADO |
| `panel-cliente/instalar-panel-cliente.sh` | Instala el Desk y crea `/srv/zentralia/datos/panel-cliente.env` | CONFIRMADO |
| `panel/servidor/respaldo-servidor.js` + `instalar-respaldo.sh` | Respaldo nocturno cifrado (02:00) en `/srv/zentralia/respaldos` (guarda 3) | CONFIRMADO |
| `panel/servidor/configurar-respaldo-servidor.ps1` | Copia de los respaldos a la PC (USB, C:, D: y Google Drive) | CONFIRMADO |
| `herramientas/inspeccion-servidor/` | **Nuevo:** inspección de solo lectura del servidor para esta auditoría | CONFIRMADO |

### 2.4 Cotizador antiguo (rama `claude/great-bohr-mrxk2c`, 7 nov 2026)

- **Qué es:** un cotizador de traslados y actividades (República Dominicana y Orlando) que leía tarifas de un archivo `panel/tarifas/tarifas.json` y mostraba un «precio sugerido» en la ventana de cada reserva. Código: `panel/cotizador.js` (379 líneas) y `panel/cotizador-panel.js` (146 líneas), en esa rama.
- **Situación hoy:** no está en el código actual. Lo reemplazó el tarifario de Operaciones **en la base de datos** (`op_tarifarios`, `op_tarifas`, cálculo por línea en `panel/plataforma/operaciones.js:220-240`; cotización configurable en `:58`; carga de tarifarios desde Oficina en `:317-327`). INFERIDO: reemplazado.
- **En el servidor:** NO VERIFICADO. La inspección busca `cotizador.js` y `tarifas/tarifas.json` en `/srv/zentralia/apps/*`. Si aparecen, son restos de la versión anterior.
- **Recomendación:** no rescatarlo. Si existe en el servidor, archivarlo. La rama se puede conservar como historia.

---

## 3. Diagramas

### 3.1 Arquitectura (lógica, confirmada en el código)

```
                     Internet
                        |  (HTTPS)
                Cloudflare Tunnel   (rutas por subdominio: NO VERIFICADO)
                        |  (HTTP local)
 +----------------------+------------------------------------------+
 | Servidor Linux (systemd)                                        |
 |                                                                 |
 |  zentralia-central = panel/servidor.js (modo central: OFICINA)  |
 |    |-- lanza y lee --> panel/servidor.js por empresa            |
 |    |                   (Panel de Correo IA + Operaciones)       |
 |    |-- puente x-clave-interna --> Desk (127.0.0.1:3110)         |
 |    |-- recibe: webhook de WhatsApp, eventos de Chatwoot, n8n    |
 |                                                                 |
 |  Docker: chatwoot-postgres-1 (PostgreSQL) - Chatwoot - n8n      |
 |    bases: central | panel_<slug> (una por empresa)              |
 |           panel_cliente (Desk, todas) | chatwoot                |
 +-----------------------------------------------------------------+
 Sale a: graph.facebook.com, openrouter.ai, api.cloudflare.com,
         Microsoft Graph / IMAP / SMTP, queue.fal.run,
         open.er-api.com, Mapbox, FlightAware, AeroDataBox, OpenSky
```

Leyenda: las cajas son procesos; las flechas, llamadas HTTP; «NO VERIFICADO» se confirma con el informe del servidor.

### 3.2 Datos del núcleo comercial (ERD en texto)

```
[Base central]
empresas(id, slug UQ) ─┬─< automatizacion_clientes.empresa_id   (sin FK; slug UQ)
                       ├─< oficina_documentos [proforma PF / aviso AP] ─convertir→ oficina_planes + oficina_pagos
                       │        └─(proforma_id)─< oficina_eventos (seguimiento)
                       ├─< oficina_pagos ─< oficina_abonos (FK) ; recibo_id → oficina_recibos
                       ├─< oficina_vouchers (empresa_id, origen, ext_id UQ)
                       ├─< meta_ads_leads ──crm_id──▶ crm_contactos.id  (otra base: sin FK posible)
                       ├─< meta_cuentas ─< meta_comentarios (FK) ──▶ crm_contactos
                       └── slug ══▶ whatsapp_entrantes (NO llega al CRM)
oficina_altas.slug = empresas.slug = automatizacion_clientes.slug = cuentas.usuario (Desk)

[Base de cada empresa panel_<slug>, o la central si la empresa no tiene panel (Kaizen)]
crm_etapas(clave) ◁· crm_contactos(id, UQ(canal, identificador), conv_id → Chatwoot)
     crm_contactos ─< crm_mensajes (ref 'cw-*') / crm_historial / crm_seguimientos / crm_citas   (FK, CASCADE)
clasificacion (reservas por correo) ◁· op_servicios ; op_agencias ◁·nombre· (texto)

[Base panel_cliente (Desk)]
cuentas(id, usuario = slug) ─< desk_datos(cuenta_id, coleccion, id): clientes ◁·cliId· ventas / cotizaciones / citas
                            ─< clientes (antigua) ─< cliente_etiquetas / cliente_notas
                            ─< recibos ◁· desk_vouchers ──ext_id──▶ oficina_vouchers (base central)
```

Leyenda: `─<` uno a muchos; `(FK)` llave foránea real; `◁·` enlace por valor sin FK; `══▶` enlace por código de empresa (slug). Evidencia en el Anexo de evidencias (§9.3).

---

## 4. Catálogo de APIs y webhooks

### 4.1 Cómo se autentica cada servidor

| Servidor | Mecanismo | Evidencia |
|---|---|---|
| Oficina / paneles | Todo lo que está antes de `panel/servidor.js:2095` es sin sesión. Después: cookie de sesión (`usuarioDeSesion`, `:1832-1858`). Sin usuario → 401 (`:2135-2139`). Luego, permisos por ruta con `puede(...)` o grupo Programador (`:2218-2219`). | CONFIRMADO |
| Desk | Router propio (`panel-cliente/servidor.js:150`). Cookies `pc_sesion` (panel clásico), `zd_sesion` (Desk) y `zd_prog` (Programador). Dentro: `esGerente`, `tiene(u, módulo)` (`panel-cliente/desk.js:80-104`). | CONFIRMADO |
| Oficina → Desk | Cabecera `x-clave-interna` = `PANEL_CLIENTE_INTERNO`, comparada en tiempo constante (`panel-cliente/servidor.js:958-962`; envío en `panel/plataforma/puente-cliente.js:37`) | CONFIRMADO |
| Desk → panel de correo | `POST /api/desk-verificar` con HMAC en `x-firma`, ±60 s (`panel/servidor.js:1959-1967`) | CONFIRMADO |

### 4.2 Rutas públicas y entradas desde fuera

| Ruta | Métodos | Autenticación | ¿Evita duplicados? | Evidencia | Estado |
|---|---|---|---|---|---|
| `/api/whatsapp/webhook` (Meta WhatsApp) | GET, POST | GET: `hub.verify_token` (comparación normal). POST: HMAC `x-hub-signature-256` en tiempo constante, máximo 1 MB | Sí: `ON CONFLICT (meta_id) DO NOTHING` | `panel/plataforma/central.js:563-595` | CONFIRMADO |
| `/api/chatwoot/evento` | POST | `?clave=` **en la URL**; la comprobación de la cuenta es opcional | Parcial: lista en memoria (se pierde al reiniciar) | `panel/plataforma/redes.js:292-305` | CONFIRMADO |
| `/api/n8n/automatizacion` | GET | Cabecera `x-clave-n8n`. **Devuelve la clave de IA del cliente** | — | `panel/servidor.js:2073`; `panel/plataforma/central.js:861-884` | CONFIRMADO |
| `/api/ia/lecciones` | GET | Solo local o red Docker 172.16/12 | — | `panel/servidor.js:1871, 1722-1724` | CONFIRMADO |
| `/api/interno/apagar` | POST | Local + `x-kaizen` | — | `panel/servidor.js:1896-1903` | CONFIRMADO |
| `/api/v1/estado`, `/api/v1/reservas[/:id]` | GET | Estado: público. Reservas: llave `Bearer zt_…` (se guarda solo su SHA-256), con permiso `reservas:leer` y vencimiento. **Sin límite de peticiones** | — | `panel/plataforma/api-externa.js:57-63, 86-90` | CONFIRMADO |
| `/api/conocimiento/*` (6) | GET, POST | Bearer por empresa (`conocimiento_token`) | No (`responder` gasta IA en cada llamada) | `panel/plataforma/conocimiento.js:1302-1315` | CONFIRMADO |
| `/api/oficina/meta/volver` (OAuth de Facebook) | GET | `state` firmado con HMAC, 30 min | — | `panel/plataforma/meta-social.js:89-95` | CONFIRMADO |
| `/api/login`, `/api/login/codigo`, `/api/logout` | POST | Público, con bloqueo por usuario e IP y código por correo | — | `panel/servidor.js:1982-2054` | CONFIRMADO |
| `/api/chofer/entrar` y `/api/chofer/*` | GET, POST | Código + PIN; luego cookie firmada | — | `panel/plataforma/operaciones.js:1195-1262` | CONFIRMADO |
| `/r/<token>`, `/v/<código>`, `/app/<slug>`, `/catalogo-img/*`, `/empresa/*`, `/api/empresa` | GET | Públicos (token largo, código de sello, app publicada, huella de imagen o marca de la empresa) | — | `panel/servidor.js:1910-1956, 2079-2093` | CONFIRMADO |
| Desk `/api/woocommerce/:usuario` | POST | HMAC `x-wc-webhook-signature` | Por resultado (`wc-<id>`); no por id de entrega | `panel-cliente/woocommerce.js:117-145` | CONFIRMADO |
| Desk `/api/encuesta/:usuario` | GET, POST | Público; POST con límite de 10 por hora por IP | — | `panel-cliente/desk.js:1011-1021` | CONFIRMADO |
| Desk `/desk/entrar?t=`, `/desk/correo?…` | GET | Token de un solo uso (2 min) / HMAC ±2 min con registro de firmas usadas | Sí | `panel-cliente/servidor.js:1434-1461` | CONFIRMADO |
| Desk `/api/interno/*` (~45) | varios | `x-clave-interna`. **Se puede llegar desde internet** por el túnel, aunque el comentario dice «solo dentro del servidor» | — | `panel-cliente/servidor.js:957-1408` | CONFIRMADO (el alcance por el túnel es INFERIDO) |
| Leads y comentarios de Meta | — | **No hay webhook**: se consultan cada cierto tiempo | Sí (`lead_id`, `comentario_id` únicos) | `panel/plataforma/meta-anuncios.js:96-97, 202-218`; `meta-social.js:46, 54` | CONFIRMADO |
| Formulario de la web | — | **No existe**: `mailto:` en `web-kaizenia/index.html` | — | `web-kaizenia/index.html` (`#form-contacto`) | CONFIRMADO |

### 4.3 Rutas con sesión (resumen por familias)

| Familia | Rutas (aprox.) | Permiso | Evidencia |
|---|---|---|---|
| `/api/oficina/*` | ≈ 150 (77 en `oficina.js` + submódulos) | Programador, o `ver_oficina` + `oficina_<sección>` + filtro por administración | `panel/plataforma/oficina.js:1221-1366` |
| `/api/central/*` (empresas, panel del cliente, alta) | ≈ 80 | Solo Programador (salvo la demo, con `oficina_demo`) | `panel/plataforma/central.js:1609-1614` |
| `/api/crm/*` | ≈ 22 | Programador, o CRM contratado + `ver_crm` | `panel/plataforma/crm.js:153-157` |
| `/api/op/*` (Operaciones) | ≈ 85 | Operaciones publicado + permiso por acción | `panel/plataforma/operaciones.js:1656-1659` |
| Correo, reservas, chat, usuarios, auditoría, exportar | ≈ 90 | Permisos `ver_reservas`, `responder_correo`, `administrar_usuarios`, `exportar_datos`, etc. | `panel/servidor.js:2170-4050` |
| Desk `/api/desk/*` | ≈ 54 | `zd_sesion` + rol y módulos | `panel-cliente/desk.js`, `panel-cliente/redes.js:44` |
| Desk panel clásico `/api/*` | ≈ 45 | `pc_sesion` o sesión de gerente del Desk | `panel-cliente/servidor.js:106-136` |

### 4.4 APIs externas que se llaman

| Servicio | Una llamada | Tiempo máximo | Reintentos |
|---|---|---|---|
| graph.facebook.com (WhatsApp, Facebook, Instagram, anuncios, catálogo) | `panel/plataforma/central.js:620`; `meta-social.js:63-80` | Sí (15–20 s), **salvo** `central.js:722` | No |
| openrouter.ai (IA) | `panel/motor/clasificar.js:110-116`; `panel-cliente/desk.js:710` | Sí en la mayoría; **no** en `central.js:1226`, `operaciones.js:2305` y `simulacion.js:74, 105, 314` | Solo `clasificar.js` (2 intentos) |
| api.cloudflare.com | `panel/plataforma/alta-clientes.js:14, 56` | Sí | No |
| Chatwoot (propio) | `panel/plataforma/redes.js:154`; `crm.js:445`; `panel-cliente/desk.js:534` | Sí, **salvo** `operaciones.js:1174-1184` | No |
| Microsoft Graph / login | `panel/motor/microsoft.js:23, 48-69` | Graph sí (60 s); login no | Graph: 3 intentos ante 429/5xx |
| IMAP / SMTP | `panel/motor/imap.js:26-29`; `panel/servidor.js:1036-1039` | IMAP sí; SMTP por defecto | IMAP: siguiente ciclo |
| queue.fal.run (video) | `panel-cliente/redes.js:17, 233-254` | **No** | Consulta el estado |
| open.er-api.com (tipo de cambio) | `panel-cliente/desk.js:184-188` | Sí (20 s), usa el último si falla | No |
| Mapbox, FlightAware, AeroDataBox, OpenSky | `panel/plataforma/operaciones.js:104, 1077, 1088, 2424` | Mapbox **no**; los demás sí | No |
| n8n local (webhooks) | `panel/servidor.js:529, 836` | `:529` sí; `:836` **no** | No |

---

## 5. Matriz de capacidades y entidades

### 5.1 Dónde vive hoy cada entidad comercial

| Entidad (modelo del documento) | Tablas que ya la guardan | Clave de enlace posible | Fuente recomendada |
|---|---|---|---|
| Lead / prospecto | `crm_contactos` (base de cada empresa; la de Kaizen está en la central), `meta_ads_leads`, `whatsapp_entrantes`, `meta_comentarios`, Desk `desk_datos` «clientes» y `clientes` (antigua), `contactos_correo`, `oficina_documentos.cliente` (JSON) | Teléfono en dígitos, correo en minúsculas, id de contacto de Chatwoot. **No existe un id de persona global.** | **`crm_contactos` de la base central** (Kaizen no tiene panel de correo) |
| Empresa (cliente de Kaizen) | `empresas`, `automatizacion_clientes`, `oficina_altas`, `oficina_proyectos.cliente` (texto), Desk `cuentas` | `empresas.id` y `slug` (ya se usan como puente) | `empresas` |
| Contacto | Dentro de `crm_contactos` (no hay tabla aparte); `empresas.contacto/telefono/correo_contacto` | — | `crm_contactos` + columna `empresa_id` nueva (DES-01) |
| Oportunidad | **No existe aparte**: `crm_contactos.etapa`, `venta`, `vendido_en`; estado de la proforma | — | Tabla nueva pequeña `com_oportunidades` o usar el contacto (DES-01) |
| Actividad | `crm_historial`, `crm_mensajes`, `crm_seguimientos`, `crm_citas`, `oficina_eventos`, `auditoria` | `contacto_id` (FK real) | `crm_historial` + `oficina_eventos` |
| Propuesta / cotización | `oficina_documentos` (proforma PF, con estados y enlace público), `op_proformas` (turismo), Desk «cotizaciones» | — | `oficina_documentos` (proforma) |
| Cliente / proyecto | `oficina_planes`, `oficina_proyectos`, `oficina_altas`, `oficina_pagos` | `empresa_id` | Los mismos (ya funcionan) |
| Integración / evento | Por canal: `whatsapp_entrantes` (meta_id), `meta_ads_leads` (lead_id), `crm_mensajes` (ref), `oficina_vouchers` (ext_id). **No hay tabla común.** | id externo de cada canal | Tabla nueva `com_eventos` con `idempotency_key` (DEV-02) |

### 5.2 Capacidades reutilizables por aplicación

| Capacidad | Oficina | Panel de correo + Operaciones | Desk | Veredicto para Kaizen Comercial |
|---|---|---|---|---|
| CRM con etapas, historial, seguimientos y etiquetas por IA | ✅ `crm.js`, `redes-crm.js` | ✅ (mismo código, base de la empresa) | ✅ «Clientes» (otro modelo) | Reutilizar el de Oficina |
| Entrada de leads de Meta y comentarios | ✅ | — | — | Reutilizar |
| Bandeja multicanal (Chatwoot) e IA en nota privada | ✅ `redes.js` | — | ✅ Bandeja | Reutilizar (no crear otra) |
| Proformas con enlace, sello y «convertir en cliente» | ✅ `oficina.js` | Proformas de turismo (`op_proformas`) | Cotizaciones | Reutilizar las de Oficina |
| Alta de clientes, cobros, recibos y vouchers | ✅ `alta-clientes.js`, `ingresos.js` | — | Recibos y vouchers | Reutilizar |
| Reservas y operaciones turísticas | — | ✅ `operaciones.js` | — | Solo para la línea de turismo (traspaso) |
| Correo con IA (lectura y clasificación) | — | ✅ `panel/motor/` | — | Adaptar si Kaizen tuviera buzón comercial |
| Diagnóstico comercial, puntaje, propuesta con IA, tablero del embudo | ❌ | ❌ | ❌ | Construir (pequeño) |

El detalle de los 9 pasos del embudo y de los 12 módulos está en `AUDITORIA-KAIZEN-COMERCIAL.md` (§3).

---

## 6. Hallazgos por severidad

**CRÍTICA:** ninguno encontrado. **SQL:** todas las consultas usan parámetros; las pocas interpolaciones son constantes o nombres de una lista cerrada (p. ej. `panel/plataforma/central.js:1064` valida `^panel_[a-z0-9_]+$`). CONFIRMADO.

### ALTA

| ID | Hallazgo | Evidencia | Estado | Cómo se corrige (resumen) |
|---|---|---|---|---|
| A-1 | **Claves en texto plano en la base**: token de Chatwoot (`empresas.chatwoot.token`), clave de IA (`empresas.ia_clave`), `n8n_clave`, clave del correo IMAP (`empresas.correo_clave`), copiadas también a cada base de empresa (`zentralia_ajustes`). El Desk sí cifra su copia. | `panel/plataforma/redes.js:425-439`; `alta-clientes.js:229-233`; `oficina.js:154-155, 2400-2431`; `panel/servidor.js:1589-1626` | CONFIRMADO | Cifrar con la función existente `cifrarAuto` y migrar las filas al arrancar. |
| A-2 | **`/api/n8n/automatizacion` entrega la clave de IA** de cualquier cliente (o la general de Kaizen) a quien tenga la cabecera fija `x-clave-n8n`. Corre antes de la sesión y no tiene límite de peticiones. | `panel/servidor.js:2073`; `panel/plataforma/central.js:861-884` | CONFIRMADO (alcance por internet INFERIDO) | Aceptar solo desde la red local o Docker, como `/api/ia/lecciones`; a largo plazo, que n8n pida la respuesta al panel en vez de la clave. |
| A-3 | **Todo entra a PostgreSQL como `postgres` (superusuario)**. No hay mínimo privilegio ni aislamiento por base. | `panel-cliente/instalar-panel-cliente.sh:44`; `panel/config.example.js:9`; `panel/plataforma/central.js:443, 1064` | CONFIRMADO en el Desk; Oficina NO VERIFICADO | Un usuario por aplicación con permisos solo sobre su base; el superusuario solo para crear bases. |
| A-4 | **Desk: quien tiene el módulo «Equipo» actúa como administrador del equipo**: se puede dar cualquier módulo y el rol `admin`, y cambiar la clave de cualquier trabajador que no sea el dueño, **incluidos los gerentes**. | `panel-cliente/desk.js:414-466` (`puedeEquipo`, `PUT /api/desk/usuarios/:id`, `POST …/clave`) | CONFIRMADO | Que «Equipo» no pueda tocar gerentes ni dar módulos que el propio usuario no tiene; prueba nueva. |
| A-5 | **Una sola clave de Programador abre el Desk de todas las empresas** (entra como gerente oculto). El Desk no tiene segundo paso para entrar (código además de la clave), y el límite de intentos está solo en memoria y por usuario. | `panel-cliente/servidor.js:222-240, 1420-1431`; `panel-cliente/desk.js:802-808` | CONFIRMADO | Código por correo para el Programador (como en Oficina) y límite por IP guardado en la base. |
| A-6 | **El respaldo no guarda la llave del Desk**: copia `panel-correos`, `kaizen-pruebas` y `chatwoot`, y de `/srv/zentralia/datos` solo n8n. Faltan `apps/panel-cliente` y **`panel-cliente.env`** (de su `PANEL_CLIENTE_INTERNO` sale la llave que cifra las claves del Desk). Tras una restauración completa, esas claves no se podrían leer. La revisión final solo comprueba las bases `correos` y `kaizen_central`. | `panel/servidor/respaldo-servidor.js:110, 124-141`; `panel-cliente/servidor.js:74-89`; `panel-cliente/instalar-panel-cliente.sh:7, 44` | CONFIRMADO | Agregar la carpeta y el archivo al respaldo, comprobar también `panel_cliente` y **probar una restauración** (AUD-04). |

### MEDIA

| ID | Hallazgo | Evidencia | Estado |
|---|---|---|---|
| M-1 | Sesiones del Desk guardadas en texto plano (`sesiones.token`, `desk_sesiones.token`), sin limpieza de vencidas. Oficina sí guarda un hash. | `panel-cliente/esquema.sql:16-21, 254-258`; `panel-cliente/desk.js:108` | CONFIRMADO |
| M-2 | Las cookies del Desk llevan `Secure` solo si `PANEL_CLIENTE_SEGURO=1`; el instalador pone `0`. | `panel-cliente/servidor.js:13, 165, 236`; `instalar-panel-cliente.sh:44` | CONFIRMADO (valor en producción NO VERIFICADO) |
| M-3 | Sin token CSRF ni revisión de `Origin`; se acepta JSON enviado como `text/plain`. SameSite no protege entre subdominios de `kaizenia.app`. | `panel/servidor.js:1088-1103, 1738`; `panel-cliente/servidor.js:40-47` | INFERIDO |
| M-4 | El logo público acepta SVG sin CSP; quien tenga «Ajustes» podría subir un SVG con código (alimenta M-3). | `panel-cliente/servidor.js:202-206`; `panel-cliente/desk.js:349, 376-395` | INFERIDO |
| M-5 | Cambiar la contraseña no cierra las otras sesiones ni los equipos de confianza. | `panel/servidor.js:2294-2306`; `panel-cliente/desk.js:301-315` | CONFIRMADO |
| M-6 | Llaves de cifrado derivadas con un solo SHA-256; si falta `config.sesion.secreto` se usa una constante (`'zentralia'`) o vacío. La llave del Desk sale de la misma clave del puente interno. | `panel/plataforma/oficina.js:110`; `operaciones.js:250`; `central.js:906`; `meta-social.js:32`; `panel-cliente/servidor.js:75` | INFERIDO (depende de `config.js`) |
| M-7 | `/api/interno/*` del Desk alcanzable por internet a través del túnel, protegido solo por la clave (fuerte, 48 hex). Da control de todas las cuentas. | `panel-cliente/servidor.js:957-969`; `panel/plataforma/alta-clientes.js:79-91` | CONFIRMADO |
| M-8 | Límite de entradas del Desk débil: en memoria, por usuario, sin límite por IP y sin auditoría de fallos. | `panel-cliente/servidor.js:26, 222-252` | CONFIRMADO |
| M-9 | El código por correo de Oficina aplica solo a Programador, Gerente y Gerencia con correo registrado; se salta desde la PC local y por 30 días en equipo de confianza. | `panel/servidor.js:1716-1722, 2007-2051` | CONFIRMADO |
| M-10 | Faltan cabeceras de seguridad (CSP, HSTS, X-Frame-Options) en las páginas de Oficina y en `/` del Desk. | `panel/servidor.js:1119-1128, 1912-1938`; `panel-cliente/servidor.js:1469-1481` | CONFIRMADO |
| M-11 | Oficina escucha en todas las interfaces (el Desk solo en 127.0.0.1). Si el puerto llega directo, viaja sin HTTPS. | `panel/servidor.js:4082`; `panel-cliente/servidor.js:1510` | INFERIDO (cortafuegos NO VERIFICADO) |
| M-12 | Separación entre empresas del Desk solo por código (`cuenta_id`). Las consultas revisadas filtran bien y hay prueba `desk-separacion.prueba.js`, pero un filtro olvidado mezclaría datos. | `panel-cliente/desk.js:83-85`; `panel/plataforma/desk-separacion.prueba.js` | CONFIRMADO (diseño) |
| M-13 | **Los WhatsApp entrantes no llegan al CRM**: `whatsapp_entrantes.procesado` existe pero nadie lo consume. | `panel/plataforma/central.js:208-212, 593-595` | CONFIRMADO |
| M-14 | **Duplicados entre canales**: la clave única del CRM es `(canal, identificador)`; la misma persona por WhatsApp, Instagram y anuncio queda en varias filas. Los leads de Meta se crean con SELECT + INSERT sin `ON CONFLICT` (posible carrera). | `panel/plataforma/crm.js:111`; `meta-anuncios.js:179-198` | CONFIRMADO |
| M-15 | Clave del webhook de Chatwoot en la URL (puede quedar en registros) y anti-duplicados solo en memoria. | `panel/plataforma/redes.js:296, 305` | CONFIRMADO |
| M-16 | Llamadas externas sin tiempo máximo (pueden colgar una petición): OpenRouter en 3 lugares, Chatwoot en Operaciones, Mapbox, fal, login de Microsoft, n8n `marcarLeido`, `apagar`. | §4.4 | CONFIRMADO |

### BAJA

| ID | Hallazgo | Evidencia | Estado |
|---|---|---|---|
| B-1 | Oficina devuelve `e.message` de errores (puede mostrar nombres de tablas); no muestra la pila. | `panel/servidor.js:4079-4080` | CONFIRMADO |
| B-2 | Cualquiera puede bloquear una cuenta de Oficina 15 min con 5 intentos fallidos. | `panel/servidor.js:1994-1997` | CONFIRMADO |
| B-3 | Se confía en `X-Forwarded-Host` / Host para elegir la marca de la empresa en el Desk. | `panel-cliente/servidor.js:154-155` | INFERIDO |
| B-4 | Auditoría del Desk mínima (≈ 13 acciones, sin intentos fallidos); la de Oficina cubre ≈ 200 acciones. | `panel-cliente/desk.js:110-112` | CONFIRMADO |
| B-5 | Respaldo: contraseña de 8 caracteres mínimo, guardada en `/root`; solo 3 copias en el servidor; sin prueba de restauración registrada. | `panel/servidor/instalar-respaldo.sh:15-33`; `respaldo-servidor.js:24` | CONFIRMADO / INFERIDO |
| B-6 | La API `/api/v1` no tiene límite de peticiones. | `panel/plataforma/api-externa.js` | CONFIRMADO |
| B-7 | `panel/` sin `package.json`: las versiones de las librerías del servidor no están fijadas. | raíz de `panel/` | CONFIRMADO |
| B-8 | Algunos horarios usan la zona de Santo Domingo en vez de Lima (anotado en la auditoría anterior, P1). | `AUDITORIA-KAIZEN-COMERCIAL.md` | CONFIRMADO |
| B-9 | Rama antigua `claude/great-bohr-mrxk2c` con el cotizador de archivo (§2.4). | `git log origin/claude/great-bohr-mrxk2c` | CONFIRMADO |
| B-10 | El permiso del CRM se lee de `u.permisos.ver_crm` y no del cálculo por grupo que usa el resto (`permisosDe`): un usuario con el permiso solo por su grupo podría no ver el CRM. | `panel/plataforma/crm.js:157`; `panel/servidor.js:2120` | INFERIDO (confirmar con una prueba) |

Lo que está **bien hecho** (para no tocarlo): contraseñas con bcrypt (Oficina) y scrypt (Desk); webhook de WhatsApp con HMAC en tiempo constante y anti-duplicados; llaves de la API externa guardadas como hash; tokens de Meta, Cloudflare y de IA por cliente cifrados con AES-256-GCM; enlaces de un solo uso; CSP en descargas; sin cabeceras CORS; respaldo cifrado (AES-256-GCM) cada noche; ≈ 40 pruebas automáticas.

---

## 7. Preguntas abiertas y datos no verificables desde el código

| # | Pregunta | Cómo se responde |
|---|---|---|
| 1 | Proveedor, país, sistema operativo, memoria y disco del servidor | Informe de la inspección (§1 del informe) |
| 2 | Qué servicios corren y en qué puertos (¿Oficina accesible directo, sin pasar por el túnel?) | Inspección §2–3 |
| 3 | Rutas reales del túnel por subdominio (`oficina.`, `desk.`, `<empresa>.kaizenia.app`, `chat.`, `redes.`) | Inspección §5 o panel de Cloudflare |
| 4 | Bases reales, tamaños, usuarios de PostgreSQL y con qué usuario se conecta Oficina | Inspección §6 |
| 5 | Si el código del servidor es igual al del repositorio | Inspección §7 (huellas de archivos) |
| 6 | Si el cotizador antiguo sigue en el servidor | Inspección §7 |
| 7 | Si el respaldo corre bien cada noche y qué guarda | Inspección §8 |
| 8 | **Si un respaldo se puede restaurar** | Solo con una prueba de restauración en un entorno aislado (AUD-04) |
| 9 | Cortafuegos, SSH, actualizaciones pendientes | Inspección §9 |
| 10 | Por dónde entra hoy el WhatsApp de Kaizen (Chatwoot o webhook de Oficina) | Inspección §4–6 + revisión en Meta |
| 11 | Decisiones del dueño del Anexo C (nombre legal, responsables, datos que la IA puede usar, reglas de precios) | El dueño |

**Herramienta entregada** (`herramientas/inspeccion-servidor/`):
- **Qué hace:** se corre desde la PC con el mismo acceso de siempre (`ssh zentralia`) y deja `informe-servidor-<fecha>.txt` en el Escritorio. No cambia nada.
- **Se probó así:** corrió completa en un Linux de prueba sin modificar ningún archivo, las consultas a PostgreSQL se probaron contra una base de prueba, y el tapado de claves se probó con ejemplos (contraseñas en URL, `clave=`, `Bearer`, variables de systemd).

---

## 8. Recomendación y plan de trabajo

### 8.1 Arquitectura de integración mínima, priorizada y reversible

1. **Sin aplicación nueva.** Kaizen Comercial es una sección «💼 Comercial» en Oficina, sobre la base central. Reversible: se apaga ocultando la sección; no borra datos.
2. **CRM maestro:** `crm_contactos` de la base central (donde ya caen los leads de Meta y los comentarios de Kaizen). El Desk de Kaizen y Chatwoot quedan como *vistas* o *fuentes*, no como otro CRM.
3. **Tablas nuevas, pocas y solo agregadas** (con `CREATE TABLE IF NOT EXISTS`, sin tocar las existentes):
   - `com_eventos`: sistema de origen, tipo, referencia externa, `idempotency_key` UNIQUE, estado, intentos y error. Toda entrada pasa por aquí antes de tocar el CRM.
   - `com_oportunidades`: si se decide separar la oportunidad del contacto (DES-01).
   - `com_diagnosticos`: la ficha de diagnóstico que hoy falta.
4. **Enlaces por clave, no por copia:** `crm_contactos.empresa_id` → `empresas.id` cuando el prospecto se vuelve cliente; la proforma (`oficina_documentos`) guarda `contacto_id`; los mensajes siguen en Chatwoot y el CRM guarda la referencia.
5. **Conectores, en este orden** (de más evidencia y menos riesgo a más riesgo):
   1. WhatsApp entrante → `com_eventos` → CRM (hoy se guarda y no se usa; M-13).
   2. Formulario web → nueva ruta pública con límite de peticiones y casilla de consentimiento → `com_eventos` → CRM.
   3. Unión de duplicados por teléfono o correo (sugerencia, con confirmación humana).
   4. Correo comercial (si Kaizen tuviera buzón comercial).
   5. Traspaso a Operaciones solo para la línea de turismo.
6. **IA con aprobación humana:** resúmenes, puntaje y borradores de propuesta se muestran como sugerencia; nada se envía sin confirmar (como ya hace la Bandeja en modo «nota»).

### 8.2 Plan por tareas y dependencias

Las estimaciones son aproximadas, en sesiones de trabajo de Claude (una sesión ≈ medio día); cada entrega incluye pruebas y el paquete de instalación.

| ID | Tarea | Depende de | Estimado |
|---|---|---|---|
| AUD-01 | Inventario de repositorios, ramas y commits | — | ✅ hecho (este informe) |
| AUD-02 | Mapa de bases, tablas y relaciones | — | ✅ hecho en código; confirmar en el servidor con la inspección |
| AUD-03 | Catálogo de APIs, webhooks y autenticación | — | ✅ hecho |
| AUD-06 | Correr la inspección del servidor y revisar el informe | El dueño corre la herramienta | 0,5 |
| AUD-04 | Prueba de restauración de un respaldo en un entorno aislado | A-6 corregido | 1 |
| AUD-05 | Roles y aislamiento | — | ✅ hecho (§6 y matriz de roles en §9.4) |
| SEG-1 | Corregir A-6 (respaldo del Desk) | — | 0,5 |
| SEG-2 | Corregir A-4 y A-5 (permisos del Desk y entrada del Programador) | — | 1 |
| SEG-3 | Corregir A-1 y A-2 (cifrar claves y cerrar la ruta de n8n) | — | 1 |
| SEG-4 | A-3: un usuario de base de datos por aplicación | AUD-06 | 1 (con el dueño, en el servidor) |
| SEG-5 | Medias M-1, M-2, M-5, M-8, M-10 y M-16 | SEG-2 | 1 |
| DES-01 | Entidades canónicas (lead, empresa, contacto, oportunidad) sobre `crm_contactos` | Decisión del dueño sobre el CRM maestro | 0,5 |
| DES-02 | Contratos de integración y `com_eventos` con idempotencia | DES-01 | 0,5 |
| DEV-01 | Sección «💼 Comercial»: embudo de 9 etapas, ficha, actividades y tablero | DES-01 | 2 |
| DEV-02 | Bitácora, unión de duplicados e idempotencia | DES-02 | 1 |
| DEV-03 | Conector WhatsApp entrante → CRM | DEV-02 | 0,5 |
| DEV-07 | Formulario web → CRM, con consentimiento (Ley 29733) | DEV-02 + texto legal | 1 |
| DEV-04 | Bandeja (Chatwoot) y Desk de Kaizen como fuentes | DEV-02 | 1 |
| DEV-05 | Traspaso a Operaciones (turismo) | DEV-01 | 1 |
| DEV-06 | Asistente IA: resumen, puntaje y borrador de propuesta con aprobación | DEV-01 + política de datos del dueño | 1,5 |
| VAL-1 | Pruebas de permisos, restauración, piloto interno y manual | Todo lo anterior | 1 |

**Orden sugerido:** AUD-06 → SEG-1 → AUD-04 → SEG-2 → SEG-3 → (decisión del dueño) DES-01/02 → DEV-01 → DEV-02 → DEV-03 → DEV-07 → DEV-04 → DEV-06 → DEV-05 → VAL-1. Las tareas SEG-4 y SEG-5 pueden ir en paralelo cuando haya informe del servidor.

---

## 9. Anexo de evidencias

### 9.1 Comandos de inspección usados (solo lectura)

- `git log`, `git branch -a`, `git merge-base --is-ancestor`, `git ls-tree` y `git show <rama>:<archivo>`: inventario y rama antigua.
- `git ls-files` y `wc -l`: tamaño y lenguajes.
- `grep -oE "CREATE TABLE IF NOT EXISTS …"`: tablas por archivo (152 tablas distintas en `panel/`, sin contar las pruebas; 38 en `panel-cliente/esquema.sql`, más 6 en `redes.js`, `woocommerce.js` y `sello.js`).
- `grep -n` y lectura de líneas para cada hallazgo (archivo:línea en las tablas de §4 y §6).
- Comprobación directa de los hallazgos ALTOS: `panel-cliente/desk.js:414-466`, `panel/servidor/respaldo-servidor.js:110-145`, `panel/plataforma/central.js:883`, `panel/plataforma/redes.js:290-300`, `panel/plataforma/meta-social.js:32`, `panel/plataforma/crm.js:111, 155-157`.
- Ningún comando escribió en la base, envió correos ni llamó a APIs reales.

### 9.2 Tablas por módulo (base de cada servidor)

| Archivo | Tablas |
|---|---|
| `panel/servidor.js` | usuarios, grupos, auditoria, clasificacion, mensajes, correo_copia, correo_adjunto, correo_historico, agencias_conocidas, bloqueos, sesiones_recordadas, equipos_confianza, empresa_datos, alertas, avisos, asignaciones, reparto_cupos, revisiones, reglas_entrenamiento, salud_n, migraciones_app y otras |
| `panel/plataforma/crm.js` | crm_contactos, crm_etapas, crm_historial, crm_mensajes, crm_seguimientos, crm_citas, crm_config |
| `panel/plataforma/central.js` | empresas, automatizacion_clientes, automatizacion_config, automatizacion_prompts, plantillas_mensaje, plantillas_wa, whatsapp_entrantes, whatsapp_envios, whatsapp_estado, whatsapp_alertas |
| `panel/plataforma/oficina.js` | oficina_documentos, oficina_doc_enlaces, oficina_pagos, oficina_abonos, oficina_recibos, oficina_planes, oficina_eventos, oficina_automatizaciones, oficina_socios, oficina_gastos, caja_movimientos y otras (22) |
| `panel/plataforma/ingresos.js` | oficina_servicios, oficina_recurrentes, oficina_vouchers |
| `panel/plataforma/operaciones.js` | op_* (29 tablas: agencias, tarifarios, tarifas, servicios, pagos, proformas, clientes, choferes…) y archivo_reservas |
| `panel/plataforma/meta-*.js` | meta_cuentas, meta_comentarios, meta_publicaciones, meta_ads_* (15), meta_catalogos, meta_productos |
| `panel/plataforma/redes.js`, `bajas.js`, `whatsapp-auto.js` | redes_sugerencias, redes_visto, whatsapp_bajas, wa_auto, wa_auto_envios |
| `panel/plataforma/alta-clientes.js`, `proyectos.js`, `sello.js` | oficina_altas, oficina_proyectos (+ gastos, mensuales, recargas_ia), zentralia_sellos |
| `panel-cliente/esquema.sql` | cuentas, sesiones, clientes, cliente_etiquetas, cliente_notas, recibos, desk_usuarios, desk_sesiones, desk_datos, desk_vouchers, desk_auditoria, desk_chat y otras (38) |

### 9.3 Llaves foráneas reales (todas las encontradas)

- `crm_citas`, `crm_mensajes`, `crm_historial` y `crm_seguimientos` → `crm_contactos(id)` ON DELETE CASCADE (`panel/plataforma/crm.js:121-133`).
- `oficina_abonos.pago_id` → `oficina_pagos(id)` (`panel/plataforma/oficina.js:223`).
- `oficina_proyecto_gastos` y `oficina_proyecto_mensuales` → `oficina_proyectos(id)` (`panel/plataforma/proyectos.js:25, 29`).
- Las tablas de anuncios → `meta_ads_cuentas(id)`; `meta_comentarios` y `meta_publicaciones` → `meta_cuentas(id)`; `meta_productos` → `meta_catalogos(id)` (`meta-anuncios.js:51-64`, `meta-social.js:46, 51`, `meta-catalogo.js:26`).
- Desk: casi todas las tablas → `cuentas(id)`, y las de sesiones y chat → `desk_usuarios(id)` (`panel-cliente/esquema.sql`).
- **Sin FK:** todos los `empresa_id` de la base central, `pago_id`, `recibo_id`, `plan_id`, `proyecto_id`, `proforma_id`, la etapa del CRM y los enlaces entre bases distintas (que no pueden tenerla).

### 9.4 Matriz de roles

**Oficina** (`panel/servidor.js:72-78, 1160-1163`):

| Rol / grupo | Puede |
|---|---|
| Programador | Todo; único que administra usuarios, grupos, empresas, el motor de correo y los borrados. Sesión recordada 30 días. |
| Gerencia | Reservas, estados, responder y enviar correo, auditoría, chat, exportar, correo completo, supervisar. Nunca administra usuarios. |
| Asesores | Reservas, estados, responder y enviar, editar, chat, adjuntos. |
| Socio (lista cerrada de empresas) | Solo Oficina para sus empresas, chat y perfil. |
| Secciones de Oficina | `ver_oficina` + `oficina_<sección>`, limitado por administración (Kaizen / Centralia). |
| Chofer | Solo su app (`/api/chofer/*`) y el chat. |

**Desk** (`panel-cliente/desk.js:14-61, 95-104`):

| Rol | Puede |
|---|---|
| Dueño de la cuenta | Todos los módulos, contraseña de la cuenta, pagos, Ajustes y Entrenamiento. |
| Kaizen oculto (Programador, mantenimiento) | Igual que gerente, oculto en la lista; entra a cualquier empresa (A-5). |
| Gerente | Todos los módulos, planilla, personal, pagos, documentos de IA, aprobar publicaciones. |
| Admin | Negocio, catálogo, ventas, inventario, compras, gastos, impuestos y reportes. |
| Redes / CRM / Citas / Vendedor / Personal | Su grupo de módulos (bandeja, clientes, agenda, ventas o solo inicio). |
| Módulo «Equipo» | Administrar el equipo; **escala permisos** (A-4). |
