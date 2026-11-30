#!/bin/bash
# Arma zentralia-actualizacion.zip desde el último commit (lo que está guardado en git, nada más):
#   zentralia-actualizacion/actualizar-servidor.ps1   ← el dueño lo ejecuta en su PC
#   zentralia-actualizacion/servidor/actualizar-paneles.sh + servidor/panel/...   ← Oficina y paneles
#   zentralia-actualizacion/panel-cliente/...         ← panel del cliente (PEX y los que sigan)
# Uso: bash herramientas/armar-paquete.sh [carpeta_de_salida]
set -e
REPO=$(cd "$(dirname "$0")/.." && pwd)
SALIDA=${1:-$REPO/../paquete-limpio}
mkdir -p "$SALIDA"
T=$(mktemp -d); D="$T/zentralia-actualizacion"
mkdir -p "$D/servidor"
git -C "$REPO" archive HEAD panel | tar -x -C "$D/servidor"
git -C "$REPO" archive HEAD panel-cliente | tar -x -C "$D"
cp "$D/servidor/panel/servidor/actualizar-paneles.sh" "$D/servidor/"
cp "$D/servidor/panel/servidor/actualizar-servidor.ps1" "$D/"
for f in $(cd "$D" && find . -name '*.js'); do node --check "$D/$f" || { echo "ERROR de sintaxis en $f"; exit 1; }; done
rm -f "$SALIDA/zentralia-actualizacion.zip"
(cd "$T" && zip -qr "$SALIDA/zentralia-actualizacion.zip" zentralia-actualizacion)
rm -rf "$T"
echo "PAQUETE OK: $SALIDA/zentralia-actualizacion.zip (commit $(git -C "$REPO" rev-parse --short HEAD))"
