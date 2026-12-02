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
