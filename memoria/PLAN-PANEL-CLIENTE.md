# Plan: mejorar «Entrenar la IA» del panel del cliente (PEX Solutions y los que sigan)

Pedido del dueño (28 nov), con captura de PEX → Entrenar la IA → Probar la IA.

## Lo que encontré en el código (panel-cliente/servidor.js)
- Los **archivos de entrenamiento se guardan pero la IA no los usa** (responderIA solo arma prompt_base + ajustes + bienvenida).
- El **chat de prueba manda solo el último mensaje** (sin la conversación): por eso no tiene memoria ni sigue el hilo.
- **max_tokens 600**: las respuestas largas se cortan.
- Límite de archivos **6 MB** (MAX_ARCHIVO).
- El recibo que llega al panel (Oficina → crearRecibo) solo lleva periodo, monto, vence, mensaje y enlace: no trae la cuenta bancaria ni las condiciones.

## Decisiones del dueño (respuestas)
- **Memoria con 👍/👎:** 👍 guarda la respuesta como ejemplo bueno que la IA usa desde ahí; 👎 pide cómo debió responder y esa corrección queda en su memoria. Pestaña «Memoria» para ver, editar o borrar lo aprendido.
- **Archivos y planos:** todo (PDF, Word, Excel, fotos y planos) hasta **24 MB**. Los planos/imágenes los mira un modelo con visión (Claude Sonnet) para entenderlos y cotizar; cuesta más por mensaje con plano.
- **Uso real:** lo aprendido (memoria, correcciones, archivos) se usa también cuando la IA responde a los clientes reales por WhatsApp.
- **Recibos en su panel:** los mismos de Oficina (aviso AP y recibo RC con cuenta en dólares, CCI, titular y condiciones).
- Chat de prueba **como WhatsApp**: emojis, adjuntar documentos/planos, **«Nueva conversación»** para no mezclar, e **historial** de conversaciones para volver a una que le gustó.

## Pasos
- [x] P1 Chat de prueba: conversaciones (nueva / historial), manda la conversación completa, respuestas sin cortarse (max_tokens 2000), emojis y adjuntos (imagen, PDF, Word, Excel).
- [x] P2 Memoria 👍/👎 con corrección, pestaña Memoria (ver, editar, borrar), y la IA la usa en cada respuesta.
- [x] P3 Archivos de entrenamiento hasta 24 MB y que la IA los lea (texto de PDF/Word/Excel; imágenes y planos con visión).
- [x] P4 Que las respuestas reales (WhatsApp) usen lo mismo (revisar por dónde responde hoy: n8n / Oficina).
- [x] P5 Recibos y avisos en «Pagos y recibos» del panel: el AP/RC de Oficina con la cuenta y condiciones.

## Cómo quedó (28 nov) · probado 31/31 (prueba-entreno-pc.js, con un OpenRouter de mentira)
- Tablas nuevas (esquema.sql): `prueba_conversaciones`, `prueba_mensajes` (con archivo y voto), `ia_memoria` (bien / correccion, activo); `archivos_entrenamiento.tipo` y `.texto`; `recibos.documento_url` y `.recibo_url`.
- Rutas: `/api/prueba/conversaciones` (lista, nueva, abrir, borrar), `/api/prueba/enviar` (manda los últimos 30 mensajes; max_tokens 2000; si trae imagen o PDF usa `anthropic/claude-sonnet-5.5` y se lo manda como image_url / file), `/api/prueba/voto` (👍 guarda; 👎 exige la corrección), `/api/memoria` (ver, crear, editar/apagar, borrar), `/api/interno/ia-contexto`.
- Instrucciones de la IA = base de Kaizen + ajustes + bienvenida + memoria (80 últimos) + texto de archivos (hasta 80.000 caracteres). Texto de PDF (pdf-parse si está), Word (.docx), Excel (.xlsx, con lector-xlsx.js copiado al panel) y texto. Los archivos viejos se leen solos al arrancar.
- Respuestas reales: `/api/n8n/automatizacion` (central.js) suma `ia-contexto` del panel al prompt.
- Límite 24 MB por archivo (cuerpo hasta 34 MB). Si la respuesta se corta (finish_reason length) se avisa «pídele continúa».
- Recibos: en Oficina, el aviso (AP) y el recibo (RC) de un cliente con panel tienen «📲 Enviar a su panel»: el aviso crea el cobro en «Pagos y recibos» con «Ver aviso y cuenta para pagar»; el RC lo marca Pagado con «Ver recibo».
- Pantalla: Entrenar la IA → «Probar la IA» como WhatsApp (historial, + Nueva conversación, 😊 emojis, 📎 adjuntar, Enter envía) y pestaña «Memoria 🧠».
- Para probar: `PANEL_CLIENTE_OPENROUTER` cambia la dirección de OpenRouter (solo pruebas).
- Pendiente de revisar en el servidor real: si hay un proxy delante (Cloudflare/nginx) con límite de subida menor a 34 MB.

## Recibos, avisos y proformas (28 nov, pedidos del dueño)
- **Cada recibo habla solo de su programa** (no mezclar ni sumar otros): condiciones solo de ese programa; «Estado de la cuenta · <programa>»: pagado a la fecha del recibo, pendientes de ese programa (cobros sin pagar) y la próxima mensualidad; sello **PAGADO** siempre (un recibo es prueba de pago). Fecha completa («4 de noviembre de 2026») y período «noviembre de 2026».
- **Aviso de pago a mano**: «+ Nuevo aviso de pago» (cliente, dirigido a: persona, WhatsApp, correo; conceptos y montos; vence). «✏️ Editar / a quién va» también en los automáticos.
- **📲 Enviar a un panel**: se elige cualquier panel del cliente de tus administraciones. El aviso llega a «Pagos y recibos»; la proforma llega por el chat con Kaizen con su enlace.
- Ventana de recibos/avisos/proformas casi a pantalla completa, botones pequeños abajo.

## La IA no leía bien la documentación (28 nov, reclamo de PEX) · corregido
**Causas encontradas:**
1. En el servidor **no estaba instalado el lector de PDF** (`pdf-parse`): todo PDF de entrenamiento quedaba sin texto («⚠️ sin texto»). En las pruebas no se notaba porque el entorno de prueba sí lo tenía.
2. La IA recibía solo los **primeros 80.000 caracteres de todos los archivos juntos** (en orden de subida): con mucha documentación, los archivos nuevos quedaban fuera.
3. PDF escaneados, fotos y planos subidos como entrenamiento no se leían nunca.
4. La memoria 👍/👎 solo llevaba los 80 últimos.

**Decisiones del dueño:** lector + IA con visión; búsqueda por pregunta; el cliente puede ver y corregir lo leído.

**Cómo quedó:**
- Lectores: PDF (pdf-parse, ahora en package.json y en el instalador, que lo copia de panel-correos o lo instala con npm; si no puede, avisa y los PDF los lee la IA), Word, Excel, PowerPoint (.pptx), texto, csv, md, html. .doc/.xls/.ppt viejos: dice cómo arreglarlo.
- Escaneados (poco texto por página), fotos y planos: cola `trabajarCola` (cada 15 s, uno a la vez) que los transcribe con `anthropic/claude-sonnet-5.5` una sola vez (clave de IA del cliente; max 16.000 tokens; si se corta, avisa «súbelo en partes»).
- Partes buscables: tabla `fragmentos_entrenamiento` (≈1.800 caracteres, tsvector spanish + simple, peso al nombre del archivo; en Excel cada parte lleva hoja y encabezados).
- Contexto: si todo suma ≤ 60.000 caracteres va completo; si no, índice de archivos + partes relevantes a la pregunta (hasta 50.000) + comienzo de cada archivo si sobra. Memoria: completa hasta 150; si hay más, 75 nuevas + 75 afines a la pregunta.
- Chat de prueba busca con los 3 últimos mensajes. Respuestas reales: `/api/n8n/automatizacion?slug=…&q=<mensaje>` → `puente.iaContexto(slug, q)`. **Pendiente:** que el flujo de n8n de PEX mande `q` con el mensaje que llegó; sin `q` va el índice + comienzo de cada archivo.
- Pantalla: resumen («La IA conoce N de M archivos…»), estado por archivo (✅ Leído / por la IA / ⏳ leyendo / ⚠️ motivo), «👁 Ver lo que aprendió» (corregir y guardar), «↻ Volver a leer», subir varios a la vez, «🔎 ¿Qué encuentra la IA…?».
- Al arrancar se vuelven a leer solos los archivos de antes (así se leen los PDF que antes quedaban sin texto).
- Prueba: prueba-memoria-amplia.js 23/23 (aguja en el archivo 32 de 36 con 210.000 caracteres; escaneado y foto con OpenRouter de mentira); prueba-entreno-pc 31/31 sigue bien.
