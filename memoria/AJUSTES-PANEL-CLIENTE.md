# Ajustes del dueño al panel de cada empresa (maqueta del 2 dic)

Maqueta: `maquetas/zentralia-panel-cliente.html` (https://claude.ai/artifact/HDuPxXxxCnqHxkuv5AyRZU).
Aquí se anota TODO lo que pida el dueño sobre este panel, en orden, antes de programarlo. Se entrega en **un solo paquete**.

## Respuestas del dueño (2 dic)
1. **Le gustó**: «está muy completo». Hay detalles (llegan en su feedback por nota de voz).
   - **Ponerle nombre propio** al panel: es **100 % de Zentralia** (propuestas en el chat; falta que elija).
   - **Enlace con Oficina**: cobranza y mensualidad; los **avisos de pago le llegan al cliente dentro de este panel**.
   - **Mucho control desde Oficina**: deshabilitar, **poner en pausa**, administrar la IA de cada empresa.
   - **Acceso total de Kaizen** para mantenimiento y asesoría (usuario de mantenimiento: misma clave en todas, entrar con 1 clic, oculto).
   - **Clases en vivo y manuales** de todo lo que se hace en el panel (ayuda dentro del panel).
2. **Panel del gerente = copiar la pestaña «Control» de Operaciones** (no crear otra): la misma vista de qué hizo cada
   trabajador, **top 5 / top 3, mejores del mes**, tiempos, etc. Código de referencia: `vControl()` en `panel/operaciones.html`
   y `/api/op/tiempos-reserva` en `panel/plataforma/operaciones.js`.
3. Todo se anota aquí antes de programar. ✔

## Feedback detallado (2 dic, por voz, viendo la maqueta)
- **F1. Botón «Inicio» (Home) arriba de Bandeja**: resumen de TODO en tarjetas («burbujas cuadradas») que se pueden **mover y
  dejar fijas** donde uno quiera. Una por cada parte: Bandeja, Clientes (CRM), Calendario, Ventas, Inventario, Compras y
  proveedores, Gastos/pagos/capital, Impuestos, Panel del gerente, Reportes, Equipo y permisos, Módulos del negocio, IA.
  Parecido al Inicio de Oficina pero **mejor** (el de Oficina no funciona muy bien).
- **F2. Notificaciones arriba** (campanita): le gustó; ahí se ven avisos, comentarios y todo lo que llega.
- **F3. Menú del usuario** (donde dice «Christian Mundaray · Gerente»): cambiar **foto o logo**, **nombre**, **cargo**,
  **cambiar contraseña**, **cerrar sesión** y **cambiar de usuario**.
- **F4. Chat interno entre trabajadores**: botón al lado de la campanita, **igual al chat del panel de correo** (Somos Viajes).
- **F5. Filtros de canal con el logotipo de cada red** (WhatsApp, Instagram, Messenger, Web).
- **F6. En cada conversación, un botón para encender o apagar la IA** (que responda la IA o pasar a un humano).
- **F7. «Abrir cliente»**: editar todos los datos del cliente y **agregar más** (dirección, etc.): CRM más amplio.
- **F8. Nuevo módulo «Catálogo»**: los productos o servicios que vende, editarlos y **subir o tomar foto** de cada uno.
- Le gustó: la parte de arriba, el chat, respuestas rápidas, sugerencia de la IA, la ficha al lado para crear citas.
- **F9. Etapas del CRM personalizables**: agregar más etapas, ponerles **nombre y color** (cada columna con su fondo de color),
  reordenarlas. Las tarjetas de clientes se **arrastran** de una etapa a otra y el cambio se guarda solo
  (ej.: Valeria Torres de «Nuevo» a «Interesado»).
- **F10. «Todos los clientes» plegable o en su propia pestañita** dentro de Clientes (CRM): con **buscador rápido** por
  cualquier nombre, **ordenar** por fecha/tiempo y **filtrar por etapa** (interesado, cotización, vendido…), y **descargar a Excel**.
  Ahí también se agregan clientes nuevos.
- **F11. Saludo en Inicio** según quien entra y la hora: «Buenos días / Buenas tardes / Buenas noches, Nombre Apellido»
  (ej.: Christian Mundaray, Zaida, Araceli). **Muy importante.**
- **F12. Calendario y citas, todo editable**: agregar citas directo en cada día, elegir **hora, motivo y color** de cada cita
  (y cambiarlo). Las listas (próximas citas, etc.) **plegables con flechita** para no ocupar espacio.
- **F13. Ventas separadas de Cotizaciones**: dentro de Ventas una parte aparte de **Cotizaciones** (= presupuesto, proforma,
  propuesta) que **no suma** a lo vendido ni a lo por cobrar; la cotización **se cierra al convertirla en venta**.
  **Venta pagada** genera **boleta/recibo** con forma de pago y banco donde se pagó (como la administración de Oficina).
  **Abonos** también: lo abonado suma al **capital**.
- **F14. Todo exportable**: inventario, ventas, compras, gastos y pagos con salida a **Excel y PDF imprimible**, con **logo y pie
  de página de la empresa** (igual que el recibo), y editable antes de sacarlo.
- **F15. Buscador en Inventario** (y en ventas/compras): por **número de factura, código, recibo, categoría, producto o cliente**;
  elegir qué columnas ver cuando crezca el inventario.
- **F16. Inventario y Compras plegables** (flechita) y **por mes**, como un **libro** que entienda cualquier administrador o contador.
- **F17. Compras**: la orden de compra está bien («por recibir» → «recibida»); al recibirla **suma a las compras** del resumen.
- **F18. Pantalla principal «Negocio»** (como el Inicio, pero del negocio): resumen y acceso a **ventas, inventario, compras,
  gastos, pagos y capital** en una sola pantalla.
- **F19. Gastos separados por tipo**: **fijos/mensuales** (alquiler, servicios), **pago a proveedores**, **pago a trabajadores
  (nómina)** y otros gastos de la empresa; todo en un solo botón/pantalla, con la nómina incluida.
- **F20. Impuestos por país** (separado por cada país, con el valor total) y una **base de conocimiento de impuestos por país**
  (aduana, compras, e-commerce, exportación, importación) con una **IA especial de impuestos** según el tipo de negocio.
  Ojo (Claude): la información se carga de fuentes oficiales y se marca como **orientativa**; el contador confirma antes de declarar.
- **F21. Panel del gerente con más funciones**: incluye el **Control** copiado de Operaciones (top 3/5, mejores del mes, tiempos),
  y desde ahí **asignar trabajo y permisos por trabajador** con **roles listos**: redes sociales (bandeja), CRM, citas
  (secretaria), administrativo (ventas, inventario, compras, gastos, impuestos), vendedor (solo ventas). El **gerente ve todo**.
- **F22. Reportes por categoría con checklist**: elegir qué ver (redes sociales, embudo del CRM, negocio, ventas, inventario,
  compras, gastos, impuestos, equipo…) y descargar en **Excel y PDF**.
- **F23. Ficha de cada trabajador**: dirección, teléfono, **foto**, **documento de identidad por ambas caras** (DNI, cédula,
  carnet de extranjería o pasaporte), **recibo de luz u otro servicio** (comprobante de domicilio) y sus **redes sociales**.
  Todo **opcional** (el jefe decide qué pide). Cada uno pone **su foto** y personaliza su panel; en el chat interno se ve la cara de cada quien.
  Ojo (Claude): son datos personales sensibles → solo los ve el gerente/dueño, guardados aparte y se borran cuando el trabajador sale
  (leyes de datos personales de cada país, p. ej. Ley 29733 en Perú, Ley 172-13 en RD).
- **F24. Vencimientos en el Inventario** (para todos: comida, farmacia, market, supermercado): producto, **fecha de ingreso y de
  vencimiento**, avisar **X días antes** (eligen 3, 7… días) con un **aviso aparte en notificaciones**.
- **F25. Modelos de negocio en LISTA** (no tarjetas: van a ser 30–40): poder **crear modelos nuevos** y **ampliar** cada uno con
  más módulos/opciones.
- **F26. Permisos sin bloqueos**: cualquier combinación por usuario (1 o 10 funciones, la que sea), nada fijo ni obligatorio.
  El dueño (programador) y el gerente tienen acceso al 100 %.
- **F27. IA del negocio rediseñada**: una IA en **cada parte** (bandeja/chatbot, CRM, calendario, ventas, inventario, compras,
  gastos, impuestos, reportes), **entrenable por parte**, que ayuda y hace **tareas programadas**. **Solo el gerente** decide qué
  usuarios pueden usar la IA. **El consumo NO lo ve el cliente** (solo Oficina) y **se quita «Kaizen permite…»**. Se queda:
  encender la IA, responder sola fuera de horario, sugerir respuestas en la bandeja, ayuda en inventario/ventas, y un lugar para
  **cargar documentos para entrenar cada parte** (impuestos, etc.).

## Maqueta v2 (2 dic) — hecha con F1–F27
Publicada en el mismo enlace (versión 2). 26 fotos enviadas al dueño (todas las pantallas, ventanas y celular).

## Decisiones del dueño (2 dic, después de ver la v2)
- **Nombre: Zentralia Desk.**
- **F1: cada trabajador acomoda su propio Inicio** (solo ve las tarjetas de lo que tiene permitido).
- **Entrega: todo de una vez (F1–F27) en un solo paquete**, en el mismo repositorio (Claude advirtió que por bloques
  se prueba antes y es más fácil encontrar fallas; el dueño eligió todo junto).
- **Tiene más ajustes** antes de programar: esperar su nota de voz, anotarlos aquí y recién programar.

## Feedback de las fotos de la v2 (2 dic, por voz) — F28 en adelante
Numeración del dueño = orden en que recibió las fotos (1 Inicio, 2 Bandeja, 3 CRM, 4 Todos los clientes, 5 Ficha del cliente,
6 Calendario, 7 Nueva cita, 8 Negocio, 9 Catálogo, 10 Ventas, 11 Convertir cotización, 12 Inventario, 13 Compras, 14 Gastos, 15 Impuestos…).
- Le gustaron tal cual: **Bandeja (2)**, **CRM por etapas (3)**, **agregar más campos en la ficha del cliente (5)**, **Calendario (6)**,
  ventas separadas de cotizaciones y el recibo (10), alertas del inventario y el «∞» para servicios (12).
- **F28. Inicio (1) mucho más presentable**: le gustó la barra de avisos, «Orden original» y mover/fijar tarjetas, pero cada tarjeta
  tiene que ser **bonita, llamativa, más 3D, con fondo/imagen propia**. Si el trabajador solo tiene 2 partes (ej. Bandeja y CRM),
  no pueden quedar «dos cuadritos tristes»: se agrandan y muestran contenido. Es la portada del programa.
- **F29. Todos los clientes (4)**: lista larga → **plegable con flechita** (agrupada, desplegar/contraer).
- **F30. Nueva cita (7)**: siempre poder **editar y crear** motivos, categorías y opciones (nada fijo).
- **F31. Negocio (8) = Inicio del negocio**: más llamativo, **financiero, empresarial, elegante, 3D**, con fondo y una imagen distinta
  en cada tarjeta según su ícono. Pidió **fotos** de cómo quedan Inicio y Negocio.
- **F32. Catálogo (9) por categorías** creadas por el usuario (computadoras, comida, electrodomésticos, vegetales, servicios…):
  dentro de cada categoría sus productos/servicios (ej. Vegetales → tomate, papa; Servicios → instalación de computadora).
  **Precio muy visible** («la gente compra con los ojos»). **IA para crear y diseñar las imágenes** del catálogo.
- **F33. Recibo con el logo y los datos de la EMPRESA cliente** (no el de Zentralia Desk).
- **F34. Facturación electrónica oficial (opcional)**: enlazar con SUNAT (y la entidad de cada país) para que las boletas/facturas
  salgan legales desde el panel y se envíen solas; base de datos propia de comprobantes que sirva para la contabilidad.
  Si no se conecta, queda como administración interna.
- **F35. Impresoras de tickets**: imprimir en ticketeras pequeñas (58 mm, 80 mm) hasta A4/carta; **diseñador del ticket** editable
  (dónde va el número, logo, datos, etc.), en Ajustes/Herramientas.
- **F36. Abonos (11)**: total 1 900, abona 900, **resta 1 000**; guardar **fecha de pago**, **número de operación** y el
  **comprobante de pago (foto/PDF)** en la base de datos.
- **F37. Inventario (12)**: la existencia **se descuenta sola al vender**; todo editable (producto, tipo, categoría, código);
  **códigos con prefijo por categoría** creados por el usuario (S = servicios, F = farmacia → F00404, V = vegetales…);
  subcategorías (ej. medicamentos); venta por mayor/menor; **alerta de stock mínimo** junto con la de vencimiento
  («quedan menos de 10: compra»).
- **F38. Compras y proveedores (13)**: registrar proveedores; **fecha de entrega** de la mercancía; **fecha de pago** cuando se paga
  después (crédito) con **aviso** «por pagar»; mercancía en **consignación**; marcar **materia prima** vs **producto final**
  (la materia prima se descuenta al producir).
- **F39. Gastos y nómina (14)**: registrar trabajadores en nómina; gastos con **categorías creadas por el usuario**; todo editable.
- **F40. Impuestos (15) → cambiar el nombre** a algo fiscal (propuesta: **«Fiscal y facturación»**): aquí van el enlace con la
  entidad de cada país, la facturación, la base de comprobantes y la **IA fiscal** que ayuda con cualquier trámite
  (se alimenta con documentos).

- **F41. Panel del gerente (16)**: le gustó; **agregar más indicadores** que el gerente pueda elegir (tareas del equipo, clientes
  nuevos, citas cumplidas, ventas por vendedor, alertas…), y que se vea bien **desde el teléfono**.
- **F42. Reportes (17)**: le gustó el checklist por tipo; **agregar más categorías** de reporte.
- **F43. Equipo y permisos (18)**: debajo de **cada iconito** de la tabla, su **nombre pequeño** (tipo Excel), para saber qué es cada uno.
- **F44. Ficha del trabajador (19)**: botón **«+ Agregar»** para sumar más secciones/documentos: contacto de un **familiar o amigo**,
  **datos médicos**, **licencia de conducir** (choferes) u **otro documento**; cada uno crea un cuadro nuevo.
- **F45. Modelos de negocio (20) SALE del panel de la empresa → va a OFICINA**: el dueño lo elige al crear el negocio
  («Nuevo negocio»: software, agencia de viajes, farmacia, ferretería, hotel, supermercado, restaurante, clínica…) y puede crear
  modelos nuevos. Más adelante cada modelo trae un **pre-inventario/catálogo base por rubro SIN precio ni cantidad**
  (ej. agencia: traslados y tours como Somos Viajes; farmacia: base de medicamentos, leche infantil…; ferretería, hotel, súper,
  restaurante, clínica), para que el cliente solo ponga **precio y cantidad**.
- **F46. IA (21)**: queda así (IA por parte); el **entrenamiento especializado** de cada parte y la carga de archivos van **dentro**.
- **F47. Notificaciones (22)**: perfecto.
- **F48. Menú del usuario (23)**: en vez de «Mi foto, nombre y cargo» → **«Ajustes»** (foto, nombre, cargo, **cambiar contraseña** y
  **modo claro/oscuro con el mismo interruptor sol/luna del panel de correo**). Quitar la lista de usuarios de la maqueta: solo un
  botón **«Cambiar de usuario»** que lleva a la pantalla de **usuario y contraseña**.
- **F49. Chat del equipo (24) = el MISMO chat del panel de correo** (estilo WhatsApp: notas de voz, adjuntar documentos, fotos).
- **F50. Inicio con pocas partes (25)** más bonito, llamativo y elegante (ver F28). **Celular (26)**: mejorarlo, más cómodo en el teléfono.

- **F51. Inicio y Negocio más ELEGANTES** (después de ver la v3 a colores): los colores fuertes y los dibujos se veían
  «infantiles». Pidió algo **más elegante, financiero y empresarial**, con mejor calidad de imagen. Hecho en la maqueta v3:
  azul marino con detalles dorados, tarjetas blancas con una línea de color arriba e **íconos de línea fina** (también en el menú),
  gráficos en dorado y azul. Fotos reales de internet: la red de este entorno bloquea Unsplash. En el panel real **cada empresa puede
  subir su propia foto de fondo**, o el dueño manda fotos o se generan con IA.
- Aclaración: las fotos de «crear demo para clientes del socio» y «Mi contraseña» son de **Oficina** (ya entregadas antes);
  las del panel de correo eran del arreglo de la barra en «Editar datos». No son parte de Zentralia Desk.

- **F52. 4 modelos de diseño para Inicio y Negocio (2 dic)**: después de ver la versión elegante dijo que **la de antes (a colores,
  con imágenes 3D) se veía más bonita**, y pidió 4 modelos para elegir. En la maqueta hay un selector arriba de Inicio y Negocio:
  **A · Vivo 3D** (el de antes, recuperado), **B · Ejecutivo** (azul marino y dorado), **C · Cristal** (fondo de colores suaves,
  tarjetas de vidrio, imágenes 3D) y **D · Noche** (oscuro premium con brillos de neón). **ELEGIDO por el dueño: A · Vivo 3D** (la foto 1: tarjetas a colores
  con imágenes 3D). Se programa ese; el selector se quitó de la maqueta. Los otros 3 quedan en el CSS por si más adelante cada
  empresa quiere elegir su estilo en Ajustes.
- **F53. Nómina como un CRM de trabajadores (2 dic)**: en Gastos → pestaña Nómina, una tarjeta por trabajador (con usuario del
  panel o persona externa: limpieza, freelance…) con **costo mensual para la empresa** (sueldo + aportes) y **lo que se le paga**,
  frecuencia (mensual, quincenal, semanal, por servicio), **día de pago y próximo pago**, **recordatorio** (mismo día, 1 o 3 días
  antes, 1 semana antes; en el panel y por WhatsApp), y **varias cuentas para pagarle** marcando una principal: **Yape, Plin, cuenta
  bancaria, CCI, cuenta internacional (IBAN/SWIFT), PayPal, Wise, Payoneer, Zelle, Binance/USDT o efectivo**. Botón **«Pagar»**:
  muestra el número para **copiar**, fecha, subir comprobante y enviarlo al trabajador por WhatsApp; queda en su historial y en Gastos.
  **«Crear nómina del mes»**: todos juntos con su cuenta y monto editable (bonos/descuentos), total y **lista para el banco en Excel**.
  Seguridad: los números de cuenta de los trabajadores los pone **cada empresa en su panel** (nunca en el repositorio), se guardan
  cifrados y solo los ven el gerente y administración.

### Notas de Claude (para programar)
- F34: en Perú se emite electrónicamente por SUNAT con un **PSE/OSE autorizado** (proveedor intermedio con API) o
  como «sistema del contribuyente» (homologación, más largo). Lo realista: **conectar con un proveedor autorizado por país**
  (Perú: PSE/OSE; RD: e-CF de la DGII; México: PAC del SAT; Colombia: proveedor de la DIAN). Cada empresa pone sus credenciales
  en el panel (nunca en el repositorio). Hay que confirmar costos y requisitos con el proveedor antes de prometer fechas.
- F35: no hace falta una base de datos de todas las impresoras: se imprime desde el navegador a cualquier impresora instalada,
  con **formatos de papel** (58 mm, 80 mm, A4, carta). Para corte automático/cajón de dinero se usa ESC/POS más adelante.

## Zentralia Desk PROGRAMADO (2 dic, noche) · F1–F53 en un solo paquete
Decisiones del dueño (preguntas antes de programar): **sobre el panel actual** (panel-cliente, puerto 3110), **Bandeja conectada
a Chatwoot**, **piloto solo Kaizen** (PEX sigue con su panel de siempre), **facturación SUNAT lista para conectar** (sin proveedor aún).
Diseño: **modelo A · Vivo 3D** (el que eligió; los otros 3 quedan en el CSS sin selector).

**Archivos:** `panel-cliente/desk.js` (servidor), `panel-cliente/desk.html` (pantalla), `panel-cliente/modelos-negocio.json`
(9 modelos con catálogo base sin precios), tablas nuevas en `esquema.sql` (desk_usuarios, desk_sesiones, desk_datos, desk_archivos,
desk_chat, desk_chat_leido, desk_auditoria, desk_ia_uso; columnas cuentas.desk y cuentas.desk_config). Oficina: `central.js`
(acciones `desk` y `desk-mantenimiento`), `puente-cliente.js`, `index.html` (recuadro «Zentralia Desk» en el panel del cliente).

**Cómo funciona:**
- Oficina → Automatización → el cliente → Panel → **Zentralia Desk**: encender/apagar, modelo de negocio, Bandeja (copiar el Chatwoot
  de una empresa de Oficina o escribir dirección, n.º de cuenta y token; el token se guarda cifrado), usuario de mantenimiento de Kaizen
  (oculto, ve todo). Al encender se carga el catálogo base del modelo (una sola vez).
- El dueño entra con el **mismo usuario y contraseña del panel** → va solo a `/desk`. Cada trabajador entra con su usuario
  (sugerido `nombre.empresa`). El panel de siempre sigue en `/?clasico=1` (entrenar la IA con archivos, recibos de Kaizen, chat con Kaizen).
- **Permisos por parte** (15 partes), roles listos (gerente, redes, CRM, citas, administrativo, vendedor, personalizado). El servidor
  revisa los permisos en cada guardado; las ventas solo las ve quien tiene Ventas/Negocio/Reportes/Gerente/Fiscal.
- **Datos** por registro en `desk_datos` (clientes, citas, productos, categorías, ventas, cotizaciones, compras, proveedores, gastos,
  nómina, fichas, tareas, ajustes). Fotos, comprobantes, documentos y notas de voz en `desk_archivos` (hasta 16 MB).
- **Nómina:** las cuentas (Yape, Plin, bancos, CCI, IBAN, PayPal, Wise…) se guardan **cifradas**; solo gerente y administración.
  Próximo pago calculado por frecuencia (mensual, quincenal, semanal), cuenta desde que se registró; recordatorio en la campana.
- **Ficha del trabajador** (documentos, datos médicos, licencia, familiar): solo gerente/dueño; al quitar al trabajador se borran
  su usuario, ficha y documentos.
- **Bandeja:** conversaciones de Chatwoot (abiertas/cerradas, por canal, mías/sin asignar), responder, nota interna, adjuntar, asignar,
  cerrar, guardar en Clientes, «🧠 Sugerir respuesta» con IA, y el interruptor **«Responde una persona»** = etiqueta `humano` en Chatwoot.
  El asistente de Oficina (redes.js) ya no responde conversaciones con esa etiqueta. **Pendiente:** que el flujo de n8n también la respete.
- **IA:** por parte, con instrucciones del gerente por parte; usa la clave de IA de la empresa (la manda Oficina al encender el Desk).
  Imágenes de catálogo con IA: modelo `google/gemini-2.5-flash-image` por defecto (cambiable con PANEL_CLIENTE_MODELO_IMAGEN).
  El uso de la IA se cuenta (Oficina ve «IA usada N veces este mes»).
- **Fiscal:** recibos con logo y datos de la empresa, ticket 58/80/A4 imprimible desde el navegador, impuesto estimado por país;
  credenciales del proveedor autorizado se guardan cifradas. **Pendiente:** conectar el proveedor real (PSE/OSE) cuando el dueño elija uno.
- Chat del equipo (grupo y directos, fotos, documentos, notas de voz), campana con avisos calculados, Excel (CSV) y PDF, celular.

**Pruebas (base desk_prueba, Chatwoot e IA falsos):** `panel-cliente/desk.prueba.js` 68/68, `desk-pantalla.prueba.js` 23/23,
Oficina 6/6. Errores en pantalla: 0. Celular 390 px: sin desborde.

## Zentralia Desk · paquete 2 (3 dic) · lo que faltaba (puntos 4 a 8)
- **Modelos de negocio desde Oficina:** recuadro Zentralia Desk → «Modelos de negocio: crear nuevos o ampliar». Se escriben las
  categorías (ícono | nombre | letra | subcategorías) y los productos base sin precio (nombre | categoría | tipo de venta), una línea
  cada uno. Ampliar uno de fábrica guarda la versión de Kaizen (tabla `desk_modelos`; «Borrar» vuelve al original). No se puede borrar
  un modelo que usa alguna empresa. Botón «Cargar a esta empresa los productos base que le falten» (no repite por nombre).
- **IA con documentos por parte:** IA del negocio → cada parte (y «Entrenar a toda la IA») permite subir PDF, Word, Excel, PowerPoint
  o texto. Se lee el texto y la IA de esa parte lo usa al responder (los generales llegan a todas). Fotos o escaneados avisan «sin texto».
  Solo el gerente entrena. Tabla `desk_ia_docs`.
- **Avisos de la mañana (la IA trabaja sola):** por parte (inventario, citas del día, pagos de la semana, ventas y cobros, seguimiento
  de clientes, resumen general), con la hora; el servidor revisa cada 5 min en la hora de la empresa (`empresa.zona`, por defecto
  America/Lima) y lo deja en la campana y en el Inicio. «Probar ahora» lo hace al momento. Sin clave de IA sale igual, con los datos
  sin redactar. Tabla `desk_avisos`. (PANEL_CLIENTE_SIN_TAREAS=1 lo apaga.)
- **Foto de fondo propia** en el Inicio (botón «🖼️ Fondo», solo el gerente), con velo oscuro para que se lea.
- **Encuestas de satisfacción:** página pública `/encuesta/<usuario-de-la-cuenta>` (5 estrellas + comentario, máximo 10 envíos por
  hora por lugar); en la Bandeja el botón «⭐ Encuesta» pega el enlace; se ven en Reportes (con los comentarios) y en el indicador
  del gerente.
- **n8n:** los dos flujos de redes (`n8n/automatizacion-redes.json` y el de Kaizen) ya no responden si la conversación tiene la
  etiqueta `humano`. Hay que volver a importarlos en n8n cuando se activen.
- Pruebas: `desk2.prueba.js` 40/40, `desk2-pantalla.prueba.js` 9/9, Oficina 6/6; las de antes siguen 68/68 y 23/23.
- Sigue dependiendo de otros: SUNAT (proveedor), WhatsApp (plantillas de Meta), probar con el Chatwoot real.
