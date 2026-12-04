# Auditoría técnica y diagnóstico para «Kaizen Comercial»

| | |
|---|---|
| Empresa | **Kaizen Consulting IA** (Perú). Nota: la otra IA escribió «Kaizer»; el nombre correcto es **Kaizen** |
| Sistema auditado | **Zentralia App** (Oficina, panel de correo con Operaciones, Zentralia Desk, Zentralia WB) |
| Sistema que se quiere construir | **«Kaizen Comercial»**: sistema comercial interno, v1 solo para uso de Kaizen |
| Fecha | 4 de diciembre de 2026 |
| Base revisada | Repositorio `Memory-Claude--Nube`, commit `a71fd6b` (código leído directamente) |
| Fuentes | `memoria/documentos/ARQUITECTURA-ZENTRALIA.md` (arquitectura de hoy, se reutiliza), `memoria/MEMORIA-PROYECTO.md` (secciones «4 dic»), `memoria/PLAN-MAESTRO-PENDIENTES.md` (5b y 5c), `memoria/PLAN-DICIEMBRE.md`, `memoria/documentos/MANYCHAT-LECCIONES-PARA-ZENTRALIA.md`, `memoria/CATALOGO-SERVICIOS-KAIZEN.md` y el código citado en cada punto |

**Cómo leerlo.** Cada afirmación cita un archivo (y, cuando se puede, la función o la ruta). Lo que solo el servidor puede confirmar está marcado **«no verificado»** y reunido al final. No hay claves, direcciones IP ni teléfonos personales en este documento.

---

## Resumen ejecutivo

1. **Kaizen Comercial no hay que construirlo desde cero.** De los 9 pasos del embudo, 5 ya tienen piezas que se reutilizan tal cual, 3 necesitan adaptación y **solo 1 (Diagnosticar) falta entero** (tabla 3.1). Esas piezas están repartidas entre Oficina y el Desk de Kaizen.
2. **Lo más fuerte ya hecho** es el tramo final: proforma → «convertir en cliente» (crea planes y el cobro) → 🚀 Alta de clientes → cobros mensuales, recibos y vouchers.
3. **También existe la captación por Meta.** Los formularios de anuncios y los comentarios entran solos a un CRM con etapas, origen, seguimientos y etiquetas puestas por la IA.
4. **El problema principal no es lo que falta, sino lo que está repetido.** Los datos comerciales de Kaizen hoy viven en **4 lugares**: el CRM de Oficina, los «Clientes» del Desk de Kaizen, los contactos de Chatwoot y la lista de Empresas. Antes de construir hay que decidir **un solo CRM maestro** (recomendado: el CRM de Oficina).
5. **Lo que falta de verdad:** formulario web que llegue al sistema (hoy solo abre el correo del visitante), diagnóstico comercial, puntaje de calificación, propuesta escrita con IA, tablero del embudo completo y el correo como canal.
6. **Ventaja del uso interno:** con las cuentas de Meta de Kaizen ya funcionan Instagram, Messenger, comentarios y anuncios; solo **WhatsApp espera a Meta (~16 dic)**.
7. **Antes de construir (P0):** «BAJA» de WhatsApp (✅ hecho hoy, falta instalar), decidir el CRM maestro, completar la orden de trabajo (el PDF se corta en la página 10), cerrar 5 pendientes de seguridad y escribir el consentimiento para los datos de los prospectos.
8. **Recomendación:** Kaizen Comercial como **una sección nueva «💼 Comercial» dentro de Oficina**, sobre la misma base y los mismos módulos. Sin servidor nuevo, sin base nueva y sin otro CRM.

---

## Ficha de auditoría corregida (lo que la otra IA supuso y lo que es en realidad)

| Punto | Lo que supuso la otra IA | Lo real (con evidencia) |
|---|---|---|
| Nombre | «Kaizer Consulting IA» | **Kaizen Consulting IA** (pie de `web-kaizenia/index.html`, sello `panel/plataforma/sello.js`). Confirmado por el dueño el 4 dic: **Kaizen** (no Kaizer) (`memoria/MEMORIA-PROYECTO.md`, 4 dic (15)). |
| Hosting | «Nube» | **Un solo servidor Linux propio** con systemd (`zentralia-central`, `zentralia-somosviajes`, `zentralia-panel-cliente`), y Docker para PostgreSQL, n8n y Chatwoot. Se publica por **Cloudflare Tunnel**, sin puertos abiertos (`ARQUITECTURA-ZENTRALIA.md` §3.2; `panel/servidor/respaldo-servidor.js`). No usa servicios administrados de AWS, GCP ni Azure. Proveedor y país del servidor: **no verificado**. |
| Base de datos | «Desconocida» | **PostgreSQL**, un solo contenedor (`chatwoot-postgres-1`) con varias bases: la de Oficina (central), **una por empresa con panel de correo** (`panel_<slug>`, creada en `central.js`), **`panel_cliente`** (todas las cuentas del Desk, separadas por `cuenta_id`, `panel-cliente/esquema.sql`) y la de Chatwoot. Las tablas se crean al arrancar con `CREATE TABLE IF NOT EXISTS`. |
| APIs | «Desconocidas» | Meta Graph (WhatsApp Cloud, Facebook, Instagram, Anuncios, Catálogo), Chatwoot (API de cuenta y de plataforma), OpenRouter (IA), fal.ai (video), Microsoft Graph e IMAP/SMTP (correo), Cloudflare (alta de clientes), WooCommerce (webhooks), tipo de cambio. API propia `/api/v1` de solo lectura (`panel/plataforma/api-externa.js`). Detalle en `ARQUITECTURA-ZENTRALIA.md` §7. |
| Lenguaje | — | Node.js (≥ 18) con servidores `http` **sin framework**; pantallas en HTML/JS **sin frameworks** (un `.html` por pantalla). ≈ 56 000 líneas propias. |
| Despliegue | — | Paquete `zentralia-actualizacion.zip` por SSH (`herramientas/armar-paquete.sh`, `panel/servidor/actualizar-paneles.sh`, `panel-cliente/instalar-panel-cliente.sh`). |
| Pruebas | — | 38 archivos `*.prueba.js` de integración (uno, `desk-falsos.prueba.js`, es un simulador) y 6 `*.test.js` unitarios. Según el informe de hoy pasaron todas (34). Para esta auditoría corrí solo las unitarias: 5 de 6 archivos pasan; `central-meta.test.js` no arranca aquí porque falta el paquete `pg`. No es un fallo del sistema: es la falta de `package.json` en `panel/` (ver P1). |
| Estado de Meta | — | App «Zentralia WB». Con las cuentas **de Kaizen** ya funcionan publicación, comentarios, anuncios, clientes potenciales y catálogo (`PLAN-DICIEMBRE.md`, «Qué funciona antes de cada aprobación»). WhatsApp: revisión pendiente (~16 dic). |

---

## 1. ¿Cuál es la arquitectura real de Zentralia?

En pocas palabras: **dos programas Node.js, un servidor, una instancia de PostgreSQL y dos programas de apoyo (Chatwoot y n8n)**. El detalle completo está en `memoria/documentos/ARQUITECTURA-ZENTRALIA.md` y aquí no se repite.

| Pieza | Qué es | Código |
|---|---|---|
| **Oficina (modo central)** | Administración de Kaizen: empresas, cobros, ingresos, recibos, vouchers, proformas, calendario, CRM de redes, Meta, base de conocimiento, alta de clientes, demo, respaldos. | `panel/servidor.js` con `central.activo`; `panel/plataforma/central.js`, `oficina.js`, `ingresos.js`, `alta-clientes.js`, `crm.js`, `redes-crm.js`, `meta-*.js`, `conocimiento.js`; pantalla `panel/oficina.html` |
| **Panel de correo (modo empresa)** | Un proceso por empresa (p. ej. Somos Viajes), lanzado por Oficina (`encender` en `central.js`), con su propia base. Correo con IA, Operaciones, CRM. | `panel/servidor.js`, `panel/motor/`, `panel/plataforma/operaciones.js` |
| **Zentralia Desk y panel del cliente** | Servidor aparte, una sola base `panel_cliente` para todas las empresas. CRM simple, citas, catálogo, ventas y cotizaciones, caja, Bandeja, redes con IA, IA del negocio. | `panel-cliente/servidor.js`, `desk.js`, `redes.js`, `desk.html` |
| **Zentralia WB** | La IA responde WhatsApp, Instagram y Messenger a través de Chatwoot. | `panel/plataforma/redes.js` (revisa Chatwoot cada 5 s), `whatsapp-auto.js`, `n8n/automatizacion-redes.json` |
| **Apoyo** | Chatwoot (bandeja única por empresa) y n8n (flujos de correo y redes) en el mismo servidor. | `ARQUITECTURA-ZENTRALIA.md` §3.2, §4.7 |

**Dónde está Kaizen dentro de esto (clave para Kaizen Comercial):**
- Kaizen es una empresa **«sin panel de correo»** en Oficina. Por eso su CRM de redes y anuncios vive **en la base del central**. Lo dice el código: «Sin panel (ej. Kaizen): el CRM del central» (`alCRM` en `meta-anuncios.js`; cabecera de `redes-crm.js`).
- Kaizen también tiene **su propio Desk** (consulting.kaizenia.app), con su lista de «Clientes», cotizaciones y catálogo en `panel_cliente` (`desk_datos`).
- Y tiene **su cuenta de Chatwoot** para la Bandeja. Cómo está conectada en producción: **no verificado**.

---

## 2. ¿Qué aplicaciones comparten infraestructura o datos?

| Recurso compartido | Lo usan | Qué significa para Kaizen Comercial |
|---|---|---|
| El servidor Linux | Todo | Si se cae, se cae todo. Hay respaldo diario cifrado (`respaldo-servidor.js`), pero no hay un segundo servidor. |
| El contenedor de PostgreSQL | Oficina, cada panel de correo, Desk y Chatwoot | Una sola instancia. El Desk se conecta con el usuario administrador `postgres` (`panel-cliente/instalar-panel-cliente.sh`, línea que crea `PANEL_CLIENTE_DB`). Con qué usuario se conecta Oficina: **no verificado**. |
| Base del central | Oficina y el **CRM de Kaizen** (`crm_contactos`, `crm_historial`, `crm_seguimientos`, `crm_etapas`), `meta_ads_leads`, proformas (`oficina_documentos`), `oficina_servicios`, `empresas`, `oficina_altas` | **Aquí ya están casi todos los datos comerciales de Kaizen.** Es el lugar natural para Kaizen Comercial. |
| Base `panel_cliente` | Todos los Desk, incluido el de Kaizen | Los «Clientes» y las cotizaciones del Desk de Kaizen están aquí, **separados del CRM de Oficina**. |
| Chatwoot (una instancia, una cuenta por empresa) | Oficina (`redes.js`), Desk (Bandeja, `desk.js`), Alta (`alta-clientes.js`), CRM (`crm.js` sincroniza conversaciones) | Es la bandeja multicanal ya hecha. **No hay que crear otra.** |
| App de Meta «Zentralia WB» | Todas las empresas | Una política mal cumplida (p. ej. no respetar «BAJA») arriesga la app de todos. |
| OpenRouter (IA) | Todo lo que usa IA | Una sola puerta de IA, con clave general de Kaizen o una clave por empresa. |
| Puente interno Oficina ↔ Desk | `panel/plataforma/puente-cliente.js` → rutas `/api/interno/*` | Hoy pasa cuentas, usuarios, recibos, vouchers, publicaciones, contexto de IA y entrenamiento. **No pasa clientes ni prospectos** (no existe esa ruta). |
| Oficina lee la base de cada empresa | `oficina.js` (cabecera: «De cada empresa solo se LEE su base») | Para reportes de clientes que tienen panel de correo. |
| Código copiado en dos carpetas | `pdf-simple.js`, `lector-xlsx.js`, `qr.js`, `sello.js` (en `panel/plataforma/` y en `panel-cliente/`) | Hay que cambiar las dos copias a la vez, o se separan con el tiempo. |

---

## 3. ¿Qué módulos comerciales ya existen?

### 3.1 El embudo de Kaizen, paso por paso

| Paso del embudo | Qué existe hoy (archivo, función o ruta) | Veredicto |
|---|---|---|
| **Captar** | Formularios de anuncios de Meta → `meta_ads_leads` → CRM del central (`revisarLeads` y `alCRM` en `meta-anuncios.js`). Comentarios con respuesta privada → CRM con origen «Comentario» (`meta-social.js` + `redes-crm.js`). Mensajes de Instagram y Messenger → Chatwoot. WhatsApp → webhook `manejarWhatsapp` (`central.js`), que **solo guarda** en `whatsapp_entrantes` y no crea al contacto en el CRM. Web: el formulario de `web-kaizenia/index.html` (`#form-contacto`) **solo abre el correo del visitante** (`mailto:`) y no llega al sistema. Correo: Kaizen no tiene panel de correo. | Meta: **Reutilizar** · WhatsApp → CRM: **Adaptar** · Web y correo: **Falta** |
| **Registrar** | CRM `crm.js`: `crm_contactos` (canal, origen, etiquetas, etapa, redes, dirección), `crm_historial` (todo lo que pasa con la persona), importar y exportar Excel (`/api/crm/exportar`). Desk: colección `clientes` con etapas y origen (`desk.html`, `ETAPAS0`). | **Reutilizar** `crm.js` · **Adaptar**: la misma persona que llega por dos canales queda **dos veces**, porque la clave única es `(canal, identificador)` |
| **Calificar** | Etiquetas que pone la IA a cada mensaje: «pidió precio», «quiere cotización», «no le interesa»… (`ETIQUETAS_IA` en `crm.js`; si no hay IA, reglas de palabras `PALABRAS`). | **Adaptar** (no hay puntaje ni preguntas de calificación) |
| **Diagnosticar** | No hay diagnóstico comercial. Lo que se llama «Diagnóstico» en Oficina es técnico (conversaciones y gasto en tokens, `htmlDiagnosticoRedes` en `oficina.html`). El calendario de Oficina tiene eventos de tipo «Cita con cliente» y «Demo» (`TIPOS_EVENTO` en `oficina.js`). | **Falta** |
| **Presentar** | Demo de ventas con accesos de 48 h que elige el socio (`central.js`, «Accesos de la demo»). Simulación de ventas con IA y cálculo de costo y ROI (`simulacion.js`). Catálogo con precios sugeridos (`memoria/CATALOGO-SERVICIOS-KAIZEN.md` + `.xlsx`). Página de servicios (`web-kaizenia/servicios.html`). | **Reutilizar** |
| **Cotizar** | **Proformas de Oficina** (`oficina_documentos` tipo `proforma`, PF-0001…): líneas con creación y mensualidad; estados borrador / enviado / aceptada / rechazada; enlace público (`oficina_doc_enlaces`); sello y QR (`conSello`). Catálogo de servicios de Oficina (`oficina_servicios` en `ingresos.js`). Cotizaciones del Desk con PDF y sello (`desk.html`: «Ventas y cotizaciones»). | **Reutilizar** las proformas de Oficina · **Adaptar**: unir la proforma con la ficha del prospecto |
| **Cerrar** | `POST /api/oficina/documentos/convertir` (`oficina.js`): proforma aceptada → planes del cliente (`oficina_planes`, con mensualidad y día de cobro) + cobro «Creación del sistema» (`oficina_pagos`). Recibos, abonos, vouchers del panel y del Desk (`ingresos.js`, `sincronizarDesks`). | **Reutilizar** · **Falta**: aceptación registrada de términos y contrato, pasarela de pago, factura electrónica |
| **Implementar** | 🚀 Alta de clientes en 5 pasos + «Probar todo» + manuales PDF (`alta-clientes.js`). Costos y reparto por proyecto (`proyectos.js`). | **Reutilizar** · **Adaptar**: botón «crear alta» desde la proforma aceptada |
| **Fidelizar** | Cobros mensuales 5 días antes y avisos de pago (`ingresos.js`, `etapaPago` en `cuenta.js`). Chat con los negocios (`oficina.js`, «Chat con la gente de cada negocio»; `mensajes_kaizen`). Encuesta pública del Desk (`/api/encuesta/:usuario` en `desk.js`). Plantilla de encuesta por WhatsApp (`whatsapp-auto.js`, apagada). | **Adaptar** (no hay encuesta de Kaizen a sus clientes, ni alertas de renovación, ni tickets de soporte) |

### 3.2 Los 12 módulos que pidió la otra IA, frente a lo que hay

| Módulo pedido | Lo que ya existe | Estado |
|---|---|---|
| Dashboard | Oficina → Redes → «📊 Resumen» con «Vendidos · 30 días» y embudo nuevo → interesado → cotizado → cerrado (`oficina.html`, `RCRM`); Inicio de Oficina; Inicio del Desk. | Adaptar |
| CRM | `crm.js` + `redes-crm.js` (central) · `clientes` del Desk | Reutilizar (elegir uno) |
| Ventas | Proformas → convertir → planes y cobros; Ingresos; recibos | Reutilizar |
| Propuestas | Proformas PF con enlace público y sello | Adaptar |
| Conversaciones | Chatwoot + IA en modo «nota privada» o «responder» (`redes.js`) + Bandeja del Desk y de Oficina | Reutilizar |
| Analítica | Reportes por semana y por origen con CSV (`redes-crm.js`), reporte de anuncios (`meta-anuncios.js`), métricas de Chatwoot por agente (`/api/desk/metricas`) | Adaptar |
| Asistente comercial IA | IA de la Bandeja con la base de conocimiento (`redes.js`, `conocimiento.js`), contexto del Desk (`/api/interno/ia-contexto`), simulación de vendedor (`simulacion.js`) | Adaptar |
| Calificación inteligente | Etiquetas por IA (`crm.js`) | Adaptar |
| Automatizaciones | Seguimientos programados a 24 h, 48 h, 2 semanas y 1 mes, que respetan la regla de 24 h de Meta (`crm.js`, `procesarSeguimientos`); bienvenida al cliente potencial (`whatsapp-auto.js`); n8n | Reutilizar (después de BAJA) |
| Seguimiento IA | Aviso de la mañana «a quién hacer seguimiento» (`TAREAS_IA` en `desk.html`; `revisarTareas` en `desk.js`); `/api/crm/hoy` | Adaptar |
| Generación de propuestas | La IA de Ventas del Desk «arma cotizaciones con el catálogo», pero solo como texto (`/api/desk/ia`) | Falta |
| Inteligencia de negocio | Costo por conversación y ROI (`simulacion.js`), uso de IA (`oficina_ia_uso`), costos de proyecto (`proyectos.js`) | Falta (casi todo) |
| Integraciones y datos | Puente interno, webhooks, n8n, `/api/v1` (solo reservas) | Adaptar |

---

## 4. ¿Qué funcionalidades podemos reutilizar directamente?

1. **CRM con etapas editables, historial, seguimientos y etiquetas por IA**: `panel/plataforma/crm.js` (las etapas se editan con `guardarEtapas`, hasta 20). Sirve para poner las 9 etapas del embudo sin programar.
2. **Entrada automática de clientes potenciales de Meta**: `meta-anuncios.js` (`revisarLeads`, `alCRM`), con reintento de los que fallan.
3. **Comentarios → CRM** y tablero por origen con monto vendido: `meta-social.js`, `redes-crm.js`.
4. **Bandeja multicanal e IA en «nota privada»**: Chatwoot + `redes.js` (modos `apagado` / `nota` / `responder`; mide cuánto acierta la IA).
5. **Proformas con enlace público y sello**, y su conversión en cliente con cobro: `oficina.js` (`/api/oficina/documentos/convertir`).
6. **Catálogo de servicios** en Oficina (`oficina_servicios`) y el archivo `Catalogo-servicios-Kaizen.xlsx` (36 líneas, precios sugeridos).
7. **Alta de clientes de punta a punta**: `alta-clientes.js` (empresa, Desk, gerente, subdominio y Chatwoot), con «Probar todo» y manuales PDF.
8. **Cobros, recibos, vouchers y avisos de pago**: `ingresos.js`, `oficina.js`, `cuenta.js`.
9. **Calendario de Oficina usado como CRM** (citas, demos, «seguimiento de proforma», enlazado a la proforma con `proforma_id`): `oficina.js`.
10. **Demo con accesos que vencen** y **simulación de ventas**: `central.js`, `simulacion.js`.
11. **Envío de plantillas de WhatsApp** con registro y horario: `central.js` (`enviarPlantilla`), `whatsapp-auto.js`.
12. **Piezas sin librerías**: PDF (`pdf-simple.js`), QR y sello (`qr.js`, `sello.js`), Excel (`lector-xlsx.js`), auditoría (`registrar`), permisos `oficina_*` y dos pasos para entrar (`panel/servidor.js`).

---

## 5. ¿Qué funcionalidades requieren adaptación?

| Qué | Por qué | Dónde se toca |
|---|---|---|
| Un solo registro por persona | Hoy la clave es `(canal, identificador)`: quien llena un anuncio y luego escribe por WhatsApp queda dos veces. Hay que unir por teléfono o correo. | `crm.js` (tabla `crm_contactos`), `meta-anuncios.js` (`alCRM`) |
| Línea de negocio | No existe el campo Turismo / Empresas. | `crm_contactos` (columna nueva), filtros del tablero |
| Etapas del embudo | Las de fábrica son 5 (`ETAPAS_INICIALES`); hay que configurar las 9. Se puede hacer en pantalla. | `crm_etapas` |
| WhatsApp → CRM | El webhook guarda los mensajes pero no crea ni actualiza al contacto. Además hay que confirmar si en producción el WhatsApp de Kaizen entra por Chatwoot o por este webhook (**no verificado**). | `central.js` (`manejarWhatsapp`) o la sincronía de `crm.js` con Chatwoot |
| Proforma ↔ prospecto | La proforma guarda los datos del cliente (`cliente` en formato JSON), pero no el id del contacto del CRM; al convertirla, pide que la empresa ya exista. | `oficina_documentos`, `/api/oficina/documentos/convertir` |
| Proforma aceptada → alta | Hoy son dos pasos separados y a mano. | `oficina.js` + `alta-clientes.js` |
| Calificación | Tomar las etiquetas por IA y sumar un puntaje y preguntas por línea. | `crm.js` |
| Asistente comercial | El prompt y la base de conocimiento están pensados para vender viajes; hay que hacer el «vendedor de Kaizen» con su catálogo. | `conocimiento.js` (carpeta `chatbot`), `redes.js`, `automatizacion_prompts` |
| Seguimiento IA | El aviso de la mañana existe en el Desk, pero el CRM de Kaizen está en Oficina. | `desk.js` → llevar la misma idea a `crm.js` |
| Tablero | Falta conversión por etapa, por línea y por canal, y el monto de proformas abiertas y ganadas. | `redes-crm.js` (reporte), `oficina.html` |
| Hora de Perú | `whatsapp-auto.js` usa por defecto la zona de Santo Domingo (`ZONA`, se puede cambiar por empresa con `a.zona`); `meta-anuncios.js` escribe la hora de las notas del cliente potencial con la zona de Santo Domingo. Perú va una hora atrás. | `whatsapp-auto.js`, `meta-anuncios.js` |

---

## 6. ¿Qué funcionalidades faltan?

1. **Formulario web que llegue al sistema** (hoy solo abre el correo del visitante): una ruta pública en Oficina con protección contra spam, límite por IP y la casilla de consentimiento.
2. **Correo como canal comercial** para Kaizen (bandeja de correo en Chatwoot o un flujo de n8n que cree el contacto).
3. **Diagnóstico comercial guiado** por línea (Turismo / Empresas), guardado en la ficha, con resumen hecho por la IA.
4. **Puntaje de calificación** (y en qué etapa entra cada prospecto según el puntaje).
5. **Propuesta escrita con IA** (problema, solución, alcance, plazos y precio del catálogo) en PDF con sello, unida a la proforma.
6. **Tablero comercial** del embudo completo, de captar a fidelizar.
7. **Registro de aceptación** de términos, privacidad y acuerdo de datos al cerrar (`MANYCHAT-LECCIONES-PARA-ZENTRALIA.md`, A8).
8. **Fidelización activa**: encuesta de Kaizen a sus clientes, alertas de renovación o de riesgo (mensualidad atrasada, poco uso), ideas de venta adicional.
9. **Soporte con ticket** (Manychat M1): hoy hay chat, pero no tickets con número y estado.
10. **Cobro en línea y factura electrónica** (hoy los pagos son por voucher y los comprobantes del Desk son internos, `PLAN-MAESTRO-PENDIENTES.md` §4).

---

## 7. ¿Qué integraciones son técnicamente viables?

| Integración | Viable | Estado y condición |
|---|---|---|
| Anuncios de Meta (clientes potenciales) | **Sí, ya funciona** con Kaizen | Para cuentas de clientes falta la 3.ª solicitud a Meta (`PLAN-MAESTRO-PENDIENTES.md` §2). |
| Comentarios de Facebook e Instagram | **Sí, ya funciona** | `meta-social.js`. |
| Instagram y Messenger (mensajes) | **Sí**, por Chatwoot | Para la revisión de Meta faltan mensajes reales y videos (H9 en `PLAN-DICIEMBRE.md`). |
| WhatsApp Cloud API | **Sí, desde ~16 dic** | Depende de la 1.ª solicitud de Meta. Las plantillas de marketing exigen consentimiento y respetar BAJA. |
| Formulario web → CRM | **Sí** | El túnel de Cloudflare ya publica Oficina. Falta la ruta pública. Dónde está alojado kaizenia.app: **no verificado**. |
| Correo | **Sí** | Bandeja de correo en Chatwoot (opción de Chatwoot, no configurada; **no verificado**) o flujo de n8n con IMAP o Microsoft Graph (ya hay flujos parecidos en `n8n/`). |
| n8n | **Sí** | Está en el servidor; útil para empalmar canales sin tocar el núcleo. |
| Desk de Kaizen ↔ Oficina | **Sí** | Con el mismo puente (`puente-cliente.js`) y una ruta interna nueva para clientes. |
| API externa `/api/v1` | Limitada | Hoy solo lee reservas de un panel de correo (`ALCANCES` en `api-externa.js`). Para lo comercial habría que darle otro alcance. |
| Google Calendar | Posible, no existe | Hoy el calendario es el de Oficina. No hace falta en v1. |
| Pasarela de pago / enlace de pago | Posible, no existe | Ya existe la plantilla `enlace_pago` de WhatsApp, pero no hay quien genere el enlace. |
| Factura electrónica (SUNAT) | Posible, no existe | Necesita un proveedor autorizado. Es un pendiente aparte. |
| TikTok y chat web en vivo | Posible | Va al final, según `CLAUDE.md`. |

---

## 8. ¿Qué riesgos debemos resolver antes de construir?

1. **«BAJA» en WhatsApp no estaba programado** aunque la política de privacidad lo promete (`MANYCHAT-LECCIONES-PARA-ZENTRALIA.md` A1). **✅ Ya quedó programado hoy** (`bajas.js` nuevo, `central.js`, `redes.js`, `whatsapp-auto.js`, `oficina.html`). Kaizen Comercial no debe mandar ni un seguimiento automático antes de que esté instalado.
2. **Cuatro fuentes de verdad para un mismo cliente**: CRM del central, «Clientes» del Desk de Kaizen, contactos de Chatwoot y `empresas` / `oficina_altas`. Hay que **decidir cuál manda** antes de programar.
3. **Orden de trabajo incompleta**: el PDF «Resumen negocio IA» tiene en blanco las páginas 11 a 41; la orden se corta en el contexto (`MEMORIA-PROYECTO.md`, 4 dic (15)).
4. **Pendientes de seguridad** (`MEMORIA-PROYECTO.md`, 4 dic (13); `PLAN-MAESTRO` 5b), todos confirmados en el código:
   - El token de Chatwoot de cada empresa se guarda sin cifrar en `empresas.chatwoot` (base del central).
   - La ruta `/api/n8n/automatizacion` entrega la clave de OpenRouter a n8n, protegida solo con la cabecera `x-clave-n8n` (`manejarN8n` en `central.js`).
   - Los tokens de sesión del panel del cliente y del Desk se guardan tal cual, sin hash (`INSERT INTO sesiones` en `panel-cliente/servidor.js`; `desk_sesiones` en `desk.js`).
   - El instalador deja `PANEL_CLIENTE_SEGURO=0` (cookies sin `Secure`).
   - El Desk se conecta a PostgreSQL como `postgres`, el usuario administrador de una base que comparten todos los productos.
   - Kaizen Comercial va a juntar datos de prospectos en el central: conviene cerrar todo esto antes.
5. **Consentimiento de los prospectos** (Ley 29733): Kaizen es el *responsable* de los datos de sus propios prospectos (web, anuncios, WhatsApp). La política de privacidad debe cubrirlos, nombrar a los proveedores (`MANYCHAT-LECCIONES-PARA-ZENTRALIA.md` A3 y A4) y guardar prueba del permiso para escribir por WhatsApp.
6. **Dependencia de Meta**: WhatsApp (~16 dic) y la 3.ª solicitud. Lo que se construya para WhatsApp debe quedar apagado hasta la aprobación, como ya hace `whatsapp-auto.js`.
7. **Un solo servidor**: hay respaldo diario cifrado, pero no un segundo servidor. Es aceptable para uso interno; hay que tenerlo en cuenta si se vende.
8. **Dependencias sin versión fija en `panel/`** (no tiene `package.json`): un equipo limpio no puede correr ni las pruebas unitarias. (En el equipo de pruebas corre bien con las librerías aparte: `central-meta.test.js` 12/12.)
9. **Calendario de diciembre**: los hitos con clientes (H7 pruebas 14–15 dic, H8 WhatsApp ~16 dic, H10 WhatsApp en vivo ~18–19 dic) mandan sobre el orden (`PLAN-DICIEMBRE.md`). Kaizen Comercial no debe quitarles tiempo.

---

## 9. ¿Cuál sería la arquitectura recomendada para Kaizen Comercial?

**Recomendación: una sección nueva «💼 Comercial» dentro de Oficina, sobre la base del central. Sin servidor nuevo, sin base nueva y sin otro CRM.**

Por qué Oficina y no el Desk de Kaizen:
- En el central ya están los prospectos de Meta (`alCRM`), las proformas, la conversión en cliente con cobro, el alta, los cobros y el calendario.
- El Desk no sabe nada de `empresas`, `oficina_planes` ni `oficina_altas`: habría que copiar los datos de un lado a otro.
- Opción B (no recomendada para v1): usar el Desk de Kaizen como CRM, por «usar lo que vendemos». Exige un puente nuevo en las dos direcciones y repetir seguimientos e historial que el Desk no tiene.

```
 Captar                     Registrar y calificar        Diagnosticar, presentar y cotizar       Cerrar, implementar y fidelizar
 ─────────                  ─────────────────────        ─────────────────────────────────       ───────────────────────────────
 Anuncios Meta ──(ya)──┐
 Comentarios ───(ya)───┤                                  Diagnóstico guiado (nuevo)            «Convertir» proforma (ya)
 IG/Messenger (Chatwoot)┼──► CRM maestro = crm.js ──────► Demo 48 h + simulación (ya)  ──────►  → planes + cobro (ya)
 WhatsApp (~16 dic) ───┤     (central) + línea,           Propuesta IA + proforma PF            → 🚀 Alta de clientes (ya)
 Web (ruta nueva) ─────┤     puntaje, persona única        con sello (adaptar/nuevo)            → cobros, chat, encuesta (adaptar)
 Correo (Chatwoot/n8n) ┘     Seguimientos (ya, con BAJA)
                                   │
                    Tablero comercial (adaptar redes-crm) · IA: una sola base de conocimiento de Kaizen
```

Piezas:
1. **Captación**: lo que ya entra, más una ruta pública nueva para el formulario web (con consentimiento) y el paso de WhatsApp y correo al CRM.
2. **CRM maestro** = `crm.js` en la base del central. Se agregan: línea de negocio, puntaje, id de la proforma, id de la empresa cuando pasa a ser cliente y unión de canales por teléfono o correo. Las 9 etapas se configuran en `crm_etapas`.
3. **Diagnóstico**: formulario por línea que se guarda en el historial, con resumen de la IA.
4. **Propuesta**: proforma PF (ya existe) + documento de propuesta generado por la IA desde el diagnóstico y el catálogo (`oficina_servicios`), en PDF con `pdf-simple.js` y `sello.js`.
5. **Cierre e implementación**: «Convertir» (ya existe) + botón «Crear alta» con los datos de la ficha.
6. **IA**: una sola puerta (OpenRouter, como hoy) y una sola base de conocimiento comercial de Kaizen (`conocimiento.js`). El modo «nota privada» queda por defecto.
7. **Permisos**: permisos nuevos `oficina_comercial_*` en el mismo sistema de grupos (`PERMISOS` en `panel/servidor.js`), con auditoría (`registrar`).
8. **Desk de Kaizen**: se sigue usando para redes, catálogo y la Bandeja del equipo. Sus «Clientes» **no** se usan para prospectos en v1.

---

## 10. ¿En qué orden conviene desarrollar e integrar sus componentes?

| Fase | Qué | Cuándo (orientativo; manda `PLAN-DICIEMBRE.md`) |
|---|---|---|
| 0 | Cerrar los P0 (abajo). Decisiones del dueño: CRM maestro, orden de trabajo completa, nombre. | BAJA ya hecho (4 dic); el resto en los huecos del 7 al 11 de diciembre |
| 1 | **Base del CRM**: 9 etapas, línea, persona única, formulario web → CRM, tablero mínimo. Con datos de prueba. | Después de H7 (14–15 dic) o en paralelo si el dueño lo prefiere |
| 2 | **Calificar y diagnosticar**: puntaje, preguntas por línea, diagnóstico guiado con resumen de la IA. | 2.ª quincena de diciembre |
| 3 | **Cotizar → cerrar → implementar**: proforma desde la ficha, conversión, «Crear alta». | Fin de diciembre |
| 4 | **Canales y seguimiento**: WhatsApp → CRM (después de H8 y con BAJA instalada), correo, seguimientos y aviso diario de la IA. | Desde H8 (~16 dic) hasta enero |
| 5 | **Propuesta con IA, fidelización e inteligencia de negocio.** | Enero |

Regla para cada fase: un solo paquete `zentralia-actualizacion.zip`, su `*.prueba.js` con servicios falsos y una nota en `memoria/MEMORIA-PROYECTO.md`.

---

## Matriz de prioridades

**Esfuerzo**: S = horas · M = 1 a 3 días · L = más de 3 días.

### P0 · Riesgos críticos que se resuelven antes de construir

| # | Qué | Por qué | Quién | Esfuerzo | Depende de |
|---|---|---|---|---|---|
| P0-1 | «BAJA» en WhatsApp (**✅ hecho el 4 dic**: `bajas.js`, pruebas 13/13 y 6/6; falta instalar el paquete) | Lo promete la privacidad; Meta lo exige; sin esto no puede haber seguimientos automáticos | Claude | M | — |
| P0-2 | Decidir el **CRM maestro** (recomendado: `crm.js` de Oficina) | Hoy hay 4 fuentes de verdad | Dueño | S | — |
| P0-3 | Mandar la orden de trabajo completa (páginas 11–41). El nombre «Kaizen Consulting IA» ya está confirmado (4 dic) | No se puede construir sobre una orden cortada; la marca va a INDECOPI | Dueño | S | — |
| P0-4 | Seguridad: cifrar `empresas.chatwoot`; no entregar la clave de IA a n8n (o limitarla); sesiones con hash; `PANEL_CLIENTE_SEGURO=1`; usuario de base propio, no `postgres` | El central va a guardar datos de prospectos | Claude (código) + dueño (servidor) | M | — |
| P0-5 | Privacidad para prospectos + casilla de consentimiento + lista de proveedores | Ley 29733; revisión de Meta | Claude (borrador) + abogado | M | P0-1 |
| P0-6 | Confirmar en el servidor lo no verificado (por dónde entra el WhatsApp de Kaizen, Chatwoot de Kaizen conectado, usuario de base de Oficina) | Para no programar sobre supuestos | Dueño + Claude (guía) | S | — |

### P1 · Imprescindible para la v1

| # | Qué | Por qué | Quién | Esfuerzo | Depende de |
|---|---|---|---|---|---|
| P1-1 | 9 etapas + línea Turismo/Empresas + origen en el CRM | Es el embudo pedido | Claude | S | P0-2 |
| P1-2 | Persona única (unir canales por teléfono o correo) | Sin esto el tablero cuenta de más | Claude | M | P0-2 |
| P1-3 | Formulario web → CRM (ruta pública con protección contra spam) | Hoy la web no capta nada | Claude | M | P0-5 |
| P1-4 | Conversaciones de Chatwoot y WhatsApp → ficha del CRM | Multicanal de verdad | Claude | M | P0-1, P0-6 |
| P1-5 | Puntaje de calificación + preguntas por línea (sobre las etiquetas por IA) | Calificar es un paso del embudo | Claude | M | P1-1 |
| P1-6 | Diagnóstico guiado guardado en la ficha | Hoy no existe | Claude + dueño (preguntas) | M | P1-1 |
| P1-7 | Catálogo de Kaizen cargado en `oficina_servicios` (planes) | Para cotizar con precios | Dueño (precios) + Claude | S | — |
| P1-8 | Proforma desde la ficha → convertir → «Crear alta» | Une Cotizar, Cerrar e Implementar | Claude | M | P1-7 |
| P1-9 | Tablero comercial (conversión por etapa, línea y canal; montos) | Saber qué funciona | Claude | M | P1-1, P1-2 |
| P1-10 | Hora de Lima por defecto para Kaizen (`whatsapp-auto.js`, notas de `meta-anuncios.js`) | Horarios de envío correctos | Claude | S | — |
| P1-11 | `panel/package.json` con versiones fijas + pruebas de cada fase | Calidad y pruebas que se puedan repetir | Claude | S | — |

### P2 · Mejoras importantes

| # | Qué | Por qué | Quién | Esfuerzo | Depende de |
|---|---|---|---|---|---|
| P2-1 | Propuesta escrita con IA (PDF con sello) | Ahorra horas por propuesta | Claude | M | P1-6, P1-8 |
| P2-2 | Asistente comercial de Kaizen en la Bandeja (modo nota, con aviso «Sugerido por IA») | Responder rápido con el catálogo real | Claude + dueño (textos) | M | P0-1, P1-7 |
| P2-3 | Correo como canal (bandeja de correo en Chatwoot o n8n) | Completa el multicanal | Claude + dueño | M | P0-6 |
| P2-4 | Seguimiento IA diario + seguimientos automáticos (24 h, 48 h…) en Kaizen | Que ningún prospecto se enfríe | Claude | S | P0-1, P1-4 |
| P2-5 | Aceptación registrada de términos y acuerdo de datos al cerrar | Prueba legal | Claude + abogado | M | P0-5 |
| P2-6 | Encuesta y alertas de renovación o riesgo para los clientes de Kaizen | Fidelizar | Claude | M | P1-8 |
| P2-7 | Tickets de soporte | Orden en la atención | Dueño (niveles) + Claude | M | — |

### P3 · Futuro

| # | Qué | Por qué | Quién | Esfuerzo | Depende de |
|---|---|---|---|---|---|
| P3-1 | Enlace de pago / pasarela | Cobrar en el chat | Dueño (proveedor) + Claude | L | — |
| P3-2 | Factura electrónica SUNAT | Comprobantes legales | Dueño (proveedor) + Claude | L | — |
| P3-3 | Inteligencia de negocio (costo por cliente por canal con el gasto de anuncios, valor de vida del cliente, previsión) | Decidir la inversión | Claude | L | P1-9 |
| P3-4 | Sincronizar con el Desk de Kaizen u ofrecer Kaizen Comercial a clientes | Producto vendible | Claude | L | v1 estable |
| P3-5 | Chat web en vivo y TikTok | Más canales | Claude | M | — |
| P3-6 | Segundo servidor o recuperación más rápida | Si se vende a terceros | Dueño + Claude | L | — |

---

## Qué NO construir (duplicaciones a evitar)

- **Otro CRM**: ya hay dos (`crm.js` y los «Clientes» del Desk). Se elige uno.
- **Otra bandeja de mensajes**: Chatwoot ya une WhatsApp, Instagram y Messenger, y la usan Oficina y el Desk.
- **Otro módulo de cotizaciones**: las proformas de Oficina ya cotizan, se ven por enlace, llevan sello y se convierten en cliente.
- **Otro catálogo**: `oficina_servicios` + `Catalogo-servicios-Kaizen.xlsx`.
- **Otro sistema de cobros o recibos**: `ingresos.js`, `oficina.js`, vouchers.
- **Otro proceso de alta**: `alta-clientes.js`.
- **Otra forma de enviar WhatsApp**: `enviarPlantilla` (`central.js`) y `whatsapp-auto.js`, con BAJA.
- **Otra conexión de IA ni otra base de conocimiento**: OpenRouter desde el servidor y `conocimiento.js`, con el contexto del Desk.
- **Otro servidor, base, framework o sistema de usuarios**: se usan los permisos de Oficina, la auditoría y el paquete de instalación de siempre.
- **Librerías de PDF, QR o Excel**: ya hay módulos propios.
- **Integraciones que hoy no hacen falta** (Google Calendar, HubSpot u otros CRM externos): no aportan a la v1 interna.

---

## Puntos no verificados (solo el servidor los puede confirmar)

1. Por dónde entra hoy el WhatsApp de Kaizen: canal de Chatwoot o webhook de Oficina (`/api/whatsapp/webhook`).
2. Si la cuenta de Chatwoot de Kaizen está conectada en Oficina (`empresas.chatwoot`) y en la Bandeja de su Desk.
3. Cuántos prospectos hay hoy en el CRM del central y cuántos «Clientes» en el Desk de Kaizen (para planear la unión).
4. Con qué usuario de PostgreSQL se conecta Oficina (su `config.js` no está en el repositorio) y el valor real de `PANEL_CLIENTE_SEGURO`.
5. Cómo están definidas las unidades `zentralia-central` y `zentralia-somosviajes`, la configuración de Docker y la versión de Node del servidor.
6. Proveedor y país del servidor, y dónde está alojada la web estática kaizenia.app.
7. Qué permite Meta en producción con los activos de Kaizen antes de publicar la app (según el plan, «ya funciona»; no se probó en esta auditoría).
8. Las pruebas de integración no se volvieron a correr para esta auditoría (se toma el informe de hoy). Las unitarias se corrieron: 5 de 6 archivos pasan, y el sexto no arranca solo porque falta `pg` en este equipo.
9. El contenido de la orden de trabajo de la otra IA después de la página 10.

---

*© 2026 Kaizen Consulting IA · Zentralia App. Documento interno de auditoría; se basa en el código del commit indicado.*
