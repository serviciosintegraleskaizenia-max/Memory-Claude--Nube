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
