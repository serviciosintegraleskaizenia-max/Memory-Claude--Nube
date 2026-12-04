# Lo que aprendemos de Manychat para Zentralia

> Hecho el 4 de diciembre de 2026 a pedido del dueño («apréndetelo y dime qué podemos usar»), leyendo completos los 5 documentos
> públicos de Manychat que subió (ver §5). Es un **resumen con nuestras palabras**: no se copió su texto (tiene derechos de autor).
> Manychat es un competidor y una referencia (automatiza Instagram, WhatsApp, Messenger, TikTok, SMS y correo para negocios).
> **No es asesoría legal.** Todo lo legal de aquí (contratos, plazos, leyes de Perú) lo confirma el abogado antes de publicarlo.

---

## 1. Qué es cada documento

### 1.1 Cómo pedir soporte («How to get support from Manychat», actualizado el 2 nov 2026)
Explica los caminos de ayuda, en este orden: (1) **centro de ayuda** con artículos y buscador con IA, (2) **bot de IA** que responde
y guía para resolver problemas, (3) **comunidad** de usuarios, (4) **tickets** con el equipo humano, solo en planes pagados.
- **Por plan:** Gratis = solo autoservicio (centro de ayuda, comunidad, bot). Essential y Pro = además tickets. Business y Advanced =
  tickets **con prioridad** (la prioridad es solo en la *primera* respuesta). **No publican tiempos de respuesta en horas.**
- **No hay teléfono, ni chat en vivo con personas, ni correo de soporte.** El ticket se crea *desde el bot de IA* (el cliente le
  pide «pásame con una persona», el bot pide detalles y crea el ticket) y la respuesta llega **por correo**.
- Piden: qué intentabas hacer, qué falló y los mensajes de error, para no tener que preguntar de nuevo.
- Si el cliente **no puede entrar a su cuenta**, hay un formulario aparte.
- El pie de página tiene enlaces a **«Status page»** (estado del servicio) y **«Changelog»** (registro de cambios).

### 1.2 Lista de proveedores y subencargados («Service Providers», vigente desde el 2 dic 2026)
Una página pública con **tres tablas** (nombre, para qué, país):
- **Subencargados del servicio** (los que tocan los datos de los clientes de sus clientes): AWS (servidores), Rollbar y Sentry
  (errores), Snowflake (almacén de datos), Twilio (SMS y correo), Microsoft (registros y nube de IA), OpenAI (IA generativa),
  Stream.io (historial del chat de su asistente de IA «Icon»). Todos en EE. UU.
- Aclara que las integraciones que **conecta el propio cliente** (Facebook, Instagram, Stripe, PayPal) son encargados *del cliente*,
  no de Manychat.
- **Proveedores propios** (para su empresa, no para el servicio): unos 27, por ejemplo Google, Intercom (su agente de soporte con IA),
  Stripe (cobros), Mailchimp, Zoom, Usercentrics (consentimiento de cookies), **Meta** (inicio de sesión), TikTok, **Cloudflare**,
  OpenAI, **Anthropic**, PostHog, Datadog, Grafana, Typeform.
- **Empresas del grupo:** EE. UU., Armenia, España, Países Bajos, Brasil y Reino Unido.

### 1.3 Política de privacidad («Manychat Privacy Policy», vigente desde el 2 dic 2026)
- Distingue **dos papeles**: datos que usa *para sí misma* (sus clientes, visitantes de la web, boletín, eventos) y datos que procesa
  *por encargo* del cliente (los «suscriptores» del negocio). Para estos últimos remite al acuerdo de tratamiento (§1.4).
- Dice qué datos recoge (cuenta, últimos 4 dígitos de la tarjeta, registros técnicos, cookies, contenido del cliente) y **pide no
  cargar datos sensibles** (salud, religión, biometría, etc.).
- **No vende datos.** Puede usar el contenido de clientes **anonimizado** para mejorar el producto.
- **IA:** su asistente «Icon» toma chats, perfil y contenido de redes del cliente y, **con su permiso**, los envía a Microsoft (Azure
  OpenAI) y OpenAI; dice que esos proveedores **se comprometieron a no entrenar sus modelos** con esos datos.
- **Anuncios:** comparte correos solo en forma de huella (SHA-256), nunca el correo en claro.
- **Derechos:** quien escribe a un negocio debe pedir primero al negocio, no a Manychat. Para California: acuse en 10 días hábiles,
  respuesta en 45 días (ampliable a 90).
- **Conservación:** mientras dure el contrato; al cerrar la cuenta (a pedido o por inactividad) borra o anonimiza, salvo obligación
  legal. En Brasil guarda registros de acceso 6 meses.
- **Menores de 18:** no pueden usar el servicio. **Seguridad:** no promete 100 %; si hay una filtración que ponga en riesgo a las
  personas, avisa «sin demora indebida» con qué pasó, qué hicieron y cómo evitarán que se repita.
- **Cambios:** muestra la fecha de vigencia arriba, enlace a la **versión anterior** y avisa antes de que entre en vigor.

### 1.4 Acuerdo de tratamiento de datos («Data Processing Addendum», versión que rige desde el 16 dic 2026)
Es el contrato entre Manychat y cada negocio sobre los datos de los clientes del negocio. Forma parte de los términos de servicio.
- **Papeles:** Manychat es *encargado* para el contenido del cliente (conversaciones, perfiles de los contactos) y *responsable* para
  los datos de la cuenta (facturación, contacto). Solo procesa según las instrucciones del cliente; el cliente, al aceptar, le
  autoriza a proteger contra spam y fraude y a usar datos anonimizados.
- **El negocio** debe tener el consentimiento de sus contactos y **avisarles que usa Manychat**; si no, responde él.
- **Subencargados:** lista pública; aviso **10 días antes** de sumar uno nuevo (a quien se suscribe a los avisos); el cliente puede
  oponerse en **5 días**; si no se ponen de acuerdo, el cliente puede irse, **sin reembolso**.
- **Seguridad:** certificación ISO 27001 e informe SOC 2 tipo 2 con auditoría anual; da un resumen a pedido; responde un cuestionario
  de seguridad del cliente **una vez al año**.
- **Filtración de datos:** avisa al cliente **a más tardar en 52 horas** (así figura) cuando la filtración es grave y toca datos
  sensibles, de menores, financieros, de acceso o a gran escala. Avisar a la autoridad y a las personas le toca **al cliente**.
- **Derechos de las personas:** ayuda al cliente; si una persona le pide directo «dejar de recibir mensajes» o «borrar mis datos»,
  el cliente lo autoriza a hacerlo.
- **Al terminar:** borra o devuelve los datos a pedido del cliente (salvo lo que la ley obligue a guardar).
- **Anexo de seguridad** (lista concreta): acceso mínimo necesario, doble verificación para entrar a producción, se corta el acceso
  del personal el mismo día que se va, cifrado en tránsito y en reposo, servidores en AWS Frankfurt, prueba de intrusión anual,
  copias de seguridad redundantes, plan de recuperación, ambientes de prueba y producción separados, control de cambios, capacitación
  anual y verificación de antecedentes del personal.
- **Anexo internacional:** reglas para California, Brasil y Europa/Reino Unido/Suiza (cláusulas tipo europeas).

### 1.5 Términos de servicio («Terms of Service», versión que rige desde el 16 dic 2026)
- **Incorpora** la privacidad, el acuerdo de datos y una **política de uso aceptable** aparte; las funciones de **IA** tienen
  **términos complementarios propios** (no venían en lo que se subió) que mandan sobre la IA.
- **Agencias:** si una agencia arma la cuenta para un negocio, el **negocio es el dueño** de la cuenta y debe figurar como
  administrador en sus páginas de Facebook, Instagram y WhatsApp; la agencia conserva los derechos sobre los flujos y plantillas
  que diseñó.
- **Mensajes (SMS, correo, chat):** el negocio necesita **consentimiento previo**, debe guardar **prueba del consentimiento** y
  entregarla si se la piden, debe identificarse y dar forma de darse de baja, y **no escribir a quien respondió «STOP»**.
- **Usos prohibidos** (21): ilegal, acoso, engaño, virus, spam, suplantación, abusar de pruebas gratis, raspar datos,
  descompilar, y **violar las políticas de Facebook, Instagram, WhatsApp o Telegram**. Detectan con sistemas automáticos y revisión
  humana. Pueden limitar a quien perjudique a otros usuarios o a plataformas socias como Meta.
- **Cobro:** por pasarela externa, en dólares sin impuestos, se cobra el **periodo completo**; si la tarjeta falla, **suspenden**;
  **reembolso solo** si Manychat deja de dar el servicio por un motivo no previsto, o según reglas publicadas. Pruebas gratis que
  pasan a pago automático si no se cancelan. **Monedero prepago:** el saldo se usa en 1 año.
- **Pagos dentro del chat:** el negocio responde por impuestos, comprobantes, contracargos y lo que vende; Manychat puede apagar el
  bot ante actividad sospechosa.
- **Fin y suspensión:** cualquiera de las partes puede terminar; el cliente borra su cuenta desde el producto; si lo expulsan no
  puede abrir otra; tras cerrar, los datos se borran y **no se recuperan**. **Inactividad de 18 meses** → aviso por correo → **30 días**
  para responder → cierre y borrado.
- **Cuentas de terceros:** el cliente puede desconectar Facebook/Instagram/WhatsApp cuando quiera; si Meta corta el acceso, ese
  contenido deja de verse.
- **Programa de desarrolladores** (API): las integraciones deben tener su propia política de privacidad y pasar revisión.
- **Responsabilidad máxima:** lo menor entre lo pagado en los **últimos 6 meses** y **US$ 100**. Servicio «tal cual».
- **Disputas:** primero reclamo por soporte y **30 días** de negociación; luego arbitraje en San Francisco con ley de California
  (Brasil se rige por su ley de consumo). Pueden cambiar los términos; **seguir usando = aceptar**.

---

## 2. Lo que aprendemos (patrones de un sistema como el nuestro)

1. **Un paquete legal de 5 piezas, conectadas entre sí:** términos de servicio + política de privacidad + acuerdo de tratamiento de
   datos para los negocios + lista pública de proveedores + política de uso aceptable. Cada una con fecha de vigencia y versión anterior.
2. **Dejar claro el doble papel:** con los datos de nuestros clientes (empresas) somos *responsables*; con los datos de los clientes de
   ellos somos *encargados* y solo hacemos lo que el servicio necesita.
3. **La responsabilidad del consentimiento es del negocio**, pero el sistema le ayuda: guarda pruebas del permiso y respeta la baja.
4. **La IA se declara:** qué datos van a qué proveedor, con qué permiso, y si el proveedor entrena o no con ellos.
5. **Plazos escritos y números concretos:** aviso de nuevos proveedores, aviso de filtraciones, inactividad, borrado, respuestas.
6. **Soporte ordenado por niveles:** primero autoservicio e IA, después persona; el ticket nace con toda la información necesaria.
7. **Transparencia pública:** estado del servicio y registro de cambios a la vista.
8. **Reglas de suspensión y de dinero escritas antes del problema** (falta de pago, abuso, reembolsos, saldo prepago).
9. **Medidas de seguridad descritas en una lista concreta**, sin prometer lo imposible («no hay sistema 100 % seguro»).
10. **Las políticas de Meta son parte del contrato:** violarlas es causa de suspensión, porque pone en riesgo a todos.

---

## 3. Qué podemos usar en Zentralia (priorizado)

Lo que ya tenemos (punto de partida): `web-kaizenia/terminos.html`, `politica-privacidad.html` y `eliminacion-datos.html` (21 nov,
cortas, ya citan la Ley 29733 y ya dicen que la IA puede equivocarse), `LICENCIA.md` (borrador), cuentas con estado «suspendida» y
motivo (`panel-cliente/servidor.js`), descarga de datos en el Desk (`EXPORTAR` en `panel-cliente/desk.html`), modo «nota privada» de la
IA por defecto en la Bandeja (`panel/plataforma/redes.js`), cifrado y respaldos cifrados (arquitectura §3.6 y §5.3).

### Prioridad ALTA (antes de vender a más empresas y para la revisión de Meta)

**A1. Respetar la «BAJA» de verdad en WhatsApp.**
- Qué: lista de «no escribir más» por empresa. Si un contacto responde BAJA/STOP/«no me escriban», se marca solo y ningún envío
  automático ni plantilla de marketing le vuelve a salir; botón para marcarlo a mano en la Bandeja; queda en la auditoría.
- Por qué: Manychat obliga a respetar el «STOP» y a guardar prueba de consentimiento. **Nuestra política de privacidad y la página de
  eliminación ya prometen «responde BAJA», pero en el código no encontré nada que lo procese** (`panel/plataforma/whatsapp-auto.js`
  manda bienvenida, encuesta y «retomar conversación», que son de marketing).
- Dónde: `whatsapp-auto.js`, webhook de `central.js`, Bandeja del Desk. Quién: **Claude** (código y pruebas).

**A2. Acuerdo de tratamiento de datos (encargo de tratamiento) para cada empresa cliente.**
- Qué: un anexo al contrato que diga: Kaizen es encargado de los datos de los clientes de la empresa; solo los usa para el servicio;
  lista de proveedores (A4); medidas de seguridad (A6); aviso de incidentes (A5); ayuda con pedidos de las personas; borrado o
  devolución al terminar (plazo a definir, p. ej. 30 días); la empresa avisa a sus clientes que usa Zentralia y tiene su consentimiento.
- Por qué: es la pieza central de Manychat (§1.4) y hoy no la tenemos. Nuestra `LICENCIA.md` §4 ya dice «los datos son del cliente».
- Dónde: nueva página `web-kaizenia/encargo-datos.html` + anexo del contrato; registrar la aceptación en el alta (A8).
- Quién: **Claude** hace el borrador en español sencillo; **el abogado** lo adapta a la Ley 29733; **el dueño** lo firma con cada cliente.

**A3. Términos y privacidad, versión 2.**
- Qué (términos): incorporar privacidad + encargo + uso aceptable; cobro y reembolsos (A10); suspensión (M4); inactividad y borrado
  (M3); agencias y dueños de cuentas de Meta (M6); sección de IA (A7); cambios avisados con fecha futura de vigencia.
- Qué (privacidad): separar «datos de nuestros clientes» y «datos de los clientes de ellos»; **completar la lista de con quién se
  comparte** (hoy solo dice Meta y OpenRouter; faltan fal.ai, Cloudflare, Microsoft y la copia cifrada en Google Drive); pedir no
  cargar datos sensibles; menores; incidentes; plazos de respuesta; enlace a la versión anterior.
- Por qué: Meta revisa que la política de privacidad explique de verdad qué se hace con los datos de sus usuarios; estar completos
  ayuda a la revisión. Dónde: `web-kaizenia/terminos.html` y `politica-privacidad.html`. Quién: **Claude** borrador, **abogado** revisa.

**A4. Página pública «Proveedores que usamos» (subencargados).**
- Qué: tabla con nombre, para qué y país, en dos grupos, como Manychat. Lista real según `ARQUITECTURA-ZENTRALIA.md` §7:
  - Tocan datos de los clientes de nuestros clientes: **Meta** (WhatsApp, Instagram, Messenger; EE. UU.), **OpenRouter** y los modelos
    de IA a los que nos conecta (texto e imágenes; EE. UU.), **fal.ai** (video con IA; EE. UU.), **Cloudflare** (túnel por donde pasa
    el tráfico; EE. UU.), **Microsoft 365** (correo del panel de correo), **Google Drive** (solo copia de respaldo *cifrada*),
    el **servidor** donde corre todo (proveedor y país: **completar**, no está en el repositorio).
  - Conectados por la propia empresa (encargados de ella): WooCommerce, su buzón IMAP/SMTP, Mapbox.
  - Sin datos personales: tipo de cambio (open.er-api.com), datos de vuelos (AeroDataBox, FlightAware, OpenSky), OpenStreetMap.
  - **Chatwoot y n8n** son programas que corren en nuestro servidor, no empresas externas (confirmar que no usamos su versión en la nube).
- Agregar el compromiso de avisar con X días (Manychat: 10) antes de sumar un proveedor nuevo.
- Dónde: `web-kaizenia/proveedores.html`, enlazada desde privacidad y encargo. Quién: **Claude**; **el dueño** completa el servidor.

**A5. Procedimiento de incidentes de seguridad.**
- Qué: qué cuenta como incidente; quién decide; aviso a la empresa afectada en un plazo fijo (propuesta: **48 horas**, que además
  coincidiría con lo que pediría la autoridad peruana, ver §4); modelo de correo (qué pasó, qué datos, qué hicimos, qué debe hacer la
  empresa); registro de incidentes en Oficina.
- Por qué: Manychat se compromete a 52 horas y a un contenido mínimo del aviso. Dónde: `memoria/` (procedimiento) + sección en Oficina.
- Quién: **Claude** redacta; **dueño** y **abogado** fijan el plazo.

**A6. Anexo de medidas de seguridad, honesto — y cerrar antes los pendientes.**
- Qué: lista de lo que **sí** hacemos (AES-256-GCM para claves, contraseñas con bcrypt/scrypt, doble verificación para Programador y
  Gerencia, bloqueo tras intentos fallidos, respaldo diario cifrado fuera del servidor, túnel de Cloudflare sin puertos abiertos,
  auditoría, sesiones que vencen). **Sin** prometer ISO 27001 ni SOC 2 (no los tenemos).
- Antes de publicarlo, cerrar los hallazgos del 4 dic (`MEMORIA-PROYECTO.md`): token de Chatwoot sin cifrar en Oficina, tokens de
  sesión del panel del cliente sin hash, `PANEL_CLIENTE_SEGURO=0`, clave de OpenRouter que se entrega a n8n.
- Quién: **Claude** (código y texto); **dueño** confirma lo del servidor.

**A7. Avisos de IA claros, en la pantalla y en los términos.**
- Qué: etiqueta «Sugerido por IA — revisa antes de enviar» en Bandeja, comentarios, publicaciones y catálogo; mantener «nota privada»
  como modo por defecto; en los términos: la IA puede equivocarse, la empresa revisa y responde por lo que envía, qué datos van a la IA
  y que no se usan para entrenar **solo si lo verificamos** (configurar en OpenRouter que solo use proveedores que no entrenan con los
  datos, y comprobarlo); prohibido usar la IA para decisiones automáticas que afecten derechos de las personas.
- Por qué: Manychat tiene términos de IA aparte y declara el «no entrenar». Quién: **Claude** (pantallas y texto) + **dueño** (OpenRouter).

**A8. Registrar quién aceptó qué versión.**
- Qué: guardar empresa, usuario, fecha y versión de términos/privacidad/encargo aceptados (en el alta y cuando cambien); aviso en el
  Desk «Actualizamos los términos, rigen desde el …» con enlace a la versión anterior.
- Por qué: Manychat publica la versión nueva con fecha futura (estos documentos, descargados el 4 dic, rigen desde el 16 dic).
  Mejor una aceptación activa que «seguir usando = aceptar». Dónde: `panel/plataforma/alta-clientes.js`, entrada del Desk. Quién: **Claude**.

**A9. Política de uso aceptable (Meta y WhatsApp incluidos).**
- Qué: página corta: no spam; escribir solo a quien dio permiso o escribió primero; respetar la baja; plantillas aprobadas por Meta
  fuera de la ventana de 24 horas de WhatsApp (regla de Meta, **no aparece en estos documentos de Manychat**); no datos sensibles; nada
  ilegal, engañoso ni suplantación; no compartir accesos; suspensión si se pone en riesgo el número o la página.
- Dónde: `web-kaizenia/uso-aceptable.html`, enlazada desde términos. Quién: **Claude** + **abogado**.

**A10. Reglas de cobro y reembolso por escrito.**
- Qué: precios en soles con IGV; cobro por mes completo; días de gracia y aviso antes de suspender por falta de pago; cuándo hay
  reembolso (p. ej. si Kaizen deja de dar el servicio); qué pasa con créditos de IA o video que se paguen por adelantado.
- Dónde: términos + pantalla de cobros de Oficina (`memoria/PLAN-CAJA.md`). Quién: **dueño** decide, **abogado** revisa, **Claude** escribe.

### Prioridad MEDIA

**M1. Soporte por niveles con ticket bien armado.**
- Qué: botón «Ayuda» en el Desk y en el panel que abre un formulario corto: qué intentabas hacer, qué pasó, mensaje de error, captura,
  pantalla y usuario (se llena solo). Llega a Oficina como ticket con número y estado. Canales y tiempos por plan, escritos y
  publicados (que el dueño elija tiempos que pueda cumplir), y un camino aparte «no puedo entrar».
- Diferencia a nuestro favor: Manychat **no** da teléfono, chat humano ni correo; para negocios pequeños de Perú el WhatsApp de soporte
  es una ventaja — mantenerlo, pero ordenado por ticket. Dónde: «Chat con Kaizen» ya existe (`mensajes_kaizen`); ampliarlo.
- Quién: **dueño** define niveles y tiempos; **Claude** construye.

**M2. Asistente de ayuda con IA (primer nivel).**
- Qué: un asistente entrenado con nuestros manuales (los del alta) y con la base de conocimiento (`conocimiento.js`), que responde
  «cómo hago…» y, si no puede, crea el ticket de M1 con lo conversado. Quién: **Claude**.

**M3. Conservación, exportación y borrado.**
- Qué: tabla de plazos por tipo de dato (conversaciones, contactos, ventas, comprobantes que SUNAT pide guardar, registros);
  inactividad (hoy decimos 12 meses; Manychat usa 18 meses + aviso + 30 días): **avisar antes de borrar**; botón «Descargar todos mis
  datos» (ZIP) para el gerente; borrado al terminar el contrato en un plazo fijo; herramienta en Oficina «borrar a esta persona» que
  busque en Desk, Chatwoot y Oficina (la página de eliminación ya lo promete). Quién: **dueño** fija plazos, **Claude** construye.

**M4. Suspensión escalonada.**
- Qué: motivos escritos (falta de pago, spam o abuso, riesgo para la cuenta de Meta, orden legal); pasos: aviso → plazo → solo lectura
  con exportación → suspensión total → cierre; el motivo ya se muestra (`motivo_suspension`). Que en suspensión por falta de pago la
  empresa pueda **ver y descargar** sus datos. Quién: **dueño** decide, **Claude** implementa.

**M5. Página de estado del servicio y registro de cambios.**
- Qué: página simple (p. ej. `estado.kaizenia.app`) en verde/amarillo/rojo para Oficina, Desk, Bandeja/Chatwoot, n8n y conexión con
  Meta; y «Novedades» con los cambios para clientes, en lenguaje simple (sale de `MEMORIA-PROYECTO.md`). Quién: **Claude**.

**M6. Quién es dueño de qué cuando Kaizen arma la cuenta (como las «agencias» de Manychat).**
- Qué: escribir que la página de Facebook, el Instagram y el número de WhatsApp son **de la empresa** y ella debe ser administradora;
  Kaizen entra como socio y se retira al terminar; los prompts, flujos y plantillas que hizo Kaizen son de Kaizen (coincide con
  `LICENCIA.md` §1) y los datos son de la empresa. Ayuda también con la verificación de negocio en Meta. Quién: **abogado** + **Claude**.

**M7. Aviso de nuevos proveedores y cuestionario de seguridad.** Lista de correo para avisar cambios de proveedores (A4) y una
respuesta estándar al cuestionario de seguridad de clientes grandes, una vez al año. Quién: **Claude**.

### Prioridad BAJA (ideas de producto que aparecen en los documentos)
Los documentos son legales y de soporte: **no describen** palabras clave que disparan respuestas, plantillas listas ni «herramientas
de crecimiento»; eso habría que estudiarlo en otras fuentes. Lo que sí mencionan:
- **B1. Cobrar dentro del chat** («pagos en el bot»): se conecta con nuestra idea de **enlace de pago** (plantilla `enlace_pago` ya
  existe). Si se hace, escribir que la empresa responde por comprobantes, contracargos y lo que vende.
- **B2. Envíos programados** («broadcast planificado»): campañas a contactos **con permiso**, respetando A1.
- **B3. Asistente que crea ideas, contenido y automatizaciones** a partir de chats y redes (su «Icon»): parecido a nuestras Redes con IA
  del Desk; podríamos sugerir publicaciones a partir de las preguntas frecuentes de la Bandeja.
- **B4. Página pública de perfil con métricas de redes** («Media Kit Builder», solo en el pie): ficha pública del negocio.
- **B5. Programa de agencias y referidos** (agencias, afiliados): que otros vendan Zentralia con comisión.
- **B6. API para desarrolladores con reglas** (ya tenemos `/api/v1` de solo lectura): términos de uso de la API.
- **B7. Monedero prepago** para créditos de IA o video (fal.ai), con vencimiento y aviso.
- **B8. Revisión automática contra spam y fraude** del contenido que se envía. **B9. TikTok** (ya está «al final» en `CLAUDE.md`).
- **B10.** Si se agrega analítica a kaizenia.app: aviso de cookies.

---

## 4. Diferencias importantes (dónde lo de Manychat no nos sirve tal cual)

- **Ley aplicable:** Manychat escribe para EE. UU. (California), Europa (GDPR) y Brasil (LGPD). Nosotros: **Ley N.° 29733** de Protección
  de Datos Personales y su reglamento. Según lo que conozco (**el abogado debe confirmar**): el reglamento nuevo (D.S. 016-2024-JUS)
  pide avisar a la autoridad (ANPD) de incidentes graves en unas **48 horas**, pide inscribir los bancos de datos en el registro
  nacional, regula el **flujo transfronterizo** (nuestros proveedores están en EE. UU.: hay que informarlo) y fija plazos para los
  derechos ARCO. También revisar la ley peruana de correo comercial no solicitado (Ley 28493) y si aplica el Libro de Reclamaciones.
- **Arbitraje en San Francisco y ley de California:** no aplica. Nuestros términos ya dicen ley peruana y tribunales de Chiclayo.
- **Tope de responsabilidad de US$ 100:** muy duro para nuestro mercado; el nuestro (lo pagado el último mes) es más razonable.
  El abogado decide si se ajusta.
- **Moneda e impuestos:** ellos cobran en dólares sin impuestos; nosotros en soles con IGV y comprobante de SUNAT.
- **Certificaciones ISO 27001 / SOC 2 y servidores en Frankfurt:** no las tenemos; **no copiarlas**. Describir lo que de verdad hacemos.
- **Soporte sin personas:** para nuestros clientes la atención humana y por WhatsApp es parte del valor; ordenarla, no quitarla.
- **«Seguir usando = aceptar»:** preferimos aceptación activa y registrada (A8).
- **Reembolsos casi nunca y borrado sin recuperación:** podemos ser más flexibles y dar un plazo para descargar los datos antes de borrar.
- **Menores de 18:** ellos los excluyen del servicio; nuestras empresas sí pueden atender a menores (p. ej. viajes familiares): el
  abogado define qué decir sobre datos de menores que lleguen por chat.

---

## 5. Fuentes (subidas por el dueño el 4 dic 2026; PDF impresos de las páginas públicas de Manychat)
1. «Data Processing Addendum | Manychat» (26 páginas; vigencia indicada: 16 dic 2026).
2. «How to get support from Manychat – Manychat Help Center» (actualizado el 2 nov 2026).
3. «Manychat Privacy Policy | Manychat» (18 páginas; vigencia: 2 dic 2026).
4. «Service Providers | Manychat» («Manychat's Service Providers, Sub-Processors and Affiliates»; vigencia: 2 dic 2026).
5. «Manychat, inc. - Terms of Service» (32 páginas; vigencia indicada: 16 dic 2026).
No incluidos (se mencionan pero no se subieron): términos complementarios de IA, política de uso aceptable, aviso de cookies y
anexo de la Ley de Datos de la UE de Manychat.
