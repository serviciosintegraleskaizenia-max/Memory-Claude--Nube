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


## Tienda WooCommerce de un cliente → Zentralia Desk (paquete del 3 dic, noche)
1. El cliente debe tener **Zentralia Desk encendido** y su subdominio en Cloudflare hacia `http://127.0.0.1:3110`.
2. Oficina → Empresas y programas → el cliente → Panel del cliente → **🛒 Tienda WooCommerce** → escribir la dirección de la tienda → **Encender y generar la clave**.
3. Copiar la **URL de entrega** y el **Secreto** (el secreto se ve una sola vez).
4. En WordPress del cliente → WooCommerce → Ajustes → Avanzado → Webhooks → **Añadir webhook**, uno por tema: «Pedido creado», «Pedido actualizado», «Producto creado», «Producto actualizado», «Producto eliminado». En cada uno: estado Activo, la misma URL, el mismo secreto, API v3.
5. Para traer los productos que ya existen: Productos → marcar todos → Acciones en lote «Editar» → «Actualizar».
6. Revisar en el recuadro de Oficina que suben los «avisos recibidos» y que no hay mensaje rojo.

## Zentralia Desk en una sola dirección (paquete del 3 dic, noche 2)
1. Cloudflare → Zero Trust → Tunnels → pc-kaizen → Rutas → **Agregar aplicación publicada**: subdominio `desk`, dominio `kaizenia.app`,
   ruta vacía, URL del servicio **`http://localhost:3110`**. (Las rutas de cada empresa, como `pexsolutions.kaizenia.app`, se pueden dejar.)
2. Cada empresa entra en `https://desk.kaizenia.app` con su usuario; ve solo lo suyo.
3. Tú (Programador): Oficina → la empresa → Panel del cliente → **🖥️ Entrar a su Desk (como Kaizen)**. No hace falta contraseña.
4. Somos Viajes (y cualquier empresa con panel de correo): Oficina → la empresa → Panel del cliente → **«🔗 Botón del Desk en su panel de correo»**
   (o «Guardar cambios del Desk»). En su panel el botón «👥 CRM» pasa a ser **«🖥️ Zentralia Desk»** (recargar la página).
5. PEX: Desk → IA del negocio → **🧠 Entrenamiento** (la pantalla de siempre) y **⬇️ Descargar todo**.

## Usuarios y accesos (paquete del 3 dic, noche 5)
1. Oficina → **👥 Usuarios y accesos** → «Tu usuario Programador»: escribe tu usuario (ej. `kaizen.programador`) y una clave de 10 caracteres o más → Guardar.
   Con ese usuario entras al Desk de cualquier empresa. Si entras por `desk.kaizenia.app`, eliges la empresa.
2. Elige **Somos Viajes** → en «Zentralia Desk», Dirección: `somosviajes-desk.kaizenia.app` → Guardar dirección.
3. En la ficha de Somos Viajes → Panel del cliente → «🔗 Botón del Desk en su panel de correo» (una sola vez).
4. En «Panel de correo» marca **«Entra al Desk»** a quien deba entrar.
   Esas personas entran en `somosviajes-desk.kaizenia.app` con su **mismo usuario y clave del correo**, o con el botón «🖥️ Zentralia Desk» de su panel.

## Ingresos y pagos de clientes (paquete del 3 dic, noche 7)
1. Instalar el paquete con el comando de siempre.
2. Oficina → 🏛️ Administración → **💵 Ingresos**.
3. **Primero:** en Ingresos, botón «⚙️ Datos para pagar» (es el mismo de 🧾 Recibos) → poner banco, cuenta y titular de cada administración.
   - Eso es lo que el cliente ve al tocar «💳 Pagar».
   - Lo escribe el dueño en Oficina; no va al repositorio.
4. **Mensualidad de Somos Viajes (noviembre, US$ 750, pagada el 3 dic):** en «Cobros e ingresos» → «Registrar pago» en ese cobro → fecha 3 dic → subir el voucher → sale el recibo.
   - Si el cobro no aparece: «+ Ingreso» → Somos Viajes → «Mensualidad noviembre» → US$ 750 → de una vez → marcar «Ya me pagó».
5. **Servicios pequeños:**
   - «+ Servicio» en el catálogo, por ejemplo Logo US$ 20 o Campaña Meta mensual US$ 250.
   - Luego «+ Ingreso» → cliente (o «+ Cliente nuevo») → elegir el servicio.
6. **El cliente paga solo:**
   - 5 días antes le sale la franja con «💳 Pagar / subir voucher» en su panel de correo.
   - Sube el voucher → en Oficina → Inicio sale «💳 voucher por revisar».
   - En Ingresos: elegir el cobro → «Aprobar y registrar» → recibo.

## Operaciones ordenada (paquete del 3 dic, noche 8)
1. Instalar con el comando de siempre.
2. Operaciones → **Hoy**: tocar «🔒 Fijo» para abrir el candado, arrastrar los bloques con ⠿ y volver a tocar para dejarlos fijos.
3. **Agencias** → completar país y tipo (mayorista o minorista) en la tabla.
4. **Agencias** → pestaña «💲 Precios por tipo y país»:
   - «+ Tarifario» (ej. «Mayorista Perú»), con tipo y país.
   - Cargar los precios con «Subir Excel» o fila por fila.
   - Para tener el formato: «Bajar Excel».
5. **Cortesía**: abrir la reserva → «🎁 Marcar cortesía». Solo se manda voucher.
6. **Configuración** ahora solo la ve el Programador.

## Programas del Desk y Redes sociales (paquete del 3 dic, noche 10)
1. Instalar con el comando de siempre (actualiza Oficina y el panel del cliente).
2. Oficina → Herramientas → 📦 Catálogo de programas → abajo, «🖥️ Programas del Desk por empresa».
   - Marca lo que tiene cada empresa: IA del panel, Entrenamiento, Catálogo con IA, Redes (crear y publicar) y Video IA.
3. Para el video con IA: en esa fila, botón «🔑 Clave de video IA» → pega la clave de fal.ai. La pega el dueño; nunca va al chat.
4. En el Desk de la empresa: menú «📣 Redes sociales» → pestaña «🎨 Voz de la marca» → llenar y guardar.
5. Para publicar de verdad hace falta lo de CHECKLIST-META → «Publicar desde el Desk».

## 🚀 Alta de clientes (paquete del 4 dic)
Después de instalar, una sola vez (claves solo en Oficina, nunca en el chat):
1. **Cloudflare:** dash.cloudflare.com → arriba a la derecha, Mi perfil → **Tokens de API** → Crear token → «Crear token personalizado».
   - Permisos: **Cuenta → Cloudflare Tunnel → Editar** y **Zona → DNS → Editar**. Recursos de zona: solo `kaizenia.app`.
   - Copia el token → Oficina → **🚀 Alta de clientes** → Cloudflare → Conectar → pegar → «Guardar y comprobar». Debe decir «túnel pc-kaizen».
2. **Chatwoot:** entra a tu Chatwoot como Super Admin en `/super_admin` → **Platform Apps** → New → nombre «Zentralia» → guardar → copia el **Access token**.
   - Oficina → 🚀 Alta de clientes → Chatwoot → Conectar: dirección `http://localhost:3000` (desde el servidor) y la clave → «Guardar y comprobar».
3. Para dar de alta: «+ Nueva alta» → nombre, dirección, gerente (nombre, correo, usuario) → «Crear todo». Copia las contraseñas que salen (una sola vez).
4. «🧪 Probar todo» → todo en verde o amarillo → descarga los dos manuales y entrégalos.
