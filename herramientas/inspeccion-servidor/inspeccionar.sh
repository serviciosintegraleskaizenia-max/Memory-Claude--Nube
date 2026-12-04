#!/bin/bash
# © 2026 Kaizen Consulting IA · Zentralia App. Software propietario con licencia de uso: ver LICENCIA.md.
# Inspección del servidor de Zentralia — SOLO LECTURA (auditoría «Kaizen Comercial», Anexo A, partes B y respaldos).
# No cambia nada: no escribe archivos, no reinicia servicios, no toca bases de datos (solo consultas de lectura).
# No muestra claves: todo lo que parezca contraseña, token o clave sale tapado como ***.
# Lo lanza inspeccionar-servidor.ps1 desde la PC:  ssh zentralia "bash -s" < inspeccionar.sh
set -u
export LC_ALL=C
PG=${PG:-chatwoot-postgres-1}
APPS=/srv/zentralia/apps
T() { timeout 25 "$@" 2>&1; }
titulo() { echo; echo "=================== $1 ==================="; }
# Tapa valores sensibles: clave=valor, «clave: valor», URLs con usuario:contraseña@ y cadenas largas tipo token.
tapar() {
  sed -E \
    -e 's#(://[^:/@ ]+):[^@ ]+@#\1:***@#g' \
    -e 's#^(Environment=[A-Za-z_][A-Za-z0-9_]*=).*#\1***#' \
    -e 's#(Bearer|Basic|Token) [^ "'"'"']+#\1 ***#Ig' \
    -e 's#((pass|passwd|password|clave|secret|secreto|token|apikey|api_key|key|llave|auth|authorization|credential|credentials|cookie|private)[A-Za-z0-9_]*["'"'"']?[[:space:]]*[=:][[:space:]]*)["'"'"']?[^"'"'"'[:space:],;]+#\1***#Ig' \
    -e 's#[A-Za-z0-9+_]{32,}#[cadena-larga-tapada]#g'
}

titulo "1. Sistema"
date -Is
T cat /etc/os-release | grep -E '^(PRETTY_NAME|VERSION_ID)='
T uname -r
T uptime
T nproc
T free -m
T df -h -x tmpfs -x devtmpfs -x overlay
echo "Node: $(T node -v)"
echo "Docker: $(T docker --version)"

titulo "2. Servicios de Zentralia (systemd)"
T systemctl list-units --all --no-pager --plain 'zentralia*' 'cloudflared*' 'docker*' 'nginx*' 'caddy*' 'postgres*' 'fail2ban*' 'ufw*'
T systemctl list-timers --all --no-pager --plain 'zentralia*'
for u in $(systemctl list-unit-files --no-pager --plain 'zentralia*' 2>/dev/null | awk '/\.(service|timer|path)/{print $1}'); do
  echo "--- $u"
  T systemctl cat "$u" | grep -vE '^\s*$' | tapar
done

titulo "3. Puertos abiertos (quién escucha)"
T ss -ltnpH | awk '{print $4, $6}' | sed -E 's/users:\(\("([^"]+)".*/\1/' | sort -u

titulo "4. Docker (contenedores, sin variables)"
T docker ps -a --format '{{.Names}} | {{.Image}} | {{.Status}} | {{.Ports}}'
echo "--- Volúmenes"
T docker volume ls --format '{{.Name}}'
echo "--- Archivos docker-compose encontrados (solo la ruta)"
T find / -xdev -maxdepth 4 \( -name 'docker-compose*.yml' -o -name 'compose*.yml' -o -name 'docker-compose*.yaml' \) -not -path '*/node_modules/*' 2>/dev/null | head -20

titulo "5. Cloudflare (túnel)"
echo "cloudflared: $(T cloudflared --version | head -1)"
T systemctl is-active cloudflared
for f in /etc/cloudflared/config.yml /root/.cloudflared/config.yml /etc/cloudflared/config.yaml; do
  [ -f "$f" ] && { echo "--- $f (solo direcciones y servicios)"; grep -E '^\s*(-\s*)?(hostname|service|tunnel):' "$f" | sed -E 's/(tunnel:\s*).*/\1[id tapado]/'; }
done
echo "(Si el túnel se maneja desde el panel de Cloudflare, las rutas no están en este servidor: se ven en Zero Trust → Tunnels.)"

titulo "6. Base de datos (PostgreSQL en Docker: $PG)"
if docker inspect "$PG" >/dev/null 2>&1; then
  Q() { timeout 25 docker exec "$PG" psql -U postgres -AtF ' | ' -d "$1" -c "$2" 2>&1; }
  echo "Versión: $(Q postgres 'SHOW server_version')"
  echo "--- Bases (nombre | dueño | tamaño)"
  Q postgres "SELECT datname, pg_get_userbyid(datdba), pg_size_pretty(pg_database_size(datname)) FROM pg_database WHERE NOT datistemplate ORDER BY 1"
  echo "--- Usuarios de la base (nombre | superusuario | puede entrar) — sin contraseñas"
  Q postgres "SELECT rolname, rolsuper, rolcanlogin FROM pg_roles WHERE rolname NOT LIKE 'pg\_%' ORDER BY 1"
  echo "--- Conexiones abiertas (base | usuario | programa | cuántas)"
  Q postgres "SELECT datname, usename, application_name, count(*) FROM pg_stat_activity WHERE datname IS NOT NULL GROUP BY 1,2,3 ORDER BY 1,2"
  for db in $(Q postgres "SELECT datname FROM pg_database WHERE NOT datistemplate AND datname NOT IN ('postgres') ORDER BY 1"); do
    echo "--- Base $db: tablas (nombre | filas aprox.)"
    Q "$db" "SELECT relname, n_live_tup FROM pg_stat_user_tables ORDER BY n_live_tup DESC, relname LIMIT 400"
    echo "    claves foráneas: $(Q "$db" "SELECT count(*) FROM information_schema.table_constraints WHERE constraint_type = 'FOREIGN KEY'")"
  done
else
  echo "No encontré el contenedor $PG. Contenedores con postgres:"; T docker ps --format '{{.Names}} {{.Image}}' | grep -i postgres
fi

titulo "7. Programas instalados en $APPS"
for a in "$APPS"/*/; do
  [ -d "$a" ] || continue
  echo "--- $a  (cambiado: $(stat -c %y "$a" | cut -d. -f1), tamaño sin node_modules: $(du -sh --exclude=node_modules "$a" 2>/dev/null | cut -f1))"
  ls -1 "$a" | head -60 | tr '\n' ' '; echo
done
echo "--- Huella de los archivos principales (para comparar con el repositorio; sha256 corto)"
for a in "$APPS"/*/; do
  for f in servidor.js index.html oficina.html operaciones.html desk.js desk.html esquema.sql plataforma/oficina.js plataforma/central.js plataforma/crm.js plataforma/operaciones.js; do
    [ -f "$a$f" ] && echo "$(sha256sum "$a$f" | cut -c1-12)  $a$f"
  done
done
echo "--- Cotizador viejo (rama del 7 nov): ¿existe en el servidor?"
for a in "$APPS"/*/; do
  for f in cotizador.js cotizador-panel.js tarifas/tarifas.json tarifas/conocimiento.json; do
    [ -e "$a$f" ] && echo "SÍ  $a$f  (cambiado: $(stat -c %y "$a$f" | cut -d. -f1))"
  done
done
grep -l "require('./cotizador')" "$APPS"/*/servidor.js 2>/dev/null | sed 's/^/USADO en: /' || true
echo "(si no sale nada arriba, el cotizador viejo no está instalado)"

titulo "8. Respaldos"
T systemctl is-active zentralia-respaldo.timer
T systemctl show zentralia-respaldo.timer -p LastTriggerUSec -p NextElapseUSecRealtime
echo "--- Copias guardadas en el servidor (nombre | tamaño | fecha)"
T ls -lh --time-style=+%Y-%m-%d_%H:%M /srv/zentralia/respaldos 2>/dev/null | awk 'NR>1{print $7" | "$5" | "$6}'
echo "--- Último resultado (sin claves)"
[ -f /srv/zentralia/respaldos/ultimo-respaldo.json ] && tapar < /srv/zentralia/respaldos/ultimo-respaldo.json | head -c 3000; echo
echo "--- Registro de las últimas 3 corridas"
T journalctl -u zentralia-respaldo --no-pager -n 40 -o short-iso | tapar
echo "--- Copias del código anterior"
T ls -1 /srv/zentralia/datos/codigo-anterior 2>/dev/null | tail -5

titulo "9. Seguridad básica del servidor"
echo "--- SSH (solo estas opciones)"
T sshd -T 2>/dev/null | grep -Ei '^(permitrootlogin|passwordauthentication|pubkeyauthentication|port) '
echo "--- Cortafuegos"
T ufw status | head -20
T nft list ruleset 2>/dev/null | grep -cE 'drop|reject' | sed 's/^/reglas nft que bloquean: /'
echo "--- fail2ban: $(T systemctl is-active fail2ban)"
echo "--- Actualizaciones pendientes: $(T apt list --upgradable 2>/dev/null | grep -c upgradable) (de seguridad: $(T apt list --upgradable 2>/dev/null | grep -c -i security))"
echo "--- Usuario con el que corren los paneles"
T ps -eo user,comm,args --no-headers | grep -E 'node .*(servidor|respaldo)\.js' | grep -v grep | awk '{print $1, $3, $4}'
echo "--- Tareas programadas (cron de root, tapadas)"
T crontab -l 2>/dev/null | grep -v '^#' | tapar
ls -1 /etc/cron.d 2>/dev/null | sed 's/^/cron.d: /'

titulo "FIN"
echo "Inspección terminada sin cambiar nada. Revisa que no aparezca ninguna clave y manda este archivo."
