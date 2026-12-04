#!/bin/bash
# Zentralia - instala el panel del cliente (PEX Solution y los que sigan) en el servidor.
# Lo llama instalar-panel-cliente.ps1 desde la PC. No toca Oficina ni Somos Viajes.
set -e
D=$(cd "$(dirname "$0")" && pwd)
APP=/srv/zentralia/apps/panel-cliente
ENV=/srv/zentralia/datos/panel-cliente.env
UNIDAD=zentralia-panel-cliente
falla() { echo; echo "    FALLA: $1"; echo "    No sigas: mandame este mensaje."; exit 1; }
[ "$(id -u)" = 0 ] || falla "hay que correrlo como root"
[ -f "$D/servidor.js" ] || falla "no vino servidor.js"
id zentralia >/dev/null 2>&1 || falla "no existe el usuario zentralia"

echo "== 1/4 Revisando el código"
# Todos los .js del panel (menos las pruebas): así un archivo nuevo nunca se queda sin revisar ni sin copiar (4 dic: faltó pdf-simple.js).
for f in "$D"/*.js; do case "$f" in *.prueba.js) ;; *) node --check "$f" || falla "$(basename "$f") tiene errores";; esac; done
echo "    OK  sin errores"

echo "== 2/4 Base de datos"
ORIGEN=""
for a in panel-correos kaizen-pruebas; do [ -f "/srv/zentralia/apps/$a/config.js" ] && { ORIGEN=$a; break; }; done
[ -n "$ORIGEN" ] || falla "no encuentro la configuración de la base de Oficina"
CLAVE_PG=$(node -e "console.log(require('/srv/zentralia/apps/$ORIGEN/config.js').db.password)")
[ -n "$CLAVE_PG" ] || falla "la configuración no trae la clave de PostgreSQL"
ESCAPADA=$(node -e "console.log(encodeURIComponent(process.argv[1]))" "$CLAVE_PG")
node "$D/crear-base.js" "$CLAVE_PG" "/srv/zentralia/apps/$ORIGEN" || falla "no pude crear la base panel_cliente"
echo "    OK  base panel_cliente lista"

echo "== 3/4 Copiando el panel"
mkdir -p "$APP" /srv/zentralia/datos
cp "$D/index.html" "$D/desk.html" "$D/esquema.sql" "$D/package.json" "$D/LEEME.md" "$D/LICENCIA.md" "$D/crear-cuenta.sh" "$D/plantillas-pex.json" "$D/modelos-negocio.json" "$APP/"
for f in "$D"/*.js; do case "$f" in *.prueba.js) ;; *) cp "$f" "$APP/";; esac; done
# Antes de reiniciar: que el panel pueda cargar todos sus archivos (si falta uno, se avisa aquí y no se cae el servicio a ciegas).
(cd "$APP" && node -e "require('./desk.js'); require('./redes.js'); require('./woocommerce.js')" ) || falla "al panel le falta un archivo: revisa el mensaje de arriba"
if [ ! -d "$APP/node_modules/pg" ]; then
  if [ -d /srv/zentralia/apps/panel-correos/node_modules/pg ]; then
    cp -r /srv/zentralia/apps/panel-correos/node_modules "$APP/"
  else
    (cd "$APP" && npm install --omit=dev --no-audit --no-fund) || falla "no pude instalar el módulo pg"
  fi
fi
if [ ! -f "$ENV" ]; then
  INTERNO=$(openssl rand -hex 24)
  printf 'PANEL_CLIENTE_DB=postgres://postgres:%s@127.0.0.1:5432/panel_cliente\nPANEL_CLIENTE_PUERTO=3110\nPANEL_CLIENTE_INTERNO=%s\nPANEL_CLIENTE_SEGURO=0\n' "$ESCAPADA" "$INTERNO" > "$ENV"
  chmod 600 "$ENV"
fi
# Lector de PDF (para que la IA lea los PDF de entrenamiento). Si no se puede instalar, los PDF los lee la IA con visión.
if [ ! -f "$APP/node_modules/pdf-parse/lib/pdf-parse.js" ]; then
  if [ -f /srv/zentralia/apps/panel-correos/node_modules/pdf-parse/lib/pdf-parse.js ]; then
    for m in pdf-parse node-ensure debug ms; do [ -d "/srv/zentralia/apps/panel-correos/node_modules/$m" ] && cp -r "/srv/zentralia/apps/panel-correos/node_modules/$m" "$APP/node_modules/"; done
  fi
  [ -f "$APP/node_modules/pdf-parse/lib/pdf-parse.js" ] || (cd "$APP" && npm install pdf-parse@1.1.1 --omit=dev --no-audit --no-fund --no-save >/dev/null 2>&1) || true
fi
if (cd "$APP" && node -e "require('pdf-parse/lib/pdf-parse.js')" 2>/dev/null); then echo "    OK  lector de PDF instalado"
else echo "    AVISO: no pude instalar el lector de PDF; los PDF los leerá la IA con visión (cuesta un poco más)"; fi
chown -R zentralia:zentralia "$APP"
chown zentralia:zentralia "$ENV"
# Oficina (zentralia-central) lee la clave interna de este archivo. Si corre con otro usuario, se le da solo lectura.
UOF=$(systemctl show -p User --value zentralia-central 2>/dev/null || true)
if [ -n "$UOF" ] && [ "$UOF" != zentralia ] && [ "$UOF" != root ] && id "$UOF" >/dev/null 2>&1; then
  chgrp "$(id -gn "$UOF")" "$ENV" && chmod 640 "$ENV"
fi
chmod +x "$APP/crear-cuenta.sh"
echo "    OK  copiado"

echo "== 4/4 Arrancando el servicio"
cat > "/etc/systemd/system/$UNIDAD.service" <<UNIT
[Unit]
Description=Zentralia - panel del cliente
After=network.target postgresql.service

[Service]
User=zentralia
WorkingDirectory=$APP
EnvironmentFile=$ENV
ExecStart=$(command -v node) $APP/servidor.js
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable "$UNIDAD" >/dev/null 2>&1 || true
systemctl restart "$UNIDAD"
sleep 5
c=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 http://127.0.0.1:3110/ || true)
[ "$c" = 200 ] && echo "    OK  panel del cliente responde en 127.0.0.1:3110" || echo "    AVISO: respondió $c. Espera 20 s; si sigue, manda: journalctl -u $UNIDAD -n 30"
echo
echo "================ RESUMEN ================"
echo "Servicio panel del cliente: $(systemctl is-active $UNIDAD)"
echo "Responde en 127.0.0.1:3110. Zentralia Desk: misma dirección + /desk (se enciende por empresa en Oficina)."
echo "=========================================="
