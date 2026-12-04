# © 2026 Kaizen Consulting IA · Zentralia App. Software propietario con licencia de uso: ver LICENCIA.md.
# Inspección del servidor — SOLO LECTURA. Se conecta como siempre (ssh zentralia), mira y guarda un informe en el Escritorio.
# No instala, no reinicia y no cambia nada. Las claves salen tapadas (***).
$ErrorActionPreference = 'Stop'
$aqui = Split-Path -Parent $MyInvocation.MyCommand.Path
$script = Join-Path $aqui 'inspeccionar.sh'
if (-not (Test-Path $script)) { Write-Host 'No encuentro inspeccionar.sh. Extrae el zip completo y ejecuta este archivo desde esa carpeta.' -ForegroundColor Red; exit 1 }
$fecha = Get-Date -Format 'yyyy-MM-dd_HHmm'
$salida = Join-Path ([Environment]::GetFolderPath('Desktop')) "informe-servidor-$fecha.txt"
Write-Host ''
Write-Host '== Revisando el servidor (solo mirar, no cambia nada). Escribe la contraseña de tu llave UNA vez.' -ForegroundColor Cyan
cmd /c "ssh zentralia `"bash -s`" < `"$script`" > `"$salida`" 2>&1"
if (-not (Test-Path $salida) -or (Get-Item $salida).Length -lt 200) {
  Write-Host 'No se pudo revisar el servidor. Mándame lo que aparece arriba.' -ForegroundColor Red; exit 1
}
Write-Host ''
Write-Host "Listo. El informe quedó en tu Escritorio: $salida" -ForegroundColor Green
Write-Host '1. Ábrelo y mira por encima que no aparezca ninguna clave (deben salir como ***).' -ForegroundColor Green
Write-Host '2. Súbelo al chat de Claude.' -ForegroundColor Green
