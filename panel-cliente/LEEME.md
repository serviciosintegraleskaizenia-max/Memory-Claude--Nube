# Panel del cliente

Un panel por cliente, en su propio servidor y con su propia base de datos.
No comparte sesiones ni código con Oficina.

## Archivos
- `index.html`: la página que ve el cliente.
- `servidor.js`: el servidor (API y página). Puerto por defecto: 3110.
- `esquema.sql`: las tablas. Se crean solas al arrancar.
- `crear-cliente.js`: herramienta del dueño para crear, suspender y activar cuentas.
- `package.json`: dependencia `pg` (PostgreSQL).

## Probar en tu computadora
1. Instala PostgreSQL y crea una base vacía llamada `panel_cliente`.
2. Instala Node.js (versión 18 o mayor) y, en esta carpeta, ejecuta: `npm install`
3. Crea una cuenta de prueba:
   `node crear-cliente.js crear --usuario pexsolutions --clave "clave-de-8-o-mas" --nombre "PEX Solution"`
4. Arranca el servidor con la base:
   - PowerShell: `$env:PANEL_CLIENTE_DB="postgres://postgres:TU_CLAVE@localhost/panel_cliente"; node servidor.js`
5. Abre en el navegador: http://127.0.0.1:3110

## Órdenes del dueño
- `node crear-cliente.js listar`
- `node crear-cliente.js suspender --usuario pexsolutions --motivo "Pago pendiente"`
- `node crear-cliente.js activar --usuario pexsolutions`
- `node crear-cliente.js respaldo-ia --usuario pexsolutions` → guarda en un archivo todo lo que se le enseñó a la IA (instrucciones, prompt maestro, documentos, memoria 👍/👎).
- `node crear-cliente.js restaurar-ia --usuario pexsolutions --archivo respaldo-ia-pexsolutions-AAAA-MM-DD.json` → lo vuelve a cargar (agrega lo que falte; no borra nada).

**Prompt maestro (3 dic):** Kaizen lo pega en Oficina → ficha → Panel del cliente → «🧠 Prompt maestro». La IA lo pone primero en cada respuesta
(chat de prueba, respuestas rápidas y Zentralia Desk). La IA del Desk también usa el entrenamiento clásico (instrucciones, memoria y archivos).
Memoria ampliada: archivos completos hasta 160 mil caracteres (antes 60 mil), 300 recuerdos (antes 150), 60 mensajes de conversación.
- `node crear-cliente.js clave --usuario pexsolutions --clave "nueva-clave"`

Suspender una cuenta cierra su sesión y, al entrar, le muestra el motivo.

## Variables
- `PANEL_CLIENTE_DB`: dirección de la base de PostgreSQL.
- `PANEL_CLIENTE_PUERTO`: puerto (3110 por defecto).
- `PANEL_CLIENTE_INTERNO`: clave que usará Oficina para escribir al chat y marcar presencia. Sin ella, esos endpoints no responden.
- `PANEL_CLIENTE_SEGURO=1`: la cookie solo viaja por HTTPS (activarlo en el servidor).

## Lo que todavía no está conectado
- Conversaciones de Chatwoot, correo y WhatsApp/Facebook/Instagram: se conectan en la siguiente etapa, cuando Meta y los canales estén listos.
- El chat con Kaizen ya guarda mensajes. Oficina todavía no los lee ni responde desde aquí.

## Zentralia Desk (2 dic)
El panel de la empresa por trabajador, en el mismo servidor: `desk.js` (API `/api/desk/...`), `desk.html` (página `/desk`),
`modelos-negocio.json` (catálogo base por rubro, sin precios). Se enciende por cuenta desde Oficina (Zentralia Desk) o con
`/api/interno/configurar` → `desk: { activo, modelo, chatwoot: { url, cuenta, token } }`. Con el Desk encendido, el dueño entra
con su usuario de siempre y va a `/desk`; el panel de antes sigue en `/?clasico=1`.
- Usuario de mantenimiento de Kaizen (oculto): `/api/interno/desk-mantenimiento` (o desde Oficina).
- Variable opcional: `PANEL_CLIENTE_MODELO_IMAGEN` (modelo de OpenRouter para crear fotos de productos).
- Pruebas: `node desk-falsos.prueba.js` (Chatwoot e IA falsos) + panel en 3120 con base vacía → `node desk.prueba.js` y `node desk-pantalla.prueba.js <carpeta>`.
- Paquete 2 (3 dic): modelos de negocio de Oficina (`/api/interno/desk-modelos`), documentos de la IA por parte (`/api/desk/ia/docs`),
  avisos de la mañana (`desk_avisos`, revisión cada 5 min; `PANEL_CLIENTE_ZONA` o `empresa.zona` para la hora), encuestas públicas
  en `/encuesta/<usuario>`. Pruebas: `desk2.prueba.js` y `desk2-pantalla.prueba.js` (después de las del paquete 1).


**Tienda WooCommerce (3 dic):** `woocommerce.js` recibe los webhooks de WooCommerce en `/api/woocommerce/<usuario>` (firma HMAC-SHA256 con la clave
que genera Oficina, guardada cifrada en `desk_woo`). Pedidos → clientes + ventas «WEB-n.º»; productos → catálogo con precio y stock. Prueba: `woocommerce.prueba.js`.
