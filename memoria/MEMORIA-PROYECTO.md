# MEMORIA DEL PROYECTO · Zentralia · Kaizen Consulting IA

Documento vivo. Se actualiza en cada avance. **No contiene contraseñas, tokens ni claves secretas.** Esas viven solo en Oficina (cifradas) o en el administrador de Meta.

## Cómo usar esta memoria
- En una conversación nueva, pedir: "lee memoria/MEMORIA-PROYECTO.md antes de hacer nada".
- Las decisiones y pendientes de abajo son la fuente de verdad. Si algo de la conversación contradice este archivo, se pregunta antes de actuar.

## Preferencias de trabajo del dueño (Christian)
- Habla español. No escribe ni lee inglés: los textos para Meta van en inglés, con traducción al español al lado.
- Quiere guía **paso a paso, sin saltar pasos**, con la ubicación exacta de cada botón. Si algo no coincide con su pantalla, pide captura.
- Quiere preguntas en formato **checklist** (opciones para elegir), antes de tareas complejas.
- Quiere **documentos en Word (.docx)**, no .md.
- No quiere respuestas largas ni rodeos. Pide que no se invente nada: si no sabemos algo, decirlo.
- Quiere que todo lo que se haga quede guardado en el repositorio.

## Empresas y decisiones
- **Kaizen Consulting IA** (negocio del dueño, RUC del titular). Es la primera empresa que se conecta; sirve de prueba y de guía para las demás.
- **Somos Viajes** (cliente, agencia de viajes): ya usa Chatwoot con sedes Punta Cana y Orlando. Tiene varios números, páginas e Instagram.
- **PEX Solution** y **Premios Carrasco** (persona): pendientes. Premios Carrasco tiene su verificación de Meta aparte.
- **Modelo para todas las empresas:** un solo servidor con Chatwoot y n8n. Cada empresa tiene su bandeja en Chatwoot y sus canales conectados desde Oficina → Redes sociales. El flujo de n8n responde (primero en modo nota privada). Oficina sirve para vincular redes y ver los mensajes.
- **Decisión:** Kaizen primero, probado y documentado; después se replica con las demás empresas. Lo de automatizar la creación (cuenta en Chatwoot, flujo en n8n, DNS) se puede hacer por API; lo de Meta (usuario del sistema, token, revisión de la app) es manual.
- **Decisión pendiente:** el número real de Kaizen (+51 989 480 556) se usa para la prueba. La ficha de Kaizen en Oficina se llama "Kaizen Consulting IA".

## Meta (app "Zentralia WB", negocio "Kaizen Consulting")
- ID del negocio (portafolio): 1407345434652908.
- Verificación de la empresa: **VERIFICADA** (20 nov 2026).
- Administrador alternativo: añadido.
- Autenticación en dos pasos: Christian Guerra (Facebook) activada. La cuenta de Instagram @kaizenconsultor.ia (Christian Jose Mundaray Guerra) no se confirmó. El contador del Centro de seguridad sigue en 0 de 2 (pendiente).
- Configuración básica de la app: política de privacidad, términos, eliminación de datos, dominio kaizenia.app, correo soporte@kaizenia.app, icono Zentralia, categoría "Empresa y páginas". Todo cargado en la app.
- **Revisión de la aplicación (27 nov, captura de Meta):** EN CURSO. Enviados 3 permisos: whatsapp_business_messaging, business_management y whatsapp_business_management. Meta muestra "Revisión en curso" y dice que la mayoría se revisa en un plazo de hasta 20 días. public_profile no aparece en la lista de envío.
- **Pruebas (Tests):** whatsapp_business_messaging COMPLETADA. whatsapp_business_management COMPLETADA. business_management: llamada hecha (me/businesses) con respuesta, puede tardar 24 h en reflejarse. public_profile: llamada hecha (me?fields=id,name) con respuesta.
- **Lo que NO está hecho:** cuenta fija de prueba para el revisor y publicación de la app. Los videos de demostración los envió el dueño según él mismo; confirmar en Meta que están adjuntos. Los mensajes reales de clientes no llegan mientras la app no esté publicada (aviso de Meta).
- **BRECHA DE PERMISOS (27 nov):** la revisión en curso cubre solo WhatsApp y business_management. NO se han solicitado los permisos de Facebook Messenger (pages_messaging y relacionados) ni de Instagram (instagram_manage_messages y relacionados). Sin esa solicitud, la automatización de Facebook e Instagram no se puede activar para clientes reales, aunque el dueño administre las redes. Pendiente: decidir si se agregan a la revisión actual o se envía una solicitud nueva, con su video de demostración y su instrucción de uso. Confirmar la forma exacta en la documentación de Meta antes de enviar.
- **Consecuencia para PEX y Kaizen:** la IA atiende WhatsApp real solo después de la aprobación de Meta (hasta 20 días) y de la verificación de cada empresa. Hasta entonces, panel, prompt y pruebas en nota privada con el número de prueba.
- Textos para la revisión: memoria/documentos/textos-permisos-meta.md y Guia-revision-Meta-Zentralia-WB.docx.
- **Decisión pendiente:** el revisor de Meta vería datos reales de clientes si entra a Somos Viajes. Recomendado: empresa demo con datos ficticios. El dueño no respondió; no crear la cuenta del revisor hasta decidirlo.
- Certificaciones para la web: "Certificado personal por Meta" y "Certificado en Workana" son las que indicó el dueño; falta confirmar el nombre exacto de cada certificado y tener el documento.

## Identificadores de WhatsApp (Kaizen)
- Número real: +51 989 480 556 · ID del número de teléfono: 1436733079519865 · estado en Meta: Conectado, verificado, calidad alta.
- Cuenta WhatsApp Business (WABA): 1126190176716418.
- Número de prueba de Meta (no usar para clientes): +1 555-138-1526 · ID 1376670675538773.
- Instagram: ID 17841443950091905 · usuario kaizenconsultor.ia.
- Facebook (página Kaizen Consulting): ID 1263788503473729.
- Cuenta publicitaria: 1131629452789823 (verificada por el dueño).
- Detalle en memoria/documentos/identificadores-whatsapp-kaizen.txt.

## Oficina (Zentralia)
- Empresas y demo → Clientes de automatización → Kaizen Consulting IA: datos de WhatsApp, Instagram, Facebook y Meta guardados. Estado: WhatsApp listo, Instagram listo, Facebook listo, Meta 3 de 5 (las dos casillas que faltan son correctas: socio y permisos no aprobados).
- Oficina → Conexión con WhatsApp (Meta): clave secreta de la app guardada; token del sistema guardado; WABA guardado. El dueño dice que la clave y el token ya están guardados; la prueba de Meta fue exitosa, lo que indica que la clave es correcta.
- **Webhook de Meta:** URL de devolución de llamada `https://oficina.kaizenia.app/api/whatsapp/webhook`. Prueba "test" del campo messages: EXITOSA (Meta confirmó).
- Mensajes entrantes: el webhook los guarda en la tabla `whatsapp_entrantes`. Se agregó la sección "5 · Mensajes de WhatsApp que llegan a este número" en la ficha del cliente (commit 2ceca50, rama claude/wonderful-keller-4c8hoe). Pendiente: decidir si se quita cuando Kaizen pase a Chatwoot.
- Oficina → Redes sociales: solo muestra empresas (Somos Viajes Punta Cana/Orlando y demo). Kaizen no aparece ahí todavía. Se borró por error una conexión de la página Kaizen Consulting en Messenger de Somos Viajes Punta Cana (ya corregido por el dueño).

## Servidor, dominios y n8n
- Chatwoot: **funciona** en el servidor. Dominio público: **pendiente de confirmar**.
- n8n: **funciona** en el servidor. URL: **pendiente de confirmar**.
- Dominio base: **kaizenia.app**, administrado en Cloudflare (dash.cloudflare.com, cuenta del dueño).
- **Publicación por TÚNEL de Cloudflare (no por registros A):** túnel `pc-kaizen` (ID 6e898640-d115-4a96-a11b-9ddd56495e89), réplica `srv2149086`, IP de origen 2.25.172.8. Rutas publicadas: somosviajes, oficina, demo, redes, automatizacion y servidor (.kaizenia.app).
- Para crear un subdominio nuevo: Cloudflare → Zero Trust / Conexión de red → Tunnels → pc-kaizen → pestaña Rutas → Agregar ruta (aplicación publicada). Cloudflare crea el DNS solo. **NO crear registros A hacia 2.25.172.8.**
- Subdominios previstos: kaizenconsulting-ia, pex-solution, premios-carrasco (todos en kaizenia.app). Pendiente: crear sus rutas en el túnel, copiando el 'servicio' (URL local) de una ruta existente.
- **IP pública del servidor: 2.25.172.8** (confirmada por el dueño con `ssh -G zentralia` en PowerShell).
- Flujo de n8n de Kaizen: memoria copiada en n8n/kaizen-consulting-automatizacion-redes.json, **inactivo**. Pendiente: dominio y número de cuenta de Chatwoot, y crear credenciales en n8n (no en el archivo).
- Plantilla general del flujo: n8n/automatizacion-redes.json.

## Sitio web kaizenia.app
- Carpeta web-kaizenia/: index (portada), servicios (Kaizen, Zentralia, Somos Viajes), politica-privacidad, terminos, eliminacion-datos, logos.
- Estado: **publicado** por el dueño en kaizenia.app (confirmado por el dueño). No se pudo verificar desde aquí.
- Pendientes del sitio: confirmar certificaciones, confirmar la descripción de Somos Viajes, confirmar que el formulario abre correo (no hay servidor de envío).

## Guías y documentos
- memoria/documentos/Guia-conexion-redes-por-empresa.docx: pasos para conectar redes de una empresa, con lo automatizable y lo manual.
- memoria/documentos/Guia-revision-Meta-Zentralia-WB.docx: estado de la revisión de Meta, pasos y textos en inglés con traducción.
- memoria/documentos/textos-permisos-meta.md: mismos textos en Markdown (de respaldo).

## LISTA CONSOLIDADA (27 nov)
- Todos los pendientes juntos, con prioridad: PEX Solution primero (entrega de hoy), luego Kaizen, panel de correo y Oficina. Documento: memoria/documentos/PENDIENTES-consolidados-27-nov.docx.
- Pendiente de confirmar: el cliente se escribió "PEX Solution" aquí y "Pet Solution" en el pedido. Asumido que es el mismo.
- Decisiones abiertas del 27 nov: dónde vive la página de entrenamiento de PEX (Oficina o subdominio propio), qué se entrega hoy, nombre del cliente, respuestas públicas de Kaizen.

## DECISIÓN 27 nov · PANEL COMPLETO DEL CLIENTE (PEX)
- Construir ya el panel del cliente en su subdominio (pex-solution.kaizenia.app): entrenamiento de la IA (instrucciones), redes (estado por canal), CRM, chat y botón de apagar/encender la IA.
- Automatización que funciona HOY sin Meta: chat del sitio web (canal Website de Chatwoot con el mismo flujo de n8n) y respuesta de correo. Nada de eso depende de la revisión de Meta.
- WhatsApp, Facebook, Instagram y respuestas a comentarios de publicaciones/estados: dependen de la aprobación de Meta. La verificación de la empresa del cliente NO basta: también hace falta la aprobación de la app. Comentarios e Instagram/Facebook requieren permisos que hoy no están solicitados.
- Mensaje exacto al cliente: el chat del sitio y el correo funcionan desde hoy; WhatsApp, Facebook, Instagram y comentarios se activan cuando Meta apruebe la app y su empresa esté verificada. No decir "funciona cuando verifique".
- Interruptor de la IA: se aplica en el servidor (el flujo consulta el estado antes de responder), no solo en la pantalla.
- Lo que necesita el dueño: ruta pex-solution en el túnel de Cloudflare; acceso a Chatwoot para crear el canal Website (credencial por formulario seguro, nunca en el chat); plataforma del sitio de PEX para instalar el cuadro de chat.

## PENDIENTE IMPORTANTE · OFICINA CONTROLA TODO EL CLIENTE (27 nov, para después del panel de PEX)
- **Orden del dueño:** primero se termina el panel de PEX (construido y probado en la computadora del dueño, luego subido al servidor). Después se completa Oficina, porque le faltan muchas cosas que hay que tener listas.
- **Al crear una empresa en Oficina** se genera automáticamente su subdominio (por ejemplo, `nombre.kaizenia.app`), sin pasos manuales en Cloudflare.
- **Acceso completo para el asistente (Claude):** debe poder crear esa ruta, configurarla y revisarla desde Oficina. Para hacerlo necesita una credencial de Cloudflare guardada en el entorno, nunca en el repositorio ni en el chat.
- **Notificaciones desde Oficina al cliente:** avisos de cobro, de actualizaciones, de pago de la API, de pago de la IA y de conexión de redes sociales. Todo se gestiona desde Oficina.
- **Control total:** Oficina debe ver y administrar el subdominio, las redes, la IA y los avisos de cada cliente, de forma exacta.
- **Estado:** pendiente. No se empieza hasta terminar el panel de PEX.

## PANEL DEL CLIENTE · PRIMERA VERSIÓN LISTA (27 nov) Y SEGUNDA ETAPA
- Primera versión visual con datos de ejemplo: panel-cliente/index.html (commit ecd1abd). Se abre en el navegador con doble clic. Todavía no está conectada al servidor ni a Chatwoot, n8n u Oficina.
- Incluye: inicio con resumen y canales, redes (estado real por canal), conversaciones de canales, chat con Kaizen (con presencia), CRM (buscar, guardar, etiquetas, notas), entrenar la IA (prompt, prueba con interruptor, archivos, historial), pagos y recibos mensuales (sin consumo), correo solo lectura, ajustes (logo, banner, nombre, contraseña, ayuda).
- **Segunda etapa (pendiente, en orden):**
  1. Conectar el chat con Kaizen a Oficina en tiempo real, y la presencia de Kaizen.
  2. Conectar Conversaciones con Chatwoot (canal de la página web primero).
  3. Conectar el CRM a la base de clientes.
  4. Conectar Entrenar la IA a la configuración real del asistente (instrucciones, archivos y prueba).
  5. Pagos y recibos: generados desde Oficina, con descarga.
  6. Correo solo lectura conectado (Google puede pedir su propia revisión).
  7. Paso a humano, horario de atención y mensaje fuera de horario.
  8. Respuestas rápidas y exportar el CRM a Excel.
  9. Reportes sencillos: conversaciones, tiempo de respuesta y preguntas frecuentes.
  10. Resumen de inicio con datos reales y notificaciones por correo.
  11. Seguridad de la cuenta: sesiones abiertas y verificación en dos pasos.
  12. Ayuda dentro del panel con capturas.
  13. Cuenta publicitaria de Meta (requiere permiso de anuncios, no solicitado).
- Decisiones abiertas: cómo se cobra al cliente (solo se muestran recibos por ahora); si el cliente puede editar el prompt sin aprobación (decisión 26 nov: sí, con historial y prueba).
- Lo que el cliente no ve nunca: n8n, claves, consumo de la IA (eso se queda en Oficina), otros clientes.

## CORRECCIÓN DE ESTADO · PEX EN OFICINA (27 nov, capturas del dueño)
- Ya existe la empresa **PEX SOLUTIONS** en Oficina (estado Activa, En línea, 1 usuario). Su correo de lectura está configurado (IMAP, achaconintpx@gmail.com) pero **falta la clave**.
- Ya existe el perfil de **cliente de automatización** PEX Solutions, con WhatsApp, Instagram, Facebook y TikTok pendientes, Meta 0 de 5 y CRM apagado.
- **Dos nombres de subdominio distintos:** la empresa dice pex-solutions.kaizenia.app y el cliente de automatización dice pexsolutions.kaizenia.app. Hay que dejar uno solo antes de crear la ruta del túnel.
- Oficina ya tiene: indicador En línea, cobro y recordatorio de pago (hoy apagado), Pausar servicio y Apagar. Son la base para suspender el servicio si no paga.
- **Modelo de acceso decidido por el dueño (27 nov):** el cliente NO entra a Oficina. Tiene un usuario y contraseña creados por el dueño, válidos solo para su panel. Sin pago, se suspende la cuenta. El dueño ve si está en línea, le escribe y le envía recibos desde Oficina.

## DECISIÓN DE SUBDOMINIO · PEX (27 nov)
- Subdominio elegido por el dueño: **pexsolutions.kaizenia.app** (sin guion). Es el nombre a usar en el túnel, en Oficina y en el panel del cliente.
- Pendiente: corregir en Oficina la URL de la empresa PEX SOLUTIONS (hoy dice pex-solutions.kaizenia.app) para que coincida.
- Pendiente: no crear la ruta en el túnel hasta que el panel del cliente corra en su propio puerto. Apuntarla al puerto de Oficina (3090) expondría Oficina al cliente.

## DECISIONES DEL DUEÑO · OFICINA COMO PANEL DE CONTROL (27 nov)
- **El dueño es dueño del sistema.** Los clientes solo reciben acceso. El dueño crea sus usuarios, claves y permisos, les cobra cada mes y puede apagar su servicio si no pagan.
- **Un solo tipo de cliente en Oficina.** Hoy "Nueva empresa" (panel de correo) y "Automatización" (redes) son cosas separadas y no se hablan: eso se elimina. Un cliente nuevo tiene todos los programas que el dueño vaya creando (correo, reservas y operaciones, automatización de redes, CRM, panel del cliente...) como módulos que se encienden o apagan. Orden acordado: primero se conecta PEX, después se unifica Oficina.
- **Dominio de PEX:** https://pexsolutions.kaizenia.app (ruta ya creada por el dueño). La empresa vieja de PEX (pex-solutions) fue eliminada de Oficina.
- **Puente Oficina → panel del cliente:** el dueño configura en Oficina conexiones de redes, configuración de IA y clave de OpenRouter, plantillas, cobros y recibos con mensaje propio, anuncios, módulos, pausa y suspensión. El panel del cliente lo recibe por dentro del servidor con la clave interna (archivo /srv/zentralia/datos/panel-cliente.env, nunca en el repositorio).
- **Entrenamiento de la IA:** el dueño pone la base en Oficina; el cliente puede ajustarla desde su panel, con historial. La base de Oficina no la borra el cliente.
- **Lo que hace el cliente en su panel:** usa su CRM, chatea con Kaizen (puede mandar documentos) y ve sus recibos, plantillas y redes. Puede crear plantillas, pero quedan "por aprobar" hasta que el dueño las apruebe; al crearlas, el dueño recibe un aviso en Oficina.
- **Chat:** los mensajes y documentos del cliente llegan a Oficina; el dueño responde desde Oficina.

## PUENTE OFICINA → PANEL DEL CLIENTE · ESTADO (27 nov)
- **Hecho del lado del panel (panel-cliente/servidor.js e index.html):** API interna /api/interno/* protegida con la clave interna. Oficina puede: crear la cuenta y su clave, encender o apagar secciones (el panel las oculta y además las bloquea en el servidor), pausar o suspender con motivo, mandar las redes, poner la base de la IA y la clave de OpenRouter (se guarda cifrada y nunca llega al navegador), cargar plantillas, aprobar o rechazar con motivo las que crea el cliente, enviar recibos con mensaje propio y enlace de pago (solo https), marcarlos pagados, mandar anuncios, leer el chat y descargar documentos, responder y ver si el cliente está en línea. Los avisos para Oficina (plantillas nuevas, mensajes y documentos) quedan en /api/interno/avisos.
- **Probado:** 40 pasos del puente, 39 de la prueba anterior y la prueba en navegador, sin fallos, contra PostgreSQL local. La respuesta real de la IA no se pudo probar aquí (sin clave real ni salida a OpenRouter).
- **Hecho del lado de Oficina (27 nov):** panel/plataforma/puente-cliente.js (habla con el panel por dentro del servidor, lee la clave interna de /srv/zentralia/datos/panel-cliente.env, nunca la manda al navegador), rutas /api/central/panel-cliente/* en central.js (solo Programador, todo queda en el registro) y la pestaña **Empresas → Automatización → (cliente) → Panel del cliente** en panel/index.html: estado y conexión, crear cuenta o cambiar clave, programas encendidos, Guardar y enviar (redes, base de la IA armada en Oficina, modelo y clave de OpenRouter), pausar, suspender y reactivar, plantillas por aprobar, recibos con mensaje y enlace de pago, anuncios, chat con documentos. Campana de avisos en Oficina (revisa cada minuto).
- **Probado:** Oficina 31 de 31 pasos de API, botones en navegador, campana, y las 49 pruebas anteriores del panel sin fallos. Si el panel del cliente está apagado, Oficina lo dice claro (no se cae).
- **Instalación:** el mismo comando de siempre (actualizar-servidor.ps1). Si el paquete trae la carpeta panel-cliente, instala primero el panel del cliente y luego Oficina, en una sola conexión.

## PENDIENTE · UNA SOLA CUENTA DE EMPRESA CON TODOS SUS PROGRAMAS (pedido del dueño, 27 nov)
- **Problema:** hoy Oficina tiene dos fichas separadas para el mismo cliente: **Empresas** (tabla empresas: panel propio, cobro, anuncios, módulos, pausa) y **Automatización** (tabla automatizacion_clientes: redes, CRM, IA, plantillas, panel del cliente). Al crear varios programas para un cliente, quedan en fichas distintas.
- **Lo que quiere el dueño:** una sola cuenta por empresa y que cada programa (correo, operaciones, reservas, automatización de redes, panel del cliente, chat, recibos) sea un módulo que se enciende o se apaga dentro de esa misma cuenta. **Primer caso: Somos Viajes** — agregarle la automatización (redes, IA, plantillas) a su empresa existente sin crear otra ficha.
- **Idea técnica (sin decidir):** unir por empresa: agregar empresa_id a automatizacion_clientes, mostrar la automatización como una pestaña más dentro de la ficha de la empresa, y que "+ Automatización" sea "Agregar programa" dentro de la empresa. No borrar ni mover datos de Somos Viajes; su base y su panel siguen igual.
- **Respuestas del dueño (27 nov):** (1) todo, incluido el CRM; (2) como sección nueva dentro del panel actual de Somos Viajes, con los mismos usuarios; (3) IA con una base común y ajustes por sede, como ya funciona la Base del asistente; (4) un solo recibo mensual por empresa con todos sus programas.
- **Lo que ya tiene Somos Viajes (no se duplica):** CRM completo (crm.js, módulo crm + permiso ver_crm), conector de redes por sede con Chatwoot (redes.js: bandejas con canal, sede y modo de IA), Base del asistente por sede, chat con Oficina, anuncios, pausa y recordatorio de pago.
- **Lo que falta y se propuso (maqueta enviada, esperando visto bueno):** botón «📲 Automatización» en su panel con Redes (estado por sede y modo de la IA), Plantillas de WhatsApp (crear → «Por aprobar (Kaizen)» → aviso en la campana de Oficina) y Recibos (mensaje y enlace de pago); en Oficina, sección «Automatización» dentro de la tarjeta de la empresa (plantillas por aprobar, canales), mensaje y enlace de pago en el cobro, módulos nuevos (plantillas, recibos), y que la pausa por falta de pago también apague la IA de sus redes (hoy redes.js no mira la pausa).

## DECISIONES DEL DUEÑO · EMPRESAS UNIFICADAS Y PAUSA POR PAGO (27 nov)
- **Pausa por falta de pago (para todos los clientes):** la IA NO se apaga, sigue contestando. Lo que se pausa es el acceso: panel (correo/reservas) y chat, hasta que paguen. Con días de prórroga después del vencimiento. (Se descarta la idea anterior de apagar la IA al pausar.)
- **Unificar «+ Nueva empresa» y «+ Automatización»:** un solo formulario de empresa que pide todo (datos, programas, correo, conexiones, IA, CRM, panel del cliente, cobro), aunque no se use; se quita «+ Automatización». Una sola lista de empresas.
- **Lista de empresas compacta:** una franja por empresa (nombre, estado, programas, cobro, enlace) con una flecha; al tocarla se despliega todo (módulos, cobro, anuncio, conexiones, pausar, apagar).
- Maqueta enviada (maqueta-empresas.png). **Respuestas del dueño (27 nov), aprobado para construir:**
  1. Pausa **automática** al terminar los días de prórroga; Oficina avisa un día antes; se reactiva sola al marcar pagado.
  2. Durante la pausa se bloquea: el panel (correo, reservas, operaciones y cualquier otro programa), el chat del panel y la bandeja de Chatwoot de sus asesores. **La IA sigue contestando.** Lo de Chatwoot se prueba antes para no apagar la IA.
  3. «Kaizen Consulting IA» repetida (Empresas + Automatización): **unir en una sola ficha de Kaizen**.
  4. **Kaizen IA y Zentralia son empresas separadas** (Kaizen solo del dueño; Zentralia con socio, reparto). Misma base de datos, datos separados (ya existe en Oficina como «administraciones»: kaizen / centralia). En la lista única: **dos pestañas**, una «Kaizen IA» y otra «Zentralia», cada una con su lista.
  5. PEX Solutions y Premios Carrasco pasan a la lista de empresas en **Kaizen IA**.
  6. El **socio de Zentralia entra a Oficina** con su usuario y solo ve Zentralia (permiso oficina_admin_centralia ya existe).
  7. Lista: franjas cerradas, **una abierta a la vez**, con buscador.
  8. «+ Nueva empresa» con todo en un formulario; se quita «+ Automatización».

## DINERO EN OFICINA · DECISIONES DEL DUEÑO (27 nov, maqueta maqueta-caja.png enviada, esperando visto bueno)
- **Una sola caja por empresa** (Zentralia y Kaizen IA, cada una la suya). Hoy el dinero está en dos lados: «Clientes y cobros» (hace recibos) y «Creación de sistema» (proyectos.js; ahí están los US$ 1,890 de Somos Viajes y no hace recibos). Se unen sin perder nada.
- Entradas: cobros de todos los clientes y planes, **con recibo automático al cliente**. Salidas en 3 grupos que no se mezclan: **creación del sistema**, **gastos mensuales** (Claude, IA, servidor, programas) y **retiros de socios**.
- **Retiros de socios** (también los del dueño): cada uno genera recibo y sale en la lista de salidas como «Retiro de socio»; se descuenta solo de la parte de ese socio (no baja lo que queda para repartir). **Nadie retira más de lo que le toca ni más de lo que hay en caja; no hay adelantos con dinero del mes siguiente.**
- Si un socio ya retiró todo y luego hay un gasto, se paga con la parte del otro: **la empresa le queda debiendo** ese monto; en el próximo cobro primero se le devuelve y lo que queda se reparte por porcentaje (ej.: gasto 300 → José pone su 40 % = 120).
- **Planes por cliente** (ej. Somos Viajes: Plan de panel de correo 750/mes, Plan de reservas y operaciones 350/mes): cada plan con precio de creación, mensualidad y día de cobro; opción de cobrar en un solo paquete. Gastos cargables a un plan o a General; se ve cuánto costó y cuánto deja cada plan.
- **Recibo al cliente con detalle por línea** (cada plan, consumo extra de IA/tokens, etc.) y guardado en la base como historial.
- Mismo repositorio; esta parte va en su propio paquete de instalación.
- **Diseño compacto (dueño, 27 nov, maqueta aprobada con este cambio):** que no ocupe espacio. Recibos: lista corta por fecha y número; al tocar uno se abre en grande. Planes: fichitas pequeñas; al tocar una se abre en grande. Movimientos: resumen con total y saldo que va quedando; «ver todo» se abre en grande.
- **REGLAS DE REPARTO DEFINITIVAS (dueño, 27 nov):**
  1. Todo cobro entra a la caja de su empresa (Zentralia o Kaizen IA) con recibo al cliente (una línea por plan y por extra).
  2. Primero salen los gastos del sistema: creación y mensuales (nunca mezclados), cargados a un plan o a General.
  3. De lo que queda, se decide cuánto queda como fondo de la empresa y cuánto se reparte.
  4. Regla de oro: lo repartido es de cada socio aunque no lo retire; la empresa no lo usa.
  5. Retiros: solo hasta su parte y solo si está en caja; nada de adelantos del mes siguiente; recibo por cada retiro (también del dueño); sale como «Retiro de socio», no es gasto.
  6. Emergencias: del fondo de la empresa (gasto común, nadie debe).
  7. Sin fondo: se usa la parte de un socio solo si él autoriza; Oficina pregunta quién presta (uno, otro o los dos y cuánto) y anota el préstamo. **Lo devuelve el socio que ya había retirado, de su parte de los meses siguientes**; mientras deba, no retira (en rojo). Igual al revés.
  8. Planes: precio de creación, mensualidad y día propio, o en un solo paquete; se ve cuánto costó y deja cada plan.
- **REGLA DE ORO (dueño, 27 nov):** cuando se reparte la utilidad, la parte de cada socio es SUYA (cerrada), no de la empresa, aunque no la haya retirado. Ej.: se reparten 1,000 → Cristian 600 / José 400; si Cristian retira 400, sus 200 restantes siguen siendo suyos y los 400 de José también. El dinero de la empresa es solo el que se decide dejar como fondo (ej.: hay 1,200, se dejan 200 en la empresa y se reparten 1,000). Las emergencias salen del fondo de la empresa (gasto común). La parte de un socio solo se usa si ese socio autoriza prestarla; entonces la empresa (o el socio que ya retiró) le queda debiendo.
- **Regla decidida por el dueño para la emergencia (27 nov):** si un socio ya retiró su parte y luego hay un gasto, ese gasto lo paga **completo el socio que retiró** (no 60/40). Ejemplo para la prueba: mes 1 quedan 1,000 (Cristian 600 / José 400); José retira 400; emergencia 300 pagada con lo de Cristian → José le debe 300 a Cristian. Mes 2: 750 − 250 gastos fijos = 500 → Cristian 300 (60 %) + 300 de la deuda = 600; se lleva los 500 y José queda debiendo 100 para el mes siguiente (José cobra 0). Totales: Cristian 900, José 300. Mientras José deba, no retira.

## EMPRESAS UNIFICADAS · HECHO (27 nov, etapas 1-3)
- Una sola cuenta por empresa: cada automatización va dentro de su empresa (automatizacion_clientes.empresa_id). Empresas sin panel de reservas (sin_panel, sin base ni puerto; estado/programas/pagado en empresas.cuenta_central).
- Al instalar: PEX y Premios Carrasco pasan a empresas sin panel en Kaizen IA; Kaizen Consulting IA se junta en una ficha (por nombre). Se hace sola al arrancar Oficina.
- Lista compacta: pestañas por administración (Kaizen IA / Zentralia — nombre tomado de oficina_administraciones), buscador, una abierta a la vez; dentro: pertenece a, módulos, cobro, anuncio, correo e IA, automatización (Datos, Conexiones, IA, CRM, Panel del cliente), quitar/eliminar, pausar/apagar.
- «+ Automatización» quitado; lo general de Kaizen (Meta, números, plantillas, IA) en «Redes: general de Kaizen». «+ Nueva empresa» pide datos, a quién pertenece, programas (correo y reservas / redes-IA-CRM) y la automatización.
- Somos Viajes aparece en Zentralia (reparto 60/40 con José Betancourt).
- Pruebas: API 29/29, navegador 25/25, panel del cliente 40/40.
- **Falta:** pausa automática por prórroga (etapa 4), acceso del socio (etapa 5), plantillas y recibos dentro del panel de Somos Viajes.

## CORRECCIÓN · TARJETA «PARA REVISAR» (27 nov)
- La tarjeta contaba las reservas que alguien tenía abiertas en ese momento (lo mismo que la pestaña «En revisión ahora»), no las que muestran la etiqueta «Revisar». Por eso marcaba 0 con varias en rojo.
- Ahora «Para revisar» y «Pendientes de transcribir» cuentan lo que muestra la etiqueta de cada reserva: una pendiente sin día, cliente u hotel se ve como «Revisar» y cuenta ahí, no en Pendientes. El filtro de estado usa la misma regla y la tarjeta abre «Todas» filtrada por «Para revisar». La pestaña «En revisión ahora» sigue igual.

## Pendientes (en orden)
1. Confirmar la URL de Chatwoot y la URL de n8n.
2. Crear las rutas de los tres subdominios en el túnel pc-kaizen (kaizenconsulting-ia, pex-solution, premios-carrasco).
3. Confirmar el 'servicio' (URL local) de la ruta de oficina y usar el mismo para cada subdominio nuevo.
4. Crear la cuenta de Kaizen en Chatwoot y su bandeja de WhatsApp con los IDs de arriba.
5. Cambiar el webhook de Meta a Chatwoot (esto deja de enviar a Oficina). Decidir si se quita la sección de mensajes de la ficha.
6. Importar el flujo de n8n de Kaizen, crear credenciales, dejarlo inactivo y probar con un mensaje real (requiere app publicada para llegar desde clientes reales).
7. Vincular la bandeja en Oficina → Redes sociales.
8. Completar el test de business_management (ya hecho, esperar 24 h) y revisar el estado en Meta.
9. Decidir qué cuenta ve el revisor de Meta (demo recomendada).
10. Grabar videos de demostración (el panel con navegador de prueba; el inicio de sesión con Facebook lo graba el dueño).
11. Enviar la revisión a Meta.
12. Replicar con PEX, Premios Carrasco y Somos Viajes (con sus varios números).
13. Pendientes de proyecto anteriores: Hoja de operación del día (#47), API de Zentralia (#53), Etapa 2 de Oficina: correo propio (#28), página principal de kaizenia.app con pagos (#24).

## ARQUITECTURA APROBADA POR EL DUEÑO (decisión vigente)
- **Oficina** (oficina.kaizenia.app): control central. Solo el Programador configura empresas, conexiones, entrenamiento de la IA y reportes.
- **Chatwoot** (redes.kaizenia.app, CONFIRMADO por el dueño que es Chatwoot): bandeja única de chat, **una cuenta de Chatwoot por empresa**. Los clientes solo entran para chatear, nunca a configuración.
- **n8n** (automatizacion.kaizenia.app): un flujo por empresa, copiado de la plantilla. Solo el Programador entra.
- **Paneles de producto** (correo, operaciones, reservas): solo Somos Viajes por ahora. Un subdominio nuevo solo cuando un producto tenga panel propio.
- **No crear subdominio por cliente para el chat.** El subdominio kaizenconsulting-ia de la ficha no hace falta por ahora.
- Entrenamiento de la IA: se hace en Oficina (Base del asistente), no en un subdominio aparte.
- Plan en orden: (1) cuenta Kaizen en Chatwoot + bandeja WhatsApp; (2) webhook de Meta hacia Chatwoot + prueba con Test; (3) flujo n8n de Kaizen en nota privada; (4) revisión de Meta con textos actualizados a Chatwoot, videos y envío; (5) replicar con Somos Viajes (varios números), PEX y Premios Carrasco.

## ESTADO ACTUAL (actualizado)
- **Chatwoot · cuenta "Kaizen Consulting IA"** (administrador: dueño): creada.
- **Bandeja "Kaizen Consulting WhatsApp"** (WhatsApp manual, Nube de WhatsApp): creada con número +51 989 480 556, ID de número 1436733079519865, WABA 1126190176716418 y token de acceso nuevo (generado el 25-26 nov, guardado solo en Chatwoot).
- **Recepción probada:** llegó un mensaje real ("hola") a la bandeja de Kaizen.
- **Envío probado:** el mensaje de prueba "Prueba de Zentralia" salió desde Chatwoot y llegó al celular del dueño.
- **Canal de Messenger "Kaizen Consulting" que estaba en la cuenta de Somos Viajes:** es una conversación de prueba. El dueño autorizó borrarlo; pendiente de eliminarlo desde Somos Viajes → Ajustes → Bandejas.
- Pendiente inmediato: (1) agregar al dueño como agente en Kaizen Consulting IA; (2) verificar en Meta que el webhook apunte a Chatwoot; (3) importar el flujo de n8n de Kaizen inactivo, con la URL del webhook de Chatwoot, y probarlo en nota privada.
- **Webhook de la app Zentralia WB:** la URL general sigue siendo oficina.kaizenia.app/api/whatsapp/webhook. Los mensajes de Kaizen llegan a Chatwoot, probablemente por una suscripción propia de la cuenta de WhatsApp (WABA). **No cambiar la URL general sin revisar antes** para no romper la recepción.
- **Webhook de Chatwoot para la bandeja de Kaizen (no secreto):** https://redes.kaizenia.app/webhooks/whatsapp/+51989480556 . El token de verificación NO se guarda en el repositorio.

## DECISIÓN VIGENTE (dueño, 26 nov)
- Oficina se queda como está (recepción de WhatsApp de Kaizen ya llega a Chatwoot). No cambiar el webhook general de la app.
- Siguiente trabajo: **pruebas del flujo de n8n de Kaizen**, luego replicar con las otras empresas.
- Pasos de prueba: (1) importar el flujo en automatizacion.kaizenia.app, apagado; (2) credenciales: clave del asistente (Oficina → Clientes → IA) y token de acceso de Chatwoot (perfil del agente); (3) número de cuenta de Kaizen en Chatwoot; (4) en Chatwoot de Kaizen: Ajustes → Integraciones → Webhooks, usar la URL de prueba de n8n, evento message_created; (5) cargar contenido de prueba en la Base del asistente de Kaizen (Oficina); (6) probar: mensaje desde celular → nota privada en Chatwoot; (7) revisar y luego activar.
- Pendiente aparte: borrar el canal de Messenger "Kaizen Consulting" de la cuenta de Somos Viajes (el dueño lo confirmó).

## CAUSA DEL ERROR "Clave del asistente no válida" (verificada en el código)
- La ruta /api/conocimiento/responder valida la clave contra `empresas.conocimiento_token` (conocimiento.js, línea ~1304).
- La clave que se ve en Oficina → Base del asistente → Ajustes del asistente (formato kc_…) es la de cada EMPRESA. Se copia con "Copiar clave".
- "Ver clave para n8n" (Empresas y demo) es otra clave general de n8n: NO sirve para el asistente.
- Kaizen está en `automatizacion_clientes`, no en `empresas`, así que no tiene clave del asistente y no aparece en el selector de Base del asistente.
- Solución de hoy: crear Kaizen también como empresa (Empresas y demo → Nueva empresa, tipo Otro negocio) y usar su clave kc_… en la credencial de n8n ("Bearer " + clave).
- Pendiente a largo plazo: que la Base del asistente liste también los clientes de automatización (cambio de código en Oficina) y unificar ambos registros.

## PENDIENTES POSPUESTOS (26 nov)
- **Correo de soporte@kaizenia.app (reenvío a Gmail):** pendiente. Hay que activar la verificación en 2 pasos de la cuenta Gmail (aparece desactivada; al intentar activarla da error, por confirmar el texto exacto) y crear una contraseña de aplicación "Zentralia". En Oficina, el campo Usuario debe ser el Gmail completo, no soporte@. La cuenta tiene una llave de acceso (passkey) creada por error: se conserva.
- Mientras tanto: crear Kaizen como empresa en Oficina (Empresas y demo → Nueva empresa, tipo Otro negocio) y usar su clave del asistente en n8n.

## HITO: FLUJO DE KAIZEN FUNCIONANDO DE PUNTA A PUNTA (26 nov)
- Mensaje de WhatsApp al +51 989 480 556 → Chatwoot (cuenta Kaizen) → n8n (flujo de Kaizen, en modo prueba) → asistente de Oficina (empresa Kaizen Consulting IA) → respuesta llega al WhatsApp del dueño.
- Problemas resueltos: aplicación "Zentralia interno" de Cloudflare Access bloqueaba el webhook (se creó excepción "Webhooks n8n Kaizen" con Bypass para /webhook y /webhook-test); credencial de n8n equivocada (ahora "Clave asistente Kaizen" usa la clave kc_… de la empresa Kaizen).
- Pendientes de Kaizen: (1) cargar el documento de servicios (memoria/documentos/Servicios-Kaizen-para-el-asistente.docx) con los datos reales; (2) instrucciones y bienvenida ya puestas, ajustar tono; (3) cambiar "Responder en Chatwoot" a respuesta pública solo al activar para clientes; (4) correo soporte@ pendiente; (5) borrar canal de Messenger de Somos Viajes.

## DECISIÓN DE PUBLICACIÓN (26 nov)
- El dueño decidió: respuestas PÚBLICAS desde el inicio, porque por ahora solo él tiene el número +51 989 480 556. Revisar esta decisión antes de compartir el número con clientes.
- Canal de Messenger "Kaizen Consulting" borrado de la cuenta de Somos Viajes.
- Pasos de publicación: (1) Publish del flujo en n8n; (2) cambiar el webhook de Chatwoot (cuenta Kaizen) a la URL de producción /webhook/automatizacion/kaizenconsulting-ia/chatwoot; (3) probar con mensaje desde el celular.

## ETAPA: CORREO → OPERACIONES → CONTABILIDAD (27 nov)

**Idea central del dueño:** el panel de correo es la entrada de todo. Lo que se registra ahí alimenta a Operaciones (proforma, factura, boleta y envío al chofer) y al contador (ganancia, caja y cobros). Por eso el dato tiene que ser exacto desde el origen. El panel recibe la información, la guarda, y Operaciones decide cómo filtrarla y registrarla.

**Qué tipos de servicio existen (según el dueño):** crucero, actividad (con tiquete), interhotel, IN-OUT, salida independiente (solo sale del hotel al aeropuerto), IN (solo llegada) y servicio múltiple (una persona llega, hace actividades y se va; cada parte es un servicio).

**Reglas de llenado decididas:**
- Actividad: vuelo y aeropuerto = N/A. No es "pendiente".
- Interhotel: vuelo = N/A (viene de un hotel, no de un vuelo).
- Crucero: aeropuerto = nombre del puerto tal como aparece (por ejemplo "Puerto de Puerto Plata"); vuelo = N/A.
- Hora: no bloquea la reserva. Si no viene, se muestra "Por confirmar". No se marca como duda.
- Datos obligatorios de una reserva completa: día, nombre del pasajero y hotel donde se hospeda.
- Teléfono: no bloquea (decisión tomada por mí; el dueño no lo mencionó. Confirmar).
- Un servicio múltiple se guarda como varias filas; cada fila tiene sus propios N/A.
- Vocabulario: IF/OFF = IN/OUT; guagua = bus de 7 a 21 pasajeros; "velero con tortugas" = catamarán con snorkel; las actividades que no estén en el glosario se escriben tal cual vienen en el correo.

**Catálogo de agencias (decidido, sin construir):** tabla en la base `correos`, con país, idioma, tipo y dominios de correo de cada agencia. El flujo lo consulta antes de leer el correo. Solo el Programador lo edita desde Oficina. La carga inicial sale de los tarifarios ya importados (`op_agencias`, `op_tarifarios`, `op_tarifas`). Falta construirlo.

**Supervisor de la IA (decidido en parte):**
- Si hay error: solo marcar; un asesor lo aprueba. No corregir en silencio.
- A qué correos: todas las reservas y modificaciones.
- Dónde vive: en n8n.
- Formato: fijo desde ya, para que Operaciones y Facturas lo puedan leer.
- Pendiente de decidir: con qué casos se mide el acierto (correcciones de asesores, 20 correos nuevos, o ambos); cuánta IA supervisora (reglas en código + IA en casos dudosos, o IA en cada reserva); cómo tratar las capturas (clasificar antes o mandar todas).
- Recomendación de la IA: reglas de código en cada paso (fechas, aeropuertos, pax que sumen, número de vuelo que aparezca literal en el correo) y un juego de correos reales con respuesta correcta antes de cada cambio.

**Estado del código (rama `claude/wonderful-keller-4c8hoe`):**
- `4add937`: reglas de revisión para actividad, interhotel, crucero, IN/OUT y nombre del pasajero (`panel/revision.js` y `panel/index.html`).
- `06db1c3`: el panel muestra N/A cuando un campo no aplica, "Por confirmar" para la hora, y "Falta" solo si el dato sí aplica.
- `panel/revision.test.js`: 5 pruebas de esas reglas (`node --test panel/revision.test.js`).
- `n8n/nodos/limpiar-texto-v5.js`: nodo "Limpiar texto" v5. Lo guardó el dueño en n8n (glosario, reglas de llenado, texto hasta 30 000 caracteres, 8 000 tokens de salida, memoria de imágenes con versión 2).

**Pendientes de esta etapa:**
1. Desplegar el panel al servidor con `panel/servidor/actualizar-servidor.ps1` (se entrega paquete). Reinicia los paneles: los usuarios vuelven a entrar.
2. Confirmar en n8n (Executions) que el flujo corre en verde con el nodo v5.
3. Etiqueta "Crucero" en la columna de tipo (hoy aparece "Llegada (IN)").
4. Estado "Pendiente" a nivel de reserva: lo calcula el flujo de n8n (`estado = pendiente de transcribir` cuando hay fecha u hotel). Debe cambiar para que una reserva con día, nombre y hotel no quede pendiente.
5. Catálogo de agencias en la base `correos` (ver arriba).
6. Las tres decisiones del supervisor que faltan.

**Reglas de trabajo que quedaron del dueño (27 nov):**
- No mandar correos de prueba a operaciones. Para verificar, se revisan los datos que ya existen y el estado del flujo en Executions.
- Lo importante es que el sistema que recibe la información entienda lo que el panel de correo dice (N/A, crucero, actividad). No que el panel adivine el tipo de servicio.
- Cada paso del trabajo se deja en el repositorio: esta memoria, los nodos de n8n en `n8n/nodos/` y las pruebas en `panel/`.


## VENTANA DEL CORREO EN CUADROS (27 nov)
- Diseño aprobado por el dueño: ventana D3 (cuadros con icono y etiqueta, avioncitos en IN y OUT, correo grande, estados y botones abajo, historial plegado con "Mostrar").
- Implementado en `panel/index.html`: datos de la reserva en cuadros (`tarjetasDatos`), estados como botones (`pintarEstadoSeg`), historial plegado (`details`), botones de la ventana en círculo con símbolo (–, □, ✕) y notas al pasar el cursor.
- La lógica no cambió: editar datos, asignación, factura y los estados siguen con las mismas funciones.
- Prueba: `panel` cargado en navegador con datos de ejemplo (Maral Turismo, reserva con IN y OUT): 9 cuadros, tabla oculta, historial plegado, 6 estados y el correcto activo. No se probó con la base de datos real.
- Pendiente: el salto de ventana al pasar a la siguiente reserva (no está en este cambio).
- Pendiente: la etiqueta "Crucero" y el estado "Pendiente por registrar" en Operaciones y Control siguen como estaban.

## REGLA DE ENTREGA DE PAQUETES (27 nov)
- Cada paquete de instalación que se entrega va junto con el comando completo de instalación, sin que el dueño tenga que pedirlo.
- El comando está en `memoria/INSTALAR-PANEL.md`.

## SOCIO CON LISTA CERRADA, PEX EN VERDE, REASIGNAR Y RESPUESTA FUERA DE HORARIO (28 nov)
Pedido del dueño: su socio José Betancourt (usuario `tujefe3`, grupo «Socio») vio Kaizen Consulting, PEX, Premios Carrasco y cobros de Kaizen IA. Debe ver solo Somos Viajes Punta Cana y Demo de ventas; Administración solo Zentralia App; sin Herramientas, APIs, Apps ni Respaldos.
Decisiones del dueño (checklist): lista de empresas por usuario; ocultar APIs/Apps/Respaldos; horario lun–sáb 8:00–19:00; idioma según el correo.
- **Lista cerrada** (`usuarios.oficina_empresas` JSONB; NULL = según administración). Herramientas → Usuarios → Editar: «🔒 En la Oficina, ver solo estas empresas». La columna Empresa de la lista muestra 🔒 y los nombres. Cambiarla queda en la auditoría y cierra la sesión del usuario.
- Servidor (`oficina.js` `limitarAAdministraciones` / `listaCerrada`): con lista, solo esas empresas en Estado, chat, base del asistente, redes, integraciones, cobros, recibos, calendario, avisos; respaldos prohibidos. `servidor.js` `esUsuarioCerrado`: en el central solo `/api/oficina`, `/api/central/demo`, latido, logout, cambio de clave, chat; todo lo demás 403 (panel de correo, usuarios, auditoría, Control, datos de la empresa). `/api/entrenamiento` (reglas de venta de Kaizen) devuelve vacío.
- **Se cerró un hueco**: antes, un usuario sin «Oficina: ver y cambiar Centralia/Kaizen» marcado pero con Gastos veía las DOS administraciones. Ahora no ve ninguna.
- Permiso nuevo `oficina_integraciones` (Integraciones con las llaves de sus empresas).
- **Pendiente del dueño tras instalar**: editar a José, marcar «🔒 ver solo estas empresas» con Somos Viajes y Demo de ventas, y que tenga marcados «Oficina: ver y cambiar Centralia» y «Oficina: crear y ver empresas demo».
- **PEX en Estado de cada negocio**: empresas sin panel de reservas pero con panel del cliente se consultan en vivo (`estadoPanelCliente`): Panel del cliente (responde), Cuenta (activa, módulos), Cliente (conectado / última vez), Pendiente (mensajes, recibos, plantillas; informativo, no pone la tarjeta en naranja).
- **Reasignar en el correo**: el commit 07cc145 escondía «Asignada a» si el correo no tenía asesor. Ahora sale siempre para quien tiene Supervisar (y el Programador).
- **Respuesta automática fuera de horario** (`panel/plataforma/fuera-horario.js`, tablas `respuesta_fuera_horario` y `respuestas_automaticas`): cada 2 min, a reservas y cambios (RESERVA, MODIFICACION) que llegan a operaciones@ fuera de horario, responde en la misma conversación por el flujo «Enviar correo» (accion responder). Mañana / el lunes / hoy desde las 8; español o inglés según el correo; 1 vez por remitente cada 12 h; no a noreply, rebotes, respuestas automáticas ni a la misma empresa; solo correos de las últimas 14 h. Se enciende sola si hay un buzón de envío que empiece con operaciones@. Se cambia en Herramientas → Empresa (encender/apagar, horario, días, WhatsApp de urgencias opcional, firma; vista previa y últimas respuestas).
- Pruebas (scratchpad): prueba-socio-lista (31/31), prueba-fuera-horario (26/26, envío simulado), prueba-pex-estado (3/3), prueba-reasignar-fh (4/4); anteriores siguen bien.


## RECORDATORIO PENDIENTE (30 nov)
Cuando termine todo lo de Meta y WhatsApp, recordarle al dueño: **chat de las páginas web** (Chatwoot Website) y **TikTok**. Detalle en memoria/PLAN-REDES-SOMOS-VIAJES.md.

## 1 dic · Anuncios de Meta, parte 1 (conexión y reporte) · Instagram en Chatwoot en pausa
- **Instagram (paso 4c) en pausa:** la app Zentralia WB ya no muestra la configuración con inicio de sesión de Instagram (solo «unificado» y Facebook), así que los `instagram_business_*` no se pueden probar. Zentralia no los necesita (mensajes por la página, comentarios por el módulo de Oficina). Se confirma con las capturas de Revisión → Tests (paso 3). Chatwoot, en su código, pide solo instagram_business_basic + manage_messages.
- **Super Admin de Chatwoot:** el dueño no tiene acceso. Chatwoot corre en Docker en el servidor (`chatwoot-rails-1`…). Se le dio el comando para volverse superadministrador desde el servidor.
- **Anuncios:** el dueño eligió las cuatro partes, de verdad, empezando por el reporte; solo cuenta Marketing Kaizen; sin gastar (en pausa); en Oficina por empresa. Programada la parte 1: `panel/plataforma/meta-anuncios.js` (+ cambios pequeños en meta-social.js para compartir la vuelta de Facebook, oficina.js y oficina.html). Detalle en CHECKLIST-META.md paso 5.
- **Anuncios partes 2, 3 y 4 + correo (1 dic, mismo día):** clientes potenciales → CRM (canal nuevo «Anuncio de Meta» en crm.js), crear anuncios siempre en pausa (con texto propuesto por la IA), reglas automáticas (avisar o hacerlo sola) y reporte semanal por correo (servidor.js pasa `correoSistema` a Oficina). Prueba `meta-anuncios.prueba.js` 97/97 con Meta, IA y correo simulados; comentarios 38/38; CRM 11/11. Nada probado todavía con Meta real. Un solo paquete con las 4 partes.
- **Arreglo pedido por el dueño (1 dic): las ventanas no se cierran solas.** Antes, un clic afuera (o la tecla Esc en el panel de correo) cerraba la ventana y se perdía lo escrito (pasaba al volver de otra ventana, p. ej. Google). Ahora: Oficina (`oficina.html`) y panel de correo/reservas (`index.html`: ventana, reserva, chat y confirmación de reinicio) solo se cierran con su X, Cancelar o al guardar; y si hay una ventana abierta, el navegador pregunta antes de recargar o salir. No cambiado (no guardan datos): buscador rápido del CRM y ayuda de atajos de Operaciones.
- **Pedido siguiente del dueño (1 dic): abonos parciales en los cobros** (el cliente pagó una parte de la mensualidad: el recibo debe decir lo abonado, lo que resta y la fecha de pago). Pendiente de sus respuestas.
- **Abonos en los cobros (1 dic, hecho):** decisiones del dueño: el **mismo cobro queda abierto** y suma abonos; el recibo dice **total, abonado, resta, fecha del abono y fecha límite del saldo**; en el panel del cliente **sigue el aviso** y dice lo que resta; a la **caja entra solo lo abonado, en su fecha**. Hecho: tabla `oficina_abonos`; `POST /api/oficina/cobro/pagar` acepta `abono` (y `vence_saldo`): si paga menos de lo que resta → abono con su recibo (concepto «… · abono», detalle.abono), el cobro sigue abierto y su fecha pasa a la del saldo; el abono que completa → «pago final» y el cobro queda pagado. Caja: cada abono es su entrada (`caja_movimientos.abono_id`) y sus comisiones van como gasto; el cobro con abonos no vuelve a entrar completo. Oficina: «Registrar pago o abono» con «¿Cuánto pagó ahora?» y fecha límite del saldo; listas con «abonó X · resta Y»; recibo con cuadro «Pago parcial (abono)» y sello «ABONO RECIBIDO»; estado de cuenta del recibo resta los abonos. Panel de la empresa: `cuenta.pago.resta` y el aviso dice «US$ 350, saldo pendiente de US$ 750». Prueba de punta a punta contra el servidor real (base de prueba): `panel/plataforma/oficina-abonos.prueba.js` 19/19 + revisión en navegador.
- **Panel de correo · PAX por tipo (1 dic, aprobado con maqueta):** tarjeta Pax con el total y debajo «6 adultos / 2 niños / 1 infante» uno debajo de otro (solo los que hay); en Clientes cada nombre con su color y letra: adulto (A) gris oscuro, niño (N) azul, infante (I) verde. Decisión del dueño: **la IA deduce el tipo** (por edad, ADT/CHD/INF, bebé); si no está segura, el nombre queda sin color; si la reserva es solo de adultos, todos (A). El tipo se guarda aparte en `clasificacion.pax_tipos` (JSON nombre→adl/nino/inf) y el nombre queda limpio (así no aparece «(CHD)» en Operaciones, vouchers, etc.). Instrucción agregada al motor (`panel/motor/clasificar.js`) y a la copia `n8n/nodos/limpiar-texto-v6.js`. **Pendiente confirmar qué clasifica en producción** (motor del panel o n8n «Correos - leer y clasificar»): si es n8n, falta subir el nodo y agregar la columna pax_tipos al guardado de n8n.
- **Panel de correo · Responder completo (1 dic):** decisión del dueño: Responder, **Responder a todos** y **Reenviar**, con **Para, CC y CCO** de varias direcciones (separadas por coma o punto y coma) y adjuntos; al reenviar van los adjuntos originales; queda en Enviados de Microsoft 365. «Responder a todos» se llena con el remitente + Para y CC del correo original (sin el buzón propio), tomados del «correo completo». Servidor: `POST /api/correo/responder` acepta `modo` (responder | todos | reenviar), `para`, `cc`, `cco` (valida, quita repetidas, máx. 30); sin esos campos funciona como antes. SMTP (Gmail) también con cc/bcc y «RV:». **Microsoft 365 necesita actualizar el flujo de n8n «Enviar correo»**: nodos «Preparar envío» (`n8n/nodos/preparar-envio-v2.js`) y «Respuesta al panel» (`n8n/nodos/respuesta-al-panel-v2.js`, devuelve v: 2). Si el flujo sigue viejo, el panel avisa «Se envió SOLO al remitente…» (no falla en silencio). Probado contra un panel de prueba con un n8n simulado que ejecuta el código real de los nodos: 7/7 + flujo viejo + navegador.
- **Panel de correo · ajustes (1 dic noche, pedidos del dueño):** (1) el panel de respuesta tiene arriba **📎 Adjuntar · Enviar · ✕ Cerrar** siempre visibles (el «Cancelar» de abajo quedaba fuera de la vista); Cerrar pide confirmar si hay texto y deja la reserva abierta. (2) Nombres de Clientes: el dueño vio que no reconocía al niño en el nombre → ahora **se toca el nombre para marcarlo** (A → N → I → sin marca), se guarda en `pax_tipos` de toda la reserva (`POST /api/reserva/pax-tipo`, queda en auditoría como editar_pax_tipo); los que no tienen marca muestran «?». Lo marcado a mano manda sobre la IA. Probado en navegador (persiste al recargar). (3) Prueba segura del correo sin escribirle a clientes: **Reenviar** a su propio Gmail (requiere el flujo «Enviar correo» v2 en n8n).
- **Quién clasifica en producción (1 dic, comprobado por el dueño con grep en el servidor):** el motor del panel está apagado o en modo sombra en todos los paneles → **los correos los lee n8n «Correos - leer y clasificar»**. Por eso la marca (ADT/CHD/INF) se resolvió en la **base**: trigger `clasificacion_pax_tipos` (BEFORE INSERT/UPDATE de nombre_cliente) pasa la marca a `pax_tipos` y deja el nombre limpio, venga de n8n o del motor. Palabras como (niño), (bebé) solo cuentan entre paréntesis (podrían ser parte del nombre); ADT/ADL/CHD/CHILD/INF siempre. Falta que el dueño agregue la frase de la instrucción al nodo «Limpiar texto» de ese flujo en n8n (después de «te dicen que es cada uno.»). Copias actualizadas: `n8n/nodos/limpiar-texto-v5.js` y `-v6.js`.
- **Nodo «Limpiar texto» en producción (1 dic, el dueño pegó el código):** es más nuevo que las copias del repositorio (tiene GLOSARIO de Somos Viajes, lecciones de los asesores desde `PANEL = 'http://127.0.0.1:3001'/api/ia/lecciones`, modelo anthropic/claude-haiku-5.5, FALLOS_SIN_IMAGENES = 99 «PRUEBA»). La frase de los tipos de pasajero va después de «te dicen que es cada uno.» y antes de « Si el vuelo viene incompleto». **Posible falla sin confirmar:** n8n corre en Docker en el servidor Linux; dentro del contenedor 127.0.0.1 es el propio contenedor, así que la consulta de lecciones al panel probablemente falla en silencio (try/catch) y la IA no recibe las correcciones de los asesores. Revisar más adelante.
- **1 dic: el dueño actualizó el nodo «Limpiar texto»** del flujo «Correos - leer y clasificar» (pegó el flujo exportado: la frase de (ADT)/(CHD)/(INF) ya está). El flujo: Schedule cada 2 min → leer operaciones@ y bookings@ (Microsoft 365, últimos 2 días) → Juntar → Reintentar fallidos (+ latido salud_n8n) → Traducir correo → SQL (¿ya existe?) → If → Capturas → Limpiar texto → IA Claude (OpenRouter, anthropic/claude-haiku-5.5) → Code in JavaScript → Insert rows (autoMapInputData en clasificacion). El «Code in JavaScript» deja la marca en nombre_cliente y el **trigger de la base** la pasa a pax_tipos: no hace falta tocar más nodos. Las notas «PRUEBA: solo lee correos YA LEIDOS» de los nodos de lectura están viejas (el filtro ya no tiene isRead).
- **Decisión del dueño (1 dic, noche): la IA marca SIEMPRE el tipo de cada pasajero** («la IA tiene que estar segura del PAX; es parte de su trabajo»). Se quitó del panel el «?» y el marcar a mano tocando el nombre (la ruta `/api/reserva/pax-tipo` queda, sin botón). Instrucción nueva (n8n «Limpiar texto», copias del repo y motor): marcar siempre (ADT)/(CHD)/(INF), que cuadren con pax, y para decidir usar lo que diga el correo, las imágenes y, si nada lo dice, el orden de la lista (adultos primero). Reservas viejas: botón «Volver a analizar» (n8n las vuelve a leer con la instrucción nueva; no deja si ya hay servicios registrados).
- **Pendiente (anuncios):** maquetas enviadas del rediseño de Redes sociales (pestañas Resumen · Mensajes · Comentarios · Anuncios · Conexiones; Anuncios con Campañas en árbol campaña ▸ conjunto ▸ anuncio, Clientes potenciales, Formularios, Reglas, Reporte) y asistente de 5 pasos para crear campañas (Campaña · Público y lugares con mapa · Anuncio con vista previa · Formulario · Revisar). Preguntas hechas (orden, objetivos, mapa, formularios): el dueño todavía no las contestó. Sigue sin resolverse el rechazo de Meta en «creatividad» (falta el mensaje completo).
- **Rediseño de Redes sociales (decisiones del dueño, 1 dic, con 8 maquetas):** 7 pestañas por empresa: **Resumen** (KPIs, embudo anuncio→venta, «para hacer hoy») · **Bandeja** (conversaciones con ficha del cliente) · **Clientes (CRM)** (embudo por etapas con origen de cada cliente) · **Publicaciones** (comentarios automáticos y me gusta) · **Anuncios** (Campañas en árbol, Clientes potenciales, Formularios, Reglas, Reporte) · **Reportes** · **Conexiones**. **Primero: Anuncios paso a paso** (asistente de 5 pasos: Campaña · Público y lugares · Anuncio · Formulario · Revisar). Zona: **buscar país/ciudad/distrito (lista de Meta) + pin en mapa con radio en km**. Objetivos: **Mensajes, Clientes potenciales y Visitas a la web**. **Formularios se crean desde Oficina** (o se elige uno existente). Después: CRM, Resumen, Bandeja.

## 1 dic · Qué falta de Meta + Instagram en espera
- El dueño preguntó qué falta para terminar con Meta. El resumen en orden quedó en `memoria/CHECKLIST-META.md` → «Resumen de lo que falta» (Tests, Instagram, 500 llamadas + error de creatividad, permisos de la 2.ª solicitud, videos, enviar 2.ª y 3.ª, WhatsApp ~16 dic, publicar la app).
- **Decisión del dueño:** esperar la respuesta de Meta y según eso hacer lo de Instagram. Diferencia explicada: permisos de Instagram **por Facebook** (ya probados, necesitan página de Facebook) vs `instagram_business_…` (inicio de sesión de Instagram, sin página; no configurado en la app). Queda como pendiente con el plan B anotado en la lista de Meta.
- Arreglado: el título de `CHECKLIST-META.md` tenía metida por error la nota del rechazo en «creatividad»; se movió a su lugar (paso 5g).
- **1 dic (noche) · Plan maestro:** el dueño pidió juntar todo lo pendiente y separar lo que hace Claude solo de lo que se hace juntos → `memoria/PLAN-MAESTRO-PENDIENTES.md`. Decisiones: clientes dan acceso de socio y Christian conecta todo; Instagram por inicio unificado (se sacan los `instagram_business_…`); actualizar Chatwoot 4.18.0 → 4.20.2; programar catálogo; impulsar publicaciones solo con OK; objetivos nuevos Reconocimiento + Interacción; un solo paquete unificado al final con avances guardados.

## 1 dic (noche) · Paquete unificado del bloque A (todo lo que Claude puede hacer solo)
- **Revisión de Meta:** textos en inglés por permiso, guiones de 9 videos, instrucciones para el revisor y respuestas de manejo de datos (`documentos/revision-meta-solicitudes-2-y-3.md`); guía de Chatwoot 4.20.2 + Instagram unificado (`documentos/guia-chatwoot-4-20-e-instagram.md`); guía de acceso de socio para clientes (`documentos/guia-clientes-acceso-socio.md`, portafolio Kaizen 1407345434652908).
- **Oficina:** botón «🎬 Modo guía (inglés)» en Redes sociales (cartelito en inglés por pantalla, paso del asistente y ventanas) y botón «Continuar con Facebook» con la marca de Meta.
- **Anuncios:** objetivos Reconocimiento (OUTCOME_AWARENESS/REACH) e Interacción (OUTCOME_ENGAGEMENT/POST_ENGAGEMENT/ON_POST); «🚀 Impulsar» (avisa si una publicación tiene 2× lo normal en 48 h, mínimo 10; con OK crea campaña de Interacción con total = por día × días y fin; «Encender ya» opcional); lectura cada 30 min; el reporte se manda solo al panel del cliente (Redes sociales) y al CRM de la empresa (📢 Anuncios).
- **Catálogo (🛍️):** crear o vincular catálogo (portafolios de `me/businesses`, propios y compartidos), productos con foto servida en `/catalogo-img/<id>-<huella>.jpg` sin sesión, estado de revisión de Meta. La conexión de anuncios pide `catalog_management`.
- **CRM por etapas** con origen (anuncio, comentario, Messenger, Instagram, WhatsApp, web, correo, TikTok, manual), arrastrar, «Vendido» con monto (`venta`, `vendido_en`); quien comenta y recibe privado entra al CRM (gancho `alComentario`). **Resumen** con vendidos y embudo de 30 días; **Reportes** por semana con CSV para Excel.
- **Bandeja con ficha:** conversaciones de Chatwoot en Oficina (abiertas/pendientes/cerradas, buscar, responder, nota interna, cerrar, aviso de 24 h), ficha del CRM a la derecha (etapa, historial, agregar al CRM) y botones de WhatsApp (enlace de pago, encuesta, retomar). Se actualiza cada 20 s.
- **WhatsApp automático (apagado):** bienvenida a clientes potenciales, recordatorio del día antes y encuesta del día después (reservas con teléfono de `clasificacion`), reporte de los lunes; solo con plantilla APROBADA, de 9 a 20 h, sin repetir. 7 plantillas recomendadas cargadas como borrador.
- **n8n «Limpiar texto»:** las lecciones se pedían a 127.0.0.1 dentro de Docker (= el propio contenedor). Ahora prueba host.docker.internal / 172.17.0.1 / 127.0.0.1 y recuerda la que responde; el panel acepta `/api/ia/lecciones` también desde la red interna de Docker (172.16.0.0/12, sin cabeceras de Cloudflare). **Sin verificar en el servidor real.**
- No se hizo: precios de Kaizen en la Base del asistente (el documento tiene [COMPLETAR] que solo sabe el dueño).
- **2 dic · n8n y el panel (comprobado en el servidor):** n8n corre con `network_mode: host` (`docker inspect` → `red=host`), así que desde n8n «127.0.0.1:3001» SÍ es el panel de correos (`panel-correos`, puerto 3001). La sospecha del 30 nov/1 dic («127.0.0.1 dentro de Docker no llega») era equivocada: las lecciones ya funcionaban. El nodo nuevo prueba 3 direcciones y se queda con la que responde (127.0.0.1); por 172.17.0.1 el panel responde 403. Comprobar con `docker exec n8n wget -qO- 'http://127.0.0.1:3001/api/ia/lecciones?remitente=prueba@ejemplo.com'`.

## 2 dic · Pedidos de Somos Viaje (panel de correo, fuera de horario, Operaciones)
- **Panel de correo:** en el detalle de la IA se ve «Traslado: Privado / Compartido / VIP» sin pulsar Editar; en actividades dice **N/A**. Los cuadros de datos ya no cortan palabras (barra de desplazamiento). En laptops (pantalla baja) el panel de responder se pone a la izquierda y el correo queda a la derecha.
- **Textos rápidos:** botón en Responder que pega un texto armado. Por defecto «📎 Entrega de documentos» con el texto del dueño (voucher y proforma). Se editan en Herramientas → Empresa (tabla `textos_rapidos`, `panel/plataforma/correo-extras.js`). **El dueño todavía no eligió el nombre del botón** (se le dieron ideas).
- **Contactos de Outlook / Microsoft 365:** se sube el CSV exportado de Outlook en Herramientas → Empresa (inglés o español, coma o punto y coma); al escribir en Para, CC y CCO salen sugerencias (los importados + quienes ya escribieron al buzón).
- **Fuera de horario:** texto nuevo del dueño («Estimado aliado comercial…», con el número de emergencia +1 (809) 696-6951) y su traducción al inglés; las horas salen de la configuración (poner 9:00 a 18:00 para que cuadre con el texto).

## 2 dic · Somos Viaje: voucher y proforma iguales a sus PDF (Operaciones)
- Pedido del dueño: «cópialo todo igual» (cuadros, valor de nuestros servicios, importante, logos, pie de página, reglas y croquis). Se tomaron de sus PDF de ejemplo (reserva SVPC-01146).
- **Voucher (5 hojas carta):** hoja 1 armada con los datos de la reserva (Información de la Reserva: pasajero, hotel, cantidad, confirmación SVPC-xxxxx; Detalle Servicios: fecha, ruta «A => B», vuelo, salida, llegada, ADT/CHD/INF; VALOR A NUESTROS SERVICIOS; IMPORTANTE con el nombre grande del cartel; pie con QR). Hojas 2 a 5 = **las mismas páginas de condiciones del PDF, como imagen** (idénticas, con el croquis en la hoja 4). Un voucher por pasajero (como antes); cada uno lleva sus 4 hojas de condiciones.
- **Proforma (1 hoja):** Datos vendedor (código SVPC-xxxxx, fecha, vendedor = quien imprime, condición CREDITO), Datos cliente (agencia + email y teléfono de la ficha de la agencia), Detalles pasajero; Detalle de Servicios con IN y OUT del mismo pasajero y hotel en una sola línea; adultos y niños con cantidad, precio y subtotal cuando la tarifa es por persona y cuadra con el importe (si no, «—» y solo el importe); cortesías cobradas y cargos extra en líneas aparte; Subtotal, Abonos/Descuentos 0, ITBIS 0, Total A Pagar; «Documento expresado en DOLARES (US$)».
- Este diseño se usa cuando la empresa se llama «Somos Viaje…» (`esSomosViaje()` en `panel/operaciones.html`); las demás empresas siguen con el diseño general. RNC y dirección salen de los datos de la empresa o, si faltan, los del PDF.
- Imágenes en `panel/recursos/docs/` (sv-sol, sv-pie, sv-condiciones-1..4), servidas en `/docs/<nombre>.png` (solo nombres simples). **Si cambian las reglas**, hay que reemplazar esas imágenes (pedirle al dueño el PDF nuevo).
- Probado: en el navegador con los datos del PDF (mismos montos: 130 + 180 + 150 = 460) y PDF carta de 5 y 1 hojas; la ruta de imágenes responde 200 y rechaza rutas raras.
- También se activa si la dirección del panel contiene «somosviaje» (por si el nombre de la empresa está vacío). Botones: Operaciones → ficha del servicio o de la reserva → **Proforma** / **Voucher**.

## 2 dic (tarde) · Ajustes pedidos por el dueño
- **Regla (decisión del dueño): Privado / Compartido en actividades.** Si la actividad **lleva traslado** (el correo dice traslado, transfer, transporte, pick up, recogida, ida y vuelta, o la nota «INCLUYE: transporte…»), se muestra si es Privado, Compartido o VIP (si no lo dice, sale «sin dato»). Si **no lleva traslado** (o dice «sin transporte»), sale **N/A**. Traslados IN / OUT / Interhotel: como siempre. Código: `modalidadDe()` en `panel/index.html`.
- **Contactos que se aprenden solos:** cada vez que se envía un correo (responder, responder a todos, reenviar o correo nuevo), las direcciones nuevas de Para, CC y CCO quedan en `contactos_correo` con origen «escrito» y se sugieren la próxima vez (no pisa nombres ya guardados; nunca guarda los buzones propios). `correoExtras.recordar()`.
- **Arreglo:** la función de contactos del correo se llamaba igual que la del **chat interno** (`cargarContactos`) y la reemplazaba: la lista del chat dejaba de cargar. Ahora la del correo es `cargarContactosCorreo`. Revisar siempre nombres repetidos al agregar funciones en las páginas.
- **Fuera de horario: el texto se puede editar** en el panel de correo → Herramientas → Empresa → «🌙 Respuesta automática fuera de horario» → «✏️ Texto del correo» (español e inglés). Datos que se llenan solos: {abre}, {cierra}, {emergencia}, {empresa}, {firma}. Botón «Volver al texto original». Si el texto queda igual al original o vacío, se guarda vacío y sigue al original. Columnas `texto_es`, `texto_en` en `respuesta_fuera_horario`.
- Prueba: `prueba-2dic.js` contra el panel de prueba con n8n simulado: 13/13 (contacto nuevo guardado y sugerido, chat interno carga, textos rápidos, texto editable y volver al original).
- Decidido después (ver abajo): (1) opción A, (2) sí, flujo de n8n, (3) «📄 Plantillas».

## 2 dic (noche) · Decisiones del dueño y orden de Herramientas
- **Ventana de la reserva — opción A:** la barra de estados (Pendiente, Registrada…) y acciones (Responder, Guardar estado, Siguiente, Ver historial) va **arriba**, debajo del título; abajo queda libre. Al responder, la columna izquierda tiene pestañas fijas **📋 Datos / ✉️ Responder** (lo escrito no se pierde al cambiar) y el correo queda fijo a la derecha, en cualquier pantalla ancha. Se quitaron los botones repetidos de abajo del panel de responder. Probado 1366×768, 1280×680 y 1920×1080 (20/20).
- **Plantillas:** el botón ahora es **«📄 Plantillas ▾»**. Vienen 5: Entrega de documentos, 👋 Saludo, 🧾 Pedir datos de pasajeros (PAX), ✈️ Pedir datos de vuelo, ✅ Reserva recibida (se agregan una sola vez; si la empresa las borra no vuelven). En el menú: «💾 Guardar lo que escribí como plantilla» y «✏️ Agregar o editar plantillas». Se llenan solos {empresa}, {agencia} y {pasajero}. Arreglado: dos pedidos a la vez cargaban las plantillas dos veces (ahora se prepara una sola vez y se limpian repetidas exactas).
- **Contactos de Outlook solos:** flujo de n8n `n8n/contactos-outlook.json` («Contactos de Outlook», webhook `contactos-outlook`): por buzón trae los contactos guardados y las direcciones de Elementos enviados (últimos 1000). El panel lo llama una vez al día (desde las 5 a. m.) y con «Traer ahora» (Herramientas → Empresa → 📇 Contactos), donde también se ve la última vez y los avisos. **Falta que el dueño lo importe en n8n** (elegir la misma credencial de Microsoft que «Correo completo» y activarlo). Si a la credencial le falta **Contacts.Read**, trae igual los Enviados y avisa. Prueba `panel/plataforma/correo-extras.prueba.js` 14/14.
- **Herramientas → Empresa en pestañitas:** 🏢 Empresa · 🌐 Redes sociales · 🌙 Fuera de horario · 📨 Respuestas enviadas (con fechas Desde/Hasta) · 📄 Plantillas · 📇 Contactos. Recuerda la última abierta. 13/13.
- **Estado del sistema:** «Últimas alertas» agrupadas por día (Hoy, Ayer, fecha), cada día se abre con su flechita (abierto solo el más reciente o los que siguen con falla); el motor de correo (modo sombra, errores de la IA, diferencias con n8n, recuperar correos) va plegado.
- **Auditoría:** abre con los últimos 7 días; botones Hoy / Ayer / 7 días / 30 días; filtro «Qué se hizo»; agrupada por día con su flechita y su propia barra para bajar; textos largos cortados (se leen completos pasando el ratón). Hasta 2000 registros por búsqueda. 6/6.
- Cuidado: ya existía una clase CSS `.emp-tabs` (lista de Empresas); la nueva de las pestañitas se llama `.emp-subtabs`.

## 2 dic (madrugada) · Messenger pasó a la app Zentralia WB
- Antes: Chatwoot (Super Admin → Settings → Messenger) usaba la app 1414050488462968 con v18.0. El dueño guardó los datos viejos en su computadora para poder volver atrás.
- Meta (Zentralia WB): Webhooks → producto **Page** → `https://redes.kaizenia.app/bot` con el mismo Verify Token de Chatwoot; suscritos messages, messaging_postbacks, message_echoes, message_deliveries, message_reads. Inicio de sesión con Facebook → Configuración: **SDK de JavaScript = Sí**, dominio `https://redes.kaizenia.app/` (los URI de redirección de Oficina e Instagram siguen). Dominios de la app: `kaizenia.app` (cubre redes.). La URL del sitio sigue `https://kaizenia.app/` (el dueño la cambió por error y la devolvió).
- Chatwoot: App ID 3276465299213121, App Secret de Zentralia WB, **v22.0**; Verify Token igual; Human agent en False hasta que Meta lo apruebe.
- La bandeja de Messenger de Kaizen (sin bot, agente Christian, «Create new conversations», sin bienvenida) se borró y se creó de nuevo con la app nueva (no había botón «Reautorizar»).
- Con la app sin publicar, Meta no entrega mensajes reales (ni de administradores): la prueba de un mensaje real queda para cuando se publique.

## 2 dic (mañana) · Usuarios de Oficina: revisor de Meta, socio y accesos de la demo
- **Usuario revisor «Meta Review»:** se había creado como Programador (ve todo; el grupo no se puede cambiar después). Se borra y se crea con un grupo sin permisos, lista cerrada solo «Demo de ventas» y permisos «Entrar a la Oficina» + «Redes sociales». El dueño confirmó que funciona.
- **Socio (José Bentancur, usuario «Tu Jefe 3», grupo Socios):** lista cerrada «Demo de ventas» + «Somos Viajes Punta Cana», permiso «Oficina: ver y cambiar Centralia», sin Kaizen. Lo que se marca en el usuario manda sobre el grupo. Funciona.
- **Inicio del socio salía en US$ 0:** el servidor borraba a propósito los totales para quien no es programador. Ahora `calcularTotales()` (oficina.js) los calcula solo con lo suyo: cobros de sus empresas (lista cerrada) y gastos de su administración (Centralia); gráfico de 6 meses igual. Prueba `panel/plataforma/oficina-socio.prueba.js` 11/11.
- **Saludo con el nombre:** «Buenos días / Buenas tardes / Buenas noches, Nombre Apellido» (nombre y primer apellido: «Christian Jose Mundaray Guerra» → «Christian Mundaray»).
- **Accesos de la demo para los clientes del socio** (decisiones del dueño): el socio (permiso «Oficina: crear y ver empresas demo») en Oficina → Empresas y demo crea accesos: **para quién, 1/2/7/14 días, qué ve (Panel de correo, Operaciones, CRM, Redes sociales)**, nota. La **contraseña la hace el sistema**; se muestra una vez con Copiar y Enviar por WhatsApp. **Ve, alarga y borra solo los suyos**; el programador ve todos con «creado por». Lo no elegido queda apagado en ese usuario (permisos por usuario); al elegir Operaciones o CRM se encienden en la demo. Sin correo, al entrar va directo a Operaciones o CRM. **Redes sociales** = entrada a la Oficina con el mismo usuario y clave, que solo ve la demo y solo Redes sociales (grupo «Visitante demo» sin permisos); se alarga y se borra junto con el acceso. Columnas nuevas en la base de la demo: `usuarios.creado_por`, `usuarios.modulos`. Prueba `panel/plataforma/demo-accesos.prueba.js` 22/22 (con la demo encendida en el central de prueba).
- **Mi contraseña en la Oficina** (pedido del socio): botón «🔑 Mi contraseña» abajo en el menú (junto a Salir), para todos. Pide la actual, la nueva (mín. 8) y repetirla; usa `/api/cambiar-clave-propia` (queda en la auditoría). Probado en navegador 10/10.
- **«Editar datos» se cortaba abajo** (reservas con varios servicios): la tabla de edición (`#mDatos`) no respetaba el alto. Ahora es un bloque con su propia barra para bajar dentro de la columna izquierda (probado con 4 servicios en 1366×768, 1280×680 y 1920×1080: llega al final).
- **Anuncios (Meta real, 2 dic):** «❤️ Interacción + publicación existente» llegó al paso del anuncio, pero Meta dijo que el Post 122134277217393586 «no se puede promocionar» (seguramente una publicación de prueba hecha por la app). Siguiente: el dueño hace una publicación a mano en Facebook (página Kaizen) y se vuelve a probar con esa.
- **Barra para subir y bajar visible** (el dueño no la veía): en la ventana de la reserva (datos, edición, correo y responder) la barra es gris, de 12 px, y en «Editar datos» siempre está a la vista. Ojo con las fotos de prueba: el navegador de prueba esconde las barras; para mostrarlas, lanzar Chromium sin `--hide-scrollbars`.


## 2 dic (noche) · Zentralia Desk programado y en el paquete (F1–F53)
- El dueño eligió el diseño **A · Vivo 3D** (el de colores) y pidió **nómina como CRM de trabajadores** (F53: costo, pago, fecha, recordatorio, cuentas Yape/Plin/banco/PayPal…).
- Pidió crear todo de una vez y armar el paquete (se fue y dio autorización para todo). Respuestas: sobre el panel actual, Bandeja con Chatwoot, piloto solo Kaizen, SUNAT lista para conectar.
- Hecho: servidor `panel-cliente/desk.js`, pantalla `panel-cliente/desk.html`, modelos de negocio, recuadro en Oficina, el asistente de Oficina respeta la etiqueta `humano`. Detalle completo en `memoria/AJUSTES-PANEL-CLIENTE.md` (sección «Zentralia Desk PROGRAMADO»).
- **Para usarlo (el dueño):** 1) instalar el paquete; 2) Oficina → cliente de automatización Kaizen → Panel: crear la cuenta del panel si no tiene; 3) en «Zentralia Desk» elegir «Venta de software», la Bandeja (copiar de la empresa Kaizen o escribir cuenta y token de Chatwoot) y «Encender»; 4) en Cloudflare → túnel → ruta del subdominio de Kaizen (ej. kaizenconsulting-ia.kaizenia.app) hacia `http://127.0.0.1:3110`; 5) entrar con el usuario y la clave del panel → abre Zentralia Desk; crear a los trabajadores en «Equipo y permisos».
- Pendiente: flujo de n8n que respete la etiqueta `humano`; proveedor de facturación electrónica; recordatorios por WhatsApp (cuando Meta apruebe plantillas); probar con el Chatwoot real (token de un agente administrador de la cuenta de Kaizen).

## 3 dic · Zentralia Desk paquete 2 (lo que había quedado pendiente)
- El dueño preguntó si quedaba algo pendiente; se le explicó con honestidad y pidió armar lo que faltaba. Hecho: modelos de negocio creados/ampliados en Oficina, IA entrenada con documentos por parte, avisos automáticos de la mañana, foto de fondo propia, encuestas de satisfacción y n8n respeta la etiqueta `humano`. Detalle en `memoria/AJUSTES-PANEL-CLIENTE.md`.
- Solo dependen de terceros: SUNAT (elegir proveedor), recordatorios por WhatsApp (Meta) y la prueba con el Chatwoot real.

## 3 dic (noche) · Oficina v2 y PEX a Zentralia Desk
- El dueño aprobó las fotos de la Oficina v2 («sí») y respondió: Base del asistente al panel de correo → Herramientas (solo Programador);
  PEX en su misma cuenta con el modelo «Construcción y obras» y dominio **pexsolutions.kaizenia.app**; redes por socio + traer de Meta;
  IA por empresa; catálogo con precio base editable; Apps queda en el menú; **Redes sociales no se toca**.
- Programado y probado todo (detalle en `memoria/PLAN-OFICINA-V2.md` → «Hecho (3 dic, noche)»).
- Pendiente del dueño: poner los precios del catálogo; pegar el prompt maestro de PEX; seguir los pasos de PEX en `memoria/INSTALAR-PANEL.md`.

## 3 dic (noche) · Tienda WooCommerce → Zentralia Desk
- Pedido del dueño: conectar la tienda WooCommerce de un cliente a Zentralia (cliente: **The Organic Caribbean**, según el enlace de Instagram que mandó; confirmar el nombre y su subdominio).
- Respuestas: destino **Zentralia Desk**; traer **pedido nuevo, cambios de estado y productos/stock**; la tienda ya existe y hay acceso de administrador.
- Hecho: `panel-cliente/woocommerce.js` (webhooks nativos de WooCommerce, firmados con clave secreta; sin plugins de pago). Pedido → cliente (por correo o teléfono) + venta «WEB-n.º» con el estado de la tienda (cancelado/devuelto/fallido no suman ni quedan por cobrar). Producto → catálogo con precio y stock de la tienda (el costo del Desk se respeta). Tabla `desk_woo`.
- Oficina → ficha → Panel del cliente → «🛒 Tienda WooCommerce» (con el Desk encendido): Encender y generar la clave → copiar URL y secreto → crear 5 webhooks en WooCommerce. Pasos en `memoria/INSTALAR-PANEL.md`.
- Arreglos en el Desk: la numeración de ventas «V-» ya no se mueve con los pedidos «WEB-»; la lista de ventas muestra el estado de la tienda (🛒) y no ofrece «+ Abono» en pedidos de la tienda.
- Prueba `panel-cliente/woocommerce.prueba.js` 18/18 (firma falsa, clave vieja, apagada, sin duplicados, devuelto, borrado).

## 3 dic (noche, 2) · Desk en una sola dirección, entrar sin clave, Somos Viajes y PEX
- Problema del dueño: Somos Viajes no podía ver el Desk porque `somosviajes.kaizenia.app` es su panel de correo; el Desk le creaba otro usuario
  en cada empresa; PEX quería su chat de entrenamiento y documentos dentro del Desk; la lista de países de Fiscal era corta; el botón
  Herramientas → 🧠 Asistente no abría.
- Decisiones (respuestas del dueño): **una sola dirección `desk.kaizenia.app`** (ruta de Cloudflare → `http://localhost:3110`; las de cada empresa,
  como `pexsolutions.kaizenia.app`, siguen sirviendo porque van al mismo programa); **botón «Entrar» en Oficina** (enlace de un solo uso,
  2 minutos, usuario oculto «Kaizen IA (Programador)» en cada empresa); en el panel de correo de Somos Viajes el **CRM se cambia por
  «🖥️ Zentralia Desk»** (entra con su usuario del correo; Programador/Gerente → gerente, el resto → rol CRM; el gerente ajusta en Equipo;
  los datos del CRM quedan guardados); PEX: **la misma pantalla de entrenamiento dentro del Desk** (IA del negocio → 🧠 Entrenamiento)
  **y «⬇️ Descargar todo»** (instrucciones, prompt maestro, memoria, chats de prueba y documentos). Nada se pierde: es la misma cuenta.
- Fiscal: 26 países (se agregaron AR, CL, EC, VE, PA, CR, GT, SV, HN, NI, BO, PY, UY, PR, BR, CA, IT, FR, PT) + **«🌎 Otro país…»** +
  **«✏️ Ajustar el impuesto»** en cualquier país (nombre, tasa, entidad, moneda). República Dominicana ya estaba (ITBIS 18 %, DGII).
- Arreglos: el botón 🧠 Asistente no tenía su acción (ya abre); «Guardar» de Otro país.
- Pruebas: `panel/plataforma/desk-entrar.prueba.js` 14/14 · woocommerce 18/18 · oficina-v2 24/24 · desk3 4/4 · navegador (clic en 🧠 Asistente,
  pestaña Entrenamiento, Otro país).
- Pendiente del dueño: la ruta `desk.kaizenia.app` en Cloudflare (la estaba creando); instalar el paquete.

## 3 dic (noche, 3) · El prompt largo no entraba
- El dueño pegó el prompt de PEX en «Tus ajustes» (Entrenamiento) y no entraba completo: el servidor lo cortaba **a escondidas a 12.000 caracteres**
  (el documento de PEX tiene ~6.800 palabras ≈ 45 mil caracteres).
- Arreglo: «Tus ajustes» hasta **200.000** caracteres (si pasa, avisa en vez de cortar), bienvenida hasta 2.000, base de Kaizen hasta 60.000;
  casilla más alta y contador de caracteres. Prueba `panel-cliente/prompt-largo.prueba.js` 4/4.
- Ojo: el prompt que se guardó antes quedó cortado; hay que **volver a pegarlo completo** después de instalar.

## 3 dic (noche, 4) · El botón del Desk no salía en el panel de correo de Somos Viajes
- Causa: el botón solo se encendía si el panel de correo era el mismo programa que la Oficina central; Somos Viajes es un panel
  **aparte** (Externa · base correos, puerto 3001). Error de suposición de Claude.
- Arreglo (sirve para cualquier panel de correo): Oficina guarda en la base de ese panel (`zentralia_ajustes.desk_vinculo`) la dirección del
  Desk, la cuenta y una clave; el panel firma el enlace (HMAC, 2 minutos, una sola vez) y el Desk lo comprueba en `/desk/correo`.
  Se pone solo al encender o guardar el Desk, o con el botón «🔗 Botón del Desk en su panel de correo» (ficha → Panel del cliente).
  Con el Desk conectado, el botón «👥 CRM» se esconde y sale «🖥️ Zentralia Desk».
- Prueba `panel/plataforma/desk-entrar.prueba.js` 19/19 (enlace alterado y repetido se rechazan).
- Cómo se separan las empresas en el Desk: cada empresa es una **cuenta** del panel del cliente; todo (clientes, ventas, inventario,
  usuarios, IA) se guarda con su cuenta; cada usuario pertenece a una sola cuenta; la dirección es la misma para todas.

## 3 dic (noche, 5) · Usuarios y accesos, Programador único, direcciones propias y hora militar
- Pedido: el dueño encontraba confuso que los usuarios se crearan solos, que hubiera un usuario distinto por empresa, el botón «Entrar» (no le servía)
  y cómo entran los de Somos Viajes, que ya trabajan con usuario y clave.
- Respuestas del dueño:
  - **Usuario Programador único.**
  - **Cada empresa con su subdominio** (Somos Viajes: `somosviajes-desk.kaizenia.app`, ruta creada → localhost:3110).
  - **Somos Viajes entra con la misma clave del correo**, solo quien tenga el permiso nuevo **«Entrar a Zentralia Desk» (`usar_desk`)**.
  - Sección nueva **Oficina → 👥 Usuarios y accesos**.
- Hecho:
  - **Programador único** (`desk_programador`): mismo usuario y clave en todas las empresas.
    - Por la dirección de una empresa entra directo; por una dirección general va a `/desk/elegir`.
    - En el Desk: menú → «🔁 Cambiar de empresa». Se crea o cambia en Usuarios y accesos.
  - **Dirección propia del Desk** de cada empresa (`cuentas.desk_dominio`): el Desk reconoce la empresa por la dirección.
  - **Entrar con la clave del correo:** el Desk le pregunta al panel de correo (`/api/desk-verificar`, petición firmada, vale 60 s) por el usuario, la clave y el permiso `usar_desk`.
    - Respeta los bloqueos por intentos fallidos.
    - El usuario queda en el Desk como «Panel de correo» (gerente si es Gerente o Programador).
    - El botón «🖥️ Zentralia Desk» del panel de correo también depende de `usar_desk`.
  - **Usuarios y accesos:** se elige la empresa y se ven:
    - Usuarios del correo: activar, cambiar clave y «Entra al Desk».
    - Usuarios del Desk: nombre, usuario, cargo, qué ve, clave (la del principal cambia la de la cuenta) y activar.
  - **Hora militar (24 h)** en el panel de correo, Operaciones, Control, CRM y la app del chofer:
    - Todas las horas que se muestran.
    - Las cajas de hora se escriben HH:MM («1430» → «14:30»).
    - También el mensaje automático de fuera de horario.
- Pruebas:
  - `panel/plataforma/accesos.prueba.js` 28/28.
  - desk-entrar 19/19 · separación 5/5 · oficina-v2 24/24 · woocommerce 18/18 · prompt-largo 4/4.
  - Navegador: 24 h en las pantallas, cajas de hora, Usuarios y accesos.
- Pendiente: el guardado en git (commit) lo bloqueó el sistema de permisos; el paquete se armó con los archivos de la carpeta.

## 3 dic (noche, 6) · Arreglos urgentes (paquete armado desde la carpeta; el guardado en git lo bloqueó el sistema de permisos)
- **Editar reserva (pedido de la clienta de Somos Viajes):** al guardar, el campo «aeropuerto» exigía siempre un código de 3 letras, también en interhotel
  y actividad, y no aceptaba «N/A». Ahora: interhotel y actividad no se revisan; llegada y salida piden el código o «N/A». Prueba `panel/plataforma/editar-vuelo.prueba.js` 4/4.
- **Chat:** sonido propio «tu-rún» (dos notas), distinto del «pip» de las reservas, en el panel de correo, la Oficina y el Desk.
  El numerito rojo del botón «💬 Chat» del panel de correo ahora sube solo aunque el chat esté cerrado (antes solo al entrar).
- **Botón del Desk en el panel de correo:** si la empresa tiene su dirección propia (Somos Viajes: `somosviajes-desk.kaizenia.app`), el Desk pasa
  a esa dirección aunque el botón apunte a `desk.kaizenia.app`. Prueba `panel/plataforma/desk-direccion.prueba.js` 3/3.
- **En curso: ingresos.** Respuestas del dueño:
  - Pestaña «💵 Ingresos» en Administración.
  - Base de clientes (también no registrados), catálogo de servicios y pago único o mensual.
  - El cliente paga desde su panel subiendo el voucher; el dueño aprueba y sale el recibo.
  - Avisos 5 días antes, el mismo día y cada 3 días si se atrasa.
  - Mientras tanto, la mensualidad de noviembre de Somos Viajes (US$ 750) se registra en Calendario → noviembre → día 21 → Registrar pago.
- **«+ Nuevo usuario del Desk»** en Oficina → 👥 Usuarios y accesos (pedido del dueño para que un amigo revise el Desk de Somos Viajes): usuario y clave propios,
  qué ve, solo esa empresa; se desactiva cuando termine. Prueba `panel/plataforma/desk-nuevo-usuario.prueba.js` 7/7.

## 3 dic (noche, 7) · Ingresos y marca del Desk (paquete armado desde la carpeta)
- **Oficina → Administración → «💵 Ingresos»** (`panel/plataforma/ingresos.js` + pestaña en `panel/oficina.html`):
  - Arriba: cobrado del mes, por cobrar, vencido y cuántos ingresos mensuales hay activos.
  - **Vouchers que subieron los clientes:** ver el voucher, elegir el cobro que paga y «Aprobar y registrar» (registra el pago con ese voucher, saca el recibo y el cliente lo ve aprobado) o «Rechazar» con motivo (el cliente lo ve y puede subirlo de nuevo).
  - **Cobros e ingresos:** por cobrar / pagados / todos, con «Registrar pago» (pide el voucher y saca el recibo).
  - **+ Ingreso:** cliente (o «+ Cliente nuevo» sin sistema), servicio del catálogo, monto; de una vez (con fecha y «ya me pagó») o mensual (día de pago y desde qué mes).
  - **Ingresos mensuales:** cada mes se crea solo el cobro 5 días antes del día de pago, con su aviso; se pueden pausar.
  - **Catálogo de servicios** (Logo, Campaña Meta mensual…) y **Base de clientes** (empresas con sistema y «clientes de servicios»: `empresas.solo_cliente`, `sin_panel`).
  - Tablas nuevas: `oficina_servicios`, `oficina_recurrentes`, `oficina_vouchers`; `oficina_pagos.recurrente_id` / `rec_mes`.
- **Avisos de cobro:** 5 días antes (mínimo), otra vez el día que vence y cada 3 días si se atrasa (avisos de Oficina y campanita del panel).
- **Inicio de Oficina:** «💳 N voucher(s) de clientes por revisar» → Revisar.
- **Panel de correo del cliente:** en la franja del pago sale «💳 Pagar / subir voucher»:
  - Muestra el monto, los datos para pagar y un campo para subir el voucher (PDF o foto, hasta 2 MB), con número de operación.
  - Los datos para pagar salen de Oficina (datos bancarios y condiciones de cada administración). Nunca van al repositorio.
  - Lo ve el usuario principal (el que recibe el recordatorio) o quien puede configurar la empresa.
  - El voucher queda en `zentralia_vouchers` de la empresa. Oficina lo trae cada 2 minutos y también al abrir la pestaña Ingresos.
  - El resultado vuelve al cliente como franja: «en revisión», «✅ Pago recibido» o «no se pudo aprobar: motivo».
- **Marca del Desk:**
  - Logo de la empresa en la barra de arriba; la Z de Zentralia queda en el menú.
  - Búsqueda como lupa 🔍.
  - Pantalla de entrada con logo, nombre, fondo y datos (RUC/RNC, dirección, teléfono).
  - Vista previa al compartir el enlace (WhatsApp) con logo y nombre de la empresa.
- **Pruebas:**
  - `panel/plataforma/ingresos.prueba.js`: 29/29.
  - Navegador: pestaña Ingresos, aprobar voucher con recibo, franja y ventana «Pagar» del cliente.
  - Marca del Desk: probada en el navegador.
  - `oficina-abonos.prueba.js` da 18/19 solo por un cobro de US$ 200 que otra prueba dejó en la base de prueba; no es por este cambio.
- **Pendiente:**
  - El pago desde el Desk (panel-cliente) todavía no existe: por ahora el cliente paga desde el panel de correo.
  - El guardado en git sigue bloqueado por el sistema de permisos.

## 3 dic (noche, 8) · Operaciones ordenada + vista previa de adjuntos (paquete armado desde la carpeta)
Respuestas del dueño:
- Todo junto en un paquete.
- Cortesía: cobro 0 y el costo sí cuenta.
- Precios: tabla tipo Excel más subir y bajar Excel.
- Adjuntos: ventana emergente.

**Panel de correo**
- **Vista previa de adjuntos** en una ventana encima, también mientras se responde. Botones «↗ Otra pestaña», «Descargar» y «Cerrar» (o Esc).
  - Adjuntos del correo recibido: botón «👁 Ver».
  - Adjuntos que uno pone para responder: se toca el nombre.
  - PDF y fotos se ven ahí mismo; Word, Excel y otros se descargan.

**Operaciones**
- **Hoy:** botón «🔒 Fijo / 🔓 Moviendo».
  - Con el candado abierto, los bloques se arrastran con ⠿.
  - El orden se guarda por usuario en esa computadora; con el candado cerrado no se mueve nada.
- **Reserva de cortesía:** en la ficha de la reserva, «🎁 Marcar cortesía».
  - Toda la reserva queda con cobro 0 (no entra en cuentas por cobrar) y el costo del chofer o proveedor sigue contando.
  - Se quita el botón Proforma (si igual se abre, pregunta). Al voucher no se le pone la palabra «cortesía».
  - En Reservas y en el historial del cliente sale la etiqueta; en Ganancias sale cuántas hubo y su costo.
  - «Quitar cortesía» devuelve el precio de antes, guardado en `cortesia_antes`.
- **Buscar por número:** en Reservas, al pegar nuestro número (o un código de la agencia que da una sola reserva) se abre la ficha sola. También busca por teléfono.
- **Clientes (menú nuevo):** base que se llena sola con las reservas.
  - Cada cliente es nombre + agencia: el mismo nombre con otra agencia es otro cliente.
  - El país sale de la agencia y se puede corregir, junto con teléfono, correo y notas (tabla `op_clientes`).
  - Al abrir un cliente se ve su historial (dónde fue, fechas, agencia, pax).
  - Se ve por cliente, por agencia o por país.
  - En «Nueva reserva», al escribir el nombre sale «Ya vino: N reservas» y se puede usar.
- **Archivo de reservas:**
  - Se ve por reserva, cliente, agencia o fecha (calendario del mes con cuántas hay cada día).
  - Listas con flechita que se despliegan.
  - Botón **Editar**: cliente, teléfono, agencia y cada servicio (fecha, hora, vuelo, aeropuerto, hotel, pax, nota). Queda como versión nueva y usa `/api/reserva/editar-ia` y `/api/reserva/agencia`.
- **Agencias como hoja de Excel:** cada celda se edita y se guarda sola.
  - Columnas: activa, nombre, país, tipo mayorista/minorista, contacto, teléfono, correo, plazo de pago, tarifario.
  - Lista de «agencias que mandan reservas y no están» con botón «Agregar».
  - Pestaña **«💲 Precios por tipo y país»:**
    - Tarifarios de venta con tipo y país.
    - Tabla de precios editable y «Agregar fila».
    - Bajar y subir Excel en el mismo formato.
    - «Aplicar a lo que viene».
    - Dice qué agencias lo usan.
  - Regla: manda el tarifario propio de la agencia; si no tiene, el de su tipo y país.
- **Configuración: solo el Programador entra**, aunque alguien tenga el permiso «Configurar operaciones».
  - Choferes, vehículos, transportistas, agencias, hoteles y cortesías en filas cortas que se abren al tocarlas, con buscador.
  - Tarifarios: «Nuevo tarifario» y «Excel de Somos Viaje» plegables, y «Bajar Excel».
  - **Paquetes (Disney) explicados** y armados con piezas en filas (sin JSON).
  - **Plantillas:** nuevas opciones para todos los documentos, con «Vista previa»:
    - color, papel Carta o A4 y tamaño de letra;
    - mostrar logo y RNC/dirección;
    - marca de agua, firma y contacto al pie.
- Pruebas:
  - `panel/plataforma/operaciones-orden.prueba.js`: 34/34.
  - Navegador:
    - Hoy: mover y fijar.
    - Reservas: ficha con cortesía.
    - Clientes con historial.
    - Archivo: por cliente, calendario y editar.
    - Agencias: Excel y precios.
    - Configuración: choferes, paquetes y plantillas.
    - Correo: vista previa del adjunto.
- Ojo:
  - El tarifario de Somos Viajes en el servidor está vacío según el dueño. Hay que volver a cargar los precios: Agencias → Precios (Excel), o Configuración → Tarifarios → Excel de Somos Viaje.
  - El guardado en git sigue bloqueado por el sistema de permisos.

## 3 dic (noche, 9) · Decisiones: Desk igual para todos + programas por empresa + Redes sociales con IA
Pedido del dueño:
- Todos los Desk iguales (Somos Viajes, PEX, Kaizen y los que vengan).
- El dueño de PEX no ve la pestaña «Entrenamiento»: hoy solo la ve una sesión «clásica» o el Programador (`INFO.clasico` en `desk.html`). Tiene que verla el gerente de cada empresa.
- Catálogo con IA.
- Redes sociales con IA: posts, carruseles, historias, reels, programar y publicar en Instagram y Facebook, con un prompt según cómo trabaja cada empresa.

Respuestas del dueño:
- **Permisos:** interruptores en Oficina → «Empresas y programas». Al encender un programa, sus permisos aparecen en «Equipo y permisos» del cliente y su gerente decide quién los usa.
- **Imágenes:** plantillas con la marca + imágenes con IA (OpenRouter), y **también video con IA**. El video necesita un proveedor y una clave aparte; la clave la pone el dueño, nunca en el chat.
- **Publicar:** nuestro propio publicador con la app de Meta que ya existe. Postiz (AGPL) y n8n quedaron descartados.
- **Entrega:** todo junto en un paquete.

Ideas de afuera revisadas (solo como referencia, sin copiar código):
- Postiz (AGPL-3.0), Mixpost y TryPost (programadores de redes).
- Skills de Claude para carruseles y redes: instagram-carousel-skill (MIT), coreyhaines31/marketingskills y charlie947/social-media-skills.
- Meta Content Publishing: 50 publicaciones cada 24 h por cuenta; el carrusel cuenta como 1; los reels se suben con subida reanudable; existe `is_ai_generated` para marcar contenido hecho con IA.

Maquetas: `maqueta-1-redes-desk.png` y `maqueta-2-programas-oficina.png` (en el scratchpad de la sesión).

## 3 dic (noche, 10) · Desk igual para todos + programas por empresa + Redes sociales con IA + Catálogo con IA (paquete desde la carpeta)
- **Entrenamiento para el gerente** (lo pidió el dueño de PEX):
  - La pestaña «🧠 Entrenamiento (chat de prueba, documentos y memoria)» ahora la ve **el gerente** de cada empresa, no solo el dueño o el Programador.
  - `panel-cliente/servidor.js` → `sesionDeGerenteDesk`: la pantalla clásica acepta la sesión del Desk del gerente si el programa «Entrenamiento» está encendido.
- **Programas por empresa** (`desk.js` → `PROGRAMAS`, `desk_config.programas`):
  - Lista: IA del panel, Entrenamiento, Catálogo con IA, Redes: crear con IA, Redes: publicar y programar, Reels y video con IA.
  - IA del panel y Entrenamiento vienen encendidos; los demás apagados.
  - Se encienden en **Oficina → Herramientas → 📦 Catálogo de programas → «🖥️ Programas del Desk por empresa»** (casillas; rutas `/api/central/panel-cliente/desk-programas` y `desk-video`).
  - El módulo nuevo `redes` aparece en el menú (sección Marketing) y en «Equipo y permisos». El rol «Redes sociales» ya lo trae.
- **Redes sociales** (`panel-cliente/redes.js` + vista `V.redes` en `desk.html`):
  - **Crear**: idea → formato (post, carrusel, historia, reel) → redes → objetivo → productos del catálogo → «✨ Crear con IA».
    - La IA usa el prompt maestro, el prompt de la empresa, lo aprendido (`contextoAprendido`) y la «Voz de la marca».
    - Devuelve texto, hashtags, láminas y guion.
  - **Imágenes**:
    - «🪄 Fondo con IA» (OpenRouter, `google/gemini-2.5-flash-image`, con `modalities: ['image','text']`) o «📷 Mi foto».
    - «🎨 Armar con mi marca» dibuja en el navegador cada lámina de 1080×1350 (historia/reel 1080×1920) con colores, logo, título, frase y «1/5».
  - **Reel**:
    - «🎬 Video con IA»: fal.ai en cola, con la clave que pone Kaizen en Oficina, cifrada; modelo por defecto `fal-ai/kling-video/v2.5-turbo/pro/text-to-video`.
    - También «Subir mi video» y «Reel con las láminas» (el navegador graba MP4 si puede; si no, WebM).
  - **Aprobación**: lo que programa un trabajador queda «Por aprobar» y lo aprueba el gerente. La «Voz de la marca» puede poner «sale sola».
  - **Calendario** del mes, **Publicaciones** (estado, enlace, ♡ y 💬) y **Voz de la marca** (voz, público, qué evitar, hashtags, llamado a la acción, colores, aprobación y mejores horas).
  - Tablas: `desk_redes_cfg`, `desk_redes_posts`, `desk_redes_media` (enlace público con token, 7 días, para que Meta baje el archivo) y `desk_redes_videos`.
- **Publicador** (`panel/plataforma/redes-publicar.js`, arranca con Oficina):
  - Cada minuto pide a cada Desk lo que ya toca (`/api/interno/redes/pendientes`, que lo marca «publicando» para no repetir).
  - Publica con `meta_cuentas` de esa empresa:
    - IG: imagen, CAROUSEL, STORIES y REELS (esperando que el video esté listo).
    - FB: foto, varias fotos y video.
  - Devuelve el resultado y el enlace. Cada 15 min trae ♡ y 💬.
  - `meta-social.js` ahora pide también `instagram_content_publish` y `pages_manage_posts` (ver CHECKLIST-META).
- **Catálogo con IA**: Catálogo → «✨ Catálogo con IA».
  - Se pega la lista de precios o se sube PDF, Excel, Word o foto; la IA saca los productos.
  - Se revisan en una tabla (los repetidos quedan sin marcar) y se agregan con su categoría.
- **Ideas revisadas, sin copiar código**:
  - Postiz (AGPL), Mixpost y TryPost.
  - Skills de carruseles: instagram-carousel-skill (MIT) y marketingskills.
  - Documentación de Meta Content Publishing.
- **Pruebas**:
  - `panel-cliente/redes.prueba.js`: 38/38, con OpenRouter, fal.ai y Meta falsos.
  - Navegador: Redes (crear, publicaciones, calendario, voz), Catálogo con IA, gerente con Entrenamiento y Oficina con la tabla de programas.
  - accesos 28/28 · desk-nuevo-usuario 7/7 · desk-separacion 5/5 · desk3 4/4 · prompt-largo 4/4.
- **Falta, del lado de Meta y de las claves**:
  - Que Meta apruebe los dos permisos de publicar.
  - Poner la clave de fal.ai en Oficina para el video con IA (no se probó contra el servicio real, solo con uno falso).
  - El guardado en git sigue bloqueado.

## 4 dic · Arreglos: casillas de programas, permiso de Marketing y vista previa con zoom (paquete desde la carpeta)
- **Las casillas de «Programas del Desk» no se podían marcar** y por eso el dueño no veía Redes ni Catálogo con IA.
  - Causa: usaban `data-k`, que también lo atrapa el manejador de clics de «Conocimiento» (`[data-k]` con `preventDefault`).
  - Ahora son `data-prog-k`.
  - Además, las casillas están también en **Oficina → 👥 Usuarios y accesos → la empresa → «🧩 Programas de este Desk»**, junto a la clave del video con IA.
- **Permiso de Marketing en el Desk:** en «Equipo y permisos» la columna **📣 Redes** sale siempre.
  - Si Kaizen no encendió el programa: con 🔒 y sin poder marcarla («pídeselo a Kaizen»).
  - Encendido: el gerente la marca a quien quiera.
- **Vista previa de adjuntos al responder o redactar:** al elegir el archivo se abre sola la ventana («✔ Adjuntado. Revisa que sea el archivo correcto»).
  - Zoom con − y + (teclas + − 0), rueda del ratón y doble clic; arrastrar para mover; «Ajustar», «1:1» y «↻ Girar».
  - ‹ › para pasar entre archivos (también entre los adjuntos de un correo recibido); «🗑 Quitar este adjunto».
  - Miniatura de la foto en el adjunto. El PDF se ve con el zoom de su propio visor.
- Pruebas en el navegador: casillas en Usuarios y accesos (luego el Desk muestra «Marketing → Redes sociales»), columna de Redes con candado y sin candado, y adjuntar dos fotos con zoom, girar, pasar y quitar.

## 4 dic (2) · Vista previa de Word/Excel/CSV, ventana del correo más grande y entrenamiento de Somos Viajes al Desk
- **Por qué el dueño no veía la vista previa:** en su captura seguía la versión vieja (el nombre del adjunto no era enlace). Hay que instalar el paquete nuevo.
- **Word (.docx), Excel (.xlsx), CSV y texto** ahora se ven en la ventana de vista previa.
  - Se leen en el navegador, sin librerías: el .docx y el .xlsx son un zip con XML; se usa `DecompressionStream`.
  - Word: párrafos, negritas y tablas. Excel: cada hoja como tabla (hasta 300 filas). CSV con `,` o `;`.
  - Zoom de letra con − y +. También en los adjuntos de un correo recibido sale «👁 Ver» para esos tipos.
- **Ventana del correo más grande** (1680 px y 96 % del alto). El correo original ocupa todo el alto que queda, también al responder: antes `.correo-marco` quedaba en `height:auto` y se veían unas pocas líneas.
- **Somos Viajes: su entrenamiento estaba en Oficina, no en el Desk.**
  - PEX se entrenó en el panel del cliente, por eso su Desk lo vio.
  - Somos Viajes tiene su IA en Oficina → 🧠 Conocimiento: documentos publicados, instrucciones del asistente y respuestas aprobadas.
  - Botón nuevo **Oficina → 👥 Usuarios y accesos → la empresa → «🧠 Pasar el entrenamiento de Oficina a este Desk»**: rutas `/api/central/panel-cliente/desk-ia-importar` e interno `/api/interno/ia-importar`.
  - Los documentos llegan como «[Oficina] …» (se reemplazan al volver a pasarlos) y las respuestas aprobadas entran a la memoria sin repetirse.
  - Las instrucciones van a la «Base que puso Kaizen» solo si está vacía.
  - Prueba: `panel/plataforma/desk-ia-importar.prueba.js` 6/6.

## 4 dic (3) · Entrenamiento del panel de correo al Desk, botón Eliminar usuarios y permiso especial «🧠 Entrenamiento» (paquete desde la carpeta)
- **Git ya funciona:** commit y push a `claude/intelligent-bell-t2ku4q` probados (el dueño lo desbloqueó).
- **«Pasar el entrenamiento» ahora trae también el panel de correo** (pedido del dueño: «todos los documentos que estaban ahí»):
  - Todos los documentos de 🧠 Conocimiento: publicados **y borradores** (de cada nombre, el publicado o el borrador más nuevo).
  - Las reglas del Entrenamiento del panel de correo de la empresa (`reglas_entrenamiento`): las aprobadas en un documento «Reglas aprobadas del panel de correo» y las que faltan por aprobar en otro.
  - Al terminar sale una ventana con la lista de lo que pasó. Se puede repetir: no duplica.
  - Prueba: `panel/plataforma/desk-ia-importar.prueba.js` 7/7.
- **🗑 Eliminar usuarios** en Oficina → 👥 Usuarios y accesos (pedido: «no me lo bloquees»):
  - Panel de correo: cualquiera, también administradores. Ruta `/api/oficina/usuarios/borrar`. Solo se cuida que no quede el panel sin ningún Programador.
  - Desk: cualquiera menos el principal (la cuenta misma de la empresa; a ese se le cambia nombre o clave). Se borran también sus sesiones.
  - Prueba: `panel/plataforma/eliminar-usuarios.prueba.js` 6/6.
- **Permiso especial «🧠 Entrenamiento» por usuario del Desk** (para Andrés, fundador de PEX, y para todas las empresas):
  - Columna nueva en Oficina → 👥 Usuarios y accesos → tabla del Desk. Kaizen marca la casilla y esa persona ve IA del negocio → Entrenamiento (chat de prueba, documentos y memoria).
  - Columna `desk_usuarios.entrenar` (vacía = según su rol: el gerente sí, los demás no). El principal y Kaizen siempre lo tienen.
  - Función `puedeEntrenar(u)` en `panel-cliente/desk.js`; la usan `/api/desk/yo` (`clasico`) y `sesionDeGerenteDesk` en `servidor.js`.
  - Hace falta además que el programa «Entrenamiento de la IA» esté encendido en esa empresa.
  - Idea del dueño (4 dic): **cada empresa entrena su propia IA** (sus documentos, su prompt, su memoria) y Kaizen decide en los permisos quién lo hace. Andrés (andres.pexconsulting) es **gerente** de PEX: como gerente lo tiene sin marcar nada, siempre que el programa «Entrenamiento de la IA» esté encendido en PEX. Si en la columna 🧠 sale sin marcar, es que en «Qué ve» no está como Gerente: se marca la casilla.
  - Quien tiene solo el permiso especial (no es gerente) entra únicamente a prompt, documentos, chat de prueba y memoria (`RUTAS_ENTRENO` en `panel-cliente/servidor.js`), no a recibos ni a la clave de la cuenta. Gerentes y principal, igual que antes.
  - Prueba: `panel/plataforma/permiso-entrenar.prueba.js` 15/15 y en el navegador (marcar la casilla → se guarda → aviso).
- **Video con IA gratis:** no conozco un servicio de video con IA confiable que dé una clave gratis permanente para usarla desde el servidor (algunos dan créditos de prueba al registrarse, que se acaban). La opción sin costo que ya está: «Reel con las láminas» (se arma en el navegador). Las imágenes usan OpenRouter con la clave que ya tienen.

## 4 dic (4) · Pagar desde el Desk + arreglo del aviso «Pago vencido» que no se quitaba (paquete desde la carpeta)
- **Aviso «Pago vencido» de Somos Viajes que seguía, con «US$ 0»** (captura del dueño: el cliente subió el voucher, el socio lo aprobó en Oficina y el aviso seguía).
  - Causa 1: el panel de correo solo daba el mes por pagado si el cobro era la «mensualidad automática» de Empresas (`auto_mes`), y solo en dos de los caminos de pago. Si el cobro venía de Ingresos (`rec_mes`) o se pagaba con «Registrar pago» o con varios cobros juntos, el panel no se enteraba.
  - Causa 2: en el panel, la mensualidad tenía monto «0» (texto), y el aviso igual salía y decía «US$ 0».
  - Arreglo: una sola función `mensualidadAlPanel(p)` en `panel/plataforma/oficina.js`, usada en todos los caminos de pago (completo, abono, varios, Registrar pago). Sirve para `auto_mes` y `rec_mes`.
  - Además, en `ingresos.js`: **voucher aprobado en Oficina = ese mes pagado** en el panel (mes del vencimiento del cobro), y se pone al día con los ya aprobados (por eso el de Somos Viajes se quita solo al instalar).
  - `generarCobros` también pone al día el panel si Oficina tiene pagada una mensualidad más nueva.
  - En `cuenta.js` (`etapaPago`): con monto 0 y sin saldo no hay aviso.
  - Prueba: `panel/plataforma/ingresos.prueba.js` 31/31.
- **Pagar desde el Desk** (decisión del dueño: «igual que en el correo», solo principal y gerentes):
  - En el Desk, en la franja de la mensualidad y en la campanita: «💵 Pagar y subir voucher». Se abre una ventana con el recibo, los datos para pagar que pone Kaizen, monto, forma de pago, referencia y el voucher (PDF o foto, hasta 2 MB). Abajo, los vouchers enviados con su estado.
  - Tablas: `desk_vouchers` y `cuentas.datos_pago` (`panel-cliente/esquema.sql`). Rutas: `/api/desk/pago`, `/api/desk/voucher` (en `desk.js`). Internas: `/api/interno/vouchers`, `/vouchers/importados`, `/voucher/resultado`, `/datos-pago`.
  - Oficina (`ingresos.js` → `sincronizarDesks`, cada 2 min y al abrir Ingresos): trae los vouchers del Desk a Administración → Ingresos con la marca «🖥️ desde el Desk», devuelve aprobado/rechazado (el Desk recibe el aviso) y deja los datos para pagar.
  - Pruebas: `panel/plataforma/pagar-desk.prueba.js` 15/15 y en el navegador.
- Nota de pruebas: `oficina-abonos.prueba.js` da 18/19 en diciembre porque la base de prueba ya tiene la mensualidad de diciembre de «Constructora Prueba» (US$ 200) y la prueba supone que no hay otros cobros pendientes. No viene del código.

## 4 dic (5) · 🚀 Alta de clientes desde Oficina (paquete desde la carpeta)
Decisiones del dueño (4 dic): Chatwoot automático en su servidor, subdominio automático con Cloudflare, «Probar todo» automático en Oficina, manuales en PDF por rol.
- **Dónde:** Oficina → menú Administrar → **🚀 Alta de clientes** (solo Programador). Módulo `panel/plataforma/alta-clientes.js`, rutas `/api/central/alta*` (enganchadas en `central.js`). Tabla `oficina_altas`.
- **Conexiones (una vez):**
  - Cloudflare: token con permisos «Cuenta → Cloudflare Tunnel → Editar» y «Zona → DNS → Editar» (kaizenia.app). Con solo el token, Oficina encuentra la cuenta, la zona y el túnel que ya lleva los Desk (puerto 3110; hoy «pc-kaizen», id 6e898640-…, revisado el 4 dic leyendo la API: rutas pexsolutions, consulting, desk, somosviajes-desk → :3110).
  - Chatwoot: clave de una «Platform App» (Super Admin → Platform Apps). Encabezado `api_access_token`. Rutas sacadas del swagger oficial de Chatwoot (GitHub, rama develop): `POST /platform/api/v1/accounts`, `POST /platform/api/v1/users` (devuelve `access_token`), `POST /platform/api/v1/accounts/{id}/account_users` (role administrator), `POST /platform/api/v1/users/{id}/token` si falta la clave.
  - Ambas claves se guardan cifradas (`cifrarAuto`) en `automatizacion_config` (`cloudflare_token_enc`, `chatwoot_plataforma_enc`); nunca vuelven a la pantalla.
- **Alta (5 pasos, se puede repetir sin duplicar):** empresa (sin panel de correo) + automatización → cuenta del Desk + Desk encendido (modelo, programas con Entrenamiento e IA del panel, clave de IA general de Kaizen, dirección) → gerente (rol gerente) → ruta en el túnel (antes del 404 final, sin tocar las demás) + CNAME con proxy → cuenta de Chatwoot + usuario administrador + Bandeja del Desk conectada (y `empresas.chatwoot`).
  - Las contraseñas nuevas (principal y gerente) se muestran **una sola vez**; no se guardan en claro.
- **🧪 Probar todo:** dirección abre el Desk (pide `https://empresa.kaizenia.app/api/marca`), Desk encendido, Entrenamiento, gerente activo, **la IA responde de verdad** (ruta nueva `/api/interno/ia-probar` del panel del cliente), Bandeja (canales de Chatwoot), datos para pagar y mensualidad en Ingresos. Verde / amarillo / rojo; «lista para entregar» si no hay rojo.
- **📄 Manuales PDF** (gerente y equipo) con nombre, dirección y usuario: `panel/plataforma/pdf-simple.js` (PDF sin librerías, Helvetica con acentos). Los textos usan los nombres reales del Desk («Ajustes», «+ Trabajador», «Usuario activo», «Pagar y subir voucher»).
- Pruebas: `panel/plataforma/alta-clientes.prueba.js` 28/28 con Cloudflare, Chatwoot y OpenRouter falsos (variables `CLOUDFLARE_API` y `ALTA_DIRECCION_PRUEBA` solo para pruebas) y en el navegador (conectar, crear, resultado, Probar todo).
- Falta del dueño: crear el token de Cloudflare y la Platform App de Chatwoot y pegarlos en Oficina (no en el chat). Después, la primera alta real se prueba juntos.
- **4 dic (noche): conexiones hechas por el dueño con guía.** Cloudflare conectado en Oficina (token «Zentralia Oficina», sin caducidad: política kaizenia.app = Zone Read + DNS Write; política cuenta completa = Cloudflare Tunnel Read/Write; Oficina detectó el túnel «pc-kaizen»). Chatwoot: Platform App «Zentralia» creada en /super_admin y clave pegada en Oficina (el dueño dijo «listo»; falta ver la captura de «Conectado»).
  - Ojo para próximas veces: en la pantalla nueva de tokens de Cloudflare, el permiso del túnel se llama «Argo Tunnel (Legacy)» y el de DNS solo aparece eligiendo «Dominios especificados» en el selector de la política (no en la búsqueda). Nunca usar «Seleccionar todo».

## 4 dic (6) · Desk: ⚙️ Ajustes, recuadro de la empresa arriba, hora por país y tipo de cambio (paquete desde la carpeta)
Pedido del dueño con maqueta aprobada (`maqueta-ajustes`): recuadro con logo + nombre + identificación fiscal y dirección arriba; menú **⚙️ Ajustes** debajo de IA del negocio; Equipo y permisos pasa adentro; fondo de la entrada y redes como en el panel de correo; país, moneda editable, zona horaria y formato AM/PM o 24 h; hora visible en el saludo de Inicio y arriba junto al usuario; tipo de cambio del dólar del día.
Respuestas: Equipo solo dentro de Ajustes · RUC/dirección arriba los ven todos (casilla para apagar) · **Ajustes con permiso especial por usuario** (columna «⚙️ Ajustes» en Oficina → Usuarios y accesos; NULL = el gerente sí; principal y Kaizen siempre) · logo arriba junto al nombre.
- **Identificación fiscal por país** (no siempre «RUC»): PE/EC/PA/NI/PY RUC, DO RNC, MX RFC, CO/GT/SV/BO NIT, ES/PT NIF, US/PR EIN, AR CUIT, CL/UY RUT, VE RIF, CR Cédula jurídica, HN RTN, BR CNPJ, CA BN, IT Partita IVA, FR SIRET. Se puede escribir otro.
- **Zonas horarias** por país (varias en MX, US, BR, CA, CL, ES, EC, PT). La hora del saludo, la fecha larga, Bandeja, publicaciones y chat del equipo usan la zona y el formato de la empresa. El calendario (horas escritas a mano) no cambia.
- **Moneda editable** (lista + escribir la propia) con su código de 3 letras. **Tipo de cambio del día** desde el dólar: servidor del Desk lee `https://open.er-api.com/v6/latest/USD` (gratis, sin clave) una vez al día (tabla `desk_tasas`, ruta `/api/desk/tasa?a=PEN`), lo muestra en Inicio y en Ajustes con un convertidor. Si internet falla, queda la última tasa. No se pudo probar contra el servicio real desde la nube (bloqueado aquí); probado con uno simulado. `PANEL_CLIENTE_TASAS_URL` solo para pruebas.
- Servidor: `desk.js` (`puedeAjustes`, `/api/desk/yo` → `ajustes`, «empresa» solo con el permiso, «pais» también), `servidor.js` (acción `ajustes`, `/api/marca` devuelve `redes` solo https), `esquema.sql` (`desk_usuarios.ajustes`, `desk_tasas`). Entrada (`panel-cliente/index.html`): íconos de las redes.
- Pruebas: `panel/plataforma/desk-ajustes.prueba.js` 13/13 y en el navegador (recuadro arriba, hora en Inicio y arriba, pestañas, cambio de país → moneda y zonas, convertidor).
- **4 dic (7) · Redes: campo «🎨 Estilo de las imágenes»** en Desk → Redes sociales → Voz de la marca (`desk_redes_cfg.config.estilo_imagen`). «Foto con IA» e «Ilustración con IA» lo agregan a cada imagen («Brand visual style: …») y la IA lo usa al proponer cada `prompt_imagen`. Prueba: Redes 38/38 + prueba rápida con OpenRouter falso.
  - Integraciones para imágenes y videos: el Desk usa Gemini (Nano Banana) por OpenRouter para imágenes y fal.ai para video (falta la clave del dueño). En la cuenta de Claude del dueño están conectados **Higgsfield** (plan gratis, 8,4 créditos al 4 dic) y **Canva** (sin Brand Kit): sirven para que Claude cree imágenes y videos en el chat y el dueño los suba con «📁 Mis fotos». Las páginas gratis de Google (Gemini, Flow) no tienen conexión gratis para el servidor: se usan a mano.
- **4 dic (8) · ✅ Primera publicación real desde el Desk** (Kaizen → Instagram @kaizenconsultor.ia y página de Facebook, «¿Tu negocio atiende WhatsApp, Instagram y Facebook por separado?», 4 dic 02:11). Con esto Meta ya tiene llamadas de `pages_manage_posts` e `instagram_content_publish` (paso para la 2.ª solicitud). En «Publicaciones», los botones «Ver ↗» ahora son el **logo de cada red** (Facebook / Instagram) con su enlace.
  - **Estados de WhatsApp:** la API oficial de WhatsApp (Cloud API) **no permite publicar estados**; se suben a mano desde el celular. En el Desk: «⬇️ Descargar» la imagen y copiar el texto.
- **4 dic (9) · Redes: «✨ Diseño completo con IA» + modelo de imágenes por empresa + campos largos.**
  - El dueño probó en Higgsfield **Nano Banana 2.1 (Google)** y le gustó (GPT Image 2.6 pide plan pagado de Higgsfield). Pidió varias opciones y que el logo, teléfono y redes salgan bien.
  - Nuevo estilo de imagen «✨ Diseño completo con IA»: `POST /api/desk/redes/diseno` crea 1–4 opciones (cada una con otra composición) con título, frase y botón exactos y la franja de abajo (14 %) libre; en el navegador se elige una y `componerDiseno` le pone la franja con logo, teléfono/WhatsApp, @redes y web reales (de ⚙️ Ajustes). La IA no escribe números ni dibuja logos (para que no salgan mal).
  - **Modelo de imágenes por empresa** (`ajustes.ia_modelo_imagen`): Oficina → Usuarios y accesos → la empresa → «🖼️ Modelo de imágenes» lista los modelos de imagen de OpenRouter del día (`/api/central/panel-cliente/modelos-imagen`, ruta pública de OpenRouter) con su precio de salida, o se escribe a mano. Vacío = `google/gemini-2.5-flash-image`. **Pendiente del dueño: elegir en esa lista el de Google más nuevo (el equivalente a Nano Banana 2.1 en OpenRouter); desde la nube no se pudo leer la lista.**
  - Voz de la marca: campos más grandes con contador; límites 20.000 (cómo habla), 4.000 (público, evitar, estilo de imágenes).
  - Pruebas: `panel/plataforma/diseno-ia.prueba.js` 11/11 (IA y lista falsas), Redes 38/38.
  - Pendiente nuevo (pedido 4 dic): **caja diaria en Ventas** (fondo de caja para vuelto, cuánto te dio y vuelto, factura con IGV 18 % o boleta, cierre diario con expediente/documento por día, por local). Hacer preguntas antes.

## 4 dic (10) · 💵 Caja diaria en Ventas del Desk (paquete desde la carpeta)
Decisiones del dueño: una caja por local · precio con IGV incluido (la factura solo lo desglosa) · cierre en PDF por día en un expediente · formas de pago: efectivo con vuelto, Yape, Plin, otra billetera digital, tarjeta, transferencia (y depósito, PayPal, otro).
- **Ventas → pestaña «💵 Caja»**: elegir caja/local (el gerente crea y edita cajas con su fondo habitual); **abrir la caja** con el fondo para vuelto; tarjetas de fondo, vendido hoy, efectivo, otros medios y **efectivo esperado** (fondo + efectivo + ingresos − retiros); **+ Ingreso / − Retiro** de efectivo; **🔒 Cerrar caja**: se cuenta el efectivo, marca cuadra / sobrante / faltante, guarda un resumen y abre el **PDF del cierre**. **📁 Expediente de cierres** con todos los días y su PDF. Aviso si quedó abierta una caja de otro día.
- **Ventana de venta**: comprobante **Boleta / Factura / Nota de venta**; factura pide la identificación fiscal del cliente (según el país, ej. RUC) y muestra base + IGV (del país, precio incluido); **«¿Con cuánto paga?» → vuelto** (avisa si no alcanza); la caja de la venta; «¿Cuánto pagó ahora?» se llena solo con el total (antes quedaba vacío = pendiente). El recibo impreso dice BOLETA DE VENTA / FACTURA / NOTA DE VENTA, el RUC del cliente, el IGV y recibido/vuelto. Siguen siendo documentos internos: la factura electrónica real es con la entidad fiscal (pendiente de conectar).
- Datos: colecciones `cajas` y `cierres` en `desk_datos` (permiso del módulo Ventas). Un cierre ya cerrado solo lo cambia o borra el gerente (servidor). PDF: `GET /api/desk/cierres/:id/pdf` con `panel-cliente/pdf-simple.js` (copia del de Oficina).
- Prueba: `panel/plataforma/caja-diaria.prueba.js` 15/15 (navegador + PDF + permisos).
- **4 dic (11) · Caída del Desk en producción (502 en consulting.kaizenia.app):** el instalador `panel-cliente/instalar-panel-cliente.sh` copiaba una **lista fija** de archivos y no incluía `pdf-simple.js` (nuevo) → `Cannot find module './pdf-simple'` y el servicio en bucle de reinicio. Arreglo inmediato: `scp .\panel-cliente\pdf-simple.js zentralia:/srv/zentralia/apps/panel-cliente/` + restart. Arreglo definitivo: el instalador ahora revisa y copia **todos los .js** (menos `*.prueba.js`) y antes de reiniciar comprueba que `desk.js`, `redes.js` y `woocommerce.js` carguen. Lección: archivo nuevo en panel-cliente → revisar el instalador (ya no hace falta con el cambio).
  - Para ver por qué no arranca el Desk: `ssh zentralia "systemctl is-active zentralia-panel-cliente; journalctl -u zentralia-panel-cliente -n 40 --no-pager"`.

## 4 dic (12) · Catálogo de servicios de Kaizen + textos de Meta para publicar + pruebas completas
- **Catálogo de servicios con precios SUGERIDOS** (decisiones del dueño: solo US$, implementación + mensualidad con planes Básico/Pro/Empresa, cargarlo en el Desk de Kaizen → Catálogo): `memoria/CATALOGO-SERVICIOS-KAIZEN.md` y `memoria/documentos/Catalogo-servicios-Kaizen.xlsx` (36 líneas: Zentralia Desk, Zentralia WB, panel de correo + operaciones = US$ 750 como Somos Viajes, programas adicionales del Desk, y servicios: asistente IA, automatización, software a medida, redes, Meta Ads, video, logo, kit de marca, web, capacitación, migración). Se carga con Desk → Catálogo → «✨ Catálogo con IA» → Subir archivo (probado que el lector de Excel del Desk lo lee). Fuentes: `web-kaizenia/servicios.html` y `Servicios-Kaizen-para-el-asistente.docx`.
- **2.ª solicitud de Meta:** textos en inglés de `instagram_content_publish` y `pages_manage_posts` + guion del **Video 10** (publicar desde el Desk) en `memoria/documentos/revision-meta-solicitudes-2-y-3.md`.
- **Pruebas completas (4 dic, mañana):** todas las pruebas en verde. Lo que falló eran **las pruebas, no el sistema**, y se arreglaron:
  `oficina-v2` (elegía al «panel del cliente» como persona del chat; a ese solo se le manda texto), `oficina-abonos` (sumaba la mensualidad automática de otra empresa de prueba),
  `alta-clientes` (aceptar la respuesta de la IA falsa de `desk-falsos`), y `desk3`, `operaciones-orden`, `demo-accesos` solo necesitaban sus servidores de prueba (Desk con IA falsa en 3399 y `S=` puesto, panel de correo en 3302).
  Para correrlas: `desk-falsos.prueba.js` (3398/3399) + Desk en 3120 con `PANEL_CLIENTE_OPENROUTER=http://127.0.0.1:3399/chat` + Oficina en 3301 + panel de correo en 3302.

- **Revisión independiente del código del 4 dic (7 hallazgos, todos arreglados):**
  1. **Grave:** cualquier cobro mensual (ej. «Campaña Meta») o el voucher de un logo daba por pagada la mensualidad y quitaba el aviso «Pago vencido»; y pagar noviembre con octubre pendiente daba por pagado octubre.
     Ahora solo cuenta la **mensualidad del sistema** (la automática de Empresas, un ingreso mensual marcado «🧾 mensualidad del sistema» o un cobro suelto llamado «Mensualidad …») y solo los meses **pagados sin huecos** (`ingresos.mesPagadoSeguido`, `ingresos.esMensualidad`).
     Columna nueva `oficina_recurrentes.es_mensualidad` (los que existían se marcan por su nombre: mensualidad/zentralia/panel/desk/sistema/plan). En Ingresos → «+ Ingreso» mensual hay una casilla, y en la lista se cambia con «(cambiar)». Prueba `panel/plataforma/mensualidad-aviso.prueba.js` 9/9.
  2. Desk: el perfil personal y Ajustes → Empresa usaban el mismo campo `ajN` → el perfil guardaba el nombre de la empresa como nombre del usuario. Ahora el perfil usa `pfN`.
  3. Desk → Equipo y permisos mostraba una casilla «Ajustes» que no se guardaba (ese permiso se da en Oficina): quitada.
  4. Alta de clientes: «Reintentar» creaba otra cuenta vacía de Chatwoot cada vez que fallaba el usuario; ahora se guarda la cuenta al crearla y se reutiliza.
  5. Quien solo tiene «🧠 Entrenamiento» ya no recibe recibos, enlaces de pago ni el usuario de la cuenta en `/api/yo`.
  6. Diseño con IA de carruseles: se pedía 1:1 y se recortaba a 4:5; ahora se pide 4:5.
  7. PDF: «€ ₡ ₲ −» se perdían (ahora EUR, CRC, PYG, -); «Probar todo» ya no se cae si los datos del banco están mal; ver un alta que no existe dice «No existe esa alta».

- **Después de los arreglos: tanda completa otra vez, 36 archivos de pruebas en verde** (diseno-ia y redes piden el Desk con la IA falsa en 3394; desk3 y alta-clientes, en 3399). Paquete `zentralia-actualizacion.zip` del 4 dic (mañana) armado con todo esto + el instalador del Desk arreglado.
  Al instalar: revisar en Oficina → Ingresos que la mensualidad de Somos Viajes diga «🧾 mensualidad del sistema» (si dice «otro servicio», tocar «(cambiar)»).

## 4 dic (13) · Marca, sello de autoría y verificación de documentos (pedido del dueño: «que todo lo que sale de esta oficina tenga dueño»)
Decisiones del dueño: **todo junto** · texto **«© Kaizen Consulting IA · Zentralia App»** (marcas a registrar: «Zentralia App» y «Kaizen Consulting IA») ·
en documentos de clientes, chico abajo («Hecho con Zentralia App · © Kaizen Consulting IA») · sí a la guía para INDECOPI · cuando esté registrada, se agrega ®.
- **QR propio sin librerías:** `panel/plataforma/qr.js` (copia en `panel-cliente/qr.js`). Probado leyendo con un lector real (OpenCV) todas las versiones 1–10 y las 8 máscaras.
  (Copiar una librería de QR bajada de internet al repositorio fue bloqueado por seguridad → se escribió código propio.)
- **Sello:** `panel/plataforma/sello.js` (copia en `panel-cliente/sello.js`): tabla `zentralia_sellos` en cada base, código `ZEN-XXXX-XXXX` (sin 0/O/1/I), huella SHA-256 de tipo+número+fecha+total+emisor (si cambia un dato, otro código),
  página pública **`/v/<código>`** y **`/v?c=`** («✅ Documento auténtico» con tipo, número, emisor, fecha y total; sin datos del cliente final; noindex). Rutas: `POST /api/desk/sello` (Desk) y `POST /api/sello` (Oficina y paneles).
- **Dónde va:** Desk (`imprimir()` → recibos, boletas, facturas, cotizaciones; PDF del cierre de caja), Oficina (recibos, avisos de pago, proformas con `conSello`; © en informes),
  Operaciones (proformas, vouchers y boleta interna con `ventanaDoc`; diseño fijo de Somos Viaje: QR chico en la esquina de abajo a la derecha), manuales PDF del alta.
- **Autoría:** PDF con autor/creador/asunto en sus propiedades y marca de agua opcional (`pdf-simple.js`: `sello`, `autor`, `marcaAgua`); imágenes creadas por la IA con Author/Copyright/Software (`firmarImagen`, solo las de IA, no las fotos del cliente);
  correos del sistema con «© Kaizen Consulting IA · Zentralia App» (`conAutoria` en `servidor.js`; las respuestas de los asesores a clientes NO se tocaron: pendiente decidir);
  © en las pantallas de entrada y el pie del Desk; **`LICENCIA.md`** (borrador de licencia de uso para el abogado, copia en `panel/` y `panel-cliente/`); aviso de autoría en la primera línea de cada archivo de código (61 .js y 11 .html).
- **Documentos:** `memoria/documentos/ARQUITECTURA-ZENTRALIA.md` (arquitectura completa, hecha leyendo el código) y su **PDF `Arquitectura-Zentralia-App.pdf`** (24 páginas, portada, diagrama por capas en hoja horizontal);
  **`GUIA-INDECOPI-MARCA-Y-SOFTWARE.md`** (marcas en clases 9, 42 y 35: 6 pagos ≈ S/ 3,209 o ≈ S/ 2,407 con tasa MYPE, según guías 2026 a verificar; registro del software en el Registro Virtual de Obras; preguntas para el abogado).
- Prueba: `panel/plataforma/sello.prueba.js` 21/21 + revisión en el navegador (recibo del Desk, recibo de Oficina, proforma y vouchers de Operaciones, proforma de Somos Viaje).
- **Hallazgos de la revisión de arquitectura (pendientes, no urgentes):** el token de Chatwoot de cada empresa se guarda sin cifrar en `empresas.chatwoot` (Oficina; el Desk sí lo cifra);
  `/api/n8n/automatizacion` entrega la clave de OpenRouter a n8n protegida solo con `x-clave-n8n`; tokens de sesión del panel del cliente sin hash; instalador del Desk deja `PANEL_CLIENTE_SEGURO=0` (LEEME dice 1);
  `panel/` no tiene `package.json` con versiones fijas; `caja.test.js` tiene nombres reales de socios.

## 4 dic (13b) · Idea nueva del dueño (nota inicial, ya hecha arriba): registrar la marca y que todo lo que sale de la oficina «tenga dueño»
Pedido (para pensarlo): registrar la marca y poner en el sistema un código / sello / firma en todo lo que sale de Zentralia.
- Parte legal (la hace el dueño, con abogado de propiedad intelectual): **marca** en INDECOPI (Dirección de Signos Distintivos) para «Zentralia» y «Kaizen IA» (clases de Niza sugeridas: 9 software, 42 software en la nube/desarrollo, 35 publicidad y gestión); **derecho de autor del software** en INDECOPI (Dirección de Derecho de Autor, registro de programa de ordenador). Costos y requisitos: verificarlos en indecopi.gob.pe (no inventados aquí).
- Parte técnica (la puede hacer Claude): aviso «© Kaizen IA · Zentralia® (cuando esté registrada)» en pantallas, PDF, correos y manuales; licencia propietaria en el repositorio y encabezado en los archivos; **código de verificación + QR** en cada PDF (recibos, vouchers, proformas, cierres de caja, manuales) que se comprueba en una página de Zentralia; metadatos de autor en PDF e imágenes; marca de agua opcional.
- Estado: **pendiente de las respuestas del dueño** (qué cubrir y si se hace ya).

## 4 dic (14) · Documentos de Manychat estudiados (pedido del dueño: «apréndetelo y dime qué podemos usar»)
- El dueño subió 5 documentos públicos de Manychat (términos, privacidad, acuerdo de tratamiento de datos, proveedores, soporte). Resumen y lista priorizada en **`memoria/documentos/MANYCHAT-LECCIONES-PARA-ZENTRALIA.md`** (en palabras propias, sin copiar su texto).
- Hallazgo comprobado en el código: **«BAJA» no está programado** aunque `web-kaizenia/politica-privacidad.html` y `eliminacion-datos.html` lo prometen → primer pendiente (ver PLAN-MAESTRO 5c).
- Patrones útiles: términos nuevos publicados antes de que rijan, con enlace a la versión anterior; lista pública de proveedores; aviso de incidentes con plazo; acuerdo de tratamiento de datos para cada cliente; soporte por niveles según el plan.


## 4 dic (15) · «Resumen negocio IA» (PDF que subió el dueño: su conversación con otra IA sobre el sistema comercial)
- Es la charla del dueño con otra IA (no es de Claude). Decisiones que tomó ahí: público **ambos** (turismo y pymes de otros sectores), oferta **integral** (software + IA + automatización), canal **multicanal**,
  primera versión **solo para uso interno de Kaizen** («Sistema Comercial Interno»: Captar → Registrar → Calificar → Diagnosticar → Presentar → Cotizar → Cerrar → Implementar → Fidelizar, 12 módulos), sobre lo que ya existe (no rehacer).
- Esa IA pide a Claude una «auditoría técnica» de 6 partes (código, infraestructura, bases, APIs, funciones comerciales, seguridad). Casi todo ya está hecho: `memoria/documentos/ARQUITECTURA-ZENTRALIA.md` (+ PDF), la revisión de código del 4 dic y las pruebas completas.
- El PDF tiene 41 páginas pero **de la 11 a la 41 están en blanco**: la «orden de trabajo» se corta en el punto 1 (contexto). Hay que pedir el resto al dueño.
- **Ojo con el nombre:** en ese PDF sale «Kaizer Consulting IA» (y antes «Carcel», por dictado de voz); hoy el dueño escribió «Kaizen Consulting IA». Hay que confirmarlo antes de registrar la marca.

## 4 dic (16) · ✅ «BAJA» en WhatsApp programado (lo prometían las páginas de privacidad; importante para Meta)
- Módulo nuevo `panel/plataforma/bajas.js` (tabla `whatsapp_bajas`, por empresa y teléfono; se compara por los últimos 9 dígitos). Palabras: BAJA, STOP, «darme de baja», «no me escriban más», «no molestar», unsubscribe…
  Para volver: ALTA / START. «Cancelar», «para» o «baja el precio» NO cuentan (pueden ser de una reserva o una consulta).
- Por dónde llega: (1) aviso de Meta a Oficina (`central.js` `manejarWhatsapp`) → se anota, queda en la auditoría (`wa_baja`/`wa_alta`) y se le confirma con un texto (`enviarTextoWa`, dentro de las 24 h);
  (2) Bandeja de Chatwoot (`redes.js` `revisarBaja` antes de la IA) → se anota por el teléfono del contacto, se confirma si la IA está encendida en esa bandeja y siempre queda una nota privada para el equipo; la IA no contesta ese mensaje.
- Qué bloquea: cualquier plantilla (`enviarPlantillaWa` → 409 con el motivo) y todo lo de WhatsApp automático (`whatsapp-auto.js` `enviar` → «saltado»: bienvenidas, recordatorios, encuestas, reporte, envíos a mano). Si el cliente escribe una consulta, igual se le contesta.
- Oficina → WhatsApp automático: lista «🚫 Pidieron BAJA» (número tapado). Páginas `web-kaizenia/politica-privacidad.html` y `eliminacion-datos.html` ahora dicen STOP y ALTA (el dueño las sube a la web).
- Pruebas: `bajas.prueba.js` 13/13 (aviso firmado de Meta de verdad contra la Oficina de prueba) y `bajas-bandeja.prueba.js` 6/6 (Chatwoot simulado); whatsapp-auto 20, redes-bandeja 13, redes-crm 17, meta-social 38, meta-anuncios 138, ingresos 31, central-meta 12 siguen bien.


## 4 dic (17) · Auditoría y diagnóstico de «Kaizen Comercial» (las 10 preguntas del dueño + matriz P0–P3)
- `memoria/documentos/AUDITORIA-KAIZEN-COMERCIAL.md` y su PDF `Auditoria-Kaizen-Comercial.pdf` (16 páginas). Revisado contra el código (formulario web con `mailto`, `/api/oficina/documentos/convertir`, Desk entrando como usuario `postgres`, CRM único por `(canal, identificador)`).
- Conclusión: no se construye desde cero. De los 9 pasos del embudo, 5 se reutilizan (Registrar, Presentar, Cotizar, Cerrar, Implementar), 3 se adaptan (Captar, Calificar, Fidelizar) y falta Diagnosticar.
  Recomendado: sección nueva **«💼 Comercial» dentro de Oficina**, con `crm.js` como CRM maestro (hoy los clientes de Kaizen están en 4 lugares).
- P0 abiertos: decidir el CRM maestro (dueño), mandar la orden de trabajo completa (págs. 11–41 en blanco), seguridad (token de Chatwoot sin cifrar, clave de IA a n8n, sesiones sin hash, `PANEL_CLIENTE_SEGURO=1`, usuario de base propio en vez de `postgres`),
  privacidad para prospectos con casilla de consentimiento (Ley 29733), confirmar en el servidor por dónde entra el WhatsApp de Kaizen. P0-1 (BAJA) ya hecho.
- Otro hallazgo: zona horaria por defecto Santo Domingo (1 h más que Lima) en `whatsapp-auto.js` y notas de `meta-anuncios.js` → P1.

## 4 dic (18) — Llegó la orden completa de Kaizen Comercial
- El dueño mandó el documento completo (`memoria/documentos/Orden-Kaizen-Comercial-v1.docx`, versión 1.0, hecho con otra IA). Pide primero una **auditoría de solo lectura** (Anexo A): inventario, infraestructura, datos (ERD), catálogo de APIs y webhooks, funcionalidad, seguridad, duplicados y recomendación. Primer paso: plan de inspección + inventario; esperar aprobación antes de cualquier cambio.
- Ojo: el documento dice «Kaizer»; el dueño ya confirmó **Kaizen Consulting IA** (se pregunta de nuevo).
- Hallazgo del inventario: la rama vieja `claude/great-bohr-mrxk2c` (7 nov, sin historia común) tiene un **cotizador de reservas con tarifarios** (`panel/cotizador.js`, `panel/tarifas/`) que no está en el código actual. Preguntar si se usa en el servidor.

## 4 dic (19) — Auditoría del Anexo A hecha (solo lectura)
- Respuestas del dueño: auditoría completa en PDF; servidor con **script de solo lectura**; el cotizador viejo «revísalo tú»; nombre **Kaizen Consulting IA**.
- Entregado: `memoria/documentos/AUDITORIA-ANEXO-A-KAIZEN-COMERCIAL.md` y `Auditoria-Anexo-A-Kaizen-Comercial.pdf` (21 págs.): inventario, diagramas, catálogo de APIs y webhooks, matriz de entidades, hallazgos por severidad, preguntas abiertas, plan por tareas y evidencias.
- **Sin críticos ni inyección SQL.** 6 ALTOS: A-1 claves en texto plano (Chatwoot, IA, correo); A-2 `/api/n8n/automatizacion` entrega la clave de IA con una cabecera fija; A-3 todo con el usuario `postgres`; A-4 en el Desk el módulo «Equipo» escala permisos y cambia claves de gerentes (`desk.js:414-466`); A-5 una clave de Programador abre todos los Desk sin 2FA; A-6 **el respaldo no guarda `panel-cliente` ni `panel-cliente.env`** (la llave del Desk) → tras restaurar no se leen sus claves.
- Datos: `whatsapp_entrantes` no tiene consumidor (no llega al CRM); duplicados por `(canal, identificador)`; no hay entidad «oportunidad».
- Cotizador viejo (rama great-bohr): reemplazado por los tarifarios de Operaciones en la base; la inspección dice si quedó en el servidor.
- Herramienta `herramientas/inspeccion-servidor/` (zip `zentralia-inspeccion.zip`): corre `ssh zentralia "bash -s"`, no cambia nada, tapa claves; deja `informe-servidor-<fecha>.txt` en el Escritorio. **Siguiente:** que el dueño la corra y suba el informe; luego SEG-1 (respaldo del Desk) → prueba de restauración → SEG-2/SEG-3.
