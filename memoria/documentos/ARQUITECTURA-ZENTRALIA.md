# Arquitectura de Zentralia · documento del desarrollador

| | |
|---|---|
| Sistema | **Zentralia App** (Kaizen Consulting IA) |
| Titular | Kaizen Consulting IA · dueño: Christian |
| Documento | Arquitectura técnica (también sirve como anexo técnico del registro del programa de ordenador) |
| Fecha | 4 de diciembre de 2026 |
| Base revisada | repositorio `Memory-Claude--Nube`, commit `c502aa2` + sello de autoría y verificación (§8.6, 4 dic) |
| Idioma del código | JavaScript (Node.js) y HTML/CSS/JS sin frameworks; comentarios e identificadores en español |

**Cómo leer este documento.** Todas las rutas son relativas a la raíz del repositorio. Cada afirmación se puede comprobar en el archivo que se cita. Cuando algo no se pudo comprobar en el código (por ejemplo, la configuración real del servidor, que no está en el repositorio) se marca **«no verificado»**. Los números de líneas salen de `wc -l` sobre el commit indicado.

---

## 1. Resumen

Zentralia es una plataforma web propia de Kaizen IA para operar negocios con ayuda de inteligencia artificial. Tiene **un núcleo** (un servidor Node.js que se ejecuta en varios modos) y **un segundo servidor** para el panel de cada negocio. Los productos que aparecen en el código son:

| Producto | Qué es | Dónde está el código |
|---|---|---|
| **Oficina** | Central de administración de Kaizen IA: empresas cliente, cobros, ingresos, gastos, caja y socios, recibos, calendario, chat con los clientes, base de conocimiento de la IA, redes sociales y anuncios de Meta, usuarios y accesos, alta de clientes, respaldos. | `panel/servidor.js` en modo central (`config.central.activo = true`), `panel/plataforma/central.js`, `panel/plataforma/oficina.js` y módulos asociados, pantalla `panel/oficina.html`. |
| **Panel de correo con IA** (por empresa; pensado para agencias de viaje) | Lee los buzones de reservas, clasifica cada correo con IA, lo reparte al equipo, permite responder y lleva la auditoría. Incluye **Operaciones** (servicios, choferes, tarifarios, vouchers, proformas), CRM, pantalla de Control, app web del chofer y de asesores. | El mismo `panel/servidor.js` en modo empresa, con `panel/index.html`, `panel/operaciones.html`, `panel/plataforma/operaciones.js`, `panel/motor/`. |
| **Zentralia Desk** (panel del negocio, por trabajador) | CRM y clientes, agenda, catálogo, ventas con **caja diaria** y cierre en PDF, inventario, compras, gastos, nómina, impuestos, reportes, **redes sociales con IA**, **IA del negocio** con su **entrenamiento**, **⚙️ Ajustes**, equipo y permisos, Bandeja de mensajes. | `panel-cliente/servidor.js` + `panel-cliente/desk.js` + `panel-cliente/redes.js` + `panel-cliente/woocommerce.js`, pantalla `panel-cliente/desk.html`. |
| **Panel del cliente «clásico»** | Primera versión del panel del negocio (entrenar la IA, chat de prueba, memoria 👍/👎, recibos, chat con Kaizen). Sigue disponible y comparte servidor y base con el Desk. | `panel-cliente/servidor.js`, `panel-cliente/index.html`. |
| **Zentralia WB** | Automatización de redes: la IA atiende WhatsApp, Instagram y Facebook (Messenger) a través de **Chatwoot**. Es también el nombre de la app de Meta de Kaizen. Aparece como programa de fábrica en `panel/plataforma/oficina.js` (`PROGRAMAS_BASE`, clave `wb`). | `panel/plataforma/redes.js` (conector con Chatwoot), `panel/plataforma/meta-social.js`, `panel/plataforma/whatsapp-auto.js`, flujos `n8n/automatizacion-redes.json`. |

Programas de fábrica que Oficina vende y enciende por empresa (`PROGRAMAS_BASE` en `panel/plataforma/oficina.js`): `correo`, `operaciones`, `desk`, `wb`.

### 1.1 Mapa del repositorio

| Carpeta | Contenido |
|---|---|
| `panel/` | Núcleo: servidor de Oficina y de los paneles de correo, sus pantallas, motor de correo, instaladores de Windows y scripts del servidor Linux (`panel/servidor/`). |
| `panel/plataforma/` | Módulos de negocio del núcleo (Oficina, Empresas, Operaciones, CRM, Meta, ingresos, caja, alta de clientes, puente con el Desk…). |
| `panel/motor/` | Motor de correo: lectura de buzones (Microsoft 365 / IMAP) y clasificación con IA. |
| `panel-cliente/` | Servidor del panel del cliente y de Zentralia Desk, con su esquema SQL e instaladores. |
| `n8n/` | Flujos de n8n exportados (JSON, sin credenciales) y código de algunos nodos. |
| `herramientas/` | `armar-paquete.sh` (arma el paquete de instalación) y `armar_base_conocimiento.py`. |
| `web-kaizenia/` | Sitio web estático de kaizenia.app (portada, servicios, privacidad, términos, eliminación de datos). |
| `maquetas/` | Maquetas HTML de pantallas (diseño, no se ejecutan en producción). |
| `memoria/` | Memoria del proyecto: decisiones, planes, guías. No es código. |

Tamaño aproximado: **≈ 56 000 líneas** de código y configuración propios (`.js`, `.html`, `.sql`, `.sh`, `.ps1`, `.py`, `.json` en `panel/`, `panel-cliente/`, `n8n/` y `herramientas/`, sin pruebas) y **≈ 4 100 líneas** de pruebas.

---

## 2. Diagrama de componentes

```mermaid
flowchart LR
  subgraph USUARIOS["Navegadores"]
    U1["Kaizen: Programador / socio<br/>oficina.html"]
    U2["Equipo de la empresa<br/>index.html, operaciones.html, crm.html"]
    U3["Gerente y trabajadores<br/>desk.html / index.html"]
    U4["Chofer / asesor<br/>chofer.html, asesor.html (PWA)"]
  end

  CF["Cloudflare<br/>Tunnel + DNS kaizenia.app"]

  subgraph SRV["Servidor (Linux)"]
    OF["Oficina / central<br/>panel/servidor.js (modo central)"]
    EMP["Paneles de correo por empresa<br/>panel/servidor.js (modo empresa)"]
    PC["Panel del cliente + Zentralia Desk<br/>panel-cliente/servidor.js :3110"]
    N8N["n8n :5678"]
    CW["Chatwoot :3000"]
    subgraph PG["PostgreSQL"]
      DBO[("Base de Oficina")]
      DBE[("Una base por empresa<br/>panel_slug")]
      DBP[("panel_cliente<br/>todas las cuentas del Desk")]
      DBC[("Base de Chatwoot")]
    end
  end

  META["Meta Graph API<br/>WhatsApp, Facebook, Instagram, Anuncios"]
  OR["OpenRouter (IA de texto, visión e imágenes)"]
  FAL["fal.ai (video con IA)"]
  MS["Microsoft 365 / Outlook<br/>Graph y login"]
  IMAP["IMAP / SMTP (Gmail u otros)"]
  ER["open.er-api.com<br/>tipo de cambio"]
  WOO["Tiendas WooCommerce"]

  U1 & U2 & U3 & U4 --> CF
  CF --> OF & EMP & PC & CW & N8N
  OF -- "spawn + PANEL_CONFIG" --> EMP
  OF -- "/api/interno/* + x-clave-interna<br/>(puente-cliente.js)" --> PC
  EMP -- "/api/desk-verificar (HMAC)" --- PC
  OF --> DBO
  OF -. "lee/escribe por empresa" .-> DBE
  EMP --> DBE
  PC --> DBP
  CW --> DBC
  OF -- "sondeo cada 5 s, notas y respuestas" --> CW
  PC -- "Bandeja (API de cuenta)" --> CW
  N8N -- "webhooks del panel" --- EMP
  N8N -- "/api/n8n/automatizacion (x-clave-n8n)" --> OF
  N8N --> MS
  EMP -- "motor de correo" --> MS
  EMP --> IMAP
  OF & EMP & PC --> OR
  PC --> FAL
  PC --> ER
  OF -- "publicar, comentarios, anuncios, plantillas" --> META
  META -- "webhook WhatsApp (firma x-hub-signature-256)" --> OF
  CW --- META
  WOO -- "webhooks firmados HMAC-SHA256" --> PC
  OF -- "API Cloudflare (alta de clientes)" --> CF
```

Notas del diagrama:
- La IA siempre se llama **desde el servidor**; el navegador nunca recibe claves de IA (ver §6).
- El **puente interno** Oficina → Desk es HTTP local a `http://127.0.0.1:3110` (configurable en `config.panelCliente.url`), con la cabecera `x-clave-interna` (`panel/plataforma/puente-cliente.js`, comprobada en `internoOk` de `panel-cliente/servidor.js`).
- Las publicaciones del Desk en Instagram y Facebook las hace **Oficina** (`panel/plataforma/redes-publicar.js`), porque ahí están las páginas conectadas; el Desk solo guarda y programa.

---

## 3. Servidores y despliegue

### 3.1 Un programa, varios modos

`panel/servidor.js` es un único servidor HTTP (módulo `http` de Node, sin framework). Su comportamiento depende del archivo de configuración que recibe:

- **Modo central (Oficina):** `config.central.activo = true`. Sirve `/oficina`, crea empresas y las supervisa (`panel/plataforma/central.js`, supervisión cada minuto).
- **Modo empresa:** sin `central`. Es el panel de correo de una empresa (con Operaciones, CRM, Control, etc.).
- **Demo de ventas:** `config.demo = true`; datos inventados de `panel/plataforma/demo.js`, que se reinician de madrugada.

Al crear una empresa con panel, Oficina **crea su base** `panel_<slug>` (`CREATE DATABASE`, `central.js`), le asigna un puerto libre desde `central.puertoInicial` (3101 por defecto) y **lanza otro proceso** del mismo `servidor.js` con `PANEL_CONFIG=<carpeta de la empresa>/config.js` (`spawn` en `central.js`, función `encender`). Cada empresa tiene su propio `config.js` con sus claves, fuera del repositorio.

`panel-cliente/servidor.js` es un **servidor aparte** (también `http` puro), con una sola base `panel_cliente` para todas las cuentas del Desk. Escucha solo en `127.0.0.1` (`servidor.listen(PUERTO, '127.0.0.1')`).

### 3.2 Servidor Linux (producción actual)

Según los scripts de `panel/servidor/` y `panel-cliente/`:

| Servicio systemd | Carpeta | Puerto | Qué corre |
|---|---|---|---|
| `zentralia-somosviajes` | `/srv/zentralia/apps/panel-correos` | 3001 (comprobado por `actualizar-paneles.sh`) | Panel de correo de Somos Viajes (modo empresa). |
| `zentralia-central` | `/srv/zentralia/apps/kaizen-pruebas` | 3090 (comprobado por `actualizar-paneles.sh`) | Oficina (modo central) y, como procesos hijos, la demo y las empresas que cree. |
| `zentralia-panel-cliente` | `/srv/zentralia/apps/panel-cliente` | 3110 (`PANEL_CLIENTE_PUERTO`, por defecto 3110) | Panel del cliente y Zentralia Desk. Unidad creada por `panel-cliente/instalar-panel-cliente.sh` (usuario `zentralia`, `Restart=always`, `EnvironmentFile=/srv/zentralia/datos/panel-cliente.env`). |
| `zentralia-respaldo.timer` / `.path` | `/srv/zentralia/respaldos` | — | Respaldo cifrado diario a las 02:00 y a pedido desde Oficina (`panel/servidor/instalar-respaldo.sh`). |

- Las unidades `zentralia-somosviajes` y `zentralia-central` **no están en el repositorio**: los scripts las reinician y les agregan *drop-ins*, pero su definición base es **no verificada**.
- PostgreSQL, n8n y Chatwoot corren en **Docker**: el respaldo usa el contenedor `chatwoot-postgres-1` (bases de todos los productos y de Chatwoot), pausa el contenedor `n8n` y copia el volumen `chatwoot_storage_data` (`panel/servidor/respaldo-servidor.js`). Puertos de n8n (5678) y Chatwoot (3000) según los valores por defecto del código (`config.example.js`, `alta-clientes.js`); la configuración de Docker en sí es **no verificada**.
- El acceso desde internet es por **Cloudflare Tunnel** (`cloudflared`, incluido en el respaldo del sistema). Cada producto tiene un subdominio de `kaizenia.app`; la Oficina puede crear rutas nuevas del túnel y su registro DNS por la API de Cloudflare (alta de clientes, §8.1).

### 3.3 Instalación en Windows (PC de la oficina, instalación local anterior)

Scripts para una PC con Docker Desktop, n8n y los paneles en `C:\panel-correos` (empresa) y `C:\kaizen-pruebas` (central):

| Script | Función |
|---|---|
| `panel/iniciar-kaizen.ps1` | Enciende en orden Docker (base y Chatwoot), n8n (5678), panel (3001), central (3090), túnel y Chatwoot (3000). |
| `panel/crear-icono.ps1` | Crea el acceso directo «Iniciar Zentralia» en el escritorio. |
| `panel/vigilante.ps1` | **Vigilante**: cada 5 min enciende la base si está apagada y reinicia el panel si no responde 2 veces seguidas; respeta `MANTENIMIENTO.txt`. Al reiniciar pasa `ARRANQUE_VIGILANTE=1` y el panel avisa al Programador (`avisarArranqueDelVigilante` en `servidor.js`). |
| `panel/instalar-vigilante.ps1` | Registra el vigilante en el Programador de tareas de Windows. |
| `panel/respaldo-panel.ps1`, `panel/configurar-respaldo.ps1` | Respaldo local en Windows (bases del contenedor, n8n, carpetas) y tarea diaria a las 03:00. |

### 3.4 Paquete de actualización `zentralia-actualizacion.zip`

1. `herramientas/armar-paquete.sh` toma **solo lo guardado en git** (`git archive HEAD panel` y `panel-cliente`), copia `actualizar-servidor.ps1` y `actualizar-paneles.sh` a la raíz, revisa la sintaxis de todos los `.js` con `node --check` y arma el zip.
2. En la PC del dueño, `actualizar-servidor.ps1` comprime el contenido y lo envía por `ssh zentralia` en **una sola conexión** (la frase de la llave se pide una vez).
3. En el servidor: si el paquete trae `panel-cliente`, corre primero `instalar-panel-cliente.sh` (crea la base `panel_cliente` si falta, copia todos los `.js` salvo pruebas, comprueba que cargan, instala `pg`/`pdf-parse` si faltan, crea `panel-cliente.env` con una clave interna aleatoria `openssl rand -hex 24` y permisos 600, y reinicia el servicio).
4. Después `actualizar-paneles.sh`: limpia finales de línea, `node --check`, guarda copia del código anterior en `/srv/zentralia/datos/codigo-anterior/<fecha>`, copia el código a `panel-correos` y `kaizen-pruebas` sin tocar `config.js`, datos ni bases, entrega la clave interna a Oficina por un *drop-in* de systemd (`/etc/zentralia/oficina-panel-cliente.env`), reinicia y comprueba que 3001 y 3090 respondan.

El comando de instalación para el dueño está en `memoria/INSTALAR-PANEL.md`.

### 3.5 Configuración

**`panel/config.js`** (uno por panel; plantilla en `panel/config.example.js`; ignorado por git). Claves principales: `db` (conexión PostgreSQL), `sesion` (`minutosInactividad`, `secreto` — también es la semilla de las llaves de cifrado, §5.3), `puerto`, `sedes`, `central` (`activo`, `carpeta`, `puertoInicial`, `dominio`), `alertas`, `motor` (motor de correo, buzones, Microsoft 365 o IMAP, `perfil`), `openrouter.apiKey`, `n8n` (URLs de los webhooks `marcar-leido`, `correo-completo`, `enviar-correo`, `buzonesMicrosoft`), `correo` (cuentas SMTP), y opcionales `panelCliente`, `dosPasos`, `carpetaDatos`, `vouchers_carpeta`, `demo`. Los bloques `haiku`, `chatwoot` y `meta` de la plantilla **no los lee el código actual** (restos de una versión anterior).

**Variables de entorno** (encontradas con `grep process.env`, sin contar pruebas):

| Variable | Servidor | Uso |
|---|---|---|
| `PANEL_CONFIG` | panel | Archivo de configuración a usar (cada empresa tiene el suyo). |
| `ARRANQUE_VIGILANTE` | panel | `1` cuando lo reinició el vigilante de Windows. |
| `PANEL_CLIENTE_INTERNO` | panel y panel-cliente | Clave interna compartida Oficina ↔ Desk. |
| `RESPALDO_BASE`, `RESPALDO_CLAVE` | panel (Oficina) | Carpeta y clave del respaldo (botón «Respaldar ahora»). |
| `PANEL_CLIENTE_DB` | panel-cliente | Cadena de conexión a `panel_cliente`. |
| `PANEL_CLIENTE_PUERTO` | panel-cliente | Puerto (3110 por defecto). |
| `PANEL_CLIENTE_SEGURO` | panel-cliente | `1` = cookies con `Secure`. |
| `PANEL_CLIENTE_MODELO_IMAGEN` | panel-cliente | Modelo de imágenes de OpenRouter (hay uno por defecto en `desk.js`). |
| `PANEL_CLIENTE_ZONA` | panel-cliente | Zona horaria de los avisos de la mañana si la empresa no tiene una. |
| `PANEL_CLIENTE_SIN_TAREAS` | panel-cliente | `1` apaga las tareas periódicas (pruebas). |
| `PANEL_CLIENTE_OPENROUTER`, `PANEL_CLIENTE_FAL`, `PANEL_CLIENTE_TASAS_URL`, `META_GRAPH`, `META_DIALOGO`, `CLOUDFLARE_API`, `OPENROUTER_MODELOS`, `ALTA_DIRECCION_PRUEBA` | ambos | Cambian la dirección de servicios externos; **solo para pruebas** con servidores falsos. |
| `RESPALDO_*` (`APPS`, `DATOS`, `CONTENEDOR`, `GUARDAR`, `CLAVE_ARCHIVO`, `SIMULAR`, …) | `respaldo-*.js` | Rutas y opciones del respaldo. |
| `N8N_URL`, `N8N_API_KEY`, `RESPALDOS` | `panel/actualizar-n8n.js` | Actualizar nodos de un flujo de n8n por su API. |

**`/srv/zentralia/datos/panel-cliente.env`** (creado por el instalador, no está en el repositorio): `PANEL_CLIENTE_DB`, `PANEL_CLIENTE_PUERTO`, `PANEL_CLIENTE_INTERNO`, `PANEL_CLIENTE_SEGURO` (el instalador lo crea con `0`).

### 3.6 Respaldos

- **Servidor** (`panel/servidor/respaldo-servidor.js`, timer de systemd a las 02:00 y archivo `pedir-respaldo` que deja Oficina): `pg_dumpall` de todas las bases, archivos de Chatwoot, n8n completo, paneles con sus ajustes (sin `node_modules` ni caché) y servicios del sistema; todo en **un archivo cifrado** formato `ZRB1` (scrypt + AES-256-GCM). Guarda las últimas copias en `/srv/zentralia/respaldos`.
- **Bajada a la PC** (`panel/servidor/configurar-respaldo-servidor.ps1`, `entregar-respaldo.sh`): una llave SSH limitada con `command=` que solo puede listar y bajar respaldos; tarea de Windows a las 03:00 que copia a USB, C:, D: y la carpeta de Google Drive.
- **Windows** (`panel/respaldo-zentralia.js`): la misma idea en la PC; rotación de 7 diarias y 4 semanales.
- **Restaurar:** `panel/restaurar-respaldo.js` descifra un `.cifrado` y deja el `.zip`/`.tar`.
- **Entrenamiento de la IA de un Desk:** `node panel-cliente/crear-cliente.js respaldo-ia | restaurar-ia`.

---

## 4. Módulos

### 4.1 Núcleo `panel/` (servidor, utilidades y scripts)

| Archivo | Líneas | Responsabilidad |
|---|---:|---|
| `servidor.js` | 4059 | Servidor HTTP principal: sesiones, login con 2 pasos, usuarios y grupos, reservas/correos, reparto, auditoría, chat interno, salud del sistema, y despacho a los módulos de `plataforma/`. |
| `revision.js` | 179 | Revisión automática (sin IA) de reservas: datos faltantes, PAX, vuelos, fechas, duplicados, urgencias. Solo avisa. |
| `viator.js` | 81 | Extrae datos que Viator manda en «Notes» (inclusiones, preguntas). |
| `push.js` | 117 | Web Push con claves VAPID y cifrado aes128gcm (RFC 8291) sin librerías. |
| `chat-app.js` | 389 | Chat para celular reutilizado por la app del chofer y la de asesores. |
| `panel-sw.js` / `chofer-sw.js` | 49 / 12 | *Service workers*: avisos con el panel cerrado; caché de la app del chofer. |
| `iconos-op.js` | 3 | Copia local de iconos Lucide (licencia ISC). |
| `cambiar-clave.js` | 22 | Herramienta de consola: cambiar la contraseña de un usuario. |
| `exportar-auditoria.js` | 93 | Exporta correos procesados para auditoría. |
| `probar-precios.js` | 61 | Prueba de precios del asistente contra los Excel. |
| `actualizar-n8n.js` | 141 | Cambia nodos de un flujo de n8n por su API (con copia previa). |
| `respaldo-zentralia.js` / `restaurar-respaldo.js` | 360 / 54 | Respaldo cifrado en Windows / descifrado de un respaldo. |
| `config.example.js` | 106 | Plantilla de configuración sin claves. |
| `iniciar-kaizen.ps1`, `vigilante.ps1`, `instalar-vigilante.ps1`, `crear-icono.ps1`, `respaldo-panel.ps1`, `configurar-respaldo.ps1` | 160, 93, 35, 21, 188, 54 | Scripts de Windows (§3.3). |

### 4.2 `panel/plataforma/` (módulos de negocio)

| Archivo | Líneas | Responsabilidad |
|---|---:|---|
| `central.js` | 2037 | Empresas: crear (base + config + proceso), encender, pausar, supervisar; clientes de automatización y prompts; WhatsApp de Meta (webhook, envío, plantillas); demo con accesos temporales; endpoint para n8n; cifrado `cifrarAuto`. |
| `oficina.js` | 2628 | Oficina: clientes y cobros, abonos, recibos y estados de cuenta, gastos, administraciones y socios, calendario, chat, enlaces, programas, usuarios y accesos; integra los demás módulos. |
| `ingresos.js` | 270 | Ingresos: catálogo de servicios, ingresos únicos o mensuales, cobros 5 días antes, vouchers desde panel de correo y Desk, «mes pagado sin huecos». |
| `caja.js` | 80 | Reglas de caja por administración: entradas, gastos, utilidad y reparto entre socios. |
| `proyectos.js` | 218 | Gastos de «creación del sistema» por proyecto, cobro, comisión y reparto. |
| `cuenta.js` | 262 | Cuenta de cada empresa: módulos contratados, pausa por pago, etapas del aviso de pago (`etapaPago`), anuncios, vouchers. |
| `alta-clientes.js` | 457 | 🚀 Alta de clientes en 5 pasos (empresa, Desk, gerente, Cloudflare, Chatwoot), «Probar todo» y manuales PDF. |
| `puente-cliente.js` | 98 | Cliente HTTP de Oficina hacia `/api/interno/*` del Desk con `x-clave-interna`. |
| `demo.js` | 123 | Datos ficticios de la demo y grupos de ejemplo. |
| `conocimiento.js` | 1359 | Base de conocimiento del asistente: tarifarios, fichas y notas por empresa; borrador/publicado; endpoint `/api/conocimiento/responder`. |
| `simulacion.js` | 330 | Simulación de ventas: una IA hace de cliente y mide costo y resultado. |
| `redes.js` | 491 | Conector con Chatwoot: revisa cada 5 s, prepara respuesta con IA y la deja como nota privada o la envía según el modo de la bandeja. |
| `redes-crm.js` | 193 | Clientes de redes por etapas, resumen y reportes. |
| `redes-publicar.js` | 137 | Publicador: cada minuto pide al Desk lo programado y lo publica en Instagram/Facebook; métricas cada 15 min. |
| `meta-social.js` | 357 | Conexión de páginas de Facebook e Instagram (inicio de sesión de Facebook), comentarios automáticos con IA, reporte de interacción. |
| `meta-anuncios.js` | 934 | Anuncios de Meta: conexión, reporte diario, clientes potenciales → CRM, anuncios creados en pausa, reglas automáticas, impulsar publicaciones. |
| `meta-catalogo.js` | 204 | Catálogo de productos en Meta para WhatsApp/Instagram. |
| `whatsapp-auto.js` | 208 | WhatsApp automático con plantillas aprobadas (bienvenida, recordatorio, encuesta). Apagado por defecto. |
| `crm.js` | 752 | CRM por empresa: contactos, etapas, historial, citas, seguimientos, importación Excel. |
| `operaciones.js` | 2500 | Operaciones: servicios por asignar, choferes, vehículos, transportistas, agencias, tarifarios, paquetes, vouchers, proformas, cortesías, vuelos. |
| `op-importar.js` | 266 | Importa los Excel de tarifas a Operaciones. |
| `correo-extras.js` | 277 | Textos rápidos para responder y contactos (CSV y Outlook). |
| `fuera-horario.js` | 250 | Respuesta automática fuera de horario (una por remitente cada 12 h). |
| `api-externa.js` | 114 | API de solo lectura `/api/v1/...` con llaves `zt_…` (se guarda solo su SHA-256). |
| `apps.js` | 240 | Apps instalables (PWA) con link privado de prueba. |
| `icono-png.js` | 102 | Genera iconos PNG sin librerías. |
| `lector-xlsx.js` | 193 | Lector de Excel sin librerías (zip + XML). |
| `pdf-simple.js` | 97 | Generador de PDF sin librerías (Helvetica, WinAnsi). |

### 4.3 `panel/motor/` (motor de correo)

| Archivo | Líneas | Responsabilidad |
|---|---:|---|
| `index.js` | 401 | Ciclo del motor: lee buzones, clasifica con IA (texto + capturas), guarda; modo sombra para comparar con n8n. |
| `microsoft.js` | 97 | Microsoft Graph con credenciales de aplicación (token por inquilino). |
| `imap.js` | 86 | Gmail y otros por IMAP (`imapflow`, `mailparser`, carga opcional). |
| `clasificar.js` | 257 | Limpieza del texto, prompt y lectura de la respuesta de la IA. |
| `facturas.js` | 253 | Lectura de facturas de pago (propuesta; nada se registra sin confirmación). |

### 4.4 `panel/servidor/` (scripts del servidor Linux)

| Archivo | Líneas | Responsabilidad |
|---|---:|---|
| `actualizar-servidor.ps1` | 28 | Desde la PC: sube e instala el paquete por SSH. |
| `actualizar-paneles.sh` | 59 | En el servidor: copia el código, entrega la clave interna, reinicia y comprueba. |
| `respaldo-servidor.js` | 200 | Respaldo cifrado diario del servidor. |
| `instalar-respaldo.sh` | 123 | Instala el timer/path de systemd del respaldo. |
| `entregar-respaldo.sh` | 30 | Comando forzado de la llave de respaldos (listar/bajar). |
| `configurar-respaldo-servidor.ps1` | 66 | Configura la bajada diaria a la PC. |

### 4.5 Pantallas de `panel/`

| Archivo | Líneas | Ruta | Pantalla |
|---|---:|---|---|
| `index.html` | 8246 | `/` | Panel de correo (reservas, responder, herramientas, usuarios). |
| `oficina.html` | 6634 | `/oficina` | Oficina (solo en modo central). |
| `operaciones.html` | 3990 | `/operaciones` | Operaciones (mapa con Leaflet). |
| `control.html` | 1120 | `/control` | Control y supervisión del equipo. |
| `crm.html` | 956 | `/crm` | CRM. |
| `asistente.html` | 266 | `/asistente` | Probar el asistente. |
| `facturas.html` | 227 | `/facturas` | Facturas de pago leídas del correo. |
| `chofer.html` | 208 | `/chofer` | App web del chofer (PWA). |
| `asesor.html` | 175 | `/asesor` | App web de asesores. |

### 4.6 `panel-cliente/` (panel del cliente y Zentralia Desk)

| Archivo | Líneas | Responsabilidad |
|---|---:|---|
| `servidor.js` | 1506 | Servidor: login (cuenta, trabajador, Programador, usuario del correo), panel clásico, entrenamiento de la IA (archivos, fragmentos, memoria, chat de prueba), recibos, chat con Kaizen, `/api/interno/*`, `/api/marca`. |
| `desk.js` | 1032 | API de Zentralia Desk `/api/desk/*`: sesiones, roles y módulos, colecciones de datos, archivos, Bandeja (Chatwoot), chat del equipo, IA por parte, avisos de la mañana, encuestas, pagos y vouchers, tipo de cambio, PDF de cierre de caja. |
| `redes.js` | 434 | Redes sociales con IA: crear posts/carruseles/historias/reels, imágenes y diseño con IA, video con fal.ai, aprobación, calendario y enlaces públicos temporales de medios. |
| `woocommerce.js` | 169 | Webhooks de WooCommerce: pedidos → clientes y ventas, productos → catálogo. |
| `crear-cliente.js` | 109 | Consola: crear, listar, suspender, activar cuentas; cambiar clave; respaldo y restauración del entrenamiento. |
| `crear-base.js` | 11 | Crea la base `panel_cliente` si no existe. |
| `lector-xlsx.js` / `pdf-simple.js` | 193 / 97 | Copias de los de `panel/plataforma/`. |
| `esquema.sql` | 402 | Tablas (se aplican solas al arrancar). |
| `desk.html` | 2771 | Pantalla de Zentralia Desk (`/desk`). |
| `index.html` | 1037 | Entrada y panel clásico. |
| `modelos-negocio.json` / `plantillas-pex.json` | 171 / 41 | Modelos de negocio por rubro (sin precios) y plantillas de WhatsApp de ejemplo. |
| `instalar-panel-cliente.sh` / `.ps1`, `crear-cuenta.sh` | 93 / 21, 11 | Instalación y alta manual de cuentas. |
| `package.json` | 13 | Dependencias `pg` y `pdf-parse`; `node >= 18`. |

### 4.7 `n8n/` (flujos)

| Archivo | Flujo | Nodos principales |
|---|---|---|
| `correo-de-prueba.json` | Correo de Prueba | Gmail / IMAP → limpieza → IA (OpenRouter) → PostgreSQL (`clasificacion`). |
| `correo-completo.json` | Correo completo | Webhook → Microsoft Graph (correo con imágenes y adjuntos). |
| `enviar-correo.json` | Enviar correo | Webhook → Microsoft Graph (responder / enviar). |
| `marcar-leido.json` | Marcar correo como leído | Webhook → Gmail o Microsoft Graph. |
| `contactos-outlook.json` | Contactos de Outlook | Webhook → Graph (contactos y enviados) → respuesta al panel. |
| `automatizacion-redes.json` | Plantilla por cliente | Webhook de Chatwoot → filtros → HTTP (Oficina y Chatwoot). |
| `kaizen-consulting-automatizacion-redes.json` | Copia de la plantilla para Kaizen | Igual, inactiva. |

`n8n/nodos/*.js` y `n8n/bookings/` guardan el código de nodos Code y URLs de referencia. Los JSON **no contienen credenciales** (se asignan dentro de n8n).

### 4.8 Otros

- `herramientas/armar-paquete.sh` (21 líneas): §3.4. `herramientas/armar_base_conocimiento.py` (175): convierte Excel/PDF de un cliente en una base de conocimiento por sede (usa `openpyxl`).
- `web-kaizenia/`: sitio estático y páginas legales que pide Meta.

---

## 5. Datos

### 5.1 Bases de datos

| Base | Dueño | Cómo se crea |
|---|---|---|
| Base del central (Oficina) | `zentralia-central` | Nombre en `config.js` → `db.database` (**no verificado** en el servidor; un script de Windows la llama `kaizen_central`). |
| Una base **por empresa con panel de correo** | Proceso de esa empresa | `panel_<slug>`, creada por `central.js`. Somos Viajes usa la suya (en la plantilla, `correos`). |
| `panel_cliente` | `zentralia-panel-cliente` | `crear-base.js` + `esquema.sql`. **Una sola base para todas las cuentas**; cada tabla lleva `cuenta_id` (separación lógica por empresa). |
| Base de Chatwoot | Chatwoot | Propia de Chatwoot (no es código de Zentralia). |

Las tablas se crean al arrancar con `CREATE TABLE IF NOT EXISTS` y se amplían con `ALTER TABLE … ADD COLUMN IF NOT EXISTS`; no hay herramienta de migraciones aparte (hay tablas de control `migraciones_app` y `oficina_migraciones`).

### 5.2 Tablas principales

**Panel de correo (cada empresa)** — `panel/servidor.js`: `usuarios`, `grupos`, `auditoria`, `clasificacion` (correos/reservas), `asignaciones`, `reparto_cupos`, `tiempo_reserva`, `revisiones`, `mensajes`, `avisos`, `alertas`, `bloqueos`, `equipos_confianza`, `sesiones_recordadas`, `reglas_entrenamiento`, `empresa_datos`, `correo_copia`, `correo_adjunto`, `correo_historico`, `conectados_ahora`. Además: `cuenta`, `anuncios`, `zentralia_vouchers` (`cuenta.js`); `op_*` y `archivo_reservas*` (Operaciones, ~30 tablas); `crm_*` (CRM); `motor_*` y `facturas_pago` (motor); `push_claves`, `push_suscripciones`; `textos_rapidos`, `contactos_correo`; `respuesta_fuera_horario`; `op_api_llaves`; `zentralia_ajustes` (valores que manda Oficina).

**Oficina (base del central)** — `central.js`: `empresas`, `automatizacion_clientes`, `automatizacion_config`, `automatizacion_prompts`, `whatsapp_*`, `plantillas_wa`. `oficina.js`: `oficina_pagos`, `oficina_abonos`, `oficina_recibos`, `oficina_gastos`, `oficina_administraciones`, `oficina_socios`, `caja_movimientos`, `oficina_eventos`, `oficina_documentos`, `oficina_programas`, `oficina_apis`, entre otras. `ingresos.js`: `oficina_recurrentes`, `oficina_servicios`, `oficina_vouchers`. `alta-clientes.js`: `oficina_altas`. `meta-*.js`: `meta_cuentas`, `meta_publicaciones`, `meta_comentarios`, `meta_ads_*`, `meta_catalogos`, `meta_productos`. `conocimiento.js`: `conocimiento_*`. `redes.js`: `redes_sugerencias`, `redes_visto`.

**Panel del cliente / Desk (`panel_cliente`)** — `esquema.sql`: `cuentas` (una por empresa), `sesiones`, `ajustes` (prompts, clave de IA cifrada), `archivos_entrenamiento`, `fragmentos_entrenamiento` (con búsqueda de texto completo de PostgreSQL), `ia_memoria`, `prueba_conversaciones`, `prueba_mensajes`, `prompt_versiones`, `recibos`, `mensajes_kaizen`, `notificaciones`; Desk: `desk_usuarios`, `desk_sesiones`, `desk_datos` (documentos JSONB por `(cuenta_id, coleccion, id)`: clientes, citas, productos, ventas, cajas, cierres, gastos, nómina, config…), `desk_archivos`, `desk_chat`, `desk_auditoria`, `desk_ia_docs`, `desk_ia_uso`, `desk_avisos`, `desk_modelos`, `desk_entradas`, `desk_programador`, `desk_prog_sesiones`, `desk_vouchers`, `desk_tasas`. `redes.js`: `desk_redes_cfg`, `desk_redes_posts`, `desk_redes_media`, `desk_redes_videos`. `woocommerce.js`: `desk_woo`.

### 5.3 Cifrado de claves guardadas

Todas las funciones usan **AES-256-GCM** (`crypto` de Node) con IV aleatorio de 12 bytes y etiqueta de autenticación:

| Función | Archivo | Llave | Qué protege |
|---|---|---|---|
| `cifrarAuto` / `descifrarAuto` | `panel/plataforma/central.js` | SHA-256(`'automatizacion|'` + `sesion.secreto`) | Clave de OpenRouter por cliente y general, token del sistema y secreto de la app de Meta, tokens de páginas (`meta_cuentas.token_enc`) y de anuncios (`meta_ads_conexion.token_enc`), token de Cloudflare y clave de plataforma de Chatwoot (alta de clientes). |
| `cifrarLlave` | `panel/plataforma/oficina.js` | SHA-256(`'apis|'` + secreto) | APIs y suscripciones de Oficina. |
| `cifrar` / `descifrar` | `panel/plataforma/operaciones.js` | SHA-256(`'operaciones|'` + secreto) | Llaves de Operaciones (p. ej. proveedores de vuelos). |
| `cifrar` / `descifrar` | `panel-cliente/servidor.js` | SHA-256(`'panel-cliente:'` + `PANEL_CLIENTE_INTERNO`) | Clave de IA de cada cuenta, token de Chatwoot del Desk (`token_enc`), clave de video (fal.ai), secreto de WooCommerce, cuentas bancarias de la nómina, clave del botón del Desk en el panel de correo. |
| Respaldos `ZRB1` | `respaldo-*.js` | scrypt(contraseña, sal) | Archivos de respaldo completos. |

**Contraseñas de usuarios:** `bcryptjs` en el panel de correo/Oficina; `scrypt` con sal en el panel del cliente (`hashClave` / `claveCorrecta`, comparación en tiempo constante).

**Se guardan sin cifrar** (en el servidor, nunca en el repositorio): los `config.js` de cada panel (contraseña de PostgreSQL, secreto de sesión, credenciales de correo y de Microsoft 365, clave de OpenRouter), `panel-cliente.env` (permisos 600), la clave del asistente por empresa (`empresas.conocimiento_token`, se muestra para copiarla a n8n) y los datos de Chatwoot por empresa en `empresas.chatwoot` de la base de Oficina (incluido el token de la cuenta).

---

## 6. Seguridad y permisos

### 6.1 Sesiones

| Servidor | Cookie | Detalle |
|---|---|---|
| Panel / Oficina | `sesion` (o `sesion<puerto>`) | Token aleatorio de 32 bytes en memoria; `HttpOnly; SameSite=Strict`; vence por inactividad (`sesion.minutosInactividad`). El **Programador** queda recordado 30 días (guardado como hash en `sesiones_recordadas`). `Secure` cuando llega por HTTPS a través del túnel (`cookieSegura`). |
| Panel / Oficina | `zentralia_equipo` | «Equipo de confianza» 30 días para no pedir el código de 2 pasos (hash en `equipos_confianza`). |
| Panel del cliente | `pc_sesion` | 12 horas, tabla `sesiones`; `HttpOnly; SameSite=Lax`; `Secure` si `PANEL_CLIENTE_SEGURO=1`. |
| Desk | `zd_sesion` | 12 horas, tabla `desk_sesiones`. |
| Desk (Programador de Kaizen) | `zd_prog` | 12 horas, hash en `desk_prog_sesiones`. |

**Inicio de sesión del panel/Oficina:** bloqueo de 15 min tras 5 fallos por usuario o 20 por IP; **verificación en dos pasos** con código de 6 dígitos al correo para los grupos `Programador`, `Gerente`, `Gerencia` (configurable en `config.dosPasos`), salvo desde el mismo equipo del servidor o un equipo de confianza. **Desk:** 10 intentos por usuario cada 15 min.

**Entradas de un solo uso al Desk:** Oficina («Entrar a su Desk como Kaizen») y el botón del panel de correo piden un enlace que vence en 2 minutos y se borra al usarse (`desk_entradas`, solo hash). El panel de correo firma con HMAC-SHA256 (`desk_correo_clave`) y cada firma se usa una vez (`desk_firmas_usadas`). Un usuario del panel de correo puede entrar al Desk de su empresa con su misma clave: el Desk pregunta a `/api/desk-verificar` del panel con una petición firmada y con ventana de 60 s; hace falta el permiso `usar_desk`.

### 6.2 Roles

**Panel de correo y Oficina** (`panel/servidor.js`): cada usuario pertenece a un **grupo** (`grupos.permisos`) y puede tener permisos propios (`usuarios.permisos`). Hay 59 permisos (`PERMISOS`), entre ellos los de reservas, correo, Operaciones, CRM, IA y una serie `oficina_*` por sección de Oficina. El grupo **Programador** (protegido) tiene todos (`permisosDe`) y no se puede tocar desde otros usuarios. El **socio** recibe un grupo «Socio …» con permisos de Oficina limitados a su administración (`/api/oficina/caja/acceso-socio`, solo lo da el Programador); un usuario con lista cerrada de empresas (`oficina_empresas`) solo ve esas. La demo usa grupos «Visitante …» con accesos que vencen.

**Zentralia Desk** (`panel-cliente/desk.js`):
- Roles con módulos por defecto (`ROLES`): `gerente` (todos), `redes`, `crm`, `citas`, `admin`, `vendedor`, `personal` (solo Inicio). El gerente ajusta los módulos de cada trabajador (`desk_usuarios.mods`).
- `es_dueno`: el usuario principal de la cuenta (gerente, no se borra). `oculto`: usuario de mantenimiento de Kaizen, invisible para la empresa. Ambos cuentan como gerente.
- Permisos por colección (`COLECCIONES`): quién lee y quién escribe clientes, citas, productos, ventas, cajas, cierres, compras, gastos, etc. La **nómina** solo el gerente o `admin` con Gastos; las **fichas** del personal solo el gerente. Un cierre de caja cerrado solo lo cambia o borra el gerente.
- **Programas** que Kaizen enciende por empresa (`PROGRAMAS`): IA del panel, Entrenamiento, Catálogo con IA, Redes (crear), Redes (publicar), Video con IA.
- **Permisos especiales** que solo pone Kaizen desde Oficina: **🧠 Entrenamiento** (`desk_usuarios.entrenar`, función `puedeEntrenar`) y **⚙️ Ajustes** (`desk_usuarios.ajustes`, `puedeAjustes`). `NULL` = según el rol (el gerente sí); el principal y Kaizen siempre. Quien solo tiene Entrenamiento entra únicamente a prompt, documentos, chat de prueba y memoria (`RUTAS_ENTRENO`), sin recibos ni datos de la cuenta.
- **Programador único de Kaizen** (`desk_programador`): entra al Desk de cualquier empresa y elige la empresa en `desk.kaizenia.app`.
- Cuenta suspendida o Desk apagado: la API responde 403 con el motivo.

**Panel clásico:** módulos que Oficina enciende o apaga por cuenta (`MODULOS` en `panel-cliente/servidor.js`).

### 6.3 Comunicación interna entre servidores

| Canal | Protección | Archivo |
|---|---|---|
| Oficina → Desk `/api/interno/*` | Cabecera `x-clave-interna` comparada en tiempo constante con `PANEL_CLIENTE_INTERNO`; sin clave configurada, las rutas no responden. La clave llega a Oficina por variable de entorno (drop-in de systemd) o leyendo `panel-cliente.env`. | `puente-cliente.js`, `panel-cliente/servidor.js` (`internoOk`) |
| Oficina → apagar un panel hijo | `/api/interno/apagar`, solo desde la misma máquina, sin cabeceras de proxy, con `x-kaizen` = secreto de sesión (≥ 32 caracteres). | `panel/servidor.js` |
| n8n → panel `/api/ia/lecciones` | Solo desde el mismo equipo o la red interna de Docker. | `panel/servidor.js` |
| n8n → Oficina `/api/n8n/automatizacion` | Cabecera `x-clave-n8n`. Devuelve el prompt armado y la clave de OpenRouter del cliente para que n8n llame a la IA. | `central.js` (`manejarN8n`) |
| Meta → Oficina `/api/whatsapp/webhook` | Verificación `hub.verify_token` y firma `x-hub-signature-256` con el secreto de la app. | `central.js` |
| WooCommerce → Desk | Firma HMAC-SHA256 con el secreto de la tienda (guardado cifrado). | `woocommerce.js` |
| Sistemas externos → `/api/v1/*` | `Authorization: Bearer zt_…`; solo se guarda el SHA-256 de la llave; solo lectura. | `api-externa.js` |

### 6.4 Secretos fuera del navegador y del repositorio

- Las claves (IA, Meta, Chatwoot, Cloudflare, fal.ai, WooCommerce) se escriben una vez en Oficina, se guardan cifradas en el servidor y **nunca vuelven a la pantalla**: las respuestas solo indican «configurada sí/no». Las contraseñas generadas en el alta se muestran una sola vez.
- Todas las llamadas a OpenRouter, fal.ai, Meta, Chatwoot y Cloudflare salen del servidor.
- `.gitignore` excluye `config.js`, `*.env`, `empresas/`, `datos-iniciales/`, `cache-correos/` y `entrega/`.
- Adjuntos: lista de tipos permitidos y límite de tamaño; los archivos servidos llevan `X-Content-Type-Options: nosniff` y, salvo PDF, una `Content-Security-Policy` restrictiva (`panel/servidor.js`).
- Auditoría: `auditoria` (panel/Oficina) y `desk_auditoria` (Desk).

---

## 7. Integraciones externas

### 7.1 Meta (Graph API) — app «Zentralia WB»
- **WhatsApp Cloud API:** webhook de mensajes, envío y plantillas por WABA (`central.js`, versión `v21.0`); envíos automáticos con plantillas aprobadas (`whatsapp-auto.js`).
- **Facebook e Instagram:** conexión de páginas con inicio de sesión de Facebook, comentarios automáticos con IA, métricas (`meta-social.js`, `v27.0`); publicación de imágenes, carruseles, historias, reels y videos programados desde el Desk (`redes-publicar.js`, `v27.0`).
- **Anuncios:** reporte, clientes potenciales, anuncios en pausa y reglas (`meta-anuncios.js`). **Catálogo:** `meta-catalogo.js`.
- Permisos que pide la conexión: lista `PERMISOS` de `meta-social.js` (páginas, Instagram, mensajería, `business_management`, `instagram_content_publish`, `pages_manage_posts`). El estado de la revisión de Meta está en `memoria/CHECKLIST-META.md` (no es código).

### 7.2 Chatwoot
Bandeja única de WhatsApp, Instagram y Messenger; una cuenta de Chatwoot por empresa.
- Oficina (`redes.js`): consulta cada 5 s las conversaciones nuevas y deja la respuesta de la IA como **nota privada** o la envía, según el modo de cada bandeja (`apagado` / `nota` / `responder`).
- Desk (`desk.js`): pantalla **Bandeja** (conversaciones, asignar, responder, estado, IA) con la API de la cuenta (`api_access_token`).
- Alta de clientes (`alta-clientes.js`): API de plataforma (`/platform/api/v1/accounts`, `users`, `account_users`).

### 7.3 OpenRouter (IA)
Puerta única a los modelos de IA (texto, visión e imágenes). La usan el motor de correo (`motor/clasificar.js`), el asistente y la simulación (`conocimiento.js`, `simulacion.js`), los comentarios y la Bandeja (`redes.js`, `meta-social.js`), y el Desk (`llamarIA` en `panel-cliente/servidor.js`; imágenes y diseño en `redes.js`). El modelo se configura por empresa en Oficina; hay modelos por defecto definidos en el código. La lista de modelos de imagen se lee de la ruta pública de modelos de OpenRouter (`central.js`).

### 7.4 fal.ai
Video con IA en cola (`queue.fal.run`) para los reels del Desk (`panel-cliente/redes.js`), con la clave que Kaizen pone en Oficina (cifrada). Programa `video_ia`, apagado por defecto.

### 7.5 Cloudflare
- **Tunnel**: publica los servicios sin abrir puertos (§3.2).
- **API** (`alta-clientes.js`): detecta cuenta, zona y túnel; agrega la ruta `<empresa>.kaizenia.app → http://127.0.0.1:3110` antes de la regla final y crea el CNAME con proxy.

### 7.6 Microsoft 365 / Outlook
- Motor de correo: Microsoft Graph con credenciales de aplicación (`motor/microsoft.js`).
- Flujos de n8n para traer el correo completo, enviar/responder, marcar como leído y traer contactos (§4.7). El panel envía por Microsoft llamando al flujo «Enviar correo» (`enviarPorMicrosoft` en `servidor.js`; límite de 3 MB de adjuntos).

### 7.7 Correo IMAP/SMTP
`motor/imap.js` (`imapflow`, `mailparser`) y `nodemailer` en `servidor.js` (código de 2 pasos, alertas, envío desde cuentas SMTP de `config.correo`).

### 7.8 Tipo de cambio
`open.er-api.com/v6/latest/USD` (gratis, sin clave), que el Desk revisa cada 3 h pero solo vuelve a leer si la última lectura tiene más de 20 h; se guarda en `desk_tasas`; si falla, queda la última tasa (`desk.js`).

### 7.9 Otros
- **WooCommerce** (webhooks entrantes, `woocommerce.js`).
- **Vuelos** en Operaciones: AeroDataBox (RapidAPI), FlightAware AeroAPI y OpenSky (`operaciones.js`), con llaves cifradas.
- **Mapas**: Leaflet 1.9.4 desde CDN, teselas de OpenStreetMap o Mapbox con token (`operaciones.html`, `oficina.html`).
- **Web Push** de los navegadores (`push.js`).
- **Google Drive**: solo como carpeta local sincronizada para copiar respaldos (no hay llamadas a la API de Google).
- **n8n**: orquestador de flujos de correo y de redes (§4.7).

---

## 8. Flujos principales

### 8.1 Alta de un cliente nuevo (`panel/plataforma/alta-clientes.js`)
1. Una vez: el Programador guarda en Oficina el token de Cloudflare y la clave de plataforma de Chatwoot (cifrados).
2. «+ Nueva alta»: nombre, dirección (slug), gerente (nombre, correo, usuario), modelo de negocio y programas → fila en `oficina_altas`.
3. Paso **empresa**: crea la empresa en `empresas` (sin panel de correo) y su cliente de automatización.
4. Paso **desk**: por el puente crea la cuenta en `panel_cliente` (si no existe), enciende el Desk con modelo y programas, conecta la clave de IA general de Kaizen y fija la dirección.
5. Paso **gerente**: crea el usuario del gerente en el Desk.
6. Paso **dirección**: ruta en el túnel + CNAME en Cloudflare.
7. Paso **chatwoot**: cuenta, usuario administrador y token; los guarda y configura la Bandeja del Desk.
8. Cada paso queda `ok`/`error` y se puede reintentar sin duplicar. Las contraseñas nuevas se muestran una sola vez.
9. «🧪 Probar todo»: dirección, Desk, entrenamiento, gerente, respuesta real de la IA (`/api/interno/ia-probar`), Bandeja, datos para pagar y mensualidad → verde/amarillo/rojo. Manuales PDF por rol con `pdf-simple.js`.

### 8.2 Cobro mensual, aviso de pago y voucher
1. `ingresos.js` crea cada mes el cobro de los ingresos mensuales, 5 días antes del vencimiento (revisión cada 2 minutos, junto con la sincronización de vouchers).
2. En el panel de correo, `cuenta.js` (`etapaPago`) decide si mostrar la franja «antes / día / vencido» al usuario principal; sin monto ni saldo no hay aviso. Oficina prepara el aviso (proforma) en «Avisos y proformas».
3. El cliente sube el voucher: desde su panel de correo (`zentralia_vouchers` de su base) o desde el Desk (`/api/desk/voucher` → `desk_vouchers`).
4. Oficina trae los vouchers cada 2 minutos (`sincronizarPaneles` / `sincronizarDesks`) a `oficina_vouchers` como «por revisar».
5. Al aprobar: se registra el pago en `oficina_pagos` con su recibo numerado; el resultado vuelve al panel o al Desk.
6. Solo la **mensualidad del sistema** y solo los meses **pagados sin huecos** (`mesPagadoSeguido`, `esMensualidad`) marcan el mes como pagado en el panel (`mensualidadAlPanel` en `oficina.js`), y eso quita el aviso «Pago vencido».
7. Los datos bancarios para pagar los escribe el dueño en Oficina; se envían a cada panel y Desk (no están en el repositorio).

### 8.3 Venta con caja diaria y cierre en PDF (Desk)
1. El gerente crea las cajas (una por local) con su fondo habitual (`desk_datos`, colección `cajas`).
2. Al empezar el día se **abre la caja** con el fondo para vuelto (colección `cierres`, un registro por caja y día).
3. Cada venta (colección `ventas`): boleta, factura (con identificación fiscal del cliente e impuesto desglosado según el país, precio con impuesto incluido) o nota de venta; forma de pago; si es efectivo, «¿con cuánto paga?» y vuelto.
4. Ingresos y retiros de efectivo durante el día. La pantalla calcula el efectivo esperado = fondo + efectivo + ingresos − retiros (`desk.html`).
5. **Cerrar caja**: se cuenta el efectivo, se marca cuadra / sobrante / faltante y se guarda el cierre; después solo el gerente lo cambia (`desk.js`).
6. `GET /api/desk/cierres/:id/pdf` arma el PDF del día con `pdf-simple.js` (expediente diario).

### 8.4 Publicación en redes (Desk + Oficina + Meta)
1. En el Desk (`redes.js`): idea → formato → redes → objetivo → productos; «Crear con IA» usa prompt maestro, prompt de la empresa, lo aprendido y la «Voz de la marca».
2. Imágenes con IA (OpenRouter) o propias; diseño con la marca dibujado en el navegador; video con fal.ai o reel armado en el navegador.
3. Lo que programa un trabajador queda «por aprobar» hasta que lo apruebe el gerente (salvo que la Voz de la marca permita publicar solo).
4. Los medios se exponen con un enlace público temporal con token (`/api/redes/media/:token`) para que Meta los descargue.
5. Cada minuto Oficina pide `/api/interno/redes/pendientes` (marca «publicando» para no repetir), publica con la página conectada en `meta_cuentas` y devuelve resultado y enlace (`/api/interno/redes/resultado`). Cada 15 min trae «me gusta» y comentarios.

### 8.5 Respuesta con IA usando el entrenamiento
1. Lo que la empresa enseña: **prompt maestro** (lo pone Kaizen, va primero), prompt base y ajustes, **memoria 👍/👎** (`ia_memoria`), **archivos** (texto extraído de PDF/Word/Excel o leídos con visión, partidos en `fragmentos_entrenamiento`) y documentos por parte del Desk (`desk_ia_docs`).
2. `contextoAprendido` (`panel-cliente/servidor.js`) arma el contexto: memoria completa hasta 300 entradas (si hay más, las recientes y las relacionadas por búsqueda de texto); archivos completos si caben o, si no, las partes relevantes a la pregunta (búsqueda de texto completo en español).
3. **En el Desk** (`/api/desk/ia`): prompt maestro + rol de la parte + datos del negocio + entrenamiento + instrucciones del gerente + documentos + datos de la pantalla → `llamarIA` (OpenRouter, con la clave cifrada de la cuenta). Se registra el uso en `desk_ia_uso`.
4. **En redes reales:** Oficina pide al Desk `/api/interno/ia-contexto` (`puente.iaContexto`) y lo suma al prompt de automatización: para los comentarios de Meta (`iaAutomatizacion`) y para n8n (`/api/n8n/automatizacion`).
5. El entrenamiento que estaba en Oficina (Conocimiento) o en el panel de correo se puede pasar al Desk con `/api/interno/ia-importar` sin duplicar.

---

### 8.6 Sello de autoría y verificación de documentos (4 dic)

Pedido del dueño: que todo lo que sale del sistema «tenga dueño». Código propio, sin librerías:

- `panel/plataforma/qr.js` (copia en `panel-cliente/qr.js`): generador de códigos QR (modo byte UTF-8, corrección nivel M, versiones 1 a 10, las 8 máscaras con penalidades). Probado leyendo los QR con un lector real (OpenCV) en todas las versiones y máscaras.
- `panel/plataforma/sello.js` (copia en `panel-cliente/sello.js`): tabla `zentralia_sellos` en cada base (código `ZEN-XXXX-XXXX`, tipo, número, emisor, fecha, total, huella SHA-256 de esos datos, creado, vistas). `emitir()` devuelve el código, la dirección `https://<servidor>/v/<código>`, el QR en SVG y en matriz, y el aviso «© Kaizen Consulting IA · Zentralia App». El mismo documento conserva su código; si cambia un dato (por ejemplo el total) recibe otro.
- Página pública `GET /v/<código>` (y `/v?c=`) en cada servidor: «Documento auténtico» con tipo, número, emisor, fecha y total, sin datos del cliente final; `noindex`.
- Dónde va: recibos, avisos de pago y proformas de Oficina (`oficina.html`, `conSello`); proformas, vouchers y boletas de Operaciones (`operaciones.html`, `ventanaDoc` / `svVentana`; en el diseño fijo de Somos Viaje, QR chico en la esquina); recibos, boletas, facturas y cotizaciones del Desk (`desk.html`, `imprimir`); PDF del cierre de caja (`desk.js`) y manuales del alta (`alta-clientes.js`) con `pdf-simple.js` (QR dibujado, autor y marca de agua opcional en las propiedades del PDF).
- Autoría en: correos del sistema (`servidor.js`, `conAutoria`), imágenes creadas por la IA (`firmarImagen`: textos Author/Copyright/Software en PNG y comentario en JPEG), pantallas de entrada, pie del Desk, cabecera de cada archivo de código y `LICENCIA.md` (licencia de uso, borrador para el abogado).
- Rutas: `POST /api/desk/sello` (Desk, con sesión), `POST /api/sello` (Oficina y paneles, con sesión). Prueba: `panel/plataforma/sello.prueba.js`.

### 8.7 «BAJA» en WhatsApp (4 dic)

- `panel/plataforma/bajas.js`: tabla `whatsapp_bajas` (empresa + teléfono). Palabras BAJA/STOP/«no me escriban más»… y ALTA/START para volver.
- Entradas: aviso de Meta (`central.js` `manejarWhatsapp`, confirma con `enviarTextoWa`) y Bandeja de Chatwoot (`redes.js` `revisarBaja`, antes de la IA; nota privada al equipo).
- Bloqueos: `enviarPlantillaWa` (409) y `whatsapp-auto.js` `enviar` (saltado). Oficina → WhatsApp automático muestra la lista. Pruebas: `bajas.prueba.js`, `bajas-bandeja.prueba.js`.

## 9. Pruebas

| Tipo | Cómo se corren | Archivos |
|---|---|---|
| Unitarias | `node --test <archivo>` (`node:test`, `node:assert`), sin red ni base. | **6** `*.test.js`: `panel/motor/clasificar.test.js`, `panel/motor/facturas.test.js`, `panel/revision.test.js`, `panel/plataforma/caja.test.js`, `panel/plataforma/crm.test.js`, `panel/plataforma/central-meta.test.js`. |
| De integración | Scripts `node <archivo>.prueba.js` contra **servidores de prueba** encendidos con bases vacías de prueba, que imprimen `OK`/`FALLA` por paso. | **37** `*.prueba.js` (28 en `panel/plataforma/`, 9 en `panel-cliente/`). Uno de ellos, `panel-cliente/desk-falsos.prueba.js`, no es una prueba: levanta un Chatwoot falso (3398) y un OpenRouter falso (3399). |
| De pantalla | Igual, con `playwright` (navegador real). | `desk-pantalla`, `desk2-pantalla`, `caja-diaria`, `diseno-ia` (`.prueba.js`). |

Puertos de prueba usados por los scripts: Oficina 3301, panel de correo 3302, Desk 3120, servicios falsos 3394/3398/3399. Los servicios externos (OpenRouter, Chatwoot, Meta, Cloudflare, fal.ai, tasas) se sustituyen con las variables de §3.5. Nunca se usan buzones reales ni se envían correos reales en las pruebas. El orden y los servidores que necesita cada tanda están anotados en `memoria/MEMORIA-PROYECTO.md` (4 dic).

---

## 10. Tecnologías y dependencias

- **Node.js ≥ 18** (`panel-cliente/package.json` → `engines`). El código usa `fetch`, `AbortController` y `AbortSignal.timeout` globales. Las pruebas se corrieron con Node 22 (**no verificado** qué versión hay en el servidor).
- **Servidores HTTP sin framework**: módulo `http` de Node y un enrutador propio (`ruta(método, patrón, fn)` en el panel del cliente; comparación de URL en `panel/servidor.js`).
- **Base de datos**: PostgreSQL (búsqueda de texto completo `tsvector` en español), driver `pg`.
- **Paquetes npm que requiere el código** (sin contar pruebas):

| Paquete | Dónde | Notas |
|---|---|---|
| `pg` | todos los servidores | Obligatorio. |
| `bcryptjs` | `panel/` | Contraseñas del panel y Oficina. |
| `nodemailer` | `panel/servidor.js` | Envío SMTP. |
| `imapflow`, `mailparser` | `panel/motor/imap.js` | Solo si se usa IMAP (carga bajo demanda). |
| `pdf-parse` 1.1.1 | `conocimiento.js`, `panel-cliente/servidor.js` | Opcional: si falta, los PDF se leen con visión de la IA. |
| `playwright` | pruebas de pantalla | Solo pruebas. |

  `panel/` **no tiene `package.json`**: las dependencias están instaladas en el servidor (el instalador del Desk copia `node_modules` de `panel-correos`). Esto es un punto a mejorar (no hay lista ni versiones fijadas para `panel/`).
- **Módulos propios sin librerías**: Excel (`lector-xlsx.js`), PDF (`pdf-simple.js`), iconos PNG (`icono-png.js`), Web Push (`push.js`), vista previa de Word/Excel en el navegador con `DecompressionStream`.
- **Front-end**: HTML, CSS y JavaScript **sin frameworks ni compilación**; cada pantalla es un solo `.html`. Recursos externos: Google Fonts, Leaflet (CDN) para mapas; iconos Lucide copiados en el repositorio.
- **Infraestructura**: Linux con systemd, Docker (PostgreSQL, n8n, Chatwoot), Cloudflare Tunnel; scripts Bash y PowerShell; Python 3 + `openpyxl` para una herramienta.

---

## 11. Puntos no verificados

- Definición de las unidades `zentralia-somosviajes` y `zentralia-central`, y de los contenedores Docker: no están en el repositorio.
- Nombre real de la base del central y versión de Node en el servidor.
- Valor de `PANEL_CLIENTE_SEGURO` en producción (el instalador lo crea en `0`; `panel-cliente/LEEME.md` recomienda `1`).
- Funcionamiento contra los servicios reales de fal.ai y de tipo de cambio: las pruebas usan servidores falsos (según `memoria/MEMORIA-PROYECTO.md`).

---

## 12. Autoría

Zentralia App es un sistema desarrollado **para Kaizen Consulting IA y de propiedad de Kaizen Consulting IA**, cuyo dueño es Christian. El nombre del producto es **Zentralia App**; sus productos son Oficina, el panel de correo con IA (con Operaciones), Zentralia Desk y Zentralia WB.

El **repositorio `Memory-Claude--Nube`** es la fuente de referencia del código y de su historia: cada cambio queda registrado como commit, y las decisiones del dueño que guiaron el diseño están anotadas en `memoria/MEMORIA-PROYECTO.md`. Este documento describe el estado del código en el commit `c502aa2` (4 de diciembre de 2026).

Componentes de terceros que el sistema **usa pero no forman parte de la obra**: Node.js, PostgreSQL, los paquetes npm de §10, n8n, Chatwoot, Leaflet, iconos Lucide (licencia ISC), y los servicios externos de §7, cada uno con su propia licencia o condiciones.

Aviso: © 2026 Kaizen Consulting IA · Zentralia App. Ver `LICENCIA.md`.
