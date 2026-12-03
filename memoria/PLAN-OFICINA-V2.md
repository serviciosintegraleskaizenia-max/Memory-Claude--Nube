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

## Respuestas del dueño (3 dic, tarde)
- Base del asistente → **panel de cada empresa → Herramientas, solo Programador** (datos no se mueven). Correo de lectura también ahí.
- PEX → **encender Zentralia Desk en su misma cuenta** (respaldo primero; panel viejo escondido, no borrado).
- PEX modelo → **crear «Construcción y obras»**.
- PEX dominio → **https://pexsolutions.kaizenia.app/** (corrige la memoria vieja que decía pex-solution).
- Falta: el texto del «prompt maestro» de PEX.

## Hecho (3 dic, noche) · Oficina v2 programada
**Parte A (Oficina):**
- Inicio sin «Cobrado», «Por cobrar», «Gastos», «Te queda» ni el gráfico (siguen en Administración). Quedan «Requiere tu atención» y «Próximos 7 días».
- «Estado de cada negocio» (en Inicio y en su sección): se ordena **arrastrando con ⠿** o con **⤢** (lo pone primero); el primero sale **grande**.
  El orden lo guarda cada navegador; «↺ Orden original» lo borra.
- Menú: salen Enlaces, APIs, Integraciones, Respaldos, Base del asistente y Aprobaciones. **Apps y Redes sociales se quedan** (Redes no se tocó).
  «Empresas y demo» → **«Empresas y programas»**.
- **Herramientas** con pestañas: Usuarios y ajustes · Enlaces · APIs y suscripciones · Integraciones · Respaldos (con «!» si falta) · **📦 Catálogo de programas**.
- Aviso en Inicio «N reglas del entrenamiento por aprobar» → abre Herramientas → 🧠 Asistente.
- **Chat como WhatsApp** (Oficina y panel de correo): emojis, 📎 documentos (PDF, Word, Excel, PowerPoint, texto, CSV, ZIP; hasta 10 MB),
  📷 fotos, 🎤 notas de voz, enlaces que se tocan. Al «panel del cliente» por ahora solo texto. Columnas nuevas `mensajes.archivo`, `archivo_nombre`
  (la Oficina las agrega sola en cada negocio).
- **Base del asistente + correo de lectura (Yahoo)** → panel de correo → Herramientas → **🧠 Asistente** (solo Programador, en el central).
  Es la misma pantalla (`/oficina?solo=conocimiento`) con selector de empresa: los datos no se movieron, el chatbot sigue igual.
  El correo de lectura salió de Administración → Configuración y está en 🧠 Asistente → ⚙️ Configuración.

**Parte B (programas y empresa nueva):**
- Tabla `oficina_programas` (catálogo): Panel de correo para agencias de viaje · Reservas y operaciones (necesita correo) · Zentralia Desk ·
  Zentralia WB. **Precios de fábrica en 0: el dueño los pone** en Herramientas → Catálogo. Los programas futuros se agregan ahí
  (nombre, icono, qué hace, precios base, qué necesita, qué se configura).
- Empresas: columnas `programas` (con su precio para esa empresa), `rubro`, `ia_cfg` (quién paga la IA, tope, usos).
- **Nueva empresa por pasos** (Empresas y programas → «+ Nueva empresa (por pasos)»): 1 Datos (tipo de negocio) → 2 Programas →
  3 Configurar solo lo comprado (correo, Desk con su modelo, redes una sola vez: socio + «traer de Meta» al final) → 4 IA (quién paga,
  tope, usos, cómo responde) → 5 Cobro (precio base editable, día, recordatorio). Al crear: empresa, programas, redes/IA, cuenta del Desk
  encendido (contraseña temporal) y un plan de cobro por programa. Botón final «📲 Conectar sus redes (traer de Meta)» abre Redes con esa empresa.

**PEX:**
- Modelo **«Construcción y obras»** (obras, materiales, mano de obra, equipos, planos; sin precios).
- `crear-cliente.js respaldo-ia` / `restaurar-ia`. (También se arregló que la herramienta se quedaba colgada al terminar.)
- **Prompt maestro** (Oficina → ficha → Panel del cliente) y la IA del Desk usa el entrenamiento clásico. Más memoria (ver `panel-cliente/LEEME.md`).
- Pasos para el dueño en `memoria/INSTALAR-PANEL.md` → «PEX Solutions → Zentralia Desk».
- **Falta:** el texto del prompt maestro de PEX (el dueño lo pega él mismo o me lo pasa).

**Pruebas:** `panel/plataforma/oficina-v2.prueba.js` 24/24 · `panel-cliente/desk3.prueba.js` 4/4 · desk 68/68 · desk2 40/40 ·
navegador: menú, Inicio sin cifras, orden por arrastre y ⤢, Herramientas con pestañas, catálogo, chat (emoji, documento), asistente de
5 pasos (crea la empresa con Desk + WB) y 🧠 Asistente con correo de lectura. Dos fallos encontrados en la prueba y arreglados
(botón «Siguiente» y el pie de los pasos).
