# Cómo instalar el paquete del panel

Cada paquete que se entrega viene con este comando. Se pega una sola vez en PowerShell, en la PC del dueño.

1. Descargar el archivo `zentralia-actualizacion.zip` (el último que se entregó).
2. Abrir PowerShell y pegar esta línea:

```bash
cd "$env:USERPROFILE\Downloads"; Expand-Archive -Force zentralia-actualizacion.zip -DestinationPath .; cd zentralia-actualizacion; powershell -ExecutionPolicy Bypass -File .\actualizar-servidor.ps1
```

3. Pedirá la frase de la llave del servidor una sola vez (sube e instala en la misma conexión).
   Si el paquete trae la carpeta `panel-cliente`, instala primero el panel del cliente (puerto 3110) y luego Oficina.
4. Al terminar muestra "Listo" en verde. Si sale en rojo, mandar lo que aparece arriba. Los paneles se reinician: los usuarios conectados deben volver a entrar.

Si el zip se llama distinto (por ejemplo `zentralia-actualizacion (1).zip`), cambiar el nombre en la primera parte del comando.

## Zentralia Desk (desde el paquete del 2 dic)
El paquete trae `panel-cliente` con Zentralia Desk. Después de instalar:
1. Oficina → Automatización → el cliente (Kaizen) → pestaña del Panel → recuadro **Zentralia Desk**.
2. Elegir el modelo de negocio, la Bandeja (copiar el Chatwoot de la empresa o escribir cuenta y token) y pulsar **Encender Zentralia Desk**.
3. Para entrar desde internet: Cloudflare → Zero Trust → Tunnels → pc-kaizen → Rutas → agregar el subdominio de la empresa hacia `http://127.0.0.1:3110`.
4. Entrar con el usuario y la contraseña del panel: abre solo `/desk`.

## PEX Solutions → Zentralia Desk (paquete del 3 dic, noche)
Se enciende en **su misma cuenta**: no se migra ni se borra nada. Pasos, uno por uno:
1. **Respaldo del entrenamiento** (en el servidor, PowerShell, en la carpeta del panel del cliente; usa la misma variable de base de datos que el servicio):
   `node crear-cliente.js respaldo-ia --usuario pexsolutions`
   Crea `respaldo-ia-pexsolutions-AAAA-MM-DD.json` con instrucciones, documentos y memoria. Guárdalo también en Drive.
   (Si algún día se pierde algo: `node crear-cliente.js restaurar-ia --usuario pexsolutions --archivo <ese archivo>`; no borra nada.)
2. Oficina → Empresas y programas → PEX → Panel del cliente → **Zentralia Desk**: modelo **Construcción y obras** → **Encender**.
3. En la misma ficha: **🧠 Prompt maestro** → pegar el texto que mandó PEX → Guardar (la IA lo usa siempre primero).
4. Cloudflare → túnel → ruta **pexsolutions.kaizenia.app** hacia `http://127.0.0.1:3110` (si no está).
5. PEX entra con su usuario y clave de siempre: abre Zentralia Desk. Su panel viejo sigue en `/?clasico` (escondido, no borrado).

