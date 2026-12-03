# Oficina v2: reorganización (pedido del dueño, 3 dic)

Maqueta: `maquetas/oficina-v2.html` (14 pantallas, datos y precios de ejemplo). **Pendiente: que el dueño apruebe y responda las preguntas.**

## Lo que pidió (textual resumido)
- **Inicio:** quitar «Cobrado en diciembre», «Por cobrar», «Gastos del mes», «Te queda» (las 4 tarjetas de colores) y el gráfico
  «Cobrado y gastado». **Dejar** «Requiere tu atención» y el calendario (próximos 7 días).
- **Estado de cada negocio:** dejarlo como está, pero **poder ordenarlo por prioridad** (arrastrar) y ver **más grande** el primero
  (ej. Somos Viajes primero y grande).
- **Administración:** sin cambios por ahora. **Calendario:** se queda.
- **Chat con los negocios:** que sea **el mismo chat del panel de correo de Somos Viajes** (estilo WhatsApp: documentos, notas de voz,
  emojis, enlaces).
- **Enlaces, APIs y suscripciones, Integraciones, Respaldos → dentro de Herramientas.** (Apps no lo mencionó: propuesta, también ahí.)
- **Base del asistente:** no tocar (es de Somos Viajes). **Quitar «Aprobaciones del entrenamiento» del menú** (ya está dentro de la Base).
- **Redes sociales:** se queda (pruebas de Meta). Propuesta: juntar ahí «Redes: general de Kaizen» (Meta y números, plantillas
  WhatsApp, reglas y tipos de IA, prueba de envío), comentarios, anuncios y las redes de cada empresa.
- **Empresas y demo (lo más importante):** la «Nueva empresa» pide correo, clave de OpenRouter y redes antes de tiempo, y las redes
  se piden dos veces (Redes, IA y CRM + Acceso de Meta). Quiere un **asistente por pasos**:
  1. Datos de la empresa (nombre, tipo de negocio: agencia, peluquería, farmacia, ferretería, software…),
  2. **¿Qué programas compra?** — Panel de correo para agencias de viaje · Reservas y operaciones (va con el panel de correo) ·
     Zentralia Desk · Zentralia WB (WhatsApp/automatización) · y los que se creen después,
  3. configurar **solo** lo de esos programas (si compra correo, salen los datos del correo; redes una sola vez para WB y Desk),
  4. la IA por uso (atención en redes, administrativa/contable, imágenes, lectura de correos),
  5. precios por programa, por empresa.
- **Catálogo de programas** (base de datos de programas): cada programa nuevo se agrega ahí y se habilita según lo que compre el cliente,
  con su precio.

## Propuesta mostrada (maqueta)
- Menú: Inicio · Estado de cada negocio · Administración · Calendario · Chat con los negocios · Base del asistente · Redes sociales ·
  (Administrar) Empresas y programas · Herramientas (Usuarios, Enlaces, APIs, Integraciones, Apps, Respaldos, Auditoría, Estado del
  sistema, Catálogo de programas).
- Nueva empresa en 5 pasos con resumen de precio; «Terminar después» deja el pendiente en «Requiere tu atención».
- Redes: el cliente da acceso de socio; Oficina **trae de Meta** los ID (página, Instagram, número) en vez de escribirlos.
- IA: una sola clave por empresa (o la de Kaizen con tope mensual) y un modelo por uso.
- Ficha de empresa con pestañas por programa (Resumen, Desk, WB, Redes, IA, Cobro, Chat).

## Decisiones del dueño (3 dic)
- **Redes:** acceso de socio y la Oficina **trae los ID de Meta sola** (no se escriben a mano).
- **IA:** se elige **por empresa**: Kaizen paga con tope mensual, o la empresa usa su propia clave de OpenRouter.
- **Precios:** **catálogo con precio base** (mensual e instalación) por programa, **editable por empresa** (descuentos).
- **Apps:** se **queda en el menú** (no va a Herramientas).
- Falta: que apruebe las fotos para empezar a programar (o diga ajustes).

## Pedidos nuevos del dueño (3 dic, después de aprobar las fotos con «sí»)
- **Redes sociales: no se toca** (Meta se conecta directo a Oficina; se está probando).
- **Base del asistente** (documentos subidos, entrenamiento del chatbot, aprobaciones de lo que el equipo enseñó por el chat) y la
  **configuración del correo de lectura (Yahoo…)**: sacarlas de la Oficina y llevarlas al **panel de cada empresa → Herramientas,
  solo para el usuario Programador** («cuando yo ponga empresa tenga acceso a Somos Viajes y vea la aprobación»). Que no afecte al
  chatbot ya entrenado. Propuesta de Claude: mudar la PANTALLA, no los datos (el chatbot sigue leyendo de donde lee hoy), con una
  conexión segura panel↔Oficina limitada a su empresa; en Oficina solo queda el aviso «por aprobar» en Inicio. **Falta su «sí».**
- **PEX Solution:** solo usó su panel para alimentar la IA. Quiere respaldar ese entrenamiento, pasarlo a **Zentralia Desk** en su
  dominio (él dijo «petsolution.kaizen.app»; en la memoria figura pex-solution.kaizenia.app: **confirmar**) y borrar el panel viejo.
  Propuesta: como el Desk vive en la misma cuenta, NO migrar ni borrar la base: respaldo + encender el Desk + que la IA del Desk use su
  entrenamiento + esconder el panel viejo. Modelo propuesto: crear «Construcción y obras».
- **PEX pasó un «prompt maestro»** para su empresa: que la IA lo use siempre, con **más memoria y retención**, que trabaje mejor con
  prompts y documentos, que **lea todos los documentos completos** y sea más inteligente. Falta que el dueño mande el texto del prompt.
