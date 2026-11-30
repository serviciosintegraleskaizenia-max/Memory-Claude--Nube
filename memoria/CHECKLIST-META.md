# Lista única de Meta (WhatsApp, Facebook, Instagram, anuncios) — se sigue en orden, un paso a la vez

Creada el 30 nov a pedido del dueño («dame una lista de qué falta y vamos paso a paso»). Es la única lista: se marca aquí cada paso hecho.

## Ya hecho (no tocar)
- [x] Verificación de la empresa Kaizen Consulting en Meta.
- [x] Configuración básica de la app Zentralia WB (dominio, contacto, privacidad, condiciones, eliminación de datos, icono, categoría).
- [x] WhatsApp: pruebas completas y revisión enviada el 26 nov (respuesta estimada ~16 dic).
- [x] Pruebas en el explorador del 30 nov (Meta tarda hasta 24 h en mostrarlas): Facebook (6 permisos), Instagram (instagram_basic, instagram_manage_messages), Human Agent, ads_management, ads_read, pages_manage_ads, leads_retrieval, catalog_management.

## Pendiente, en orden
1. [x] **Dueño, hoy · explorador:** prueba de `instagram_content_publish` (30 nov: quota_usage 0 ✅) (solo consulta el límite, no publica).
2. [x] **Dueño, hoy · explorador:** prueba de `instagram_manage_comments` (30 nov: `17841443950091905/media` y `17990946836830554/comments` vacío ✅).
3. [ ] **Dueño, mañana 1 dic:** capturas de Revisión → Tests (todos los casos de uso) para confirmar que las pruebas del 30 nov quedaron «Completada».
4. [x] **Claude · programar:** módulo «Facebook e Instagram · comentarios automáticos» en Oficina → Redes sociales (30 nov). Probado con Meta simulado: 37/37 (`panel/plataforma/meta-social.prueba.js`). Usa el inicio de sesión de **Facebook** (permisos de páginas + instagram_basic/manage_comments/manage_messages, ya probados). Los `instagram_business_*` NO salen de aquí: salen al conectar Instagram en Chatwoot (paso 4c).
   - 4a. [x] **Dueño:** instalar el paquete (30 nov, con el arreglo de la vuelta de Facebook).
   - 4b. [x] (30 nov: ajustes, dirección de vuelta en Meta, Kaizen Consulting + @kaizenconsultor.ia conectadas; **prueba real OK**: comentario «¿cuánto cuesta automatizar mi WhatsApp?» → respuesta pública + privada, ✅. La IA no dio precio porque la base de Kaizen no tiene servicios/precios: cargar el documento de servicios) **Dueño con guía:** Oficina → Redes sociales → ⚙️ Ajustes de Meta: identificador de la app 3276465299213121; copiar la «Dirección de vuelta» en Meta → Inicio de sesión con Facebook → URI de redireccionamiento de OAuth válidos. Luego «Conectar Facebook e Instagram» con la empresa Kaizen y elegir la página Kaizen Consulting. Probar comentando una publicación.
   - 4c. [ ] **Juntos:** conectar el Instagram de Kaizen en Chatwoot (login de Instagram: App ID y secreto de Instagram en Super Admin) → pruebas de instagram_business_basic, instagram_business_manage_messages, instagram_business_manage_comments.
     - Verificado en el código de Chatwoot (rama develop, 30 nov): Chatwoot pide **solo** `instagram_business_basic` e `instagram_business_manage_messages`. **`instagram_business_manage_comments` NO sale de Chatwoot** → se prueba aparte (token de Instagram generado en el panel de Meta + consulta de comentarios; confirmar en pantalla).
     - Datos para Meta (producto Instagram → configuración de la API con inicio de sesión de Instagram): dirección de vuelta `https://redes.kaizenia.app/instagram/callback`; webhook `https://redes.kaizenia.app/webhooks/instagram` con campos `messages`, `messaging_seen`, `message_reactions`; token de verificación = el que se ponga en Chatwoot (no va al repositorio).
     - Chatwoot Super Admin → Ajustes de la app → **Instagram** (`/super_admin/app_config?config=instagram`): método «Instagram Login», `INSTAGRAM_APP_ID` y `INSTAGRAM_APP_SECRET` (son los **de Instagram**, distintos del 3276465299213121 de la app), `INSTAGRAM_VERIFY_TOKEN`; opcional `ENABLE_INSTAGRAM_CHANNEL_HUMAN_AGENT`. Los nombres pueden variar según la versión instalada de Chatwoot.
     - En modo desarrollo, la cuenta de Instagram de Kaizen probablemente debe tener rol en la app (evaluador de Instagram): confirmar en pantalla.
     - **Hallazgo 30 nov (capturas del dueño):** en Zentralia WB → caso de uso Instagram el menú tiene solo «Permisos y funciones», «API setup with Unified login», «Configuración de la API con el inicio de sesión con Facebook» y «Webhooks». **No aparece la configuración con inicio de sesión de Instagram** (donde estarían el identificador y la clave de Instagram). Meta recomienda ahora el «inicio de sesión unificado». Ya existe una configuración unificada (id 2210314946263534, token de usuario del sistema que no vence, permisos ads_management, ads_read, instagram_basic, instagram_manage_messages, instagram_manage_comments, instagram_content_publish; URL de vuelta = la de Oficina). No tocarla. El inicio de sesión unificado usa los nombres `instagram_*`, no `instagram_business_*`. Chatwoot solo lo trae en su versión más nueva (variables INSTAGRAM_UNIFIED_APP_ID/SECRET + INSTAGRAM_CONFIGURATION_ID). Siguiente: ver en «Permisos y funciones» si Meta todavía pide los `instagram_business_*`.
     - **Permisos y funciones (captura 30 nov, noche):** `instagram_business_basic`, `instagram_business_manage_messages`, `instagram_business_manage_comments` → «Listo para prueba», 0 llamadas (siguen en la app, pero sin configuración con login de Instagram no hay cómo generar su token). Con 0 también: instagram_basic/manage_messages/manage_comments/content_publish, Human Agent, ads_management, ads_read, catalog_management (probados el 30 nov en el explorador; Meta tarda hasta 24 h). Con llamadas: pages_read_engagement 34, pages_show_list 33, public_profile 41, business_management 3 («Revisión pendiente»).
     - **Decisión propuesta:** los `instagram_business_*` no hacen falta para Zentralia: los mensajes de Instagram entran por la página de Facebook (instagram_basic + instagram_manage_messages) y los comentarios por el módulo de Oficina (instagram_manage_comments). Confirmar con las capturas de Revisión → Tests del 1 dic (paso 3) si Meta los exige para el caso de uso Instagram. Si no los exige, el paso 4c se reduce a conectar el Instagram por la página en Chatwoot / la bandeja Zentralia.
5. [ ] **Claude · programar + dueño probar:** módulo de anuncios (crear anuncios, reglas automáticas, impulsar publicaciones, reporte semanal, clientes potenciales → CRM) funcionando con la cuenta «Marketing Kaizen Consulting». Cumple las 500 llamadas en 15 días (Marketing API Access Tier).
6. [ ] **Dueño con guía:** agregar a la revisión los permisos de mensajes, comentarios, Human Agent e Instagram (lista exacta en PLAN-REDES-SOMOS-VIAJES.md). Sin enviar todavía.
7. [ ] **Dueño con guion:** grabar los videos de cada permiso.
8. [ ] **Dueño:** enviar la 2.ª solicitud (mensajes, comentarios, Human Agent, Instagram).
9. [ ] **Dueño:** enviar la 3.ª solicitud (anuncios, clientes potenciales, catálogo) cuando se cumplan las 500 llamadas.
10. [ ] **Al aprobarse WhatsApp (~16 dic):** conectar los números de Somos Viajes con coexistencia, método de pago en WhatsApp Manager, plantillas (retomar después de 24 h, recordatorios, encuestas, enlace de pago).

## Pendientes que salieron en el camino
- [ ] **Bandeja Zentralia con motor oculto** (decisión 30 nov): todas las conversaciones dentro del panel de cada cliente, Chatwoot escondido como motor. Detalle en PLAN-REDES-SOMOS-VIAJES.md.
- [ ] Cargar servicios y precios de Kaizen en la Base del asistente (Kaizen Consulting IA), para que la IA conteste precios en comentarios y mensajes.
- [ ] Probar un comentario en Instagram desde otra cuenta (no la de Kaizen).

## Al final (recordárselo al dueño)
- Chat de las páginas web (Chatwoot Website) y TikTok.
