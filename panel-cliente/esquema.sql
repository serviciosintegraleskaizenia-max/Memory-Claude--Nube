-- Base de datos del panel del cliente (PEX Solution y los que sigan).
-- Se crea sola al arrancar el servidor (CREATE ... IF NOT EXISTS). No guarda claves en texto plano.

CREATE TABLE IF NOT EXISTS cuentas (
  id SERIAL PRIMARY KEY,
  usuario TEXT UNIQUE NOT NULL,
  nombre_empresa TEXT NOT NULL DEFAULT '',
  clave_hash TEXT NOT NULL,
  activa BOOLEAN NOT NULL DEFAULT TRUE,
  suspendida BOOLEAN NOT NULL DEFAULT FALSE,
  motivo_suspension TEXT NOT NULL DEFAULT '',
  kaizen_visto TIMESTAMPTZ,
  creada TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sesiones (
  token TEXT PRIMARY KEY,
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE,
  creada TIMESTAMPTZ NOT NULL DEFAULT now(),
  expira TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS ajustes (
  cuenta_id INTEGER PRIMARY KEY REFERENCES cuentas(id) ON DELETE CASCADE,
  logo TEXT NOT NULL DEFAULT '',
  banner TEXT NOT NULL DEFAULT '',
  ia_activa BOOLEAN NOT NULL DEFAULT TRUE,
  prompt TEXT NOT NULL DEFAULT '',
  bienvenida TEXT NOT NULL DEFAULT '',
  prueba_activa BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS prompt_versiones (
  id SERIAL PRIMARY KEY,
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE,
  prompt TEXT NOT NULL,
  bienvenida TEXT NOT NULL DEFAULT '',
  creada TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS archivos_entrenamiento (
  id SERIAL PRIMARY KEY,
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL,
  tamano INTEGER NOT NULL DEFAULT 0,
  datos TEXT NOT NULL DEFAULT '',
  creado TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS clientes (
  id SERIAL PRIMARY KEY,
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL,
  telefono TEXT NOT NULL DEFAULT '',
  correo TEXT NOT NULL DEFAULT '',
  creado TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cliente_etiquetas (
  id SERIAL PRIMARY KEY,
  cliente_id INTEGER NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
  texto TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cliente_notas (
  id SERIAL PRIMARY KEY,
  cliente_id INTEGER NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
  texto TEXT NOT NULL,
  creada TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS respuestas_rapidas (
  id SERIAL PRIMARY KEY,
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  texto TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS plantillas_whatsapp (
  id SERIAL PRIMARY KEY,
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT '',
  texto TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'En revisión de Meta',
  motivo TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS mensajes_kaizen (
  id SERIAL PRIMARY KEY,
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE,
  de TEXT NOT NULL,
  texto TEXT NOT NULL,
  creado TIMESTAMPTZ NOT NULL DEFAULT now(),
  leido BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS recibos (
  id SERIAL PRIMARY KEY,
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE,
  periodo TEXT NOT NULL,
  monto_centavos INTEGER NOT NULL DEFAULT 0,
  vence DATE,
  estado TEXT NOT NULL DEFAULT 'Por pagar'
);

CREATE TABLE IF NOT EXISTS notificaciones (
  id SERIAL PRIMARY KEY,
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE,
  texto TEXT NOT NULL,
  creada TIMESTAMPTZ NOT NULL DEFAULT now(),
  leida BOOLEAN NOT NULL DEFAULT FALSE
);

-- Lo que Oficina controla de cada cliente (se agrega sin borrar nada de lo anterior).
ALTER TABLE cuentas ADD COLUMN IF NOT EXISTS modulos JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE cuentas ADD COLUMN IF NOT EXISTS estado TEXT NOT NULL DEFAULT 'activa';
ALTER TABLE cuentas ADD COLUMN IF NOT EXISTS redes JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE ajustes ADD COLUMN IF NOT EXISTS ia_clave TEXT NOT NULL DEFAULT '';
ALTER TABLE ajustes ADD COLUMN IF NOT EXISTS ia_modelo TEXT NOT NULL DEFAULT '';
-- Modelo de imágenes de cada empresa (4 dic): lo elige Kaizen en Oficina (lista de OpenRouter). Vacío = el de siempre.
ALTER TABLE ajustes ADD COLUMN IF NOT EXISTS ia_modelo_imagen TEXT NOT NULL DEFAULT '';
ALTER TABLE recibos ADD COLUMN IF NOT EXISTS mensaje TEXT NOT NULL DEFAULT '';
ALTER TABLE recibos ADD COLUMN IF NOT EXISTS enlace_pago TEXT NOT NULL DEFAULT '';

-- Reporte de anuncios de Meta que manda Oficina (cada media hora). Una fila por cuenta.
CREATE TABLE IF NOT EXISTS reporte_anuncios (
  cuenta_id INTEGER PRIMARY KEY REFERENCES cuentas(id) ON DELETE CASCADE,
  datos JSONB NOT NULL DEFAULT '{}',
  actualizado TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS anuncios (
  id SERIAL PRIMARY KEY,
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL DEFAULT '',
  texto TEXT NOT NULL,
  creado TIMESTAMPTZ NOT NULL DEFAULT now(),
  cerrado TIMESTAMPTZ
);

-- Enlaces que Oficina pone en el panel (chat de Kaizen, soporte, lo que haga falta).
CREATE TABLE IF NOT EXISTS enlaces (
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE,
  clave TEXT NOT NULL,
  valor TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (cuenta_id, clave)
);

-- Puente con Oficina (segunda parte).
ALTER TABLE cuentas ADD COLUMN IF NOT EXISTS visto TIMESTAMPTZ;
ALTER TABLE ajustes ADD COLUMN IF NOT EXISTS prompt_base TEXT NOT NULL DEFAULT '';
ALTER TABLE ajustes ADD COLUMN IF NOT EXISTS bienvenida_base TEXT NOT NULL DEFAULT '';
-- Prompt maestro de la empresa (lo pone Kaizen): va primero en cada respuesta de la IA, en el chat de prueba y en Zentralia Desk.
ALTER TABLE ajustes ADD COLUMN IF NOT EXISTS prompt_maestro TEXT NOT NULL DEFAULT '';
ALTER TABLE plantillas_whatsapp ADD COLUMN IF NOT EXISTS origen TEXT NOT NULL DEFAULT 'kaizen';
ALTER TABLE plantillas_whatsapp ADD COLUMN IF NOT EXISTS creada TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE mensajes_kaizen ADD COLUMN IF NOT EXISTS archivo_nombre TEXT NOT NULL DEFAULT '';
ALTER TABLE mensajes_kaizen ADD COLUMN IF NOT EXISTS archivo_tipo TEXT NOT NULL DEFAULT '';
ALTER TABLE mensajes_kaizen ADD COLUMN IF NOT EXISTS archivo_datos TEXT NOT NULL DEFAULT '';
ALTER TABLE recibos ADD COLUMN IF NOT EXISTS creado TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE recibos ADD COLUMN IF NOT EXISTS pagado_el TIMESTAMPTZ;

-- Avisos para Oficina: plantillas por aprobar, mensajes y documentos del cliente.
CREATE TABLE IF NOT EXISTS avisos_kaizen (
  id SERIAL PRIMARY KEY,
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL,
  texto TEXT NOT NULL,
  creado TIMESTAMPTZ NOT NULL DEFAULT now(),
  leido BOOLEAN NOT NULL DEFAULT FALSE
);

-- Entrenar la IA: conversaciones de prueba (nueva / historial), memoria aprendida con 👍/👎 y texto de los archivos.
CREATE TABLE IF NOT EXISTS prueba_conversaciones (
  id SERIAL PRIMARY KEY,
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL DEFAULT 'Conversación nueva',
  creado TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS prueba_mensajes (
  id SERIAL PRIMARY KEY,
  conversacion_id INTEGER NOT NULL REFERENCES prueba_conversaciones(id) ON DELETE CASCADE,
  rol TEXT NOT NULL,
  texto TEXT NOT NULL DEFAULT '',
  archivo_nombre TEXT NOT NULL DEFAULT '',
  archivo_tipo TEXT NOT NULL DEFAULT '',
  archivo_datos TEXT NOT NULL DEFAULT '',
  voto TEXT NOT NULL DEFAULT '',
  modelo TEXT NOT NULL DEFAULT '',
  creado TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ia_memoria (
  id SERIAL PRIMARY KEY,
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL DEFAULT 'bien',
  pregunta TEXT NOT NULL DEFAULT '',
  respuesta TEXT NOT NULL DEFAULT '',
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  mensaje_id INTEGER,
  creado TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE archivos_entrenamiento ADD COLUMN IF NOT EXISTS tipo TEXT NOT NULL DEFAULT '';
ALTER TABLE archivos_entrenamiento ADD COLUMN IF NOT EXISTS texto TEXT NOT NULL DEFAULT '';

-- Aviso de pago (AP) y recibo (RC) de Oficina: el enlace para verlos con la cuenta bancaria y las condiciones.
ALTER TABLE recibos ADD COLUMN IF NOT EXISTS documento_url TEXT NOT NULL DEFAULT '';
ALTER TABLE recibos ADD COLUMN IF NOT EXISTS recibo_url TEXT NOT NULL DEFAULT '';

-- Memoria amplia (28 nov): cada archivo se parte en pedazos buscables; la IA recibe los que tienen que ver con la pregunta.
-- estado: leido (lector) · leido_ia (transcrito por la IA con visión) · leyendo_ia (en cola) · sin_texto · error
ALTER TABLE archivos_entrenamiento ADD COLUMN IF NOT EXISTS estado TEXT NOT NULL DEFAULT '';
ALTER TABLE archivos_entrenamiento ADD COLUMN IF NOT EXISTS motivo TEXT NOT NULL DEFAULT '';
ALTER TABLE archivos_entrenamiento ADD COLUMN IF NOT EXISTS paginas INTEGER NOT NULL DEFAULT 0;
ALTER TABLE archivos_entrenamiento ADD COLUMN IF NOT EXISTS editado BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE IF NOT EXISTS fragmentos_entrenamiento (
  id SERIAL PRIMARY KEY,
  archivo_id INTEGER NOT NULL REFERENCES archivos_entrenamiento(id) ON DELETE CASCADE,
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE,
  orden INTEGER NOT NULL DEFAULT 0,
  texto TEXT NOT NULL,
  tsv tsvector
);
CREATE INDEX IF NOT EXISTS fragmentos_tsv ON fragmentos_entrenamiento USING GIN (tsv);
CREATE INDEX IF NOT EXISTS fragmentos_cuenta ON fragmentos_entrenamiento (cuenta_id, archivo_id, orden);

-- ===== Zentralia Desk (2 dic): el panel de la empresa por trabajador. Se enciende por cuenta desde Oficina. =====
ALTER TABLE cuentas ADD COLUMN IF NOT EXISTS desk BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE cuentas ADD COLUMN IF NOT EXISTS desk_config JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Cada trabajador entra con su usuario. El dueño de la cuenta entra con el usuario de la cuenta (es_dueno).
-- El usuario de mantenimiento de Kaizen (oculto) no aparece en Equipo.
CREATE TABLE IF NOT EXISTS desk_usuarios (
  id SERIAL PRIMARY KEY,
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE,
  usuario TEXT UNIQUE NOT NULL,
  nombre TEXT NOT NULL DEFAULT '',
  cargo TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#1f5fbf',
  foto TEXT NOT NULL DEFAULT '',
  rol TEXT NOT NULL DEFAULT 'personal',
  mods JSONB NOT NULL DEFAULT '["inicio"]'::jsonb,
  ia BOOLEAN NOT NULL DEFAULT TRUE,
  clave_hash TEXT NOT NULL DEFAULT '',
  es_dueno BOOLEAN NOT NULL DEFAULT FALSE,
  oculto BOOLEAN NOT NULL DEFAULT FALSE,
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  chatwoot_agente INTEGER,
  prefs JSONB NOT NULL DEFAULT '{}'::jsonb,
  visto TIMESTAMPTZ,
  creado TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS desk_sesiones (
  token TEXT PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES desk_usuarios(id) ON DELETE CASCADE,
  creada TIMESTAMPTZ NOT NULL DEFAULT now(),
  expira TIMESTAMPTZ NOT NULL
);
-- Todo lo del negocio (clientes, citas, productos, ventas, compras, gastos, nómina, tareas, ajustes…), un documento por registro.
CREATE TABLE IF NOT EXISTS desk_datos (
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE,
  coleccion TEXT NOT NULL,
  id TEXT NOT NULL,
  datos JSONB NOT NULL DEFAULT '{}'::jsonb,
  actualizado TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_por INTEGER,
  PRIMARY KEY (cuenta_id, coleccion, id)
);
-- Archivos (fotos de productos, comprobantes, documentos de la ficha, notas de voz del chat). El ámbito decide quién los ve.
CREATE TABLE IF NOT EXISTS desk_archivos (
  id TEXT PRIMARY KEY,
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE,
  ambito TEXT NOT NULL DEFAULT 'general',
  nombre TEXT NOT NULL DEFAULT '',
  tipo TEXT NOT NULL DEFAULT '',
  tamano INTEGER NOT NULL DEFAULT 0,
  datos BYTEA NOT NULL,
  subido_por INTEGER,
  creado TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Chat del equipo: sala «grupo» o «dm:<id>:<id>».
CREATE TABLE IF NOT EXISTS desk_chat (
  id SERIAL PRIMARY KEY,
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE,
  sala TEXT NOT NULL,
  de INTEGER NOT NULL REFERENCES desk_usuarios(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL DEFAULT 'texto',
  texto TEXT NOT NULL DEFAULT '',
  archivo_id TEXT NOT NULL DEFAULT '',
  archivo_nombre TEXT NOT NULL DEFAULT '',
  creado TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS desk_chat_sala ON desk_chat (cuenta_id, sala, id);
CREATE TABLE IF NOT EXISTS desk_chat_leido (
  usuario_id INTEGER NOT NULL REFERENCES desk_usuarios(id) ON DELETE CASCADE,
  sala TEXT NOT NULL,
  ultimo INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (usuario_id, sala)
);
-- Lo que hace cada trabajador (para el gerente y para Kaizen).
CREATE TABLE IF NOT EXISTS desk_auditoria (
  id SERIAL PRIMARY KEY,
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE,
  usuario_id INTEGER,
  accion TEXT NOT NULL,
  detalle TEXT NOT NULL DEFAULT '',
  creado TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS desk_ia_uso (
  id SERIAL PRIMARY KEY,
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE,
  usuario_id INTEGER,
  parte TEXT NOT NULL DEFAULT '',
  creado TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ===== Zentralia Desk · paquete 2 (3 dic) =====
-- Modelos de negocio creados o ampliados por Kaizen en Oficina (se suman a modelos-negocio.json; con la misma clave lo reemplazan).
CREATE TABLE IF NOT EXISTS desk_modelos (
  clave TEXT PRIMARY KEY,
  datos JSONB NOT NULL,
  actualizado TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Documentos para entrenar la IA de cada parte (el texto leído se usa al responder).
CREATE TABLE IF NOT EXISTS desk_ia_docs (
  id SERIAL PRIMARY KEY,
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE,
  parte TEXT NOT NULL,
  nombre TEXT NOT NULL DEFAULT '',
  archivo_id TEXT NOT NULL DEFAULT '',
  texto TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL DEFAULT '',
  creado TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS desk_ia_docs_parte ON desk_ia_docs (cuenta_id, parte);
-- Avisos que la IA prepara sola cada mañana (inventario, citas, pagos, ventas, resumen).
CREATE TABLE IF NOT EXISTS desk_avisos (
  id SERIAL PRIMARY KEY,
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE,
  parte TEXT NOT NULL,
  fecha TEXT NOT NULL,
  titulo TEXT NOT NULL DEFAULT '',
  texto TEXT NOT NULL DEFAULT '',
  leido_por JSONB NOT NULL DEFAULT '[]'::jsonb,
  creado TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (cuenta_id, parte, fecha)
);

-- Entrada de un solo uso al Desk (3 dic): la pide Oficina («Entrar» del Programador) o el panel de correo (botón Zentralia Desk).
-- Vence en 2 minutos y se borra al usarla. Solo se guarda el resumen (hash) del enlace.
CREATE TABLE IF NOT EXISTS desk_entradas (
  token_hash TEXT PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES desk_usuarios(id) ON DELETE CASCADE,
  con_clasico BOOLEAN NOT NULL DEFAULT FALSE,
  expira TIMESTAMPTZ NOT NULL
);
ALTER TABLE desk_usuarios ADD COLUMN IF NOT EXISTS origen TEXT NOT NULL DEFAULT '';
-- Permiso especial «🧠 Entrenamiento de la IA» (4 dic): lo enciende Kaizen en Oficina por usuario. NULL = según su rol (el gerente sí).
ALTER TABLE desk_usuarios ADD COLUMN IF NOT EXISTS entrenar BOOLEAN;
-- Permiso especial «⚙️ Ajustes» (4 dic): logo, datos fiscales, pantalla de entrada, redes, país y hora. NULL = según su rol (el gerente sí).
ALTER TABLE desk_usuarios ADD COLUMN IF NOT EXISTS ajustes BOOLEAN;

-- Botón «Zentralia Desk» en el panel de correo de la empresa (3 dic): el panel firma el enlace con esta clave (cifrada aquí;
-- Oficina se la pasa al panel de correo). Cada firma sirve una sola vez.
ALTER TABLE cuentas ADD COLUMN IF NOT EXISTS desk_correo_clave TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS desk_firmas_usadas (firma_hash TEXT PRIMARY KEY, expira TIMESTAMPTZ NOT NULL);

-- Accesos (3 dic, noche): dirección propia del Desk de cada empresa (ej. somosviajes-desk.kaizenia.app), panel de correo de la empresa
-- (para entrar con el mismo usuario y clave del correo) y el usuario Programador único de Kaizen para todas las empresas.
ALTER TABLE cuentas ADD COLUMN IF NOT EXISTS desk_dominio TEXT NOT NULL DEFAULT '';
ALTER TABLE cuentas ADD COLUMN IF NOT EXISTS desk_correo_url TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS desk_programador (id INTEGER PRIMARY KEY DEFAULT 1, usuario TEXT NOT NULL, clave_hash TEXT NOT NULL, actualizado TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS desk_prog_sesiones (token_hash TEXT PRIMARY KEY, expira TIMESTAMPTZ NOT NULL);

-- Pagar desde el Desk (4 dic): el principal o un gerente sube el voucher de su mensualidad; Oficina lo trae a Administración → Ingresos.
ALTER TABLE cuentas ADD COLUMN IF NOT EXISTS datos_pago TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS desk_vouchers (
  id SERIAL PRIMARY KEY,
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE,
  recibo_id INTEGER,
  usuario TEXT NOT NULL DEFAULT '',
  nombre_usuario TEXT NOT NULL DEFAULT '',
  comprobante TEXT NOT NULL,
  comprobante_nombre TEXT NOT NULL DEFAULT '',
  monto NUMERIC(12,2),
  referencia TEXT NOT NULL DEFAULT '',
  metodo TEXT NOT NULL DEFAULT '',
  nota TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL DEFAULT 'enviado',
  motivo TEXT NOT NULL DEFAULT '',
  importado BOOLEAN NOT NULL DEFAULT FALSE,
  creado TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Tipo de cambio del día (4 dic): tasas desde el dólar, leídas de internet una vez al día (ExchangeRate-API, open.er-api.com, sin clave).
CREATE TABLE IF NOT EXISTS desk_tasas (
  base TEXT PRIMARY KEY,
  tasas JSONB NOT NULL DEFAULT '{}'::jsonb,
  fuente_fecha TIMESTAMPTZ,
  leido TIMESTAMPTZ NOT NULL DEFAULT now()
);
