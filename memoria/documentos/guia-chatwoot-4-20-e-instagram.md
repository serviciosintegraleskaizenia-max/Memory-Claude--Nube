# Chatwoot: actualizar a 4.20.2 y conectar Instagram con el inicio unificado

Preparado el 1 dic. Hoy el servidor tiene **Chatwoot 4.18.0** (imagen `chatwoot/chatwoot@sha256:a4b7eea7…`), que no trae
el inicio unificado de Instagram. Llegó en la **4.20.0**; la última es la **4.20.2**.

**Por qué es de bajo riesgo:** el archivo de instalación de Chatwoot (`docker-compose.production.yaml`) es idéntico entre
4.18.0 y 4.20.2; la base sigue siendo `pgvector/pgvector:pg16`; solo hay ajustes nuevos opcionales. Se pierde el servicio
unos 5 minutos. Conversaciones, cuentas, asesores y bandejas se quedan.

---

## Parte 1 · Actualizar (se hace con Claude, comando por comando)

### 1.1 Ver dónde está instalado (solo mira)
```bash
ssh zentralia "docker inspect chatwoot-rails-1 | grep -E 'compose.project.working_dir|compose.project.config_files'; docker exec chatwoot-rails-1 env | grep -E '^POSTGRES_(DATABASE|USERNAME|HOST)='; df -h / | tail -1"
```
Con esa respuesta Claude arma los comandos exactos de 1.2 a 1.4 (carpeta, nombre del archivo y de la base).
Si la carpeta es `/data/compose/…`, Chatwoot se instaló desde **Portainer**: en ese caso la imagen se cambia en Portainer
(Stacks → chatwoot → Editor) en vez de con `sed`.

### 1.2 Copia de seguridad de la base (antes de tocar nada)
Molde (Claude cambia CARPETA, USUARIO y BASE por los reales):
```bash
ssh zentralia "docker exec chatwoot-postgres-1 pg_dump -U USUARIO -Fc BASE > /root/respaldo-chatwoot-antes-4-20.dump && ls -lh /root/respaldo-chatwoot-antes-4-20.dump"
```
Tiene que mostrar un archivo con tamaño (varios MB). Si sale 0 o error, **no se sigue**.

### 1.3 Cambiar la versión y actualizar
Molde:
```bash
ssh zentralia "cd CARPETA && cp ARCHIVO ARCHIVO.antes-4-20 && sed -i -E 's#image: chatwoot/chatwoot(:[^ ]*|@sha256:[0-9a-f]+)?#image: chatwoot/chatwoot:v4.20.2#' ARCHIVO && grep -n 'image:' ARCHIVO && docker compose -f ARCHIVO pull rails sidekiq && docker compose -f ARCHIVO run --rm rails bundle exec rails db:chatwoot_prepare && docker compose -f ARCHIVO up -d rails sidekiq"
```

### 1.4 Comprobar
```bash
ssh zentralia "docker exec chatwoot-rails-1 sh -c 'grep -m1 version: config/app.yml; grep -c INSTAGRAM_UNIFIED_APP_ID config/installation_config.yml'"
```
Debe decir `version: '4.20.2'` y `1`. Entra a `redes.kaizenia.app` y revisa que estén tus bandejas y conversaciones.

### Si algo sale mal (vuelta atrás)
1. Volver el archivo: `cp ARCHIVO.antes-4-20 ARCHIVO` y `docker compose -f ARCHIVO up -d rails sidekiq`.
2. Solo si la base quedó dañada: restaurar la copia con `pg_restore --clean` (Claude te da el comando exacto).

---

## Parte 2 · Instagram con inicio unificado (el cliente no hace nada)

**Cómo funciona:** el cliente comparte su Instagram con Kaizen como socio. Tú se lo asignas al **usuario del sistema** de
Kaizen. En Chatwoot pulsas «Continue with Facebook», eliges el Instagram del cliente y queda conectado. La conexión no vence.
Chatwoot lista las cuentas con `me/assigned_instagram_accounts` (las asignadas al usuario del sistema) y las suscribe a
`messages, message_reactions, messaging_seen`.

### 2.1 En Meta (developers.facebook.com → Zentralia WB)
1. **Inicio de sesión con Facebook para empresas → Configuración:** en «URI de redireccionamiento de OAuth válidos» agrega
   `https://redes.kaizenia.app/instagram/callback` (deja también la de Oficina).
2. **Configuración de inicio de sesión:** usa la que ya existe (ID `2210314946263534`, token de usuario del sistema,
   permisos de Instagram y anuncios). Opcional y más ordenado: crear otra solo para Chatwoot, con token de usuario del
   sistema y los permisos `instagram_basic`, `instagram_manage_messages`, `pages_show_list`, `business_management`.
3. **Casos de uso → Instagram → Webhooks:** URL `https://redes.kaizenia.app/webhooks/instagram`, token de verificación =
   el mismo que pondrás en Chatwoot (`INSTAGRAM_VERIFY_TOKEN`; lo inventas tú, no va al repositorio). Suscribir los
   campos `messages`, `messaging_seen` y `message_reactions`.
4. **Configuración del negocio (business.facebook.com) → Usuarios del sistema →** el usuario del sistema de Kaizen →
   **Asignar activos** → Cuentas de Instagram (y páginas) de Kaizen y de cada cliente que te dio acceso de socio.

### 2.2 En Chatwoot (redes.kaizenia.app/super_admin → Settings / App config → Instagram)
| Campo | Qué poner |
|---|---|
| Login method for new connections | **Unified Login (recommended for new Meta apps)** |
| Instagram Unified Login Meta App ID | `3276465299213121` |
| Instagram Unified Login Meta App Secret | La clave secreta de Zentralia WB (la copias de Meta; nunca al chat) |
| Instagram Unified Login Configuration ID | `2210314946263534` (o la nueva del paso 2.1.2) |
| Instagram Verify Token | El mismo del webhook del paso 2.1.3 |
| Enable human agent for instagram channel | Encendido |

En **Facebook** (misma pantalla, config `facebook`): **Enable human agent for messenger channel** encendido
(`ENABLE_MESSENGER_CHANNEL_HUMAN_AGENT`).

### 2.3 Conectar
Chatwoot → cuenta de la empresa → Settings → Inboxes → **Add inbox → Instagram → Continue with Facebook** → elegir la
cuenta → listo. Probar con un mensaje directo desde otra cuenta.

**Ojo mientras la app no esté publicada (modo desarrollo):** Meta solo entrega mensajes de cuentas con rol en la app.
Con Kaizen funciona para las pruebas; con clientes reales, después de la aprobación y de publicar la app.
