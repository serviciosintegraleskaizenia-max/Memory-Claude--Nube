# Flujo n8n: Correo de Prueba

Lee los correos de la bandeja de entrada de las últimas 48 horas (leídos o no, sin
marcarlos), descarta los ya guardados, los clasifica con
Nemotron (OpenRouter) y guarda el resultado en la tabla `clasificacion` de Postgres.

```
Gmail → Traducir correo → Execute a SQL query → If (nuevo) → Limpiar texto
      → Nvidia/Nemotron-3.5 → Code in JavaScript → Insert rows in a table
```

## Importar

En n8n: **⋯ → Import from File** y elegir `correo-de-prueba.json`. Las credenciales
(Gmail, Postgres, OpenRouter) se reasignan en cada nodo; el archivo no guarda claves.

## Reglas para no romperlo

- **Gmail** con *Simplify* apagado: con Simplify encendido solo llega el resumen
  (`snippet`, unos 200 caracteres y con `&quot;`), no el cuerpo del correo.
- **Execute a SQL query** devuelve `message_id` además de `id`: así **Limpiar texto**
  encuentra el correo correcto aunque el **If** haya quitado alguno.
- **Code in JavaScript** toma los datos del correo de `Limpiar texto` (misma posición
  que la respuesta de la IA), nunca con `.item`.
- **Nvidia/Nemotron-3.5** manda un correo cada 4 s (*Options → Batching*) para no
  recibir el error 429 del modelo gratuito.

## Marcar como leído al registrar (`marcar-leido.json`)

El correo solo pasa a "leído" en la bandeja cuando la reserva se marca como
**Registrada** en el panel. El panel llama al webhook:

```
POST http://localhost:5678/webhook/marcar-leido
{ "message_id": "<message_id de la fila>", "buzon": "<buzon de la fila>" }
```

- Buzón `@gmail.com` → nodo Gmail *Mark as Read*.
- Otro buzón (Microsoft 365 de Somos Viajes) → `PATCH` a Microsoft Graph con
  `isRead: true`. Necesita la credencial *Microsoft Outlook OAuth2* con permiso
  **Mail.ReadWrite** (solo lectura no basta para marcar).

El flujo debe estar **activo** (Publish) para que la URL `/webhook/` responda.

## Nunca subir a este repositorio

Contraseñas, secretos de Azure / Microsoft 365, contraseñas de aplicación de Gmail
ni el archivo `config.js` del panel con claves.

## Plantilla de automatización por cliente (`automatizacion-redes.json`)

Para los clientes de automatización (Premios Carrasco, PEX Solution, etc.). Se copia el flujo
en n8n, se le pone el nombre del cliente y se cambian los textos que dicen **CAMBIAR**.

- Recibe los mensajes de Chatwoot (webhook), deja pasar solo los mensajes entrantes del cliente
  y los prepara. El último nodo es un marcador: la respuesta automática todavía no está conectada.
- No tiene claves. Las credenciales se asignan en n8n, nunca en el archivo.

## Contactos de Outlook (`contactos-outlook.json`)

Trae a la libreta del panel de correo los **contactos guardados** de cada buzón de Microsoft 365 y las
**direcciones a las que se escribió** (últimos correos de Elementos enviados). Los llama el panel
una vez al día (desde las 5 a. m.) y con el botón **Traer ahora** (Herramientas → Empresa → Contactos).

```
POST http://localhost:5678/webhook/contactos-outlook   { "buzon": "operaciones@…", "top": 1000 }
Pedido del panel → Microsoft 365: contactos → Microsoft 365: enviados → Respuesta al panel
```

- El panel usa la misma dirección de los otros flujos, cambiando el final por `contactos-outlook`
  (o `n8n.contactosOutlook` en config.js si se quiere otra).
- En los dos nodos de Microsoft 365 se elige **la misma credencial** que usa «Correo completo».
- Para los contactos hace falta el permiso **Contacts.Read** (o **Contacts.Read.Shared** para buzones
  compartidos). Si la credencial no lo tiene, el flujo trae igual las direcciones de Enviados y el panel
  muestra el aviso; para agregarlo se suma el permiso a la credencial (y a la app de Azure) y se vuelve a conectar.
- Solo lee. Código del último nodo: `nodos/contactos-outlook-respuesta.js`.
