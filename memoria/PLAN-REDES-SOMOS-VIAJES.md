# Plan: redes de Somos Viajes en una sola bandeja (28 nov)

> **PRIORIDAD DEL DUEÑO (30 nov):** primero TODO lo de Meta y WhatsApp + las ideas (recordatorios por WhatsApp, encuestas después del servicio, enlace de pago, menciones y respuestas a historias) + **publicidad de Meta automatizada**.
> **ÚLTIMA PRIORIDAD — RECORDÁRSELO al terminar lo de Meta:** (1) chat de las páginas web (Chatwoot «Website»: pexsolutionscr.com, web de Somos Viajes, web de Kaizen; preguntar con qué está hecha cada web) y (2) TikTok (app de desarrollador + Business Messaging API, textos listos en este archivo).

Pedido del dueño: que Somos Viajes vea y conteste en un solo lugar los mensajes de WhatsApp, Instagram, Facebook y TikTok.

## Decisiones del dueño (checklist)
- **Dónde:** Chatwoot ya (redes.kaizenia.app, un usuario por asesor) y, después, pestaña «💬 Mensajes» dentro de su panel de Zentralia conectada a Chatwoot.
- **WhatsApp:** los números se usan hoy en la app WhatsApp Business del celular y quieren seguir usándola → **coexistencia** (mismo número en el celular y en la bandeja).
- **Meta:** enviar ya la revisión de la app Zentralia WB.
- **TikTok:** pedirlo en paralelo.

## Lo que se verificó (fuentes en la conversación del 28 nov)
- Chatwoot autoalojado tiene canal **TikTok**: pide una app de desarrollador de TikTok con la *Business Messaging API* aprobada por TikTok, cuenta TikTok Business en región habilitada (no disponible en EEE, Suiza ni Reino Unido), App ID y Secret en Super Admin. Solo texto e imagen; ventana de 48 h para responder; si el token de renovación vence (30 días) hay que volver a autorizar.
- **Coexistencia de WhatsApp** en Chatwoot: se hace con «Quick setup» (Embedded Signup de Meta). En autoalojado solo aparece si la instalación tiene su propia app de Meta configurada en Super Admin (`/super_admin/app_config?config=whatsapp_embedded`: App ID, Configuration ID, App Secret). No importa los chats anteriores a la conexión. Requisitos de Meta: el número activo en la app Business (versión reciente) con al menos ~7 días de uso real.
- Para conectar cuentas de **otra empresa** (Somos Viajes) con la app Zentralia WB, Meta exige **acceso avanzado** (revisión de la app + verificación de la empresa de Kaizen). Esto aplica a WhatsApp por Quick setup, a Instagram y a Facebook. Mientras no esté aprobada, Meta no manda los mensajes nuevos a Chatwoot.
- Instagram en Chatwoot autoalojado: vía «Instagram Business Login» (producto Instagram en la app, ID y secreto en Super Admin, webhooks `messages`, `messaging_seen`, `message_reactions`, app en modo Live). Permisos a pedir: `instagram_business_basic`, `instagram_business_manage_messages`, `human_agent`.
- Facebook Messenger: `pages_messaging`, `pages_show_list`, `pages_manage_metadata` (y `business_management`).

## Pasos y quién los hace
**Fase 1 · Hoy (sin esperar a Meta)**
1. Dueño: en Chatwoot, cuenta «Somos Viajes» (si no existe, crearla), un agente por asesor (correo de cada uno), equipos por sede (Punta Cana, Orlando…). Borrar el canal de Messenger de prueba que quedó.
2. Dueño: confirmar el plan de cada número de WhatsApp (cuál es de qué sede) y quién es administrador de la cuenta comercial de Meta de Somos Viajes, de su página de Facebook y de su Instagram (debe ser una cuenta profesional conectada a la página).
3. Claude: preparar la pestaña «💬 Mensajes» del panel (se programa cuando el dueño diga; se conecta a la cuenta de Chatwoot de Somos Viajes con un token de agente guardado cifrado, nunca en el repositorio).

**Fase 2 · Revisión de Meta (dueño la envía; textos abajo)**
4. En la app Zentralia WB: agregar los productos Messenger e Instagram; pedir los permisos de la lista; grabar los videos (guion abajo); enviar.
5. Verificación de la empresa de Kaizen en Meta (si falta) y completar el perfil de proveedor de tecnología (Tech Provider) para WhatsApp.

**Fase 3 · Cuando Meta apruebe**
6. Super Admin de Chatwoot: WhatsApp embedded (App ID, Configuration ID, App Secret de Zentralia WB) e Instagram (ID y secreto).
7. Cuenta Somos Viajes → Bandejas → WhatsApp → Quick setup → conectar el número existente de WhatsApp Business (coexistencia; se escanea un código en el celular). Una bandeja por número/sede.
8. Instagram (login de Instagram) y Facebook (página) → bandejas.
9. Oficina → Redes sociales: asignar cada bandeja a su sede y el modo de la IA (nota privada primero, luego responder).

**Fase 4 · TikTok (en paralelo)**
10. Dueño: cuenta TikTok Business de Somos Viajes; en developers.tiktok.com crear la app «Zentralia» y pedir la *Business Messaging API* (texto abajo).
11. Al aprobarse: App ID y Secret en Super Admin de Chatwoot → bandeja TikTok en la cuenta de Somos Viajes.

## Textos para la revisión de Meta (agregar a los de WhatsApp ya preparados en textos-permisos-meta.md)
**instagram_business_basic** — Zentralia is a customer-service inbox for tourism businesses. We use instagram_business_basic only to read the connected Instagram professional account's ID, username and profile picture, so the business can see which account each conversation belongs to inside the inbox. We do not read or store followers' data.

**instagram_business_manage_messages** — Our clients (for example, a tour operator in Punta Cana) receive questions by Instagram Direct about transfers, tours and bookings. With this permission, Zentralia receives those messages in the business's inbox and lets its human agents reply from there. Messages are only sent in response to a customer who wrote first.

**human_agent** — Booking questions often need a human agent to check availability with suppliers, which can take more than 24 hours. human_agent lets the business's staff reply to the customer within 7 days. It is only used by people (agents) answering a customer's own question, never for promotions.

**pages_messaging** — Zentralia shows the Facebook Page's Messenger conversations in the business's inbox so agents can answer customers' questions about bookings and services. Replies are sent only to customers who started the conversation.

**pages_show_list** — When the business connects its Facebook Page, we list the Pages the person manages so they can choose which Page to connect to the inbox.

**pages_manage_metadata** — Used to subscribe the selected Page to our webhook so new Messenger messages arrive in the inbox in real time.

**Guion de los videos (uno por permiso, con subtítulos en inglés):** 1) iniciar sesión en el inbox de Zentralia (Chatwoot) con la cuenta de prueba; 2) conectar la página / la cuenta de Instagram (se ve la pantalla de permisos de Meta); 3) desde otro teléfono, mandar un mensaje a la página o al Instagram; 4) se ve llegar al inbox; 5) un agente responde y la respuesta llega al teléfono.

## Texto para la solicitud de TikTok Business Messaging API
Zentralia is a customer-service inbox used by tourism businesses (tour operators and transfer companies). We request the Business Messaging API so a business can receive the direct messages sent to its own TikTok Business account and let its human agents reply from one inbox, together with its other channels. Messages are only replies to users who wrote first, within TikTok's reply window. We store message content only to show the conversation to the business's agents, protected by login and access permissions, and delete it when the business disconnects the channel. We do not sell or share user data, and we do not send promotional or automated bulk messages.

## Estado en Meta (capturas del dueño, 29 nov)
- Alerta «Revisión de la aplicación»: **Zentralia WB se envió a revisión el 26 de noviembre y está pendiente** («Revisión en curso»; Meta dice que la mayoría se revisa en 20 días → alrededor del 16 de diciembre, puede alargarse).
- **Permisos en esa solicitud (captura 29 nov):** solo `whatsapp_business_messaging`, `whatsapp_business_management`, `business_management`. **No van** Instagram ni Messenger (ni anuncios/catálogo: sin riesgo de rechazo por eso).
- Decisión recomendada: no cancelar. Preparar ya la segunda solicitud (Instagram + Messenger: textos y videos) y enviarla en cuanto Meta permita (si deja enviar otra en paralelo, enviarla ya; si no, apenas salga la de WhatsApp).
- Alerta «Hello from Marketing API»: solo bienvenida, nada que hacer.
- Panel: casos de uso ya agregados: WhatsApp, Instagram (mensajes y contenido), Messenger, Administrar todo desde la página, API de marketing (crear anuncios, medir, clientes potenciales), API de catálogo, Inicio de sesión con Facebook para empresas. Hechos: requisitos de pruebas, verificación de empresa, revisión enviada. Falta: personalizar cada caso de uso y publicar.
- Riesgo: Meta suele rechazar permisos pedidos que no se muestran en los videos (ej. anuncios/catálogo si no se usan). Revisar la solicitud antes de que la evalúen.

## Permisos de Instagram en la app (capturas 29 nov, Casos de uso → Instagram → Permisos y funciones)
- «Listo para prueba» (acceso estándar, botón Acciones): instagram_business_basic, instagram_basic, instagram_manage_messages, instagram_content_publish, instagram_manage_comments, pages_read_engagement, pages_show_list, public_profile, ads_management, ads_read, catalog_management. Columna de número = llamadas de prueba hechas (casi todas en 0; public_profile 28; business_management 1).
- business_management: «Revisión de la aplicación pendiente» (va en la solicitud del 26 nov).
- Con botón «Añadir a la revisión de la aplicación»: instagram_business_manage_messages, Human Agent, y muchos que NO usamos (branded content, insights, comments, publish, marketplace, email, Instagram Public Content Access, Business Asset User Profile Access…).
- **A pedir para Chatwoot (login de Instagram):** instagram_business_basic (desde Acciones), instagram_business_manage_messages, Human Agent. **No pedir** nada más de Instagram ni anuncios/catálogo.
- Antes de enviar: Meta pide al menos una llamada de prueba por permiso (columna en 0). Se logra conectando en Chatwoot (modo desarrollo) un Instagram de alguien con rol en la app y mandando/recibiendo mensajes; esas mismas pruebas sirven para grabar los videos.
- Messenger (captura 29 nov, caso de uso Messenger from Meta → Permisos y funciones): «Listo para prueba» (0 llamadas) pages_messaging, pages_manage_metadata, pages_show_list, pages_read_engagement, Human Agent, instagram_manage_messages, instagram_basic. No pedir: marketing_messages_messenger, paid_marketing_messages, page_events, pages_user_gender/locale/timezone, pages_utility_messaging, email, Business Asset User Profile Access.
- pages_read_user_content y pages_manage_engagement no están en Messenger: van en el caso de uso «Administra todo en tu página» (selector de caso de uso arriba a la izquierda).

## Comentarios y «me gusta» (pedido del dueño, recordado el 29 nov)
**Decisiones:** a cada comentario → respuesta pública corta + mensaje privado con la información; la **IA responde sola desde el día 1** (base del asistente de cada empresa); «me gusta» → solo contarlos en un reporte (Meta no permite escribirle a quien da me gusta; Instagram ni avisa quién); para **todas las empresas** que se registren (Somos Viajes, PEX, Kaizen y las que sigan).
- Chatwoot no maneja comentarios: se programa en Zentralia (central), conectado a la IA de cada empresa. Mensaje privado al que comentó: una sola vez por comentario y dentro de 7 días (regla de Meta); la conversación sigue en la bandeja.
- **Lista final de permisos a pedir en la 2.ª solicitud:**
  - Instagram: `instagram_business_basic`, `instagram_business_manage_messages`, `instagram_business_manage_comments`, `human_agent`.
  - Facebook: `pages_messaging`, `pages_show_list`, `pages_manage_metadata`, `pages_read_engagement`, `pages_read_user_content`, `pages_manage_engagement`.
  - No pedir: anuncios, catálogo, publicar contenido, insights, branded content, marketplace, email.

**Texto (inglés) para instagram_business_manage_comments:** Zentralia lets tourism and retail businesses answer comments on their own Instagram posts. When a customer comments asking for prices or information, our assistant replies publicly with a short message and, using the private-reply feature, sends that person one direct message with the details they asked for. We only read and reply to comments on the business's own media.
**pages_read_user_content:** Used to read the comments that customers leave on the business's own Facebook Page posts, so the assistant can answer them.
**pages_manage_engagement:** Used to post the business's public reply under a customer's comment on its own Page posts.
**pages_read_engagement:** Used to read the Page's posts and reaction/comment counts to show the business a simple report of likes and comments per post.

## Pruebas de Facebook hechas en el explorador de la API Graph (29-30 nov) · las 6 bien
Página de prueba: Kaizen Consulting (id 1263788503473729), publicación 1263788503473729_122134277217393586.
- me/accounts (pages_show_list) ✅ · datos de la página (pages_read_engagement) ✅ · conversaciones (pages_messaging) ✅
- POST subscribed_apps con subscribed_fields=feed,messages (pages_manage_metadata) → success: true ✅
- GET comentarios de la publicación (pages_read_user_content) → salió el comentario del dueño ✅
- POST respuesta al comentario (pages_manage_engagement) → id 122134277217393586_1657132806208471 ✅
- Instagram de Kaizen (30 nov): cuenta **profesional**, vinculada a la página Kaizen Consulting; id de Instagram **17841443950091905** (consulta `1263788503473729?fields=instagram_business_account`). Configuración → Básica de la app completa (dominio, contacto soporte@kaizenia.app, privacidad, condiciones, eliminación de datos, icono, categoría).
- Pruebas de Instagram en el explorador (30 nov): `17841443950091905?fields=username,followers_count,media_count` → kaizenconsultor.ia, 2 seguidores, 2 publicaciones (instagram_basic ✅); `1263788503473729/conversations?platform=instagram` → data vacía (instagram_manage_messages ✅, cuenta igual). Siguen: Human Agent (Messenger con etiqueta HUMAN_AGENT), anuncios (ads_management, ads_read), catálogo; y los instagram_business_* con el módulo.
- Prueba de Human Agent (30 nov) ✅: POST `1263788503473729/messages` con parámetros recipient={"id":"29585169751096210"} (PSID del dueño, sacado de conversations?fields=participants), messaging_type=MESSAGE_TAG, tag=HUMAN_AGENT, message={"text":…} → message_id m_… El cuadro JSON del explorador no envía el cuerpo: usar «Parámetros».
- Prueba de ads_management (30 nov) ✅: `me/adaccounts?fields=name,account_id,account_status` con **token de usuario** (con token de página da «nonexisting field (adaccounts)»). Cuentas útiles: **Marketing Kaizen Consulting** act_1131629452789823 (activa, para pruebas); **PEX SOLUTIONS ADS ACC** act_1379588536614887 (activa, acceso completo); **Somos viaje punta cana** act_1385248343683667 y **Somos Viaje Orlando** act_1074081312074665 → **solo lectura**: para automatizar sus anuncios Somos Viajes debe dar a Kaizen acceso para administrar campañas (socio en su Business). account_status 3 = pago pendiente, 101 = cerrada.
- Pruebas (30 nov) ✅: ads_read → `act_1131629452789823/insights?date_preset=maximum&fields=spend,impressions,clicks` (vacío); catalog_management → `1407345434652908/owned_product_catalogs` (vacío; 1407345434652908 = empresa Kaizen Consulting en Meta). Ambas con token de usuario. Sigue: clientes potenciales (leads_retrieval, pages_manage_ads) con formulario de prueba.
- Clientes potenciales (30 nov) ✅: `1263788503473729/leadgen_forms` GET vacío (pages_manage_ads); formulario de prueba creado por POST con todo en la barra (id **1128751126733751**; follow_up_action_url hay que escribirlo `https%3A%2F%2Fkaizenia.app` y agregar thank_you_page); `1128751126733751/test_leads` POST → cliente de prueba 973169575620229; `1128751126733751/leads` GET → datos de prueba (leads_retrieval).
- **Resumen 30 nov: todas las pruebas posibles desde el explorador están hechas** (Facebook 6, Instagram 2, Human Agent, ads_management, ads_read, catalog_management, pages_manage_ads, leads_retrieval). Meta tarda hasta 24 h en marcarlas. Falta solo lo de Instagram con login de Instagram (instagram_business_basic, instagram_business_manage_messages, instagram_business_manage_comments) → con el módulo de Zentralia. Después: agregar los permisos a la revisión, grabar videos y enviar.
- Estado de Tests (captura 30 nov, minutos después de las pruebas): WhatsApp y «Administra todo en tu página» **Test completado**; Messenger falta instagram_basic y ads_management (hechas hoy, esperar 24 h). Instagram pide además, como **obligatorias del caso de uso**, instagram_content_publish e instagram_manage_comments (1 llamada cada una; no se piden en la revisión, solo se prueban: `17841443950091905/content_publishing_limit` y comentarios de una publicación) e instagram_business_manage_comments (con el módulo). **Marketing API Access Tier: 500 llamadas en 15 días con 85 % de éxito** → lo alcanza el módulo de anuncios de Zentralia funcionando (necesario para el acceso avanzado de ads_management).
- Aprendido: los nombres de parámetros pegados pueden traer una tabulación invisible al final (falló `follow_up_action_url`); poner todo en la barra evita eso.
- Aprendido: después de «Generate Access Token» el explorador vuelve al token de usuario; hay que elegir de nuevo la página en «Usuario o página» (si no: error 190 «se necesita un token de acceso a la nueva experiencia de las páginas»).
- Meta tarda hasta 24 h en marcar «Test completado». Falta: Instagram (con el módulo «Conectar Instagram» de Zentralia), luego videos y envío de la 2.ª solicitud.

## Revisión completa y alcance final (30 nov) · el dueño quiere el sistema completo
**Decisiones:** además de mensajes y comentarios: **anuncios → clientes al CRM**, **catálogo en WhatsApp e Instagram**, **reporte de anuncios en Oficina**, **Human Agent** (sí) y **chat de las páginas web**.

**Estado de las pruebas en Meta (Revisión → Tests):**
- WhatsApp: Test completado; revisión enviada el 26 nov (3 permisos), respuesta estimada ~16 dic.
- Administra todo en tu página (comentarios): Test completado.
- Messenger: completadas pages_manage_metadata, pages_read_engagement, pages_messaging, business_management. Faltan: instagram_basic (1 requerida), ads_management (1 requerida), Human Agent (0), instagram_manage_messages (0).
- Instagram, anuncios (3) y catálogo: en curso (sin pruebas).

**Lo que falta, por canal:**
- Facebook: prueba de Human Agent (mensaje con etiqueta HUMAN_AGENT, después de que el dueño escriba a la página).
- Instagram: cuenta profesional vinculada a la página; pruebas en el explorador (instagram_basic, instagram_manage_messages); módulo «Conectar Instagram» para los instagram_business_* (login de Instagram) y comentarios.
- WhatsApp (al aprobar): configuración del registro integrado (inicio de sesión con Facebook para empresas → ID de configuración) en Chatwoot Super Admin; coexistencia por número; método de pago en WhatsApp Manager (Meta cobra las plantillas); nombre visible aprobado por número; perfil de empresa; plantillas.
- Anuncios → CRM: formularios de clientes potenciales; permisos que pide Meta para leerlos (leads_retrieval y relacionados, confirmar en el panel); prueba con la herramienta de pruebas de anuncios de clientes potenciales; los contactos entran al CRM y la IA les escribe.
- Catálogo: catalog_management; conectar el catálogo a WhatsApp e Instagram (verificar que tours/servicios se permitan en Instagram Shopping; en WhatsApp el catálogo admite productos y servicios).
- Reporte de anuncios: ads_read (gasto, mensajes y clientes por anuncio y empresa) en Oficina.
- Configuración de la app (Configuración → Básica): URL de política de privacidad, condiciones, instrucciones/URL de eliminación de datos, icono, categoría, correo de contacto (revisar captura).
- Detalle técnico: los comentarios se leen consultando a Meta cada 1–2 min (no por webhook), así el webhook de mensajes queda para Chatwoot y no se pisan.

**WhatsApp y «Human Agent» (pregunta del dueño, 30 nov):** en WhatsApp no existe Human Agent. Regla de WhatsApp: 24 h para responder libre desde el último mensaje del cliente; después solo con **plantillas aprobadas** (las cobra Meta). Solución: plantilla de «retomar conversación» (utilidad) por empresa y botón en la bandeja para enviarla cuando pasaron las 24 h; cuando el cliente responde, se abren otras 24 h. Chatwoot permite enviar plantillas de WhatsApp. Se hace en la Fase D junto con las demás plantillas.

**Chat de páginas web: no es de Meta.** Es el canal «Website» de Chatwoot (cuadro de chat en la web) con la misma IA; funciona hoy sin aprobación. Sitios: pexsolutionscr.com, web de Somos Viajes, web de Kaizen. Falta saber con qué está hecha cada web para pegar el código del chat.

**Más ideas propuestas:** recordatorios por WhatsApp (confirmación de reserva, recordatorio del traslado el día antes, hora de recogida) con plantillas; encuesta después del servicio y pedido de reseña; enlace de pago por WhatsApp; menciones y respuestas a historias de Instagram (llegan como mensajes); TikTok (en paralelo).

**Orden de trabajo (actualizado 30 nov con la prioridad del dueño):**
1. Meta mensajes y comentarios: módulo «Conectar Facebook e Instagram» + comentarios automáticos (IA, público + privado) + reporte de me gusta; pruebas de Human Agent e Instagram; configuración básica de la app; videos; 2.ª solicitud.
2. WhatsApp (al aprobarse ~16 dic): números con coexistencia, pago en WhatsApp Manager, nombre visible, plantillas (retomar después de 24 h, recordatorios, encuestas, enlace de pago).
3. Ideas: recordatorios por WhatsApp (confirmación, día antes, hora de recogida), encuesta después del servicio + reseña, enlace de pago, menciones y respuestas a historias de Instagram.
4. Anuncios: clientes potenciales → CRM, reporte de anuncios en Oficina y **publicidad automatizada** (alcance por definir con el dueño), catálogo en WhatsApp e Instagram; 3.ª solicitud.
5. Al final (recordar): chat web y TikTok.

**Publicidad automatizada (decisión del dueño, 30 nov) — las cuatro:**
- Crear anuncios desde Zentralia: empresa, objetivo (mensajes de WhatsApp, visitas, clientes potenciales), presupuesto y fechas; la IA propone texto e imagen o se usa una publicación existente.
- Reglas automáticas: pausar si el costo por mensaje/cliente pasa de X, subir presupuesto a los que rinden, aviso en Oficina.
- Impulsar publicaciones solas: si una publicación orgánica tiene muchos comentarios/me gusta en pocas horas, se promociona con un tope de presupuesto definido.
- Reporte semanal por empresa: gasto, mensajes, clientes y costo por cliente, en Oficina y por WhatsApp/correo al dueño de cada empresa.
- **Pago:** cada empresa con su propia cuenta publicitaria y tarjeta en Meta; Zentralia solo la maneja (acceso de socio a la cuenta publicitaria).
- Permisos: ads_management, ads_read, business_management (+ páginas). Pruebas con la cuenta publicitaria de Kaizen (anuncio en pausa o con presupuesto mínimo).

**Orden de trabajo (versión anterior):**
- Fase A (ya, sin Meta): chat web en Chatwoot; cuentas y asesores en Chatwoot; módulo Conectar Facebook e Instagram + comentarios (probado con Kaizen en modo desarrollo); pruebas de Human Agent e Instagram.
- Fase B: videos y 2.ª solicitud (mensajes + comentarios + Human Agent de Facebook e Instagram).
- Fase C: programar anuncios → CRM, catálogo y reporte de anuncios; pruebas; 3.ª solicitud.
- Fase D (al aprobar WhatsApp): números con coexistencia, plantillas y recordatorios.

## Pendientes de confirmar con el dueño
- Lista de números de WhatsApp por sede y quién tiene el celular de cada uno.
- ~~Si Kaizen IA ya completó la verificación de empresa en Meta.~~ **Confirmado 29 nov:** app Zentralia WB → Revisión → Verificación: «Kaizen Consulting · Verificado» (captura del dueño). La app sigue «Sin publicar»; falta la Revisión de la aplicación (permisos) y publicarla (modo Live).
- Región de la cuenta TikTok Business de Somos Viajes (debe estar habilitada para la mensajería).


## Módulo «Facebook e Instagram · comentarios automáticos» (30 nov) — `panel/plataforma/meta-social.js`
- Oficina → Redes sociales (por empresa): ⚙️ Ajustes de Meta (identificador de la app, configuración opcional, dirección de vuelta; la clave secreta es la misma de «Conexión con WhatsApp»), «Conectar Facebook e Instagram» (inicio de sesión de Facebook → token largo → páginas; se eligen las de la empresa; el Instagram vinculado entra con su página), Apagar/Encender, Con/Sin privado, Quitar, Revisar ahora.
- Cada 2 min lee las publicaciones (Facebook: posts con comentarios y reacciones; Instagram: media con comentarios y me gusta). Comentario nuevo (no de la propia cuenta, no respuesta dentro de un hilo, posterior a la conexión) → respuesta pública; si pregunta o muestra interés y «privado» está encendido → la IA escribe por privado (respuesta privada al comentario: `PAGE/messages` con `recipient.comment_id`). Emojis/felicitaciones → solo «¡Gracias por tu comentario! 🙌».
- IA: si la empresa es cliente de automatización (ej. PEX, Kaizen) usa su prompt + lo aprendido en su panel y responde JSON {publica, privada}; si no (ej. Somos Viajes), la privada sale de su Base del asistente (primera sede) y la pública es «¡Gracias por comentar, {nombre}! Te escribimos por privado 📩».
- Reporte: me gusta y comentarios por publicación y totales de 7 y 30 días.
- Tablas: meta_ajustes, meta_disponibles (páginas devueltas, cifradas), meta_cuentas (token de página cifrado), meta_comentarios, meta_publicaciones. Todo en la auditoría.
- Probado con Meta e IA simulados: 37/37.
- **Arreglo 30 nov (primer intento real del dueño):** al volver de Facebook salía «Sesión expirada». Causa: la cookie de Oficina es `SameSite=Strict` y el navegador no la manda cuando se llega desde facebook.com. Solución: `/api/oficina/meta/volver` se atiende sin sesión en `servidor.js` (antes de leer la sesión), validado con el state firmado (HMAC, 30 min), y responde una página que vuelve a `/oficina?ir=redes&meta=elegir&empresa=…` (esa segunda navegación ya lleva la cookie). Comprobado con Chromium: `/volver` sin cookie, `/oficina` con cookie. Prueba 38/38.


## Decisión del dueño (30 nov): «Bandeja Zentralia con motor oculto»
- Pregunta del dueño: ¿por qué Chatwoot si podemos hacer nuestro propio chat como en PEX? Respuesta dada: los pasos de Meta (verificación, permisos, pruebas, revisión) los exige Meta a cualquier programa, propio o Chatwoot; Chatwoot no maneja comentarios (eso lo programamos: meta-social.js); construir la bandeja desde cero (cada red, fotos/audios, 24 h, plantillas, asignación, app de celular con avisos) son meses.
- **Decisión:** cada cliente ve TODAS sus conversaciones (WhatsApp, Instagram, Facebook, web y TikTok cuando se pueda) **dentro de su panel de Zentralia**, con la marca Zentralia; **nunca entra a Chatwoot**. Chatwoot queda escondido como motor (API). La IA, el entrenamiento, el CRM y la automatización son nuestros. El motor se puede reemplazar después canal por canal sin que el cliente lo note.
- Esto convierte la «pestaña 💬 Mensajes» en la bandeja principal de cada cliente (panel del cliente tipo PEX y panel de empresa tipo Somos Viajes). Se programa después de lo de Meta, según prioridades del dueño.
