// © 2026 Kaizen Consulting IA · Zentralia App. Software propietario con licencia de uso: ver LICENCIA.md (no se copia ni se distribuye sin permiso).
// Oficina de Kaizen IA: la pantalla de administración del dueño (solo en el panel central, solo el programador).
// Clientes y cobros, gastos (servidor, dominio, IA, redes, automatizaciones...), calendario, estado de cada negocio
// (panel, n8n, motor, IA, alertas), chat con la gente de cada negocio y enlaces.
//
// Todo se guarda en la base del central. De cada empresa solo se LEE su base (y se escribe el chat y el "pagado").

const { hoyLocal } = require('./cuenta');
const crypto = require('crypto');
const crearConocimiento = require('./conocimiento');
const crearRedes = require('./redes');
const crearMetaSocial = require('./meta-social');
const crearMetaAnuncios = require('./meta-anuncios');
const crearMetaCatalogo = require('./meta-catalogo');
const crearRedesCrm = require('./redes-crm');
const crearWhatsappAuto = require('./whatsapp-auto');
const crearProyectos = require('./proyectos');
const caja = require('./caja');
const crearApps = require('./apps');
const fsR = require('fs');
const pathR = require('path');
const { spawn: spawnR } = require('child_process');

// Respaldo (botón "Respaldar ahora"): corre respaldo-zentralia.js aparte y lee su estado.
const CARPETA_RESPALDO = process.env.RESPALDO_BASE || 'C:\\Respaldos Zentralia';
const SCRIPT_RESPALDO = pathR.join(__dirname, '..', 'respaldo-zentralia.js');
// En el servidor (Linux) el respaldo lo hace systemd como root (servidor/respaldo-servidor.js): la Oficina solo
// deja el archivo "pedir-respaldo" y lee el estado. La PC baja la copia y avisa en pc-recibido.json.
const enServidor = () => process.platform !== 'win32' && fsR.existsSync(pathR.join(CARPETA_RESPALDO, 'servidor-configurado'));
function estadoRespaldo() {
  const leer = f => { try { return JSON.parse(fsR.readFileSync(pathR.join(CARPETA_RESPALDO, f), 'utf8')); } catch (e) { return null; } };
  const enCurso = leer('respaldo-en-curso.json');
  const servidor = enServidor();
  return {
    disponible: servidor || fsR.existsSync(SCRIPT_RESPALDO), windows: process.platform === 'win32', servidor,
    configurado: servidor || fsR.existsSync(pathR.join(CARPETA_RESPALDO, 'clave-respaldo.dat')) || Boolean(process.env.RESPALDO_CLAVE),
    enCurso: enCurso && Date.now() - Date.parse(enCurso.inicio) < 2 * 3600 * 1000 ? enCurso
      : servidor && fsR.existsSync(pathR.join(CARPETA_RESPALDO, 'pedir-respaldo')) ? { inicio: new Date().toISOString(), pedido: true } : null,
    ultimo: leer('ultimo-respaldo.json'),
    pc: servidor ? leer('pc-recibido.json') : null
  };
}

const CATEGORIAS = {
  servidor: 'Servidor', dominio: 'Dominio', ia: 'IA (tokens)', redes: 'Redes sociales', automatizacion: 'Automatizaciones',
  hosting: 'Hosting y página web', software: 'Programas y suscripciones', publicidad: 'Publicidad (Meta, Google…)', otro: 'Otro'
};
const FRECUENCIAS = { mensual: 'Cada mes', anual: 'Cada año', unico: 'Una sola vez' };
// Dos administraciones: Kaizen IA (sus clientes, sin reparto) y Centralia (reparto 60/40 con el socio).
const ADMINISTRACIONES = ['kaizen', 'centralia'];
// Quién paga un gasto de la plataforma: clientes con su porcentaje (la suma no puede pasar de 100 %).
function pagadoresDe(f) {
  if (f.administracion !== 'plataforma') return [];
  const lista = (Array.isArray(f.pagadores) ? f.pagadores : []).map(x => ({ empresa_id: Number(x.empresa_id) || 0, pct: Math.round((Number(x.pct) || 0) * 100) / 100 })).filter(x => x.empresa_id && x.pct > 0).slice(0, 20);
  const suma = Math.round(lista.reduce((t, x) => t + x.pct, 0) * 100) / 100;
  if (suma > 100.01) throw Object.assign(new Error(`Los porcentajes de quien lo paga suman ${suma} %: no pueden pasar de 100 %.`), { codigo: 400 });
  return lista;
}
const TIPOS_EVENTO = { tarea: 'Tarea / recordatorio', cita: 'Cita con cliente', demo: 'Demo', cobro: 'Cobro', seguimiento: 'Seguimiento de proforma', otro: 'Otro' };
const ESTADOS_ABIERTOS = ['pendiente de transcribir', 'revisar', 'actualizada'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const ENLACES_INICIALES = [
  ['Infraestructura', 'Cloudflare', 'https://dash.cloudflare.com', '☁️', 'Túnel, portero y dominio', false],
  ['Infraestructura', 'n8n', 'https://automatizacion.kaizenia.app', '⚙️', 'Flujos de correo y automatizaciones', true],
  ['Infraestructura', 'Chatwoot', 'https://chat.kaizenia.app', '💬', 'Redes sociales de los clientes', false],
  ['Infraestructura', 'Hostinger', 'https://hpanel.hostinger.com', '🖥️', 'Servidor', false],
  ['Infraestructura', 'OpenRouter', 'https://openrouter.ai/settings/credits', '🤖', 'Saldo y claves de IA', false],
  ['Infraestructura', 'Azure / Microsoft 365', 'https://portal.azure.com', '🔐', 'Permisos de correo', false],
  ['Infraestructura', 'GitHub', 'https://github.com', '🐙', 'Código', false],
  ['Cobros', 'PayPal', 'https://www.paypal.com', '🅿️', 'Cobros', false],
  ['Mi negocio', 'Mi página web', 'https://kaizenia.app', '🌐', 'kaizenia.app', false]
];

function texto(v, max = 200) { return String(v ?? '').trim().slice(0, max); }
// Programas de fábrica (sin precio: el dueño pone los precios en el catálogo).
// configura = qué se pregunta al crear la empresa: correo, operaciones, redes, desk, ia.
const PROGRAMAS_BASE = [
  ['correo', 'Panel de correo para agencias de viaje', '📧', 'Lee los correos de reservas con IA, los ordena y los reparte al equipo.', [], ['correo'], 10],
  ['operaciones', 'Reservas y operaciones', '🚐', 'Servicios del día, choferes, vouchers y proformas. Necesita el panel de correo.', ['correo'], ['operaciones'], 20],
  ['desk', 'Zentralia Desk', '🖥️', 'Panel del negocio: clientes, agenda, ventas, inventario, gastos, nómina, IA y bandeja de redes.', [], ['desk', 'redes', 'ia'], 30],
  ['wb', 'Zentralia WB (automatización de redes)', '🤖', 'La IA responde WhatsApp, Instagram y Facebook, con CRM y campañas.', [], ['redes', 'ia'], 40]
];
const CONFIGURA_OK = ['correo', 'operaciones', 'redes', 'desk', 'ia'];
function monto(v) { const n = Number(String(v ?? '').replace(/[^0-9.\-]/g, '')); return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0; }
function fechaValida(v) { return /^\d{4}-\d{2}-\d{2}$/.test(v || '') && !isNaN(Date.parse(v + 'T12:00:00Z')); }
function moneda(v) { const m = texto(v, 5); return m || 'US$'; }
function sumar(obj, mon, n) { if (n) obj[mon] = Math.round(((obj[mon] || 0) + n) * 100) / 100; }
function mesMas(mes, n) { const d = new Date(mes + '-15T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); }
function nombreMes(mes) { return MESES[Number(mes.slice(5, 7)) - 1] + ' ' + mes.slice(0, 4); }
const pad = n => String(n).padStart(2, '0');

module.exports = function crearOficina({ client, config, registrar, central, correo }) {
  const activo = central.activo;
  const A = central.ayudantes;
  // Base de conocimiento del asistente de redes (tarifarios, fichas y notas de cada empresa).
  const conocimiento = crearConocimiento({ client, config, registrar, central, claveIA: e => claveDe(e) });

  // Llaves que Oficina manda a cada empresa (tabla zentralia_ajustes del panel de la empresa).
  const CLAVE_APIS = { Vuelos: 'api_vuelos', Mapas: 'api_mapas' };
  async function enviarLlaveAEmpresa(empresaId, clave, valor) {
    const e = await A.empresa(empresaId);
    if (!e || !clave || e.sin_panel) return;
    await A.conEmpresa(e, async db => {
      await db.query("CREATE TABLE IF NOT EXISTS zentralia_ajustes (clave TEXT PRIMARY KEY, valor TEXT NOT NULL DEFAULT '')");
      await db.query('INSERT INTO zentralia_ajustes (clave, valor) VALUES ($1, $2) ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor', [clave, valor]);
    });
  }
  // APIs y suscripciones: las llaves se guardan cifradas (AES-256-GCM) con una clave derivada del secreto del panel.
  const llaveApis = () => crypto.createHash('sha256').update('apis|' + String((config.sesion && config.sesion.secreto) || 'zentralia')).digest();
  function cifrarLlave(t) {
    const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', llaveApis(), iv);
    const x = Buffer.concat([c.update(String(t), 'utf8'), c.final()]);
    return Buffer.concat([iv, c.getAuthTag(), x]).toString('base64');
  }
  // Conector con Chatwoot: el asistente sugiere (o responde) en Facebook, Instagram y WhatsApp.
  const redes = crearRedes({ client, registrar, central, conocimiento });
  // Facebook e Instagram de cada empresa: comentarios automáticos con la IA y reporte de me gusta.
  const metaSocial = crearMetaSocial({ client, config, registrar, A: activo ? A : null, conocimiento });
  // Publicaciones programadas en el Desk de cada empresa → Instagram y Facebook (cada minuto).
  const publicador = require('./redes-publicar')({ client, puente: activo && A ? A.puente : null, A: activo ? A : null, registrar });
  // Anuncios de Meta de cada empresa: conexión con la cuenta publicitaria y reporte (lee cada hora).
  const metaAnuncios = crearMetaAnuncios({ client, registrar, A: activo ? A : null, social: metaSocial.interno, correo });
  const metaCatalogo = crearMetaCatalogo({ client, registrar, A: activo ? A : null, social: metaSocial.interno });
  const redesCrm = crearRedesCrm({ client, registrar, A: activo ? A : null });
  const whatsAuto = crearWhatsappAuto({ client, registrar, A: activo ? A : null, enviarPlantilla: f => central.enviarPlantilla(f), resumenAnuncios: id => metaAnuncios.resumenParaPanel(id), bajas: central.bajas });
  // Quien comenta y recibe respuesta privada entra al CRM de la empresa con origen «Comentario».
  metaSocial.interno.alComentario(d => redesCrm.registrarContacto(d.empresa_id, { canal: d.red === 'instagram' ? 'instagram' : 'messenger', identificador: d.autor_id || d.autor,
    nombre: d.autor, origen: 'Comentario en publicación de ' + (d.red === 'instagram' ? 'Instagram' : 'Facebook'), etiquetas: ['comentario'], nota: 'Comentó: «' + String(d.texto || '').slice(0, 300) + '»' }));
  // Gastos de creación de cada sistema y reparto entre socios (aparte de los gastos del negocio).
  const proyectos = crearProyectos({ client });
  // Apps instalables (PWA) para probar y publicar desde la Oficina.
  const apps = crearApps({ client, registrar });
  const apiExterna = require('./api-externa');
  // Ingresos (3 dic): base de clientes, catálogo de servicios, ingresos de una vez o mensuales y vouchers que suben los clientes.
  const ingresos = require('./ingresos')({ client, registrar, A: activo ? A : null });

  async function preparar() {
    if (!activo) return;
    await conocimiento.preparar();
    await redes.preparar();
    await metaSocial.preparar();
    await metaAnuncios.preparar();
    await metaCatalogo.preparar();
    await whatsAuto.preparar();
    await proyectos.preparar();
    await apps.preparar();
    await ingresos.preparar();
    publicador.iniciar();
    await client.query(`CREATE TABLE IF NOT EXISTS oficina_apis (
      id SERIAL PRIMARY KEY, empresa_id INTEGER NOT NULL DEFAULT 0, nombre TEXT NOT NULL, tipo TEXT NOT NULL DEFAULT 'Otro',
      proveedor TEXT NOT NULL DEFAULT '', plan TEXT NOT NULL DEFAULT 'Gratis', costo_mensual NUMERIC NOT NULL DEFAULT 0,
      limite_mes INTEGER, renovacion DATE, llave_enc TEXT, llave_fin TEXT, creado TIMESTAMP NOT NULL DEFAULT NOW(), actualizado TIMESTAMP)`);
    for (const col of ['plan', 'contacto', 'telefono', 'correo_contacto', 'ia_clave', 'n8n_clave', 'correo_lectura', 'correo_host', 'correo_clave']) {
      await client.query(`ALTER TABLE empresas ADD COLUMN IF NOT EXISTS ${col} TEXT NOT NULL DEFAULT ''`);
    }
    // Catálogo de programas (Oficina v2, 3 dic): lo que vende Kaizen, con precio base que se edita en cada empresa.
    // Los programas futuros se agregan aquí (Herramientas → 📦 Catálogo de programas).
    await client.query(`CREATE TABLE IF NOT EXISTS oficina_programas (
      clave TEXT PRIMARY KEY, nombre TEXT NOT NULL, icono TEXT NOT NULL DEFAULT '📦', descripcion TEXT NOT NULL DEFAULT '',
      precio_creacion NUMERIC(12,2) NOT NULL DEFAULT 0, precio_mensual NUMERIC(12,2) NOT NULL DEFAULT 0, moneda VARCHAR(5) NOT NULL DEFAULT 'US$',
      requiere JSONB NOT NULL DEFAULT '[]', configura JSONB NOT NULL DEFAULT '[]', activo BOOLEAN NOT NULL DEFAULT TRUE, orden INTEGER NOT NULL DEFAULT 100,
      creado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    for (const [clave, nombre, icono, descripcion, requiere, configura, orden] of PROGRAMAS_BASE) {
      await client.query(`INSERT INTO oficina_programas (clave, nombre, icono, descripcion, requiere, configura, orden) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (clave) DO NOTHING`,
        [clave, nombre, icono, descripcion, JSON.stringify(requiere), JSON.stringify(configura), orden]);
    }
    await client.query("ALTER TABLE empresas ADD COLUMN IF NOT EXISTS programas JSONB NOT NULL DEFAULT '[]'");
    await client.query("ALTER TABLE empresas ADD COLUMN IF NOT EXISTS rubro TEXT NOT NULL DEFAULT ''");
    await client.query("ALTER TABLE empresas ADD COLUMN IF NOT EXISTS ia_cfg JSONB NOT NULL DEFAULT '{}'");
    await client.query(`CREATE TABLE IF NOT EXISTS oficina_pagos (
      id SERIAL PRIMARY KEY, empresa_id INTEGER, concepto TEXT NOT NULL, monto NUMERIC(12,2) NOT NULL DEFAULT 0,
      moneda VARCHAR(5) NOT NULL DEFAULT 'US$', vence DATE NOT NULL, pagado_el DATE, forma TEXT NOT NULL DEFAULT '',
      nota TEXT NOT NULL DEFAULT '', auto_mes VARCHAR(7), creado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await client.query('CREATE UNIQUE INDEX IF NOT EXISTS oficina_pagos_auto ON oficina_pagos (empresa_id, auto_mes) WHERE auto_mes IS NOT NULL');
    // Mensualidades automáticas que el usuario borró: no se vuelven a crear.
    await client.query(`CREATE TABLE IF NOT EXISTS oficina_cobros_borrados (
      empresa_id INTEGER NOT NULL, auto_mes VARCHAR(7) NOT NULL, borrado TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (empresa_id, auto_mes))`);
    await client.query(`CREATE TABLE IF NOT EXISTS oficina_diseno (usuario TEXT PRIMARY KEY, diseno JSONB NOT NULL, actualizado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await client.query(`CREATE TABLE IF NOT EXISTS oficina_gastos (
      id SERIAL PRIMARY KEY, nombre TEXT NOT NULL, categoria VARCHAR(20) NOT NULL DEFAULT 'otro', monto NUMERIC(12,2) NOT NULL DEFAULT 0,
      moneda VARCHAR(5) NOT NULL DEFAULT 'US$', frecuencia VARCHAR(10) NOT NULL DEFAULT 'mensual', dia INTEGER, fecha DATE,
      empresa_id INTEGER, url TEXT NOT NULL DEFAULT '', nota TEXT NOT NULL DEFAULT '', activo BOOLEAN NOT NULL DEFAULT TRUE,
      creado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await client.query(`CREATE TABLE IF NOT EXISTS oficina_administraciones (
      clave VARCHAR(20) PRIMARY KEY, nombre TEXT NOT NULL DEFAULT '', legal TEXT NOT NULL DEFAULT '', documento TEXT NOT NULL DEFAULT '',
      direccion TEXT NOT NULL DEFAULT '', correo TEXT NOT NULL DEFAULT '', telefono TEXT NOT NULL DEFAULT '', web TEXT NOT NULL DEFAULT '',
      logo TEXT NOT NULL DEFAULT '', actualizado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await client.query("INSERT INTO oficina_administraciones (clave, nombre) VALUES ('kaizen', 'Kaizen IA'), ('centralia', 'Centralia') ON CONFLICT (clave) DO NOTHING");
    await client.query("ALTER TABLE oficina_gastos ADD COLUMN IF NOT EXISTS administracion VARCHAR(20) NOT NULL DEFAULT 'kaizen'");
    await client.query("ALTER TABLE empresas ADD COLUMN IF NOT EXISTS administracion VARCHAR(20) NOT NULL DEFAULT 'kaizen'");
    await client.query("ALTER TABLE oficina_gastos ADD COLUMN IF NOT EXISTS pagadores JSONB NOT NULL DEFAULT '[]'::jsonb");
    await client.query("ALTER TABLE empresas ADD COLUMN IF NOT EXISTS logo TEXT NOT NULL DEFAULT ''");
    // Nombre que se muestra en Oficina (editable) y razón social legal (sale en los recibos).
    await client.query("ALTER TABLE empresas ADD COLUMN IF NOT EXISTS nombre_oficina TEXT NOT NULL DEFAULT ''");
    await client.query("ALTER TABLE empresas ADD COLUMN IF NOT EXISTS razon_social TEXT NOT NULL DEFAULT ''");
    // Etiquetas editables de la parte de cada socio en el reparto.
    await client.query("ALTER TABLE oficina_administraciones ADD COLUMN IF NOT EXISTS etiqueta_mia TEXT NOT NULL DEFAULT 'Mi parte'");
    await client.query("ALTER TABLE oficina_administraciones ADD COLUMN IF NOT EXISTS etiqueta_socio TEXT NOT NULL DEFAULT 'Parte del socio'");
    for (const col of ['documento TEXT', 'pais TEXT', 'direccion TEXT', 'web TEXT', 'redes TEXT']) {
      await client.query(`ALTER TABLE empresas ADD COLUMN IF NOT EXISTS ${col} NOT NULL DEFAULT ''`);
    }
    await client.query("ALTER TABLE empresas ADD COLUMN IF NOT EXISTS metodos_pago TEXT NOT NULL DEFAULT '[]'");
    await client.query("ALTER TABLE empresas ADD COLUMN IF NOT EXISTS plan_cobro TEXT NOT NULL DEFAULT ''");
    await client.query("ALTER TABLE oficina_administraciones ADD COLUMN IF NOT EXISTS socio_nombre TEXT NOT NULL DEFAULT ''");
    await client.query("ALTER TABLE oficina_administraciones ADD COLUMN IF NOT EXISTS socio_documento TEXT NOT NULL DEFAULT ''");
    await client.query("ALTER TABLE oficina_administraciones ADD COLUMN IF NOT EXISTS socio_porcentaje NUMERIC");
    await client.query("ALTER TABLE oficina_pagos ADD COLUMN IF NOT EXISTS comprobante TEXT NOT NULL DEFAULT ''");
    await client.query("ALTER TABLE oficina_pagos ADD COLUMN IF NOT EXISTS comprobante_nombre TEXT NOT NULL DEFAULT ''");
    await client.query("ALTER TABLE oficina_pagos ADD COLUMN IF NOT EXISTS recibo_id INTEGER");
    await client.query("ALTER TABLE oficina_pagos ADD COLUMN IF NOT EXISTS referencia TEXT NOT NULL DEFAULT ''");
    await client.query('ALTER TABLE oficina_pagos ADD COLUMN IF NOT EXISTS proyecto_id INTEGER');
    await client.query('ALTER TABLE oficina_pagos ADD COLUMN IF NOT EXISTS recibido NUMERIC(12,2)');
    await client.query("ALTER TABLE oficina_pagos ADD COLUMN IF NOT EXISTS descuentos JSONB NOT NULL DEFAULT '[]'::jsonb");
    // Cobro en otra moneda: cuánto llegó en US$. Programa (plan) y líneas del recibo.
    await client.query('ALTER TABLE oficina_pagos ADD COLUMN IF NOT EXISTS recibido_usd NUMERIC(12,2)');
    await client.query('ALTER TABLE oficina_pagos ADD COLUMN IF NOT EXISTS plan_id INTEGER');
    await client.query("ALTER TABLE oficina_pagos ADD COLUMN IF NOT EXISTS lineas JSONB NOT NULL DEFAULT '[]'::jsonb");
    // Abonos (pedido del dueño, 1 dic): el cliente paga una parte; el cobro queda abierto y suma abonos hasta completarse.
    // Cada abono tiene su recibo (total, abonado, resta y fechas) y entra a la caja en su fecha.
    await client.query(`CREATE TABLE IF NOT EXISTS oficina_abonos (
      id SERIAL PRIMARY KEY, pago_id INTEGER NOT NULL REFERENCES oficina_pagos(id) ON DELETE CASCADE, monto NUMERIC(12,2) NOT NULL,
      fecha DATE NOT NULL, forma TEXT NOT NULL DEFAULT '', referencia TEXT NOT NULL DEFAULT '', comprobante TEXT NOT NULL DEFAULT '',
      comprobante_nombre TEXT NOT NULL DEFAULT '', recibido_usd NUMERIC(12,2), recibido NUMERIC(12,2), descuentos JSONB NOT NULL DEFAULT '[]'::jsonb,
      recibo_id INTEGER, usuario TEXT NOT NULL DEFAULT '', creado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    // Los gastos que estaban en Kaizen IA son de la plataforma (los usan todos los sistemas). Se pasan una sola vez.
    await client.query("CREATE TABLE IF NOT EXISTS oficina_migraciones (clave TEXT PRIMARY KEY, hecho TIMESTAMPTZ NOT NULL DEFAULT NOW())");
    if (!(await client.query("SELECT 1 FROM oficina_migraciones WHERE clave = 'gastos_plataforma'")).rowCount) {
      await client.query("UPDATE oficina_gastos SET administracion = 'plataforma' WHERE administracion = 'kaizen'");
      await client.query("INSERT INTO oficina_migraciones (clave) VALUES ('gastos_plataforma')");
    }
    // Recibos numerados por administración: de cliente (pago recibido) y de socio (retiro de utilidades).
    await client.query(`CREATE TABLE IF NOT EXISTS oficina_recibos (
      id SERIAL PRIMARY KEY, administracion VARCHAR(20) NOT NULL, numero INTEGER NOT NULL, tipo VARCHAR(10) NOT NULL,
      pago_id INTEGER, empresa_id INTEGER, socio TEXT NOT NULL DEFAULT '', monto NUMERIC(12,2) NOT NULL DEFAULT 0,
      moneda VARCHAR(5) NOT NULL DEFAULT 'US$', concepto TEXT NOT NULL DEFAULT '', metodo TEXT NOT NULL DEFAULT '',
      referencia TEXT NOT NULL DEFAULT '', fecha DATE NOT NULL, periodo VARCHAR(7) NOT NULL DEFAULT '',
      detalle JSONB NOT NULL DEFAULT '{}'::jsonb, creado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    // Numeración separada: recibos de clientes (RC) y comprobantes de socios (RS). Los existentes se renumeran una vez, por fecha.
    if (!(await client.query("SELECT 1 FROM oficina_migraciones WHERE clave = 'recibos_series'")).rowCount) {
      await client.query('ALTER TABLE oficina_recibos DROP CONSTRAINT IF EXISTS oficina_recibos_administracion_numero_key');
      await client.query(`UPDATE oficina_recibos r SET numero = x.n FROM (SELECT id, ROW_NUMBER() OVER (PARTITION BY administracion, tipo ORDER BY fecha, id) AS n FROM oficina_recibos) x WHERE x.id = r.id`);
      await client.query('CREATE UNIQUE INDEX IF NOT EXISTS oficina_recibos_serie ON oficina_recibos (administracion, tipo, numero)');
      // Los enlaces ya compartidos tenían el número viejo: se rehacen al volver a compartir.
      await client.query('CREATE TABLE IF NOT EXISTS oficina_recibo_enlaces (token TEXT PRIMARY KEY, recibo_id INTEGER UNIQUE NOT NULL, html TEXT NOT NULL, creado TIMESTAMPTZ NOT NULL DEFAULT NOW())');
      await client.query('DELETE FROM oficina_recibo_enlaces');
      await client.query("INSERT INTO oficina_migraciones (clave) VALUES ('recibos_series')");
    }
    await client.query('CREATE UNIQUE INDEX IF NOT EXISTS oficina_recibos_serie ON oficina_recibos (administracion, tipo, numero)');
    // Avisos de pago (AP-0001…) y proformas (PF-0001…): documentos para el cliente, cada tipo con su numeración.
    await client.query(`CREATE TABLE IF NOT EXISTS oficina_documentos (
      id SERIAL PRIMARY KEY, administracion VARCHAR(20) NOT NULL, tipo VARCHAR(10) NOT NULL, numero INTEGER NOT NULL,
      empresa_id INTEGER, pago_id INTEGER, cliente JSONB NOT NULL DEFAULT '{}'::jsonb, lineas JSONB NOT NULL DEFAULT '[]'::jsonb,
      moneda VARCHAR(5) NOT NULL DEFAULT 'US$', total NUMERIC(12,2) NOT NULL DEFAULT 0, mensual NUMERIC(12,2) NOT NULL DEFAULT 0,
      fecha DATE NOT NULL DEFAULT CURRENT_DATE, vence DATE, estado VARCHAR(12) NOT NULL DEFAULT 'por_enviar',
      nota TEXT NOT NULL DEFAULT '', creado_por TEXT NOT NULL DEFAULT '', enviado TIMESTAMPTZ, creado TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (administracion, tipo, numero))`);
    await client.query("CREATE UNIQUE INDEX IF NOT EXISTS oficina_documentos_aviso ON oficina_documentos (pago_id) WHERE tipo = 'aviso'");
    await client.query('ALTER TABLE oficina_documentos ADD COLUMN IF NOT EXISTS panel_recibo_id INTEGER');   // el recibo que se creó en el panel del cliente
    await client.query('CREATE TABLE IF NOT EXISTS oficina_doc_enlaces (token TEXT PRIMARY KEY, documento_id INTEGER UNIQUE NOT NULL, html TEXT NOT NULL, creado TIMESTAMPTZ NOT NULL DEFAULT NOW())');
    await client.query(`CREATE TABLE IF NOT EXISTS oficina_eventos (
      id SERIAL PRIMARY KEY, titulo TEXT NOT NULL, fecha DATE NOT NULL, hora VARCHAR(5) NOT NULL DEFAULT '',
      tipo VARCHAR(10) NOT NULL DEFAULT 'tarea', empresa_id INTEGER, nota TEXT NOT NULL DEFAULT '', hecho BOOLEAN NOT NULL DEFAULT FALSE,
      creado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await client.query(`CREATE TABLE IF NOT EXISTS oficina_enlaces (
      id SERIAL PRIMARY KEY, grupo TEXT NOT NULL DEFAULT 'Otros', nombre TEXT NOT NULL, url TEXT NOT NULL, icono VARCHAR(8) NOT NULL DEFAULT '🔗',
      nota TEXT NOT NULL DEFAULT '', vigilar BOOLEAN NOT NULL DEFAULT FALSE, orden INTEGER NOT NULL DEFAULT 0,
      creado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    // Gastos ya pagados en una fecha (para apagar la alarma de ese vencimiento).
    await client.query(`CREATE TABLE IF NOT EXISTS oficina_gastos_pagados (
      gasto_id INTEGER NOT NULL, vence DATE NOT NULL, pagado TIMESTAMPTZ NOT NULL DEFAULT NOW(), usuario TEXT NOT NULL DEFAULT '', PRIMARY KEY (gasto_id, vence))`);
    // Monto real de cada pago (el servidor: 23 el primer mes, 45 después) y desde cuándo avisa un gasto fijo.
    await client.query('ALTER TABLE oficina_gastos_pagados ADD COLUMN IF NOT EXISTS monto NUMERIC(12,2)');
    await client.query("ALTER TABLE oficina_gastos ADD COLUMN IF NOT EXISTS caja_tipo VARCHAR(20) NOT NULL DEFAULT 'gasto_negocio'");
    await client.query('ALTER TABLE oficina_gastos ADD COLUMN IF NOT EXISTS desde DATE');
    // Clientes de automatización (redes sociales): su flujo de n8n, su Chatwoot y otros accesos.
    await client.query(`CREATE TABLE IF NOT EXISTS oficina_automatizaciones (
      id SERIAL PRIMARY KEY, nombre TEXT NOT NULL, estado VARCHAR(10) NOT NULL DEFAULT 'activo', redes JSONB NOT NULL DEFAULT '[]',
      flujo_url TEXT NOT NULL DEFAULT '', chat_url TEXT NOT NULL DEFAULT '', enlaces JSONB NOT NULL DEFAULT '[]', contacto TEXT NOT NULL DEFAULT '',
      nota TEXT NOT NULL DEFAULT '', orden INTEGER NOT NULL DEFAULT 0, creado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    // Cada evento, enlace y automatización es de una administración (lo que ya existía es de Kaizen IA): el socio ve solo la suya.
    for (const t of ['oficina_eventos', 'oficina_enlaces', 'oficina_automatizaciones']) await client.query(`ALTER TABLE ${t} ADD COLUMN IF NOT EXISTS administracion VARCHAR(20) NOT NULL DEFAULT 'kaizen'`);
    // Calendario como CRM: a quién se asigna, dónde es (lugar o enlace), quién lo creó y de qué proforma sale.
    await client.query('ALTER TABLE oficina_eventos ALTER COLUMN tipo TYPE VARCHAR(20)');   // «seguimiento» no cabía en 10
    await client.query("ALTER TABLE oficina_eventos ADD COLUMN IF NOT EXISTS asignado TEXT NOT NULL DEFAULT ''");
    await client.query("ALTER TABLE oficina_eventos ADD COLUMN IF NOT EXISTS lugar TEXT NOT NULL DEFAULT ''");
    await client.query("ALTER TABLE oficina_eventos ADD COLUMN IF NOT EXISTS creado_por TEXT NOT NULL DEFAULT ''");
    await client.query('ALTER TABLE oficina_eventos ADD COLUMN IF NOT EXISTS proforma_id INTEGER');
    await client.query(`CREATE TABLE IF NOT EXISTS oficina_ia_uso (
      empresa_id INTEGER NOT NULL, dia DATE NOT NULL, uso NUMERIC(14,6) NOT NULL, PRIMARY KEY (empresa_id, dia))`);
    if (!(await client.query('SELECT COUNT(*)::int AS n FROM oficina_enlaces')).rows[0].n) {
      let orden = 0;
      for (const [grupo, nombre, url, icono, nota, vigilar] of ENLACES_INICIALES) {
        await client.query('INSERT INTO oficina_enlaces (grupo, nombre, url, icono, nota, vigilar, orden) VALUES ($1,$2,$3,$4,$5,$6,$7)',
          [grupo, nombre, url, icono, nota, vigilar, orden++]);
      }
    }
    // Íconos que Windows no dibuja (salía un cuadrito): se cambian por unos que se ven en todas partes.
    await client.query("UPDATE oficina_enlaces SET icono = '🤖' WHERE icono = '🪙'");
    await client.query("UPDATE oficina_enlaces SET icono = '🔐' WHERE icono = '🪟'");
    // Las direcciones de internet de n8n, Chatwoot y el panel del servidor (antes apuntaban a localhost, que solo abre dentro del servidor).
    await client.query("UPDATE oficina_enlaces SET url = 'https://automatizacion.kaizenia.app' WHERE url ~* '^https?://(localhost|127\\.0\\.0\\.1):5678'");
    await client.query("UPDATE oficina_enlaces SET url = 'https://chat.kaizenia.app' WHERE url ~* '^https?://(localhost|127\\.0\\.0\\.1):3000'");
    await client.query(`INSERT INTO oficina_enlaces (grupo, nombre, url, icono, nota, vigilar, orden)
      SELECT 'Infraestructura', 'Panel del servidor', 'https://servidor.kaizenia.app', '🖥️', 'Ver, encender y apagar cada programa', FALSE, (SELECT COALESCE(MAX(orden), 0) + 1 FROM oficina_enlaces)
      WHERE NOT EXISTS (SELECT 1 FROM oficina_enlaces WHERE url ILIKE '%servidor.kaizenia.app%')`);
  }

  // Consulta a la base de una empresa que no falla si la tabla todavía no existe (versión vieja del panel).
  const q = async (db, sql, vals = [], porDefecto = []) => { try { return (await db.query(sql, vals)).rows; } catch (e) { return porDefecto; } };

  // ---------- IA: gasto de cada empresa con su propia clave de OpenRouter ----------

  const cacheClaves = new Map();
  // Cada petición a OpenRouter tiene su propio límite de tiempo. Si OpenRouter no responde, la Oficina no se queda esperando.
  async function pedirOpenRouter(ruta, clave) {
    const control = new AbortController();
    const reloj = setTimeout(() => control.abort(), 5000);
    try {
      const r = await fetch(A.OPENROUTER + ruta, { headers: { Authorization: 'Bearer ' + clave }, signal: control.signal });
      return { ok: r.ok, status: r.status, json: r.ok ? await r.json() : null };
    } finally { clearTimeout(reloj); }
  }
  async function consultarClave(clave) {
    const guardado = cacheClaves.get(clave);
    if (guardado && Date.now() - guardado.t < 50 * 1000) return guardado.datos; // en vivo: como mucho 50 segundos de atraso
    let datos = null;
    try {
      const k = await pedirOpenRouter('/key', clave);
      datos = k.ok ? (k.json || {}).data || null : { error: 'OpenRouter respondió ' + k.status + (k.status === 401 ? ' (clave no válida)' : '') };
      // Créditos de la cuenta en vivo: lo recargado en total y lo gastado (el saldo real de OpenRouter).
      if (datos && !datos.error) {
        try {
          const rc = await pedirOpenRouter('/credits', clave);
          const c = rc.ok ? (rc.json || {}).data || {} : null;
          datos.cuenta = c && typeof c.total_credits === 'number' ? { recargado: c.total_credits, usado: Number(c.total_usage) || 0 } : { error: rc.ok ? 'sin datos' : 'OpenRouter no da el saldo con esta clave (' + rc.status + ')' };
        } catch (e) { datos.cuenta = { error: 'No se pudo leer el saldo (OpenRouter tardó)' }; }
      }
    } catch (e) { datos = { error: 'OpenRouter tardó o no respondió' }; }
    cacheClaves.set(clave, { t: Date.now(), datos });
    return datos;
  }

  function claveDe(e) {
    if (e.ia_clave) return e.ia_clave;
    if (e.externa) return '';
    try { const a = A.leerAjustes(e); return (a && a.openrouter && a.openrouter.apiKey) || ''; } catch (err) { return ''; }
  }

  async function gastoIA(e, mes) {
    const clave = claveDe(e);
    if (!clave) return { tiene: false };
    const d = await consultarClave(clave);
    if (!d || d.error) return { tiene: true, error: (d && d.error) || 'Sin datos' };
    const uso = Number(d.usage) || 0;
    // Una foto por día del uso total: así se calcula el gasto del mes aunque OpenRouter no lo dé.
    await client.query('INSERT INTO oficina_ia_uso (empresa_id, dia, uso) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [e.id, hoyLocal(), uso]).catch(() => {});
    let delMes = null;
    if (mes === hoyLocal().slice(0, 7) && typeof d.usage_monthly === 'number') delMes = d.usage_monthly;
    else {
      const inicio = (await client.query('SELECT uso FROM oficina_ia_uso WHERE empresa_id = $1 AND dia >= $2 ORDER BY dia LIMIT 1', [e.id, mes + '-01'])).rows[0];
      const fin = (await client.query('SELECT uso FROM oficina_ia_uso WHERE empresa_id = $1 AND dia < $2 ORDER BY dia DESC LIMIT 1', [e.id, mesMas(mes, 1) + '-01'])).rows[0];
      if (inicio && fin) delMes = Math.max(0, Number(fin.uso) - Number(inicio.uso));
    }
    return {
      tiene: true, delMes: delMes === null ? null : Math.round(delMes * 100) / 100, total: Math.round(uso * 100) / 100,
      limite: d.limit ?? null, restante: d.limit_remaining ?? null, hoy: typeof d.usage_daily === 'number' ? Math.round(d.usage_daily * 100) / 100 : null,
      cuenta: d.cuenta && !d.cuenta.error ? { recargado: Math.round(d.cuenta.recargado * 100) / 100, usado: Math.round(d.cuenta.usado * 100) / 100, saldo: Math.round((d.cuenta.recargado - d.cuenta.usado) * 100) / 100 } : null,
      cuentaError: d.cuenta && d.cuenta.error ? d.cuenta.error : ''
    };
  }

  // Diseño del panel «Todo» de Administración (por usuario): orden, ancho y campos visibles. Solo acepta lo conocido.
  // Tiene que tener TODOS los bloques de la pantalla: si falta uno (como pasó con Socios), su lugar no se guarda y al recargar se encima.
  const BLOQUES_DISENO = ['clientes', 'cobros', 'sistemas', 'resumen', 'socios'];
  const CAMPOS_DISENO = { clientes: ['cl.kpis', 'cl.resta', 'cl.pct', 'cl.estado'], cobros: ['co.kpis', 'co.cobros', 'co.gastos', 'co.fijos', 'co.reparto'], sistemas: ['si.horas', 'si.costo'], resumen: ['re.kpis', 're.calendario', 're.horas', 're.tipos', 're.debe'], socios: ['so.lista'] };
  const POS_DISENO = { clientes: { x: 0, y: 0, w: 6, h: 10 }, cobros: { x: 6, y: 0, w: 6, h: 26 }, sistemas: { x: 0, y: 10, w: 6, h: 12 }, resumen: { x: 6, y: 26, w: 6, h: 30 }, socios: { x: 0, y: 22, w: 6, h: 8 } };
  function limpiarDisenoOficina(d) {
    if (!d || typeof d !== 'object') return null;
    const ent = (v, a, z, def) => (Number.isInteger(v) ? Math.min(z, Math.max(a, v)) : def);
    const bloques = {};
    for (const b of BLOQUES_DISENO) {
      const o = (d.bloques && d.bloques[b]) || {}, pos = POS_DISENO[b];
      const campos = {};
      for (const c of CAMPOS_DISENO[b]) campos[c] = c === 'cl.kpis' ? (o.campos && o.campos[c]) === true : (o.campos && o.campos[c]) !== false;
      const x = ent(o.x, 0, 11, pos.x), w = Math.min(ent(o.w, 3, 12, pos.w), 12 - x);
      bloques[b] = { x, y: ent(o.y, 0, 200, pos.y), w, h: ent(o.h, 4, 80, pos.h), campos };
    }
    return { bloques };
  }

  // ---------- Cobros: cada mes se crea solo el cobro de cada cliente con cuota ----------

  async function generarCobros(empresas) {
    const mesHoy = hoyLocal().slice(0, 7);
    for (const e of empresas) {
      // Ponerse al día (4 dic): si en Oficina ya se pagó una mensualidad más nueva que la que sabe el panel, el panel quita el aviso.
      if (e.cuenta && !e.es_demo) {
        // (revisión 4 dic: solo la mensualidad del sistema y sin huecos, ver ingresos.mesPagadoSeguido)
        const ult = await ingresos.mesPagadoSeguido(e.id);
        if (ult && String(e.cuenta.pagado || '') < ult) { await mensualidadAlPanel({ empresa_id: e.id, auto_mes: ult }); e.cuenta.pagado = ult; }
      }
      const p = e.pago || {};
      const valor = monto(p.monto);
      if (e.es_demo || !p.activo || !valor) continue;
      let mes = /^\d{4}-\d{2}$/.test(p.desde || '') ? p.desde : mesHoy;
      if (mes < mesMas(mesHoy, -11)) mes = mesMas(mesHoy, -11);
      for (; mes <= mesHoy; mes = mesMas(mes, 1)) {
        const vence = `${mes}-${pad(Math.min(28, Math.max(1, Number(p.dia) || 1)))}`;
        await client.query(`INSERT INTO oficina_pagos (empresa_id, concepto, monto, moneda, vence, auto_mes)
          SELECT $1::int, $2::text, $3::numeric, $4::varchar, $5::date, $6::varchar WHERE NOT EXISTS (SELECT 1 FROM oficina_cobros_borrados b WHERE b.empresa_id = $1::int AND b.auto_mes = $6::varchar)
          ON CONFLICT DO NOTHING`, [e.id, 'Mensualidad ' + nombreMes(mes), valor, moneda(p.moneda), vence, mes]);
      }
      // Si en el panel de la empresa ya se marcó pagado un mes (desde Empresas), aquí también queda pagado.
      if (e.cuenta && /^\d{4}-\d{2}$/.test(e.cuenta.pagado || '')) {
        await client.query(`UPDATE oficina_pagos SET pagado_el = vence, forma = 'Registrado en Empresas'
          WHERE empresa_id = $1 AND auto_mes IS NOT NULL AND auto_mes <= $2 AND pagado_el IS NULL`, [e.id, e.cuenta.pagado]);
      }
    }
  }

  // ---------- Alarma de pagos: desde 2 días antes del vencimiento hasta que se marque pagado (máx. 5 días después) ----------
  const DIAS_ANTES = 2, DIAS_DESPUES = 5;
  async function alarmasGastos() {
    const hoy = hoyLocal();
    const dif = (a, b) => Math.round((Date.parse(a + 'T12:00:00Z') - Date.parse(b + 'T12:00:00Z')) / 864e5);
    const gastos = (await client.query("SELECT id, nombre, monto, moneda, frecuencia, dia, TO_CHAR(fecha, 'YYYY-MM-DD') AS fecha, TO_CHAR(desde, 'YYYY-MM-DD') AS desde, url, categoria, administracion, caja_tipo FROM oficina_gastos WHERE activo")).rows;
    const pagados = new Set((await client.query("SELECT gasto_id || ':' || TO_CHAR(vence, 'YYYY-MM-DD') AS k FROM oficina_gastos_pagados WHERE vence >= $1::date - 40", [hoy])).rows.map(r => r.k));
    const lista = [];
    for (const g of gastos) {
      const fechas = [];
      const ultimo = m => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();
      if (g.frecuencia === 'mensual' && g.dia) for (const m of [mesMas(hoy.slice(0, 7), -1), hoy.slice(0, 7), mesMas(hoy.slice(0, 7), 1)]) fechas.push(m + '-' + String(Math.min(ultimo(m), g.dia)).padStart(2, '0'));
      else if (g.frecuencia === 'anual' && g.fecha) for (const y of [-1, 0, 1]) fechas.push((Number(hoy.slice(0, 4)) + y) + g.fecha.slice(4));
      else if (g.fecha) fechas.push(g.fecha);
      for (const vence of fechas) {
        const dias = dif(vence, hoy);
        if (dias > DIAS_ANTES || dias < -DIAS_DESPUES || pagados.has(g.id + ':' + vence) || (g.desde && vence < g.desde)) continue;
        lista.push({ id: g.id, nombre: g.nombre, monto: Number(g.monto), moneda: g.moneda, vence, dias, url: g.url || '', categoria: g.categoria, administracion: g.administracion, caja_tipo: g.caja_tipo });
      }
    }
    return lista.sort((a, b) => a.dias - b.dias);
  }

  // ---------- Gastos de un mes ----------

  function gastoDelMes(g, mes) {
    if (!g.activo) return 0;
    const valor = Number(g.monto) || 0;
    const creado = new Date(g.creado).toISOString().slice(0, 7);
    if (g.frecuencia === 'mensual') return creado <= mes ? valor : 0;
    if (!g.fecha) return 0;
    const f = new Date(g.fecha).toISOString().slice(0, 10);
    if (g.frecuencia === 'anual') return f.slice(5, 7) === mes.slice(5, 7) && f.slice(0, 7) <= mes ? valor : 0;
    return f.slice(0, 7) === mes ? valor : 0;
  }

  // Administraciones que puede ver un usuario: solo las que tenga marcadas. Sin ninguna marcada, ninguna (antes veía las dos).
  function adminsDe(permisos) {
    return ADMINISTRACIONES.filter(c => Boolean(permisos && permisos['oficina_admin_' + c]));
  }
  // Lista cerrada de empresas del usuario (ej. el socio: Somos Viajes y la demo), o null si va por administración.
  function listaCerrada(u) {
    if (!u || u.grupo === 'Programador' || !Array.isArray(u.oficina_empresas)) return null;
    return u.oficina_empresas.map(Number).filter(Boolean);
  }
  function puedeAdmin(u, permisos, clave) { return u.grupo === 'Programador' || adminsDe(permisos).includes(clave); }
  // Resultado de un mes de una administración en US$: lo cobrado (pagos recibidos) menos los gastos.
  async function resultadoMes(clave, mes) {
    const ing = (await client.query(`SELECT COALESCE(SUM(p.monto), 0) AS t FROM oficina_pagos p JOIN empresas e ON e.id = p.empresa_id
      WHERE COALESCE(e.administracion, 'kaizen') = $1 AND p.moneda = 'US$' AND p.pagado_el IS NOT NULL AND TO_CHAR(p.pagado_el, 'YYYY-MM') = $2`, [clave, mes])).rows[0].t;
    const gs = (await client.query("SELECT * FROM oficina_gastos WHERE COALESCE(administracion, 'kaizen') = $1 AND moneda = 'US$'", [clave])).rows;
    const cobrado = Math.round(Number(ing) * 100) / 100;
    const gastos = Math.round(gs.reduce((t, g) => t + gastoDelMes(g, mes), 0) * 100) / 100;
    return { cobrado, gastos, utilidad: Math.round((cobrado - gastos) * 100) / 100 };
  }
  // ---------- Caja de cada administración (libro de movimientos; reglas en caja.js) ----------
  const nombreN = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
  let cajaLista = null;
  // Crea la tabla y pasa una sola vez lo que ya existía: gastos de «Creación de sistema» y retiros con recibo de socio.
  function asegurarCaja() {
    if (!cajaLista) cajaLista = (async () => {
      await client.query(`CREATE TABLE IF NOT EXISTS caja_movimientos (
        id SERIAL PRIMARY KEY, administracion VARCHAR(20) NOT NULL, fecha DATE NOT NULL, tipo VARCHAR(20) NOT NULL,
        concepto TEXT NOT NULL DEFAULT '', monto NUMERIC(12,2) NOT NULL, plan_id INTEGER, empresa_id INTEGER, socio VARCHAR(10) NOT NULL DEFAULT '',
        pago_id INTEGER, recibo_id INTEGER, detalle JSONB NOT NULL DEFAULT '{}'::jsonb, usuario TEXT NOT NULL DEFAULT '', creado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
      await client.query('CREATE UNIQUE INDEX IF NOT EXISTS caja_mov_pago ON caja_movimientos (pago_id) WHERE pago_id IS NOT NULL');
      // Cada abono es su propia entrada (con abono_id; el pago_id queda vacío porque un cobro solo tiene una fila con pago_id).
      await client.query('ALTER TABLE caja_movimientos ADD COLUMN IF NOT EXISTS abono_id INTEGER');
      await client.query('CREATE UNIQUE INDEX IF NOT EXISTS caja_mov_abono ON caja_movimientos (abono_id) WHERE abono_id IS NOT NULL');
      // De dónde viene cada movimiento (para mantenerlo al día con Creación de sistema y Gastos del negocio).
      await client.query("ALTER TABLE caja_movimientos ADD COLUMN IF NOT EXISTS origen TEXT");
      await client.query('ALTER TABLE caja_movimientos ADD COLUMN IF NOT EXISTS origen_id INTEGER');
      await client.query("UPDATE caja_movimientos SET origen = 'creacion', origen_id = (detalle->>'id')::int WHERE origen IS NULL AND detalle->>'origen' = 'creacion' AND detalle->>'id' ~ '^[0-9]+$'");
      await client.query('CREATE UNIQUE INDEX IF NOT EXISTS caja_mov_origen ON caja_movimientos (administracion, origen, origen_id) WHERE origen IS NOT NULL');
      await client.query("ALTER TABLE oficina_administraciones ADD COLUMN IF NOT EXISTS dueno_nombre TEXT NOT NULL DEFAULT ''");
      await client.query('CREATE TABLE IF NOT EXISTS oficina_migraciones (clave TEXT PRIMARY KEY, hecho TIMESTAMPTZ NOT NULL DEFAULT NOW())');
      // Planes de cada cliente: precio de creación, mensualidad y día de cobro propio (o todos juntos en un paquete).
      await client.query(`CREATE TABLE IF NOT EXISTS oficina_planes (
        id SERIAL PRIMARY KEY, empresa_id INTEGER NOT NULL, nombre TEXT NOT NULL, precio_creacion NUMERIC(12,2) NOT NULL DEFAULT 0,
        mensualidad NUMERIC(12,2) NOT NULL DEFAULT 0, moneda VARCHAR(5) NOT NULL DEFAULT 'US$', dia_cobro INTEGER NOT NULL DEFAULT 5,
        activo BOOLEAN NOT NULL DEFAULT TRUE, creado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
      await client.query('ALTER TABLE empresas ADD COLUMN IF NOT EXISTS cobro_paquete BOOLEAN NOT NULL DEFAULT FALSE');
      await client.query('ALTER TABLE empresas ADD COLUMN IF NOT EXISTS dia_paquete INTEGER NOT NULL DEFAULT 5');
      await client.query('ALTER TABLE oficina_pagos ADD COLUMN IF NOT EXISTS plan_id INTEGER');
      await client.query("ALTER TABLE oficina_pagos ADD COLUMN IF NOT EXISTS lineas JSONB NOT NULL DEFAULT '[]'::jsonb");
      await client.query('ALTER TABLE oficina_pagos ADD COLUMN IF NOT EXISTS recibido_usd NUMERIC(12,2)');
      await client.query('ALTER TABLE oficina_planes ADD COLUMN IF NOT EXISTS proyecto_id INTEGER');
      await client.query('CREATE UNIQUE INDEX IF NOT EXISTS oficina_planes_proyecto ON oficina_planes (proyecto_id) WHERE proyecto_id IS NOT NULL');
      // Socios de cada administración (varios, con su %). Los dos primeros conservan las claves «dueno» y «socio».
      await client.query(`CREATE TABLE IF NOT EXISTS oficina_socios (
        id SERIAL PRIMARY KEY, administracion VARCHAR(20) NOT NULL, clave VARCHAR(10) NOT NULL, nombre TEXT NOT NULL, pct NUMERIC(6,2) NOT NULL DEFAULT 0,
        orden INTEGER NOT NULL DEFAULT 0, UNIQUE (administracion, clave))`);
      await client.query('ALTER TABLE oficina_administraciones ADD COLUMN IF NOT EXISTS caja_reserva NUMERIC(12,2) NOT NULL DEFAULT 0');
      await client.query("ALTER TABLE oficina_recibos ADD COLUMN IF NOT EXISTS comprobante TEXT NOT NULL DEFAULT ''");
      await client.query("ALTER TABLE oficina_recibos ADD COLUMN IF NOT EXISTS comprobante_nombre TEXT NOT NULL DEFAULT ''");
      await client.query("ALTER TABLE oficina_administraciones ADD COLUMN IF NOT EXISTS recibo_banco JSONB NOT NULL DEFAULT '{}'::jsonb");
      await client.query("ALTER TABLE oficina_administraciones ADD COLUMN IF NOT EXISTS recibo_condiciones TEXT NOT NULL DEFAULT ''");
      await client.query('ALTER TABLE oficina_gastos_pagados ADD COLUMN IF NOT EXISTS monto NUMERIC(12,2)');
      await client.query("ALTER TABLE oficina_gastos ADD COLUMN IF NOT EXISTS caja_tipo VARCHAR(20) NOT NULL DEFAULT 'gasto_negocio'");
      await client.query('ALTER TABLE oficina_gastos ADD COLUMN IF NOT EXISTS desde DATE');
      if ((await client.query("SELECT 1 FROM oficina_migraciones WHERE clave = 'caja_v1'")).rowCount) return;
      // Creación de sistema y Gastos del negocio se mantienen al día solos (sincronizarFuentes). Aquí solo los retiros viejos con recibo.
      const retiros = (await client.query(`SELECT r.*, TO_CHAR(r.fecha, 'YYYY-MM-DD') AS f FROM oficina_recibos r WHERE r.tipo = 'socio' ORDER BY r.fecha, r.id`)).rows;
      for (const r of retiros) {
        await client.query(`INSERT INTO caja_movimientos (administracion, fecha, tipo, concepto, monto, socio, recibo_id, detalle) VALUES ($1,$2,'retiro',$3,$4,'socio',$5,$6)`,
          [r.administracion, r.f, `Retiro · ${r.socio || 'socio'}`, r.monto, r.id, { origen: 'recibo' }]);
      }
      await client.query("INSERT INTO oficina_migraciones (clave) VALUES ('caja_v1')");
    })().catch(err => { cajaLista = null; throw err; });
    return cajaLista;
  }
  // Cada cobro pagado entra a la caja (lo que pagó el cliente). Los descuentos del banco o la plataforma salen como gasto,
  // salvo que ya estén anotados (mismo monto dentro de un mes, ej. la retención que estaba en Creación de sistema).
  async function sincronizarEntradas(adm) {
    await client.query(`DELETE FROM caja_movimientos c WHERE c.administracion = $1 AND c.pago_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM oficina_pagos p WHERE p.id = c.pago_id AND p.pagado_el IS NOT NULL)`, [adm]);
    await client.query(`UPDATE caja_movimientos c SET plan_id = p.plan_id FROM oficina_pagos p
      WHERE c.pago_id = p.id AND c.administracion = $1 AND c.plan_id IS DISTINCT FROM p.plan_id`, [adm]);
    // Abonos: cada uno entra a la caja en su fecha (y sale si el abono se borra).
    await client.query(`DELETE FROM caja_movimientos c WHERE c.administracion = $1 AND c.abono_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM oficina_abonos a WHERE a.id = c.abono_id)`, [adm]);
    const abonos = (await client.query(`SELECT a.id, CASE WHEN p.moneda = 'US$' THEN a.monto ELSE a.recibido_usd END AS monto, p.concepto, p.empresa_id, p.plan_id, a.recibo_id, a.descuentos,
        TO_CHAR(a.fecha, 'YYYY-MM-DD') AS f, e.nombre, p.id AS pago_id
      FROM oficina_abonos a JOIN oficina_pagos p ON p.id = a.pago_id JOIN empresas e ON e.id = p.empresa_id
      WHERE COALESCE(e.administracion, 'kaizen') = $1 AND (p.moneda = 'US$' OR a.recibido_usd > 0)
        AND NOT EXISTS (SELECT 1 FROM caja_movimientos c WHERE c.abono_id = a.id) ORDER BY a.fecha, a.id`, [adm])).rows;
    for (const a of abonos) {
      await client.query(`INSERT INTO caja_movimientos (administracion, fecha, tipo, concepto, monto, empresa_id, abono_id, recibo_id, plan_id, detalle) VALUES ($1,$2,'entrada',$3,$4,$5,$6,$7,$8,$9)`,
        [adm, a.f, `Abono · ${a.concepto} · ${a.nombre}`, a.monto, a.empresa_id, a.id, a.recibo_id, a.plan_id, { pago_id: a.pago_id }]);
      const desc = Array.isArray(a.descuentos) ? a.descuentos : [];
      const total = Math.round(desc.reduce((t, x) => t + (Number(x.monto) || 0), 0) * 100) / 100;
      if (total > 0) await client.query(`INSERT INTO caja_movimientos (administracion, fecha, tipo, concepto, monto, empresa_id, detalle) VALUES ($1,$2,'gasto_mensual',$3,$4,$5,$6)`,
        [adm, a.f, `Descuentos del abono (${desc.map(x => x.nombre).join(', ')}) · ${a.nombre}`, total, a.empresa_id, { origen: 'descuento', abono_id: a.id }]);
    }
    const pagos = (await client.query(`SELECT p.id, CASE WHEN p.moneda = 'US$' THEN p.monto ELSE p.recibido_usd END AS monto, p.concepto, p.empresa_id, p.descuentos, p.recibo_id, p.plan_id, TO_CHAR(p.pagado_el, 'YYYY-MM-DD') AS f, e.nombre
      FROM oficina_pagos p JOIN empresas e ON e.id = p.empresa_id
      WHERE COALESCE(e.administracion, 'kaizen') = $1 AND p.pagado_el IS NOT NULL AND (p.moneda = 'US$' OR p.recibido_usd > 0)
        AND NOT EXISTS (SELECT 1 FROM caja_movimientos c WHERE c.pago_id = p.id)
        AND NOT EXISTS (SELECT 1 FROM oficina_abonos a WHERE a.pago_id = p.id) ORDER BY p.pagado_el, p.id`, [adm])).rows;
    for (const p of pagos) {
      await client.query(`INSERT INTO caja_movimientos (administracion, fecha, tipo, concepto, monto, empresa_id, pago_id, recibo_id, plan_id) VALUES ($1,$2,'entrada',$3,$4,$5,$6,$7,$8)`,
        [adm, p.f, `${p.concepto} · ${p.nombre}`, p.monto, p.empresa_id, p.id, p.recibo_id, p.plan_id]);
      const desc = Array.isArray(p.descuentos) ? p.descuentos : [];
      const total = Math.round(desc.reduce((t, x) => t + (Number(x.monto) || 0), 0) * 100) / 100;
      if (!(total > 0)) continue;
      const ya = (await client.query(`SELECT 1 FROM caja_movimientos WHERE administracion = $1 AND tipo LIKE 'gasto%' AND monto = $2
        AND fecha BETWEEN $3::date - 31 AND $3::date + 31`, [adm, total, p.f])).rowCount;
      if (!ya) await client.query(`INSERT INTO caja_movimientos (administracion, fecha, tipo, concepto, monto, empresa_id, detalle) VALUES ($1,$2,'gasto_mensual',$3,$4,$5,$6)`,
        [adm, p.f, `Descuentos del cobro (${desc.map(x => x.nombre).join(', ')}) · ${p.nombre}`, total, p.empresa_id, { origen: 'descuento', pago_id: p.id }]);
    }
  }
  // Todo lo anotado en Creación de sistema y en Gastos del negocio pasa a la caja siempre (no solo una vez):
  // si se agrega, cambia o borra allá, aquí también. Los adelantos de ganancia son retiros del socio con su recibo.
  async function sincronizarFuentes(adm) {
    const admRow = (await client.query('SELECT socio_nombre FROM oficina_administraciones WHERE clave = $1', [adm])).rows[0] || {};
    // Cada sistema de Creación de sistema es un programa del cliente (precio, mensualidad y día), con sus cobros y gastos.
    const sistemas = (await client.query(`SELECT id, nombre, empresa_id, precio_total::float AS precio, cuota_mensual::float AS cuota, dia_cobro FROM oficina_proyectos WHERE administracion = $1 AND empresa_id IS NOT NULL`, [adm]).catch(() => ({ rows: [] }))).rows;
    const planDe = new Map();
    for (const sis of sistemas) {
      const ya = (await client.query('SELECT id FROM oficina_planes WHERE proyecto_id = $1', [sis.id])).rows[0];
      const dia = Math.min(31, Math.max(1, Number(sis.dia_cobro) || 5));
      const id = ya ? ya.id : (await client.query('INSERT INTO oficina_planes (empresa_id, nombre, precio_creacion, mensualidad, dia_cobro, proyecto_id) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
        [sis.empresa_id, sis.nombre, sis.precio || 0, sis.cuota || 0, dia, sis.id])).rows[0].id;
      if (ya) await client.query('UPDATE oficina_planes SET nombre = $2, precio_creacion = $3, mensualidad = $4, dia_cobro = $5, empresa_id = $6 WHERE id = $1', [id, sis.nombre, sis.precio || 0, sis.cuota || 0, dia, sis.empresa_id]);
      planDe.set(sis.id, id);
      await client.query('UPDATE oficina_pagos SET plan_id = $1 WHERE proyecto_id = $2 AND plan_id IS NULL', [id, sis.id]).catch(() => {});
    }
    const fuentes = new Map();
    const creacion = (await client.query(`SELECT g.id, g.proyecto_id, g.concepto, g.categoria, g.monto::float AS monto, g.para_socio, TO_CHAR(COALESCE(g.fecha, p.creado::date), 'YYYY-MM-DD') AS f, p.socios, p.nombre AS sistema
      FROM oficina_proyecto_gastos g JOIN oficina_proyectos p ON p.id = g.proyecto_id WHERE p.administracion = $1`, [adm]).catch(() => ({ rows: [] }))).rows;
    for (const g of creacion) {
      if (!(g.monto > 0)) continue;
      if (g.categoria === 'adelanto') {
        const nombre = ((Array.isArray(g.socios) ? g.socios : [])[g.para_socio] || {}).nombre || '';
        const lista = await sociosDeAdm(adm);
        const quien = (lista.find(x => nombre && nombreN(x.nombre) === nombreN(nombre)) || lista.find(x => x.clave === (g.para_socio === 0 ? 'dueno' : 'socio')) || { clave: 'dueno' }).clave;
        fuentes.set('creacion:' + g.id, { origen: 'creacion', id: g.id, tipo: 'retiro', socio: quien, fecha: g.f, concepto: `${g.concepto}${nombre ? ' · ' + nombre : ''}`, monto: g.monto });
      } else {
        fuentes.set('creacion:' + g.id, { origen: 'creacion', id: g.id, tipo: 'gasto_creacion', socio: '', fecha: g.f, concepto: `${g.concepto} · ${g.sistema}`, monto: g.monto, plan: planDe.get(g.proyecto_id) || null });
      }
    }
    // Gastos del negocio ya pagados (y los de una sola vez con su fecha). Los de «plataforma» se reparten por el % de quién lo paga.
    const negocio = (await client.query(`SELECT g.id, g.nombre, COALESCE(gp.monto, g.monto)::float AS monto, g.moneda, g.administracion, g.pagadores, g.frecuencia, g.caja_tipo, TO_CHAR(gp.vence, 'YYYY-MM-DD') AS f
      FROM oficina_gastos g JOIN oficina_gastos_pagados gp ON gp.gasto_id = g.id
      UNION ALL SELECT g.id, g.nombre, g.monto::float, g.moneda, g.administracion, g.pagadores, g.frecuencia, g.caja_tipo, TO_CHAR(g.fecha, 'YYYY-MM-DD')
      FROM oficina_gastos g WHERE g.frecuencia = 'unico' AND g.activo AND g.fecha IS NOT NULL AND g.fecha <= CURRENT_DATE
        AND NOT EXISTS (SELECT 1 FROM oficina_gastos_pagados gp WHERE gp.gasto_id = g.id)`).catch(() => ({ rows: [] }))).rows;
    const empresasAdm = new Set((await client.query("SELECT id FROM empresas WHERE COALESCE(administracion, 'kaizen') = $1", [adm])).rows.map(x => x.id));
    for (const g of negocio) {
      if (!(g.monto > 0) || g.moneda !== 'US$') continue;
      let parte = 0;
      if (g.administracion === adm) parte = g.monto;
      else if (g.administracion === 'plataforma') {
        const pct = (Array.isArray(g.pagadores) ? g.pagadores : []).filter(x => empresasAdm.has(Number(x.empresa_id))).reduce((t, x) => t + (Number(x.pct) || 0), 0);
        parte = Math.round(g.monto * pct) / 100;
      }
      if (parte > 0) fuentes.set(`negocio:${g.f}:${g.id}`, { origen: 'negocio:' + g.f, id: g.id, tipo: g.caja_tipo === 'gasto_mensual' ? 'gasto_mensual' : 'gasto_negocio', socio: '', fecha: g.f, concepto: g.nombre + (g.administracion === 'plataforma' ? ' (parte de la plataforma)' : ''), monto: parte });
    }
    const actuales = (await client.query("SELECT id, origen, origen_id, tipo, socio, monto::float AS monto, concepto, TO_CHAR(fecha, 'YYYY-MM-DD') AS fecha, recibo_id, detalle, plan_id FROM caja_movimientos WHERE administracion = $1 AND origen IS NOT NULL AND (origen = 'creacion' OR origen LIKE 'negocio:%')", [adm])).rows;
    const vistos = new Set();
    for (const a of actuales) {
      const k = a.origen === 'creacion' ? 'creacion:' + a.origen_id : `negocio:${a.origen.slice(8)}:${a.origen_id}`;
      const f = fuentes.get(k);
      if (!f) {
        await client.query('DELETE FROM caja_movimientos WHERE id = $1', [a.id]);
        if (a.recibo_id) await client.query("UPDATE oficina_recibos SET concepto = concepto || ' (ANULADO)', detalle = detalle || '{\"anulado\": true}'::jsonb WHERE id = $1 AND concepto NOT LIKE '%(ANULADO)'", [a.recibo_id]);
        continue;
      }
      vistos.add(k);
      // Si lo reclasificaste en Gastos (ej. de creación a mensual), se respeta tu tipo.
      const tipo = (a.detalle || {}).tipo_manual && f.tipo !== 'retiro' && a.tipo !== 'retiro' ? a.tipo : f.tipo;
      // El programa del gasto viene de su sistema, salvo que lo hayas cargado a mano a otro.
      const plan = (a.detalle || {}).plan_manual ? a.plan_id : (f.plan || null);
      if (a.monto !== f.monto || a.fecha !== f.fecha || a.concepto !== f.concepto || a.tipo !== tipo || a.socio !== f.socio || a.plan_id !== plan) {
        await client.query('UPDATE caja_movimientos SET monto = $2, fecha = $3, concepto = $4, tipo = $5, socio = $6, plan_id = $7 WHERE id = $1', [a.id, f.monto, f.fecha, f.concepto, tipo, f.socio, plan]);
      }
    }
    for (const [k, f] of fuentes) {
      if (vistos.has(k)) continue;
      await client.query(`INSERT INTO caja_movimientos (administracion, fecha, tipo, concepto, monto, socio, origen, origen_id, detalle, plan_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        ON CONFLICT DO NOTHING`, [adm, f.fecha, f.tipo, f.concepto, f.monto, f.socio, f.origen, f.id, { origen: f.origen.split(':')[0] }, f.plan || null]);
    }
    // Cada adelanto de ganancia (retiro) lleva su recibo de socio.
    const sinRecibo = (await client.query("SELECT id, socio, monto::float AS monto, concepto, TO_CHAR(fecha, 'YYYY-MM-DD') AS f FROM caja_movimientos WHERE administracion = $1 AND tipo = 'retiro' AND recibo_id IS NULL ORDER BY fecha, id", [adm])).rows;
    if (sinRecibo.length) {
      const nombres = await nombresSocios(adm);
      for (const m of sinRecibo) {
        const numero = await siguienteNumero(adm, 'socio');
        const rec = (await client.query(`INSERT INTO oficina_recibos (administracion, numero, tipo, socio, monto, moneda, concepto, metodo, referencia, fecha, periodo, detalle)
          VALUES ($1,$2,'socio',$3,$4,'US$',$5,'','',$6,$7,$8) RETURNING id`, [adm, numero, nombres[m.socio] || 'Socio', m.monto, `Adelanto de ganancia · ${nombres[m.socio] || ''}`, m.f, m.f.slice(0, 7), JSON.stringify({ caja: true, socio_clave: m.socio, adelanto: true })])).rows[0];
        await client.query('UPDATE caja_movimientos SET recibo_id = $2 WHERE id = $1', [m.id, rec.id]);
      }
    }
    // Todo cobro pagado lleva su recibo al cliente (también los registrados en Creación de sistema).
    const pagosSin = (await client.query(`SELECT p.id FROM oficina_pagos p JOIN empresas e ON e.id = p.empresa_id
      WHERE COALESCE(e.administracion, 'kaizen') = $1 AND p.pagado_el IS NOT NULL AND p.recibo_id IS NULL ORDER BY p.pagado_el, p.id`, [adm])).rows;
    for (const x of pagosSin) await reciboDeCobro(x.id).catch(() => {});
  }
  async function sociosDeAdm(adm) {
    let filas = (await client.query('SELECT id, clave, nombre, pct::float AS pct FROM oficina_socios WHERE administracion = $1 ORDER BY orden, id', [adm])).rows;
    if (!filas.length) {
      const viejos = await nombresSociosViejos(adm);
      const pct = await porcentajeSocio(adm);
      await client.query('INSERT INTO oficina_socios (administracion, clave, nombre, pct, orden) VALUES ($1, $2, $3, $4, 0) ON CONFLICT DO NOTHING', [adm, 'dueno', viejos.dueno, 100 - pct]);
      if (pct > 0) await client.query('INSERT INTO oficina_socios (administracion, clave, nombre, pct, orden) VALUES ($1, $2, $3, $4, 1) ON CONFLICT DO NOTHING', [adm, 'socio', viejos.socio, pct]);
      filas = (await client.query('SELECT id, clave, nombre, pct::float AS pct FROM oficina_socios WHERE administracion = $1 ORDER BY orden, id', [adm])).rows;
    }
    return filas;
  }
  async function nombresSocios(adm) {
    const a = (await client.query('SELECT nombre FROM oficina_administraciones WHERE clave = $1', [adm])).rows[0] || {};
    const m = { empresa: a.nombre || (adm === 'kaizen' ? 'Kaizen IA' : 'Zentralia') };
    for (const x of await sociosDeAdm(adm)) m[x.clave] = x.nombre;
    return m;
  }
  async function nombresSociosViejos(adm) {
    const a = (await client.query('SELECT * FROM oficina_administraciones WHERE clave = $1', [adm])).rows[0] || {};
    let dueno = a.dueno_nombre || '';
    if (!dueno) {
      const p = (await client.query('SELECT socios FROM oficina_proyectos WHERE administracion = $1 ORDER BY id LIMIT 1', [adm]).catch(() => ({ rows: [] }))).rows[0];
      const lista = p && Array.isArray(p.socios) ? p.socios : [];
      dueno = (lista.find(x => x.nombre && nombreN(x.nombre) !== nombreN(a.socio_nombre)) || {}).nombre || 'Dueño';
    }
    return { dueno, socio: a.socio_nombre || 'Socio', empresa: a.nombre || (adm === 'kaizen' ? 'Kaizen IA' : 'Zentralia') };
  }
  async function movimientosCaja(adm) {
    return (await client.query(`SELECT id, TO_CHAR(fecha, 'YYYY-MM-DD') AS fecha, tipo, concepto, monto::float AS monto, plan_id, empresa_id, socio, pago_id, recibo_id, detalle, usuario
      FROM caja_movimientos WHERE administracion = $1 ORDER BY fecha, id`, [adm])).rows;
  }
  async function estadoCaja(adm) {
    await asegurarCaja();
    await sincronizarFuentes(adm);
    await sincronizarEntradas(adm);
    const socios = await sociosDeAdm(adm);
    const reserva = Number(((await client.query('SELECT caja_reserva FROM oficina_administraciones WHERE clave = $1', [adm])).rows[0] || {}).caja_reserva) || 0;
    const pct = (socios.find(x => x.clave === 'socio') || {}).pct || 0;
    // Los «reparto» y «préstamo» de la versión anterior ya no cuentan (el reparto es automático).
    const movs = (await movimientosCaja(adm)).filter(m => m.tipo !== 'reparto' && m.tipo !== 'prestamo');
    const estado = caja.calcular(movs, socios, { reserva });
    let saldo = 0;
    const lista = movs.map(m => { saldo = Math.round((saldo + (m.tipo === 'entrada' ? m.monto : -m.monto)) * 100) / 100; return { ...m, queda: saldo }; }).reverse();
    const recibos = (await client.query(`SELECT r.id, r.numero, r.tipo, r.socio, r.monto::float AS monto, r.moneda, r.concepto, TO_CHAR(r.fecha, 'YYYY-MM-DD') AS fecha, e.nombre AS empresa,
        r.metodo, r.referencia, (r.comprobante <> '') AS tiene_comprobante, r.empresa_id, r.periodo
      FROM oficina_recibos r LEFT JOIN empresas e ON e.id = r.empresa_id WHERE r.administracion = $1 ORDER BY r.fecha DESC, r.id DESC LIMIT 200`, [adm])).rows;
    const planes = (await client.query(`SELECT pl.id, pl.empresa_id, pl.proyecto_id, pl.nombre, pl.precio_creacion::float AS precio_creacion, pl.mensualidad::float AS mensualidad,
        pl.moneda, pl.dia_cobro, pl.activo, e.nombre AS empresa, e.cobro_paquete, e.dia_paquete
      FROM oficina_planes pl JOIN empresas e ON e.id = pl.empresa_id WHERE COALESCE(e.administracion, 'kaizen') = $1 ORDER BY e.nombre, pl.id`, [adm])).rows;
    for (const pl of planes) {
      const de = movs.filter(m => m.plan_id === pl.id);
      pl.cobrado = Math.round(de.filter(m => m.tipo === 'entrada').reduce((t, m) => t + m.monto, 0) * 100) / 100;
      pl.creacion = Math.round(de.filter(m => m.tipo === 'gasto_creacion').reduce((t, m) => t + m.monto, 0) * 100) / 100;
      pl.mensuales = Math.round(de.filter(m => m.tipo === 'gasto_mensual').reduce((t, m) => t + m.monto, 0) * 100) / 100;
      pl.deja = Math.round((pl.cobrado - pl.creacion - pl.mensuales) * 100) / 100;
    }
    const empresas = (await client.query("SELECT id, nombre, cobro_paquete, dia_paquete FROM empresas WHERE COALESCE(administracion, 'kaizen') = $1 AND es_demo = FALSE ORDER BY nombre", [adm])).rows;
    const sinPlan = (await client.query(`SELECT p.id, p.empresa_id, p.concepto, p.monto::float AS monto, TO_CHAR(p.pagado_el, 'YYYY-MM-DD') AS fecha FROM oficina_pagos p JOIN empresas e ON e.id = p.empresa_id
      WHERE COALESCE(e.administracion, 'kaizen') = $1 AND p.plan_id IS NULL AND p.pagado_el IS NOT NULL ORDER BY p.pagado_el`, [adm])).rows;
    return { administracion: adm, nombres: await nombresSocios(adm), socios, reserva, pct, estado, movimientos: lista, recibos, tipos: caja.TIPOS, planes, empresas, cobrosSinPlan: sinPlan };
  }

  // Porcentaje del socio: Centralia 40% por defecto (tú 60%); Kaizen IA 0% (todo es tuyo).
  async function porcentajeSocio(clave) {
    const f = (await client.query('SELECT socio_porcentaje FROM oficina_administraciones WHERE clave = $1', [clave])).rows[0];
    if (!f) return 0;
    return f.socio_porcentaje == null ? (clave === 'centralia' ? 40 : 0) : Number(f.socio_porcentaje);
  }
  // Lo que le toca al socio en un mes y lo que ya retiró ese mes.
  async function disponibleSocio(clave, mes) {
    const r = await resultadoMes(clave, mes);
    const pct = await porcentajeSocio(clave);
    const participacion = Math.round(r.utilidad * pct) / 100;
    const retirado = Math.round(Number((await client.query("SELECT COALESCE(SUM(monto), 0) AS t FROM oficina_recibos WHERE administracion = $1 AND tipo = 'socio' AND periodo = $2", [clave, mes])).rows[0].t) * 100) / 100;
    const socio = (await client.query('SELECT socio_nombre FROM oficina_administraciones WHERE clave = $1', [clave])).rows[0] || {};
    return { mes, pct, utilidad: r.utilidad, cobrado: r.cobrado, gastos: r.gastos, participacion, retirado, disponible: Math.round((participacion - retirado) * 100) / 100, socio: socio.socio_nombre || '' };
  }
  // Seis meses por administración para el resumen y las gráficas.
  async function resumenDe(mes) {
    const salida = {};
    for (const clave of ADMINISTRACIONES) {
      const pct = await porcentajeSocio(clave);
      const serie = [];
      for (const n of [-5, -4, -3, -2, -1, 0]) {
        const m = mesMas(mes, n), r = await resultadoMes(clave, m);
        const socio = Math.round(r.utilidad * pct) / 100;
        serie.push({ mes: m, ...r, pct, socio, tuyo: Math.round((r.utilidad - socio) * 100) / 100 });
      }
      salida[clave] = serie;
    }
    return salida;
  }
  // Recibo al cliente de un cobro pagado que todavía no tiene recibo. Devuelve { id, numero }.
  // Mensualidad pagada → el panel de la empresa quita el aviso «Pago vencido» (4 dic: antes solo con la mensualidad automática de Empresas;
  // si el cobro venía de Ingresos → ingreso mensual, o se pagaba con «Registrar pago» / «Aprobar voucher», el aviso seguía y decía US$ 0).
  async function mensualidadAlPanel(p, { completo = true, resta = 0, abonado = 0 } = {}) {
    // Solo la mensualidad del sistema (no un logo ni una campaña), y el mes que se marca es el último pagado sin huecos (revisión 4 dic).
    if (!p.empresa_id || !A || !(await ingresos.esMensualidad(p).catch(() => false))) return false;
    try {
      const mes = completo ? await ingresos.mesPagadoSeguido(p.empresa_id) : (p.auto_mes || p.rec_mes || 'parcial');
      if (!mes) return false;
      const e = await A.empresa(p.empresa_id);
      if (!e) return false;
      if (completo) {
        if (e.sin_panel) await client.query(`UPDATE empresas SET cuenta_central = COALESCE(cuenta_central, '{}'::jsonb) ||
          jsonb_build_object('pagado', GREATEST(COALESCE(cuenta_central->>'pagado', ''), $1::text)) WHERE id = $2`, [mes, e.id]);
        else await A.conEmpresa(e, db => db.query(`UPDATE cuenta SET pagado = CASE WHEN COALESCE(pagado, '') < $1 THEN $1 ELSE pagado END,
          pago = COALESCE(pago, '{}'::jsonb) - 'resta' - 'abonado', aviso_pago = '', actualizado = NOW() WHERE id = 1`, [mes]));
      } else if (!e.sin_panel) {
        await A.conEmpresa(e, db => db.query(`UPDATE cuenta SET pago = COALESCE(pago, '{}'::jsonb) || jsonb_build_object('resta', $1::numeric, 'abonado', $2::numeric),
          aviso_pago = '', actualizado = NOW() WHERE id = 1`, [resta, abonado]));
      }
      return true;
    } catch (err) { return false; /* sin conexión con la empresa: queda anotado aquí igual */ }
  }
  // Registra un abono de un cobro (o el último, que lo completa). Recibo con total, abonado, resta y fechas.
  async function registrarAbono({ p, f, u, fecha, metodo, comprobante, nombreC, antes, pagaAhora, json, res }) {
    const descuentos = (Array.isArray(f.descuentos) ? f.descuentos : []).map(x => ({ nombre: texto(x.nombre, 80) || 'Descuento', monto: monto(x.monto) })).filter(x => x.monto > 0).slice(0, 10);
    const totalDescuentos = Math.round(descuentos.reduce((t, x) => t + x.monto, 0) * 100) / 100;
    let recibido = f.recibido === undefined || f.recibido === null || f.recibido === '' ? null : monto(f.recibido);
    if (recibido === null && descuentos.length) recibido = Math.round((pagaAhora - totalDescuentos) * 100) / 100;
    if (recibido !== null) {
      const diferencia = Math.round((pagaAhora - recibido - totalDescuentos) * 100) / 100;
      if (Math.abs(diferencia) >= 1) return json(res, 400, { error: `No cuadra: el abono es ${pagaAhora}, recibiste ${recibido} y los descuentos suman ${totalDescuentos}. Falta explicar ${diferencia}.` });
    }
    const resta = Math.max(0, Math.round((Number(p.monto) - antes - pagaAhora) * 100) / 100);
    const completo = resta < 0.01;
    // Fecha límite del saldo: la que se elija (o la del cobro).
    const venceSaldo = !completo && fechaValida(f.vence_saldo) ? f.vence_saldo : p.vence;
    const usd = p.moneda === 'US$' ? null : monto(f.recibido_usd);
    const ab = (await client.query(`INSERT INTO oficina_abonos (pago_id, monto, fecha, forma, referencia, comprobante, comprobante_nombre, recibido_usd, recibido, descuentos, usuario)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11) RETURNING id`,
      [p.id, pagaAhora, fecha, metodo, texto(f.referencia, 120), comprobante, nombreC, usd, recibido, JSON.stringify(descuentos), u.usuario])).rows[0];
    const numero = await siguienteNumero(p.administracion);
    const abono = { total: Number(p.monto), antes, hoy: pagaAhora, abonado: Math.round((antes + pagaAhora) * 100) / 100, resta, fecha, vence_saldo: completo ? '' : venceSaldo, completo };
    const rec = (await client.query(`INSERT INTO oficina_recibos (administracion, numero, tipo, pago_id, empresa_id, monto, moneda, concepto, metodo, referencia, fecha, detalle)
      VALUES ($1,$2,'cliente',$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      [p.administracion, numero, p.id, p.empresa_id, pagaAhora, p.moneda, `${p.concepto} · ${completo ? 'pago final' : 'abono'}`, metodo, texto(f.referencia, 120), fecha,
        JSON.stringify({ comprobante_nombre: nombreC, descuentos, recibido, lineas: p.lineas || [], abono })])).rows[0];
    await client.query('UPDATE oficina_abonos SET recibo_id = $2 WHERE id = $1', [ab.id, rec.id]);
    if (completo) {
      const usdTotal = p.moneda === 'US$' ? null : Number((await client.query('SELECT COALESCE(SUM(recibido_usd), 0) AS s FROM oficina_abonos WHERE pago_id = $1', [p.id])).rows[0].s);
      await client.query('UPDATE oficina_pagos SET pagado_el = $2, forma = $3, comprobante = $4, comprobante_nombre = $5, recibo_id = $6, referencia = $7, recibido_usd = COALESCE($8, recibido_usd) WHERE id = $1',
        [p.id, fecha, metodo, comprobante, nombreC, rec.id, texto(f.referencia, 120), usdTotal]);
    } else if (venceSaldo !== p.vence) {
      await client.query('UPDATE oficina_pagos SET vence = $2 WHERE id = $1', [p.id, venceSaldo]);
    }
    // Panel de la empresa: si es la mensualidad, el aviso de pago sigue mientras haya saldo (dice lo que resta); al completarse, se quita.
    await mensualidadAlPanel(p, { completo, resta, abonado: abono.abonado });
    await registrar(u, completo ? 'cobro_pagado' : 'cobro_abono', 'pago', p.id, '', fecha, `${p.concepto} · abono ${p.moneda} ${pagaAhora} · resta ${resta}`);
    return json(res, 200, { ok: true, recibo_id: rec.id, numero, abono: true, resta, completo });
  }

  async function reciboDeCobro(pagoId) {
    const p = (await client.query(`SELECT p.*, TO_CHAR(p.pagado_el, 'YYYY-MM-DD') AS pagado, COALESCE(e.administracion, 'kaizen') AS administracion
      FROM oficina_pagos p LEFT JOIN empresas e ON e.id = p.empresa_id WHERE p.id = $1`, [pagoId])).rows[0];
    if (!p) throw Object.assign(new Error('Cobro no encontrado.'), { codigo: 404 });
    if (!p.pagado) throw Object.assign(new Error('Ese cobro todavía no está pagado.'), { codigo: 400 });
    if (p.recibo_id) return { id: p.recibo_id, numero: null, ya: true };
    const numero = await siguienteNumero(p.administracion);
    const rec = (await client.query(`INSERT INTO oficina_recibos (administracion, numero, tipo, pago_id, empresa_id, monto, moneda, concepto, metodo, referencia, fecha, detalle)
      VALUES ($1,$2,'cliente',$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      [p.administracion, numero, p.id, p.empresa_id, p.monto, p.moneda, p.concepto, p.forma || '', p.referencia || '', p.pagado,
        JSON.stringify({ comprobante_nombre: p.comprobante_nombre || '', descuentos: p.descuentos || [], recibido: p.recibido, lineas: p.lineas || [] })])).rows[0];
    await client.query('UPDATE oficina_pagos SET recibo_id = $2 WHERE id = $1', [p.id, rec.id]);
    return { id: rec.id, numero };
  }
  // Siguiente número de recibo de cada administración (cada una numera por separado).
  const dinero2 = (n, m) => `${m || 'US$'} ${Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  // Avisos de pago: 5 días antes de que venza un cobro (o si ya venció), Oficina deja listo el aviso para que lo revises y lo envíes.
  const DIAS_AVISO = 5;
  async function numeroDocumento(adm, tipo) {
    return Number((await client.query('SELECT COALESCE(MAX(numero), 0) + 1 AS n FROM oficina_documentos WHERE administracion = $1 AND tipo = $2', [adm, tipo])).rows[0].n);
  }
  async function clienteDe(empresaId) {
    const e = (await client.query('SELECT id, nombre, nombre_oficina, documento, pais, direccion, contacto, telefono, correo_contacto FROM empresas WHERE id = $1', [empresaId])).rows[0];
    return e ? { nombre: e.nombre_oficina || e.nombre, documento: e.documento || '', direccion: [e.direccion, e.pais].filter(Boolean).join(', '), contacto: e.contacto || '', telefono: e.telefono || '', correo: e.correo_contacto || '' } : {};
  }
  async function prepararAvisos(adm) {
    const hoy = hoyLocal();
    const pendientes = (await client.query(`SELECT p.id, p.empresa_id, p.concepto, p.monto::float AS monto, p.moneda, p.lineas, p.plan_id, TO_CHAR(p.vence, 'YYYY-MM-DD') AS vence, pl.nombre AS programa
      FROM oficina_pagos p JOIN empresas e ON e.id = p.empresa_id LEFT JOIN oficina_planes pl ON pl.id = p.plan_id
      WHERE COALESCE(e.administracion, 'kaizen') = $1 AND e.es_demo = FALSE AND p.pagado_el IS NULL AND p.vence <= $2::date + $3::int AND p.vence >= $2::date - 60
        AND NOT EXISTS (SELECT 1 FROM oficina_documentos d WHERE d.tipo = 'aviso' AND d.pago_id = p.id) ORDER BY p.vence, p.id`, [adm, hoy, DIAS_AVISO])).rows;
    for (const p of pendientes) {
      const lineas = (Array.isArray(p.lineas) && p.lineas.length ? p.lineas : [{ concepto: p.programa ? `${p.programa} · ${p.concepto}` : p.concepto, monto: p.monto }])
        .map(l => ({ concepto: String(l.concepto || ''), monto: Number(l.monto) || 0 }));
      await client.query(`INSERT INTO oficina_documentos (administracion, tipo, numero, empresa_id, pago_id, cliente, lineas, moneda, total, fecha, vence, estado, creado_por)
        VALUES ($1, 'aviso', $2, $3, $4, $5, $6, $7, $8, $9, $10, 'por_enviar', 'Oficina') ON CONFLICT DO NOTHING`,
        [adm, await numeroDocumento(adm, 'aviso'), p.empresa_id, p.id, JSON.stringify(await clienteDe(p.empresa_id)), JSON.stringify(lineas), p.moneda, p.monto, hoy, p.vence]);
    }
    // Si el cobro ya se pagó, su aviso queda como «pagado» (ya no hay que enviarlo); si el cobro se borró, el aviso sin enviar se quita.
    await client.query(`UPDATE oficina_documentos d SET estado = 'pagado' FROM oficina_pagos p WHERE d.tipo = 'aviso' AND d.pago_id = p.id AND p.pagado_el IS NOT NULL AND d.estado <> 'pagado' AND d.administracion = $1`, [adm]);
    // (Solo los avisos automáticos, que tienen cobro; los hechos a mano no se tocan.)
    await client.query(`DELETE FROM oficina_documentos d WHERE d.tipo = 'aviso' AND d.administracion = $1 AND d.estado = 'por_enviar' AND d.pago_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM oficina_pagos p WHERE p.id = d.pago_id)`, [adm]);
  }
  async function documentosDe(adm) {
    await prepararAvisos(adm);
    return (await client.query(`SELECT d.*, d.total::float AS total, d.mensual::float AS mensual, TO_CHAR(d.fecha, 'YYYY-MM-DD') AS fecha, TO_CHAR(d.vence, 'YYYY-MM-DD') AS vence,
        EXISTS (SELECT 1 FROM automatizacion_clientes a WHERE a.empresa_id = d.empresa_id) AS panel_cliente
      FROM oficina_documentos d WHERE d.administracion = $1 ORDER BY (d.estado = 'por_enviar') DESC, d.fecha DESC, d.id DESC LIMIT 300`, [adm])).rows;
  }
  // Cada administración numera aparte los recibos de clientes (RC-0001…) y los comprobantes de socios (RS-0001…).
  async function siguienteNumero(clave, tipo = 'cliente') {
    return Number((await client.query('SELECT COALESCE(MAX(numero), 0) + 1 AS n FROM oficina_recibos WHERE administracion = $1 AND tipo = $2', [clave, tipo === 'socio' ? 'socio' : 'cliente'])).rows[0].n);
  }
  // Totales del mes (por moneda) y serie de 6 meses, con los pagos, gastos y empresas que se le pasan.
  // Se usa para todo el servidor (programador) y para lo que ve cada socio (solo sus administraciones).
  function calcularTotales({ pagos, gastos, empresas }, mes, hoy) {
    const t = { cobrado: {}, porCobrar: {}, vencido: {}, gastos: {}, gastosFijos: {}, ia: {}, ingresoFijo: {} };
    for (const p of pagos) {
      // Con abonos: cada abono cuenta como cobrado en su mes y por cobrar queda solo lo que resta.
      if ((p.abonos || []).length) { for (const a of p.abonos) if (a.fecha.slice(0, 7) === mes) sumar(t.cobrado, p.moneda, a.monto); }
      else if (p.pagado_el && p.pagado_el.slice(0, 7) === mes) sumar(t.cobrado, p.moneda, p.monto);
      if (!p.pagado_el && p.vence.slice(0, 7) <= mes) sumar(t.porCobrar, p.moneda, p.resta);
      if (!p.pagado_el && p.vence < hoy) sumar(t.vencido, p.moneda, p.resta);
    }
    for (const g of gastos) {
      sumar(t.gastos, g.moneda, gastoDelMes(g, mes));
      if (g.activo && g.frecuencia === 'mensual') sumar(t.gastosFijos, g.moneda, g.monto);
      if (g.activo && g.frecuencia === 'anual') sumar(t.gastosFijos, g.moneda, Math.round(g.monto / 12 * 100) / 100);
    }
    for (const e of empresas) { const x = e.ia || {}; if (x.delMes && !x.repetida) { sumar(t.ia, 'US$', x.delMes); sumar(t.gastos, 'US$', x.delMes); } }
    for (const e of empresas) {
      const p = e.pago || {};
      if (!e.es_demo && p.activo && e.estado !== 'apagada') sumar(t.ingresoFijo, moneda(p.moneda), monto(p.monto));
    }
    // Seis meses: lo cobrado y lo gastado (la IA solo se conoce desde que se mide).
    const serie = [];
    for (let i = 5; i >= 0; i--) {
      const m = mesMas(mes, -i);
      const s = { mes: m, cobrado: 0, gastos: 0 };
      for (const p of pagos) if (p.pagado_el && p.pagado_el.slice(0, 7) === m && p.moneda === 'US$') s.cobrado += p.monto;
      for (const g of gastos) if (g.moneda === 'US$') s.gastos += gastoDelMes(g, m);
      if (m === mes) s.gastos += t.ia['US$'] || 0;
      s.cobrado = Math.round(s.cobrado * 100) / 100; s.gastos = Math.round(s.gastos * 100) / 100;
      serie.push(s);
    }
    return { totales: t, serie };
  }
  // Quita de los datos todo lo que no es de las administraciones que puede ver el usuario.
  // Los totales y el gráfico se calculan de nuevo SOLO con lo suyo (antes salían en cero para el socio).
  function recortar(d, permitidas) {
    const ok = new Set(permitidas);
    const empresasOk = new Set(d.empresas.filter(e => ok.has(e.administracion || 'kaizen')).map(e => e.id));
    const empresas = d.empresas.filter(e => empresasOk.has(e.id));
    const pagos = d.pagos.filter(p => empresasOk.has(p.empresa_id));
    const gastos = d.gastos.filter(g => ok.has(g.administracion || 'kaizen'));
    return {
      ...d, permitidas,
      empresas,
      administraciones: (d.administraciones || []).filter(a => ok.has(a.clave)),
      pagos,
      gastos,
      recibos: (d.recibos || []).filter(r => ok.has(r.administracion)),
      eventos: (d.eventos || []).filter(ev => ev.empresa_id ? empresasOk.has(ev.empresa_id) : ok.has(ev.administracion || 'kaizen')),
      enlaces: (d.enlaces || []).filter(x => ok.has(x.administracion || 'kaizen')),
      automatizaciones: (d.automatizaciones || []).filter(x => ok.has(x.administracion || 'kaizen')),
      resumen: Object.fromEntries(Object.entries(d.resumen || {}).filter(([c]) => ok.has(c))),
      ...calcularTotales({ pagos, gastos, empresas }, d.mes, d.hoy)
    };
  }

  async function datos(mes) {
    const hoy = hoyLocal();
    const filas = (await client.query('SELECT * FROM empresas ORDER BY es_demo, nombre')).rows;
    const empresas = await Promise.all(filas.map(A.detalle));
    const porId = new Map(filas.map(e => [e.id, e]));
    await generarCobros(empresas.map(d => ({ ...porId.get(d.id), cuenta: d.cuenta })));
    const ia = new Map();
    await Promise.all(filas.filter(e => !e.es_demo).map(async e => ia.set(e.id, await gastoIA(e, mes))));
    // Si varias empresas usan la misma clave, su gasto es uno solo: se cuenta una vez y se avisa.
    const porClave = new Map();
    for (const e of filas.filter(x => !x.es_demo)) { const k = claveDe(e); if (k) (porClave.get(k) || porClave.set(k, []).get(k)).push(e); }
    for (const [, lista] of porClave) {
      if (lista.length < 2) continue;
      lista.forEach((e, i) => { const x = ia.get(e.id); if (x) { x.compartida = lista.filter(o => o.id !== e.id).map(o => o.nombre); x.repetida = i > 0; } });
    }

    const pagos = (await client.query(`SELECT p.id, p.empresa_id, p.proyecto_id, p.plan_id, p.concepto, p.monto, p.moneda, p.forma, p.referencia, p.nota, p.auto_mes, p.recibo_id, p.recurrente_id, p.comprobante_nombre, p.recibido, p.descuentos, p.creado, TO_CHAR(p.vence, 'YYYY-MM-DD') AS vence, TO_CHAR(p.pagado_el, 'YYYY-MM-DD') AS pagado_el, e.nombre AS empresa
      FROM oficina_pagos p LEFT JOIN empresas e ON e.id = p.empresa_id
      WHERE p.vence >= $1 OR p.pagado_el IS NULL ORDER BY p.vence DESC, p.id DESC`, [mesMas(mes, -12) + '-01'])).rows
      .map(p => ({ ...p, monto: Number(p.monto), estado: p.pagado_el ? 'pagado' : p.vence < hoy ? 'vencido' : p.vence === hoy ? 'hoy' : 'pendiente' }));
    // Abonos de cada cobro: lo abonado, lo que resta y la lista (fecha y monto).
    const abonosDe = new Map();
    for (const a of (await client.query(`SELECT a.id, a.pago_id, a.monto::float AS monto, TO_CHAR(a.fecha, 'YYYY-MM-DD') AS fecha, a.recibo_id FROM oficina_abonos a
        WHERE a.pago_id = ANY($1::int[]) ORDER BY a.fecha, a.id`, [pagos.map(p => p.id)])).rows) {
      if (!abonosDe.has(a.pago_id)) abonosDe.set(a.pago_id, []);
      abonosDe.get(a.pago_id).push(a);
    }
    for (const p of pagos) {
      p.abonos = abonosDe.get(p.id) || [];
      p.abonado = Math.round(p.abonos.reduce((t, a) => t + a.monto, 0) * 100) / 100;
      p.resta = p.pagado_el ? 0 : Math.round((p.monto - p.abonado) * 100) / 100;
      if (!p.pagado_el && p.abonado > 0) p.parcial = true;
    }
    const gastos = (await client.query(`SELECT g.*, TO_CHAR(g.fecha, 'YYYY-MM-DD') AS fecha, e.nombre AS empresa
      FROM oficina_gastos g LEFT JOIN empresas e ON e.id = g.empresa_id ORDER BY g.activo DESC, g.categoria, g.nombre`)).rows
      .map(g => ({ ...g, monto: Number(g.monto) }));
    const personas = (await client.query(`SELECT u.usuario, COALESCE(NULLIF(u.nombre, ''), u.usuario) AS nombre FROM usuarios u LEFT JOIN grupos g ON g.nombre = u.grupo
      WHERE u.activo AND (u.grupo = 'Programador' OR (g.permisos->>'ver_oficina') = 'true' OR (u.permisos->>'ver_oficina') = 'true') ORDER BY u.grupo <> 'Programador', u.nombre`).catch(() => ({ rows: [] }))).rows;
    const eventos = (await client.query(`SELECT ev.*, TO_CHAR(ev.fecha, 'YYYY-MM-DD') AS fecha, e.nombre AS empresa
      FROM oficina_eventos ev LEFT JOIN empresas e ON e.id = ev.empresa_id
      WHERE ev.fecha BETWEEN $1 AND $2 OR (ev.hecho = FALSE AND ev.fecha < $3) ORDER BY ev.fecha, ev.hora`,
      [mesMas(mes, -1) + '-01', mesMas(mes, 2) + '-01', hoy])).rows;
    const enlaces = (await client.query('SELECT * FROM oficina_enlaces ORDER BY grupo, orden, nombre')).rows;
    const administraciones = (await client.query('SELECT * FROM oficina_administraciones ORDER BY clave')).rows
      .map(a => ({ ...a, socio_porcentaje: a.socio_porcentaje == null ? (a.clave === 'centralia' ? 40 : 0) : Number(a.socio_porcentaje) }));
    const recibos = (await client.query(`SELECT r.id, r.administracion, r.numero, r.tipo, r.pago_id, r.empresa_id, r.socio, r.monto, r.moneda, r.concepto, r.metodo,
      r.referencia, TO_CHAR(r.fecha, 'YYYY-MM-DD') AS fecha, r.periodo, r.detalle, e.nombre AS empresa
      FROM oficina_recibos r LEFT JOIN empresas e ON e.id = r.empresa_id ORDER BY r.creado DESC LIMIT 400`)).rows;
    const automatizaciones = (await client.query("SELECT * FROM oficina_automatizaciones ORDER BY (estado = 'pausado'), orden, lower(nombre)")).rows;

    return {
      hoy, mes, nombreMes: nombreMes(mes), categorias: CATEGORIAS, frecuencias: FRECUENCIAS, tiposEvento: TIPOS_EVENTO, personas,
      empresas: empresas.map(d => {
        const e = porId.get(d.id);
        return {
          id: d.id, nombre: d.nombre, slug: d.slug, url: d.url, estado: d.estado, vivo: d.vivo, es_demo: d.es_demo, externa: d.externa,
          administracion: e.administracion || 'kaizen', logo: e.logo || '', nombre_oficina: e.nombre_oficina || '', razon_social: e.razon_social || '', documento: e.documento || '', pais: e.pais || '', direccion: e.direccion || '', web: e.web || '', redes: e.redes || '', metodos_pago: e.metodos_pago || '[]', plan_cobro: e.plan_cobro || '', plan: e.plan, contacto: e.contacto, telefono: e.telefono, correo_contacto: e.correo_contacto, notas: e.notas,
          tieneClaveIA: Boolean(claveDe(e)), claveIAPropia: Boolean(e.ia_clave), tieneN8n: Boolean(e.n8n_clave), correo_lectura: e.correo_lectura || '', correo_host: e.correo_host || '', tieneCorreo: Boolean(e.correo_clave),
          programas: Array.isArray(e.programas) ? e.programas : [], rubro: e.rubro || '', ia_cfg: e.ia_cfg || {},
          pago: d.pagoCentral || {}, pagado: (d.cuenta || {}).pagado || '', etapaPago: d.etapaPago,
          usuarios: (d.numeros || {}).usuarios ?? null, correosHoy: (d.numeros || {}).correos_hoy ?? null, error: d.error || '',
          ia: ia.get(d.id) || { tiene: false }
        };
      }),
      pagos, gastos, eventos, enlaces, automatizaciones, administraciones, recibos, resumen: await resumenDe(mes),
      vouchers_por_revisar: await ingresos.porRevisar().catch(() => 0)
    };
  }

  // ---------- Estado de cada negocio (se lee de su propia base) ----------

  const minutosDesde = f => (f ? Math.round((Date.now() - new Date(f).getTime()) / 60000) : null);

  // Qué significa un error de la IA y qué hacer, según el texto que dejó el motor.
  function solucionError(motivo) {
    const m = String(motivo || '').toLowerCase();
    if (/401|403|unauthori|invalid api key|no autorizad|clave/.test(m)) return 'La clave de OpenRouter no sirve. Ponla de nuevo en Clientes y cobros → Editar.';
    if (/402|saldo|credit|insufficient|quota|429|límite|limite/.test(m)) return 'Se acabó el saldo o el límite de OpenRouter. Recarga la cuenta en openrouter.ai → Credits.';
    if (/timeout|timed out|504|503|overload|sobrecarg|abort|network|fetch/.test(m)) return 'OpenRouter tardó o no respondió. El panel lo vuelve a intentar solo.';
    if (/no se pudo leer la respuesta/.test(m)) return 'La IA respondió algo que no se pudo leer. Se vuelve a intentar sola.';
    if (/no se pudo leer|adjunto|pdf|imagen/.test(m)) return 'El correo o un adjunto no se pudo leer. Ábrelo y revisa que tenga contenido normal.';
    return 'Revisa el texto del error. Si se repite, mándame ese texto y lo arreglo.';
  }
  // Empresa sin panel de reservas pero con panel del cliente (ej. PEX): se le pregunta en vivo al panel del cliente.
  async function estadoPanelCliente(e) {
    const slug = A.puente ? await slugPanelCliente(e.id) : null;
    if (!slug) return null;
    const r = { id: e.id, nombre: e.nombre, url: A.urlDe(e), es_demo: e.es_demo, externa: false, sin_panel: true, panel_cliente: true, estado: e.estado, vivo: false, revisiones: [], conectados: [] };
    const fila = (nombre, estado, detalle) => r.revisiones.push({ nombre, estado, detalle });
    let est;
    try { est = await A.puente.estado(slug); } catch (err) {
      fila('Panel del cliente', 'falla', 'No responde: ' + (err.message || 'sin conexión'));
      return r;
    }
    r.vivo = true;
    fila('Panel del cliente', 'bien', 'Responde · en vivo');
    const activos = Object.values(est.modulos || {}).filter(Boolean).length;
    fila('Cuenta', est.estado === 'suspendida' ? 'falla' : 'bien', (est.estado === 'suspendida' ? 'Suspendida' + (est.motivo ? ': ' + est.motivo : '') : 'Activa') + ` · ${activos} módulo(s)`);
    const visto = minutosDesde(est.visto);
    fila('Cliente', est.en_linea ? 'bien' : 'gris', est.en_linea ? 'Conectado ahora' : visto === null ? 'Todavía no ha entrado' : `Entró por última vez hace ${visto < 60 ? visto + ' min' : visto < 2880 ? Math.round(visto / 60) + ' h' : Math.round(visto / 1440) + ' días'}`);
    const pend = [];
    if (est.mensajes_sin_leer) pend.push(`${est.mensajes_sin_leer} mensaje(s) sin leer`);
    if (est.recibos_por_pagar) pend.push(`${est.recibos_por_pagar} recibo(s) por pagar`);
    if (est.plantillas_por_aprobar) pend.push(`${est.plantillas_por_aprobar} plantilla(s) por aprobar`);
    // Lo pendiente es informativo (no es una falla): punto gris, la tarjeta sigue en «Todo bien».
    fila('Pendiente', pend.length ? 'gris' : 'bien', pend.length ? pend.join(' · ') : 'Nada pendiente');
    if (est.en_linea) r.conectados = [{ usuario: CLIENTE, nombre: (est.nombre || e.nombre) + ' · panel del cliente', grupo: 'Panel del cliente', estado: 'en linea' }];
    return r;
  }

  async function estadoNegocio(e) {
    if (e.sin_panel) {
      const pc = await estadoPanelCliente(e).catch(() => null);
      if (pc) return pc;
      return { id: e.id, nombre: e.nombre, url: A.urlDe(e), es_demo: e.es_demo, externa: false, sin_panel: true, estado: e.estado, vivo: false,
        revisiones: [{ nombre: 'Panel', estado: 'gris', detalle: 'Sin panel de reservas (solo redes, CRM o panel del cliente)' }] };
    }
    const vivo = await A.responde(e);
    const r = { id: e.id, nombre: e.nombre, url: A.urlDe(e), es_demo: e.es_demo, externa: e.externa, estado: e.estado, vivo, revisiones: [] };
    const fila = (nombre, estado, detalle) => r.revisiones.push({ nombre, estado, detalle });
    fila('Panel', e.estado === 'apagada' ? 'gris' : vivo ? 'bien' : 'falla', e.estado === 'apagada' ? 'Apagado a propósito' : vivo ? 'Responde' : 'No responde');
    try {
      await A.conEmpresa(e, async db => {
        const n8n = (await q(db, 'SELECT visto FROM salud_n8n WHERE id = 1'))[0];
        const motor = (await q(db, 'SELECT * FROM motor_estado WHERE id = 1'))[0];
        const num = (await q(db, `SELECT
            (SELECT MAX(creado) FROM clasificacion) AS ultimo,
            (SELECT ROUND(EXTRACT(EPOCH FROM (LOCALTIMESTAMP - MAX(creado)::timestamp)) / 60) FROM clasificacion) AS ultimo_min,
            (SELECT COUNT(*)::int FROM clasificacion WHERE creado >= date_trunc('day', NOW())) AS hoy,
            (SELECT COUNT(*)::int FROM clasificacion WHERE error_ia = TRUE AND creado >= NOW() - INTERVAL '1 hour') AS errores,
            (SELECT COUNT(*)::int FROM clasificacion WHERE categoria IN ('RESERVA','MODIFICACION') AND estado = ANY($1::text[])) AS pendientes`, [ESTADOS_ABIERTOS]))[0] || {};
        const alertas = await q(db, "SELECT clave, texto, creada FROM alertas WHERE resuelta IS NULL ORDER BY creada DESC LIMIT 5");
        const conectados = await q(db, "SELECT usuario, nombre, grupo, estado FROM conectados_ahora WHERE visto > NOW() - INTERVAL '3 minutes' AND grupo <> 'Programador' ORDER BY nombre");
        const mn = minutosDesde(n8n && n8n.visto);
        if (mn === null) fila('n8n (leer correos)', 'gris', 'Este negocio no usa n8n o falta su aviso de vida');
        else fila('n8n (leer correos)', mn <= 20 ? 'bien' : 'falla', mn <= 20 ? `Corriendo · último aviso hace ${mn} min` : `Sin aviso desde hace ${mn} min: revisa que n8n esté encendido`);
        if (!motor || !motor.fin) fila('Motor de correo', 'gris', 'Apagado');
        else {
          const mm = minutosDesde(motor.fin);
          const sombra = /sombra/i.test(motor.mensaje || '');
          const conError = /^error|falta|no hay conexi/i.test(motor.mensaje || '');
          fila('Motor de correo' + (sombra ? ' (modo sombra)' : ''), conError ? 'falla' : mm <= 15 ? 'bien' : 'aviso', `${motor.mensaje || ''} · última vuelta hace ${mm} min`);
        }
        // Los minutos los calcula la base (mismo reloj con que se guardó): así no sale "hace -229 min" por la zona horaria.
        const mu = num.ultimo_min === null || num.ultimo_min === undefined ? minutosDesde(num.ultimo) : Math.max(0, Number(num.ultimo_min));
        fila('Correos', num.hoy ? 'bien' : 'gris', `${num.hoy || 0} hoy · último hace ${mu === null ? '—' : mu < 60 ? mu + ' min' : Math.round(mu / 60) + ' h'}`);
        fila('IA (lectura de reservas)', (num.errores || 0) >= 5 ? 'falla' : 'bien', num.errores ? `${num.errores} error(es) en la última hora` : 'Sin errores en la última hora');
        r.pendientes = num.pendientes || 0;
        r.errores = num.errores || 0;
        r.alertas = alertas;
        r.conectados = conectados;
      });
    } catch (err) {
      fila('Base de datos', 'falla', 'Sin conexión: ' + err.message);
    }
    return r;
  }

  // ---------- Revisar enlaces marcados "vigilar" ----------

  async function revisarEnlace(x) {
    const t = Date.now();
    try {
      const control = new AbortController();
      const reloj = setTimeout(() => control.abort(), 5000);
      const r = await fetch(x.url, { redirect: 'manual', signal: control.signal });
      clearTimeout(reloj);
      return { id: x.id, ok: r.status < 500, codigo: r.status, ms: Date.now() - t };
    } catch (e) { return { id: x.id, ok: false, codigo: 0, ms: Date.now() - t, error: e.name === 'AbortError' ? 'No respondió en 5 s' : 'No responde' }; }
  }

  // ---------- Chat con la gente de cada negocio (se escribe en el chat de su propio panel) ----------

  async function programadorDe(db) {
    return (await q(db, "SELECT usuario, nombre FROM usuarios WHERE grupo = 'Programador' AND activo = TRUE ORDER BY id LIMIT 1"))[0] || null;
  }

  async function contactos() {
    const filas = (await client.query("SELECT * FROM empresas WHERE estado <> 'apagada' AND sin_panel = FALSE ORDER BY es_demo, nombre")).rows;
    return Promise.all(filas.map(async e => {
      try {
        return await A.conEmpresa(e, async db => {
          const yo = await programadorDe(db);
          const cuentaE = (await q(db, 'SELECT pago FROM cuenta WHERE id = 1'))[0] || {};
          const principal = (cuentaE.pago && cuentaE.pago.usuario) || '';
          const conectados = new Map((await q(db, "SELECT usuario, estado FROM conectados_ahora WHERE visto > NOW() - INTERVAL '3 minutes'")).map(x => [x.usuario, x.estado]));
          const noLeidos = yo ? new Map((await q(db, 'SELECT de, COUNT(*)::int AS n FROM mensajes WHERE para = $1 AND leido = FALSE GROUP BY de', [yo.usuario])).map(x => [x.de, x.n])) : new Map();
          const ultimo = yo ? new Map((await q(db, `SELECT DISTINCT ON (otro) otro, fecha FROM (
              SELECT CASE WHEN de = $1 THEN para ELSE de END AS otro, fecha FROM mensajes WHERE de = $1 OR para = $1) t ORDER BY otro, fecha DESC`, [yo.usuario])).map(x => [x.otro, x.fecha])) : new Map();
          const gente = (await q(db, "SELECT usuario, nombre, grupo FROM usuarios WHERE activo = TRUE AND grupo <> 'Programador' AND vence IS NULL ORDER BY nombre"))
            .map(x => ({
              ...x, estado: conectados.get(x.usuario) || 'desconectado', noLeidos: noLeidos.get(x.usuario) || 0, ultimo: ultimo.get(x.usuario) || null,
              principal: x.usuario === principal || /gerenc|direc|due|admin|jefe/i.test(x.grupo)
            }));
          return { id: e.id, nombre: e.nombre, es_demo: e.es_demo, yo: yo ? yo.usuario : null, gente };
        });
      } catch (err) { return { id: e.id, nombre: e.nombre, es_demo: e.es_demo, error: 'Sin conexión con su base', gente: [] }; }
    }));
  }
  // El chat del panel del cliente (ej. PEX Solutions ↔ Kaizen Consulting) también va en «Chat con los negocios».
  const CLIENTE = '__cliente', KAIZEN = '__kaizen';
  // Chat como WhatsApp (Oficina v2): fotos, notas de voz y documentos en la base de cada negocio.
  // Si el panel del negocio todavía no tiene las columnas, se agregan aquí (una vez por empresa).
  const chatListo = new Set();
  async function prepararChat(e, db) {
    if (chatListo.has(e.id)) return;
    for (const c of ['imagen TEXT', 'audio TEXT', 'audio_seg INTEGER', 'archivo TEXT', 'archivo_nombre TEXT']) await db.query('ALTER TABLE mensajes ADD COLUMN IF NOT EXISTS ' + c);
    chatListo.add(e.id);
  }
  const TIPOS_DOC = /^data:(application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\.(?:wordprocessingml\.document|spreadsheetml\.sheet|presentationml\.presentation)|application\/vnd\.ms-excel|application\/vnd\.ms-powerpoint|text\/plain|text\/csv|application\/zip|application\/x-zip-compressed);base64,([A-Za-z0-9+/=]+)$/;
  const TIPOS_IMG = /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/;
  const TIPOS_AUDIO = /^data:(audio\/(?:webm|ogg|mp4|mpeg|wav|x-m4a))(?:;[^,]*)?;base64,([A-Za-z0-9+/=]+)$/;
  function adjuntoValido(valor, regex, max) { return typeof valor === 'string' && valor.length <= max && regex.test(valor); }
  async function slugPanelCliente(empresaId) {
    return ((await client.query('SELECT slug FROM automatizacion_clientes WHERE empresa_id = $1 LIMIT 1', [Number(empresaId)]).catch(() => ({ rows: [] }))).rows[0] || {}).slug || null;
  }
  async function contactosConPanelCliente() {
    const lista = await contactos();
    if (!A.puente) return lista;
    const autos = (await client.query(`SELECT a.slug, e.id, e.nombre, e.es_demo FROM automatizacion_clientes a JOIN empresas e ON e.id = a.empresa_id
      WHERE e.estado <> 'apagada' ORDER BY e.es_demo, e.nombre`).catch(() => ({ rows: [] }))).rows;
    for (const x of autos) {
      let est;
      try { est = await A.puente.estado(x.slug); } catch (err) { continue; }   // sin cuenta en el panel del cliente: no hay chat
      const persona = { usuario: CLIENTE, nombre: `${x.nombre} · panel del cliente`, grupo: 'Panel del cliente', estado: est.en_linea ? 'en linea' : 'desconectado',
        noLeidos: Number(est.mensajes_sin_leer) || 0, ultimo: null, principal: true };
      const ya = lista.find(e => e.id === x.id);
      if (ya) { ya.gente = [persona, ...(ya.gente || [])]; if (!ya.yo) ya.yo = KAIZEN; ya.error = ya.gente.length > 1 ? ya.error : undefined; }
      else lista.push({ id: x.id, nombre: x.nombre, es_demo: x.es_demo, yo: KAIZEN, gente: [persona] });
    }
    return lista;
  }

  // ---------- Rutas ----------

  async function guardar(tipo, f) {
    const id = Number(f.id) || null;
    const empresaId = Number(f.empresa_id) || null;
    if (tipo === 'pagos') {
      const v = [empresaId, texto(f.concepto, 200), monto(f.monto), moneda(f.moneda), f.vence, texto(f.forma, 60), texto(f.nota, 500)];
      if (!v[1]) throw Object.assign(new Error('Escribe el concepto (ej.: Instalación del sistema).'), { codigo: 400 });
      if (!fechaValida(f.vence)) throw Object.assign(new Error('Elige la fecha en que vence el cobro.'), { codigo: 400 });
      if (id) await client.query('UPDATE oficina_pagos SET empresa_id=$1, concepto=$2, monto=$3, moneda=$4, vence=$5, forma=$6, nota=$7 WHERE id=$8', [...v, id]);
      else await client.query('INSERT INTO oficina_pagos (empresa_id, concepto, monto, moneda, vence, forma, nota) VALUES ($1,$2,$3,$4,$5,$6,$7)', v);
      return;
    }
    if (tipo === 'gastos') {
      const frecuencia = FRECUENCIAS[f.frecuencia] ? f.frecuencia : 'mensual';
      const v = [texto(f.nombre, 120), CATEGORIAS[f.categoria] ? f.categoria : 'otro', monto(f.monto), moneda(f.moneda), frecuencia,
        frecuencia === 'mensual' ? Math.min(28, Math.max(1, Number(f.dia) || 1)) : null,
        frecuencia === 'mensual' ? null : (fechaValida(f.fecha) ? f.fecha : null),
        empresaId, texto(f.url, 300), texto(f.nota, 500), f.activo !== false,
        ['kaizen', 'centralia', 'plataforma'].includes(f.administracion) ? f.administracion : 'kaizen', JSON.stringify(pagadoresDe(f))];
      if (!v[0]) throw Object.assign(new Error('Escribe el nombre del gasto (ej.: Servidor Hostinger).'), { codigo: 400 });
      if (frecuencia !== 'mensual' && !v[6]) throw Object.assign(new Error('Elige la fecha del pago (o de la próxima renovación).'), { codigo: 400 });
      if (v[8] && !/^https?:\/\//i.test(v[8])) throw Object.assign(new Error('El enlace debe empezar con http:// o https://'), { codigo: 400 });
      if (id) await client.query('UPDATE oficina_gastos SET nombre=$1, categoria=$2, monto=$3, moneda=$4, frecuencia=$5, dia=$6, fecha=$7, empresa_id=$8, url=$9, nota=$10, activo=$11, administracion=$12, pagadores=$13 WHERE id=$14', [...v, id]);
      else await client.query('INSERT INTO oficina_gastos (nombre, categoria, monto, moneda, frecuencia, dia, fecha, empresa_id, url, nota, activo, administracion, pagadores) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)', v);
      return;
    }
    if (tipo === 'eventos') {
      const v = [texto(f.titulo, 200), f.fecha, /^\d{2}:\d{2}$/.test(f.hora || '') ? f.hora : '', TIPOS_EVENTO[f.tipo] ? f.tipo : 'tarea', empresaId, texto(f.nota, 1000), Boolean(f.hecho),
        ADMINISTRACIONES.includes(f.administracion) ? f.administracion : 'kaizen', texto(f.asignado, 60), texto(f.lugar, 300)];
      if (!v[0]) throw Object.assign(new Error('Escribe qué hay que hacer (ej.: Demo con Caribe Tours).'), { codigo: 400 });
      if (!fechaValida(f.fecha)) throw Object.assign(new Error('Elige la fecha.'), { codigo: 400 });
      if (id) await client.query('UPDATE oficina_eventos SET titulo=$1, fecha=$2, hora=$3, tipo=$4, empresa_id=$5, nota=$6, hecho=$7, administracion=$8, asignado=$9, lugar=$10 WHERE id=$11', [...v, id]);
      else await client.query('INSERT INTO oficina_eventos (titulo, fecha, hora, tipo, empresa_id, nota, hecho, administracion, asignado, lugar, creado_por, proforma_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)', [...v, texto(f.creado_por, 60), Number(f.proforma_id) || null]);
      return;
    }
    if (tipo === 'enlaces') {
      const v = [texto(f.grupo, 60) || 'Otros', texto(f.nombre, 80), texto(f.url, 300), texto(f.icono, 8) || '🔗', texto(f.nota, 200), Boolean(f.vigilar)];
      if (!v[1]) throw Object.assign(new Error('Escribe el nombre del enlace.'), { codigo: 400 });
      if (!/^https?:\/\/\S+$/i.test(v[2])) throw Object.assign(new Error('El enlace debe empezar con http:// o https:// (ej.: https://dash.cloudflare.com).'), { codigo: 400 });
      if (id) await client.query('UPDATE oficina_enlaces SET grupo=$1, nombre=$2, url=$3, icono=$4, nota=$5, vigilar=$6 WHERE id=$7', [...v, id]);
      else if (ADMINISTRACIONES.includes(f.administracion) && f.administracion !== 'kaizen') {
        await client.query('INSERT INTO oficina_enlaces (grupo, nombre, url, icono, nota, vigilar, administracion, orden) VALUES ($1,$2,$3,$4,$5,$6,$7,(SELECT COALESCE(MAX(orden),0)+1 FROM oficina_enlaces))', [...v, f.administracion]);
        return;
      }
      else await client.query('INSERT INTO oficina_enlaces (grupo, nombre, url, icono, nota, vigilar, orden) VALUES ($1,$2,$3,$4,$5,$6,(SELECT COALESCE(MAX(orden),0)+1 FROM oficina_enlaces))', v);
      return;
    }
    if (tipo === 'automatizaciones') {
      const url = (x, nombre) => { const u = texto(x, 400); if (u && !/^https?:\/\/\S+$/i.test(u)) throw Object.assign(new Error(`${nombre}: el enlace debe empezar con http:// o https://`), { codigo: 400 }); return u; };
      const REDES = ['facebook', 'instagram', 'whatsapp', 'tiktok', 'messenger', 'web', 'telegram', 'google'];
      const redes = (Array.isArray(f.redes) ? f.redes : []).filter(r => REDES.includes(r));
      const enlaces = (Array.isArray(f.enlaces) ? f.enlaces : []).slice(0, 12).map(e => ({ n: texto(e && e.n, 60), u: url(e && e.u, 'Otro acceso') })).filter(e => e.n && e.u);
      const v = [texto(f.nombre, 120), ['activo', 'prueba', 'pausado'].includes(f.estado) ? f.estado : 'activo', JSON.stringify(redes),
        url(f.flujo_url, 'Flujo de n8n'), url(f.chat_url, 'Chatwoot'), JSON.stringify(enlaces), texto(f.contacto, 200), texto(f.nota, 1000)];
      if (!v[0]) throw Object.assign(new Error('Escribe el nombre del cliente.'), { codigo: 400 });
      if (id) await client.query('UPDATE oficina_automatizaciones SET nombre=$1, estado=$2, redes=$3, flujo_url=$4, chat_url=$5, enlaces=$6, contacto=$7, nota=$8 WHERE id=$9', [...v, id]);
      else await client.query('INSERT INTO oficina_automatizaciones (nombre, estado, redes, flujo_url, chat_url, enlaces, contacto, nota, orden) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,(SELECT COALESCE(MAX(orden),0)+1 FROM oficina_automatizaciones))', v);
      return;
    }
    throw Object.assign(new Error('Tipo no válido.'), { codigo: 400 });
  }

  // Qué sección de la Oficina usa cada ruta (para quien no es Programador: su socio u otro usuario con "Entrar a la Oficina").
  function seccionesDe(url, metodo, cuerpoTipo) {
    if (url === '/api/oficina/datos') return ['inicio', 'clientes', 'gastos', 'calendario', 'enlaces'];
    if (url === '/api/oficina/alarmas' || url === '/api/oficina/gastos/pagado') return ['gastos', 'inicio'];
    if (url === '/api/oficina/negocios') return ['negocios', 'inicio'];
    if (url === '/api/oficina/servicios') return ['enlaces', 'inicio'];
    if (url.startsWith('/api/oficina/apis')) return ['apis_programador'];
    if (url.startsWith('/api/oficina/apps')) return ['apps_programador'];
    if (url.startsWith('/api/oficina/integraciones')) return ['integraciones'];
    const g = url.match(/^\/api\/oficina\/(guardar|borrar)\/(pagos|gastos|eventos|enlaces|automatizaciones)$/);
    if (g) return [{ pagos: 'clientes', gastos: 'gastos', eventos: 'calendario', enlaces: 'enlaces', automatizaciones: 'enlaces' }[g[2]]];
    if (url.startsWith('/api/oficina/administracion/')) return ['gastos'];
    if (url === '/api/oficina/caja' || url.startsWith('/api/oficina/caja/')) return ['gastos'];
    if (url.startsWith('/api/oficina/recibo/socio') || url.startsWith('/api/oficina/socio/')) return ['gastos'];
    if (url === '/api/oficina/recibo-enlace' || url === '/api/oficina/recibo-voucher' || url === '/api/oficina/recibo-ajustes' || url === '/api/oficina/recibo-al-panel') return ['clientes', 'gastos'];
    if (url === '/api/oficina/documentos' || url.startsWith('/api/oficina/documentos/')) return ['clientes', 'gastos'];
    if (url.startsWith('/api/oficina/recibo/') || url.startsWith('/api/oficina/cobro/') || url.startsWith('/api/oficina/cliente/datos')) return ['clientes', 'gastos'];
    if (url === '/api/oficina/pagado' || url === '/api/oficina/editar-cliente') return ['clientes'];
    if (url === '/api/oficina/ingresos' || url.startsWith('/api/oficina/ingresos/')) return ['clientes', 'gastos'];
    if (url.startsWith('/api/oficina/diseno')) return ['clientes'];
    if (url === '/api/oficina/evento-hecho') return ['calendario', 'inicio'];
    if (url.startsWith('/api/oficina/chat')) return ['chat'];
    if (url.startsWith('/api/oficina/conocimiento')) return ['asistente', 'redes'];
    if (url.startsWith('/api/oficina/redes')) return ['redes', 'asistente'];
    if (url === '/api/oficina/meta' || url.startsWith('/api/oficina/meta/')) return ['redes'];
    if (url.startsWith('/api/oficina/respaldo')) return ['respaldos', 'inicio'];
    if (url.startsWith('/api/oficina/proyectos')) return metodo === 'GET' ? ['creacion', 'gastos'] : cuerpoTipo === 'recarga' ? ['gastos'] : ['creacion'];
    return [];
  }

  // Quien no es Programador solo ve y toca las empresas de sus administraciones (ej. el socio: solo Zentralia).
  // Devuelve { error } si pide algo de otra administración, o { leerCuerpo, filtrar, respuesta } para seguir.
  async function limitarAAdministraciones(req, url, u, permisos, leerCuerpo) {
    const ok = adminsDe(permisos);
    // Con lista cerrada ve exactamente esas empresas; si no, las de sus administraciones.
    const cerrada = listaCerrada(u);
    const visibles = new Set(cerrada
      ? (await client.query('SELECT id FROM empresas WHERE id = ANY($1::int[]) ORDER BY es_demo, nombre', [cerrada])).rows.map(r => r.id)
      : (await client.query("SELECT id FROM empresas WHERE COALESCE(administracion, 'kaizen') = ANY($1::text[]) ORDER BY es_demo, nombre", [ok])).rows.map(r => r.id));
    // Lo que es de todo el servidor (respaldos, servicios de Kaizen IA) no es para quien tiene lista cerrada.
    if (cerrada && url.startsWith('/api/oficina/respaldo')) return { error: 'Los respaldos son de todo el servidor: no tienes acceso.' };
    let guardado;
    const leer = async r => { if (guardado === undefined) guardado = await leerCuerpo(r); return guardado; };
    const no = { error: 'Eso es de otra administración: no tienes acceso.' };
    const q = new URL(req.url, 'http://x').searchParams;
    const f = req.method === 'POST' ? (await leer(req)) || {} : {};
    const pedida = Number(q.get('empresa') || q.get('empresa_id') || f.empresa_id || f.empresa) || null;
    if (pedida && !visibles.has(pedida)) return no;
    const filaAdm = async (tabla, id) => (await client.query(`SELECT COALESCE(administracion, 'kaizen') AS a, ${tabla === 'oficina_eventos' ? 'empresa_id' : 'NULL::int AS empresa_id'} FROM ${tabla} WHERE id = $1`, [Number(id)]).catch(() => ({ rows: [] }))).rows[0];
    // Base del asistente y Redes: siempre de una empresa suya.
    if (/^\/api\/oficina\/(conocimiento|redes)(\/|$)/.test(url) && !pedida) {
      if (req.method === 'GET' && ['/api/oficina/conocimiento', '/api/oficina/redes', '/api/oficina/redes/diagnostico'].includes(url)) {
        const primera = [...visibles][0];
        if (!primera) return no;
        req.url = req.url + (req.url.includes('?') ? '&' : '?') + (url === '/api/oficina/redes/diagnostico' ? 'empresa_id=' : 'empresa=') + primera;
      } else {
        const ids = [].concat(f.ids || [], f.id || [], q.get('id') || []).map(Number).filter(Boolean);
        const tabla = /ejemplo/.test(url) ? 'conocimiento_ejemplos' : 'conocimiento_archivos';
        const dueñas = ids.length ? (await client.query(`SELECT DISTINCT empresa_id FROM ${tabla} WHERE id = ANY($1::int[])`, [ids]).catch(() => ({ rows: [] }))).rows.map(r => r.empresa_id) : [];
        if (!dueñas.length || dueñas.some(e => !visibles.has(e))) return no;
      }
    }
    // Servicios vigilados (servidores y herramientas de Kaizen IA): no son de una empresa.
    if (url === '/api/oficina/servicios') return { leerCuerpo: leer, filtrar: d => d, respuesta: { servicios: [] } };
    // Guardar o borrar cobros, gastos, eventos, enlaces y automatizaciones: solo los de sus administraciones.
    const g = url.match(/^\/api\/oficina\/(guardar|borrar)\/(pagos|gastos|eventos|enlaces|automatizaciones)$/);
    if (g && req.method === 'POST') {
      if (g[2] === 'pagos') {
        if (f.id) { const c = (await client.query('SELECT empresa_id FROM oficina_pagos WHERE id = $1', [Number(f.id)])).rows[0]; if (c && !visibles.has(c.empresa_id)) return no; }
        if (g[1] === 'guardar' && !visibles.has(Number(f.empresa_id))) return no;
      } else {
        const tabla = 'oficina_' + g[2];
        if (f.id) { const x = await filaAdm(tabla, f.id); if (x && (x.empresa_id ? !visibles.has(x.empresa_id) : !ok.includes(x.a))) return no; }
        if (g[1] === 'guardar') {
          if (g[2] === 'gastos' && !ok.includes(f.administracion)) return no;
          if (g[2] !== 'gastos' && !ok.includes(f.administracion)) f.administracion = ok[0];
          if (g[2] === 'eventos' && !f.id) f.creado_por = u.usuario;
        }
      }
    }
    if (url === '/api/oficina/evento-hecho' && f.id) { const x = await filaAdm('oficina_eventos', f.id); if (x && (x.empresa_id ? !visibles.has(x.empresa_id) : !ok.includes(x.a))) return no; }
    // Creación de sistema: solo los sistemas de sus administraciones.
    if (url.startsWith('/api/oficina/proyectos/') && req.method === 'POST') {
      let adm = null;
      const deProyecto = async id => ((await client.query('SELECT administracion FROM oficina_proyectos WHERE id = $1', [Number(id)])).rows[0] || {}).administracion;
      if (f.proyecto_id) adm = await deProyecto(f.proyecto_id);
      else if (f.tipo === 'proyecto') adm = f.id ? await deProyecto(f.id) : (f.administracion || 'centralia');
      else if ((f.tipo === 'gasto' || f.tipo === 'mensual') && f.id) {
        const t = f.tipo === 'gasto' ? 'oficina_proyecto_gastos' : 'oficina_proyecto_mensuales';
        const pid = ((await client.query(`SELECT proyecto_id FROM ${t} WHERE id = $1`, [Number(f.id)])).rows[0] || {}).proyecto_id;
        adm = pid ? await deProyecto(pid) : null;
      } else if (f.tipo === 'recarga') adm = ok[0];
      if (!adm || !ok.includes(adm)) return no;
      if (f.tipo === 'recarga' && f.id) { const r = (await client.query('SELECT empresa_id FROM oficina_recargas_ia WHERE id = $1', [Number(f.id)])).rows[0]; if (r && !visibles.has(Number(r.empresa_id))) return no; }
    }
    // Lo que sale: listas de empresas, negocios, sistemas y recargas recortadas a las suyas.
    const filtrar = d => {
      if (!d || typeof d !== 'object' || Array.isArray(d)) return d;
      const x = { ...d };
      for (const k of ['empresas', 'negocios']) if (Array.isArray(x[k])) x[k] = x[k].filter(e => !e || e.id === undefined || visibles.has(Number(e.id)));
      if (Array.isArray(x.proyectos)) x.proyectos = x.proyectos.filter(p => ok.includes(p.administracion || 'centralia'));
      if (Array.isArray(x.recargas)) x.recargas = x.recargas.filter(r => visibles.has(Number(r.empresa_id)));
      // Datos de Inicio, Administración y Calendario: además de la administración, solo sus empresas.
      if (cerrada) {
        const deSuyas = v => v === null || v === undefined || visibles.has(Number(v));
        if (Array.isArray(x.pagos)) x.pagos = x.pagos.filter(p => visibles.has(Number(p.empresa_id)));
        if (Array.isArray(x.recibos)) x.recibos = x.recibos.filter(r => deSuyas(r.empresa_id));
        if (Array.isArray(x.eventos)) x.eventos = x.eventos.filter(ev => deSuyas(ev.empresa_id));
        if (Array.isArray(x.automatizaciones)) x.automatizaciones = x.automatizaciones.filter(a => deSuyas(a.empresa_id));
        if (Array.isArray(x.paneles)) x.paneles = x.paneles.filter(pn => visibles.has(Number(pn.empresa_id)));
        if (Array.isArray(x.documentos)) x.documentos = x.documentos.filter(d => deSuyas(d.empresa_id));
        if (Array.isArray(x.alarmas)) x.alarmas = x.alarmas.filter(a => deSuyas(a.empresa_id));
        // Inicio: los totales y el gráfico, con los cobros de SUS empresas y los gastos de su administración.
        if (x.totales && Array.isArray(x.pagos) && Array.isArray(x.gastos) && Array.isArray(x.empresas) && x.mes) Object.assign(x, calcularTotales({ pagos: x.pagos, gastos: x.gastos, empresas: x.empresas }, x.mes, x.hoy));
      }
      return x;
    };
    return { leerCuerpo: leer, filtrar };
  }

  // Vuelta de Facebook al conectar páginas: se atiende sin sesión (la valida el enlace firmado), ver meta-social.js.
  const metaVuelta = (req, res) => metaSocial.vuelta(req, res);
  // Fotos del catálogo: las descarga Meta, sin sesión (solo con el número y la huella exactos de cada foto).
  const catalogoImagen = (req, res, url) => metaCatalogo.servirImagen(req, res, url);

  async function manejar(req, res, url, u, { json, leerCuerpo, permisos = {} }) {
    if (!activo) return json(res, 404, { error: 'La Oficina solo existe en el panel central.' });
    if (!u) return json(res, 401, { error: 'Sin sesión' });
    if (u.grupo !== 'Programador') {
      if (!permisos.ver_oficina) return json(res, 403, { error: 'No tienes acceso a la Oficina.' });
      // El tipo de lo que se guarda (para separar recargas de OpenRouter de los gastos de creación).
      let tipo = '';
      if (req.method === 'POST' && url.startsWith('/api/oficina/proyectos/')) {
        const original = leerCuerpo; let guardado;
        leerCuerpo = async r => { if (guardado === undefined) guardado = await original(r); return guardado; };
        tipo = String((await leerCuerpo(req)).tipo || '');
      }
      const secciones = seccionesDe(url, req.method, tipo);
      if (!secciones.some(sc => permisos['oficina_' + sc])) return json(res, 403, { error: 'No tienes permiso para esta parte de la Oficina.' });
      // Solo las empresas de sus administraciones (el socio de Zentralia no ve nada de Kaizen IA). Se revisa aquí, en el servidor.
      const bloqueo = await limitarAAdministraciones(req, url, u, permisos, leerCuerpo);
      if (bloqueo.error) return json(res, 403, { error: bloqueo.error });
      leerCuerpo = bloqueo.leerCuerpo;
      if (bloqueo.respuesta) return json(res, 200, bloqueo.respuesta);
      const jsonOriginal = json;
      json = (r2, codigo, datos) => jsonOriginal(r2, codigo, bloqueo.filtrar(datos));
    }
    try {
      const p = new URL(req.url, 'http://localhost').searchParams;

      if (url === '/api/oficina/redes' || url.startsWith('/api/oficina/redes/')) {
        return await redes.manejarOficina(req, res, url, u, { json, leerCuerpo });
      }
      if (url === '/api/oficina/wa-auto' || url.startsWith('/api/oficina/wa-auto/')) {
        return await whatsAuto.manejarOficina(req, res, url, u, { json, leerCuerpo });
      }
      if (url === '/api/oficina/redes-crm' || url.startsWith('/api/oficina/redes-crm/')) {
        return await redesCrm.manejarOficina(req, res, url, u, { json, leerCuerpo });
      }
      if (url === '/api/oficina/meta/catalogo' || url.startsWith('/api/oficina/meta/catalogo/')) {
        return await metaCatalogo.manejarOficina(req, res, url, u, { json, leerCuerpo });
      }
      if (url === '/api/oficina/meta/anuncios' || url.startsWith('/api/oficina/meta/anuncios/')) {
        return await metaAnuncios.manejarOficina(req, res, url, u, { json, leerCuerpo });
      }
      if (url === '/api/oficina/meta' || url.startsWith('/api/oficina/meta/')) {
        return await metaSocial.manejarOficina(req, res, url, u, { json, leerCuerpo });
      }
      if (url === '/api/oficina/apps' || url.startsWith('/api/oficina/apps/')) {
        return await apps.manejarOficina(req, res, url, u, { json, leerCuerpo });
      }
      if (url === '/api/oficina/proyectos' || url.startsWith('/api/oficina/proyectos/')) {
        return await proyectos.manejar(req, res, url, u, { json, leerCuerpo, registrar });
      }
      if (url === '/api/oficina/conocimiento' || url.startsWith('/api/oficina/conocimiento/')) {
        return await conocimiento.manejarOficina(req, res, url, u, { json, leerCuerpo });
      }
      if (req.method === 'GET' && url === '/api/oficina/respaldo') return json(res, 200, estadoRespaldo());
      if (req.method === 'POST' && url === '/api/oficina/respaldo') {
        const e = estadoRespaldo();
        if (!e.disponible) return json(res, 400, { error: 'Falta respaldo-zentralia.js en la carpeta del panel.' });
        if (e.enCurso) return json(res, 409, { error: 'Ya hay un respaldo en curso.' });
        if (e.servidor) {
          fsR.writeFileSync(pathR.join(CARPETA_RESPALDO, 'pedir-respaldo'), new Date().toISOString());
          await registrar(u, 'respaldo_manual', 'sistema', 0, '', '', 'Respaldo del servidor pedido desde la Oficina');
          return json(res, 200, { ok: true });
        }
        const hijo = spawnR(process.execPath, [SCRIPT_RESPALDO], { cwd: pathR.dirname(SCRIPT_RESPALDO), detached: true, stdio: 'ignore', windowsHide: true, env: process.env });
        hijo.unref();
        await registrar(u, 'respaldo_manual', 'sistema', 0, '', '', 'Respaldo pedido desde la Oficina');
        return json(res, 200, { ok: true });
      }
      if (req.method === 'GET' && url === '/api/oficina/datos') {
        const mes = /^\d{4}-\d{2}$/.test(p.get('mes') || '') ? p.get('mes') : hoyLocal().slice(0, 7);
        // "Actualizar ahora": se vuelve a preguntar a OpenRouter sin esperar.
        if (p.get('fresco') === '1') cacheClaves.clear();
        let d = await datos(mes);
        d = u.grupo === 'Programador' ? { ...d, permitidas: ADMINISTRACIONES.slice(), ...calcularTotales(d, d.mes, d.hoy) } : recortar(d, adminsDe(permisos));
        const alarmas = (await alarmasGastos()).filter(a => u.grupo === 'Programador' || d.permitidas.includes(a.administracion));
        // Avisos de pago listos para enviar (se preparan solos 5 días antes del cobro), por administración.
        const avisos = {};
        for (const adm of d.permitidas) {
          try { await asegurarCaja(); await prepararAvisos(adm); avisos[adm] = Number((await client.query("SELECT COUNT(*) AS n FROM oficina_documentos WHERE administracion = $1 AND tipo = 'aviso' AND estado = 'por_enviar'", [adm])).rows[0].n); }
          catch (err) { avisos[adm] = 0; }
        }
        return json(res, 200, { ...d, alarmas, avisos_por_enviar: avisos, leido: new Date().toISOString() });
      }
      if (req.method === 'GET' && url === '/api/oficina/alarmas') return json(res, 200, { alarmas: (await alarmasGastos()).filter(a => u.grupo === 'Programador' || adminsDe(permisos).includes(a.administracion)) });
      if (req.method === 'POST' && url === '/api/oficina/gastos/pagado') {
        const f = await leerCuerpo(req);
        if (!fechaValida(f.vence)) return json(res, 400, { error: 'Fecha no válida.' });
        if (f.deshacer) await client.query('DELETE FROM oficina_gastos_pagados WHERE gasto_id = $1 AND vence = $2', [Number(f.id), f.vence]);
        else {
          const real = f.monto === undefined || f.monto === '' || f.monto === null ? null : Math.round((Number(f.monto) || 0) * 100) / 100;
          if (real !== null && !(real > 0)) return json(res, 400, { error: 'El monto pagado debe ser mayor que 0.' });
          await client.query(`INSERT INTO oficina_gastos_pagados (gasto_id, vence, usuario, monto) VALUES ($1, $2, $3, $4)
            ON CONFLICT (gasto_id, vence) DO UPDATE SET monto = COALESCE(EXCLUDED.monto, oficina_gastos_pagados.monto)`, [Number(f.id), f.vence, u.usuario, real]);
          // El próximo mes se propone lo último que se pagó (ej. el servidor pasa de 23 a 45).
          if (real !== null && f.actualizar_monto) await client.query('UPDATE oficina_gastos SET monto = $2 WHERE id = $1', [Number(f.id), real]);
        }
        await registrar(u, f.deshacer ? 'gasto_no_pagado' : 'gasto_pagado', 'gasto', Number(f.id), '', f.vence, '');
        return json(res, 200, { ok: true, alarmas: (await alarmasGastos()).filter(a => u.grupo === 'Programador' || adminsDe(permisos).includes(a.administracion)) });
      }
      // Usuarios del panel de un cliente: ver, y activar o desactivar (no se crean ni se borran desde aquí).
      if (req.method === 'GET' && url === '/api/oficina/usuarios') {
        const e = await A.empresa(p.get('empresa'));
        if (!e) return json(res, 404, { error: 'No encontrado.' });
        // «desk» = puede entrar a Zentralia Desk (por su usuario o por su grupo). Si el panel es viejo y no tiene grupos, sale sin ese dato.
        const filas = await A.conEmpresa(e, async db => {
          try { return (await db.query("SELECT u.id, u.usuario, u.nombre, u.grupo, u.activo, u.debe_cambiar, u.email, (u.grupo = 'Programador' OR COALESCE((u.permisos->>'usar_desk')::boolean, (g.permisos->>'usar_desk')::boolean, FALSE)) AS desk FROM usuarios u LEFT JOIN grupos g ON g.nombre = u.grupo ORDER BY u.id")).rows; }
          catch (err) { return q(db, 'SELECT id, usuario, nombre, grupo, activo, debe_cambiar, email FROM usuarios ORDER BY id'); }
        });
        return json(res, 200, { usuarios: filas });
      }
      // «Entrar a Zentralia Desk» (con su mismo usuario y clave del correo): permiso por usuario, en el panel de correo de la empresa.
      if (req.method === 'POST' && url === '/api/oficina/usuarios/desk') {
        if (u.grupo !== 'Programador') return json(res, 403, { error: 'Solo el Programador cambia este permiso desde Oficina.' });
        const f = await leerCuerpo(req);
        const e = await A.empresa(Number(f.empresa_id));
        if (!e) return json(res, 404, { error: 'No encontrado.' });
        const r = await A.conEmpresa(e, db => db.query("UPDATE usuarios SET permisos = jsonb_set(COALESCE(permisos, '{}'::jsonb), '{usar_desk}', to_jsonb($2::boolean)) WHERE id = $1 RETURNING usuario", [Number(f.usuario_id) || 0, f.permitir === true]));
        if (!r.rowCount) return json(res, 404, { error: 'Ese usuario no existe.' });
        await registrar(u, 'oficina_usuario_desk', 'empresa', e.slug, '', r.rows[0].usuario, f.permitir ? 'puede entrar a Zentralia Desk' : 'ya no entra a Zentralia Desk');
        return json(res, 200, { ok: true });
      }
      if (req.method === 'POST' && url === '/api/oficina/usuarios/activo') {
        const f = await leerCuerpo(req);
        const e = await A.empresa(Number(f.empresa_id));
        if (!e) return json(res, 404, { error: 'No encontrado.' });
        const id = Number(f.usuario_id);
        const activar = Boolean(f.activo);
        const error = await A.conEmpresa(e, async db => {
          const fila = (await q(db, 'SELECT id, grupo FROM usuarios WHERE id = $1', [id]))[0];
          if (!fila) return 'Ese usuario ya no existe.';
          if (!activar && fila.grupo === 'Programador') return 'No se puede desactivar al Programador.';
          await db.query('UPDATE usuarios SET activo = $1 WHERE id = $2', [activar, id]);
          return '';
        });
        if (error) return json(res, 400, { error });
        await registrar(u, activar ? 'oficina_usuario_activar' : 'oficina_usuario_desactivar', 'empresa', e.slug, '', '', 'usuario #' + id);
        return json(res, 200, { ok: true });
      }
      // Eliminar un usuario del panel de correo (4 dic, pedido del dueño): cualquiera, también administradores.
      // Solo se cuida que no quede el panel sin ningún Programador. Lo que hizo (auditoría, reservas) queda con su nombre.
      if (req.method === 'POST' && url === '/api/oficina/usuarios/borrar') {
        const f = await leerCuerpo(req);
        const e = await A.empresa(Number(f.empresa_id));
        if (!e) return json(res, 404, { error: 'No encontrado.' });
        const id = Number(f.usuario_id);
        let nombre = '';
        const error = await A.conEmpresa(e, async db => {
          const fila = (await q(db, 'SELECT id, usuario, grupo FROM usuarios WHERE id = $1', [id]))[0];
          if (!fila) return 'Ese usuario ya no existe.';
          if (fila.grupo === 'Programador' && Number((await q(db, "SELECT count(*)::int AS n FROM usuarios WHERE grupo = 'Programador' AND activo")) [0].n) <= 1) return 'Es el único Programador de este panel: crea otro antes de eliminarlo.';
          nombre = fila.usuario;
          await db.query('DELETE FROM usuarios WHERE id = $1', [id]);
          return '';
        });
        if (error) return json(res, 400, { error });
        await registrar(u, 'oficina_usuario_eliminar', 'empresa', e.slug, nombre, '', 'usuario #' + id);
        return json(res, 200, { ok: true });
      }
      // Cambiar la clave de un usuario del panel: se guarda con el mismo método del panel y debe cambiarla al entrar.
      if (req.method === 'POST' && url === '/api/oficina/usuarios/clave') {
        const f = await leerCuerpo(req);
        const e = await A.empresa(Number(f.empresa_id));
        if (!e) return json(res, 404, { error: 'No encontrado.' });
        const clave = String(f.clave || '');
        if (clave.length < 8) return json(res, 400, { error: 'La clave debe tener al menos 8 caracteres.' });
        const id = Number(f.usuario_id);
        const hash = require('bcryptjs').hashSync(clave, 10);
        const error = await A.conEmpresa(e, async db => {
          const cambiadas = await db.query('UPDATE usuarios SET password_hash = $1, debe_cambiar = TRUE WHERE id = $2', [hash, id]);
          return cambiadas.rowCount ? '' : 'Ese usuario ya no existe.';
        });
        if (error) return json(res, 400, { error });
        await registrar(u, 'oficina_usuario_clave', 'empresa', e.slug, '', '', 'usuario #' + id);
        return json(res, 200, { ok: true });
      }
      // Errores de la IA de un negocio (últimas 24 h), con qué significa cada uno y qué hacer.
      if (req.method === 'GET' && url === '/api/oficina/errores-ia') {
        const e = await A.empresa(p.get('empresa'));
        if (!e) return json(res, 404, { error: 'No encontrado.' });
        const filas = await A.conEmpresa(e, async db => q(db,
          `SELECT id, creado, fecha, remitente, asunto, message_id, motivo FROM clasificacion
           WHERE error_ia = TRUE AND creado >= NOW() - INTERVAL '24 hours' ORDER BY creado DESC LIMIT 200`));
        return json(res, 200, { errores: filas.map(x => ({ ...x, solucion: solucionError(x.motivo) })) });
      }
      if (req.method === 'GET' && url === '/api/oficina/negocios') {
        const filas = (await client.query('SELECT * FROM empresas ORDER BY es_demo, nombre')).rows;
        return json(res, 200, { negocios: await Promise.all(filas.map(estadoNegocio)) });
      }
      if (url === '/api/oficina/integraciones' || url.startsWith('/api/oficina/integraciones/')) {
        const f = req.method === 'POST' ? await leerCuerpo(req) : {};
        const eid = Number(req.method === 'GET' ? new URL(req.url, 'http://localhost').searchParams.get('empresa') : f.empresa_id) || 0;
        const e = eid ? await A.empresa(eid) : null;
        if (!e) return json(res, 400, { error: 'Elige la empresa a la que se conecta el sistema.' });
        if (req.method === 'GET' && url === '/api/oficina/integraciones') return json(res, 200, { llaves: await A.conEmpresa(e, db => apiExterna.listarLlaves(db)), alcances: apiExterna.ALCANCES, empresa: e.nombre });
        if (req.method === 'POST' && url === '/api/oficina/integraciones/crear') {
          try {
            const r = await A.conEmpresa(e, db => apiExterna.crearLlave(db, f));
            await registrar(u, 'oficina_integraciones', 'integraciones', f.nombre, '', '', 'llave creada para ' + e.nombre);
            return json(res, 200, { ...r, empresa: e.nombre });
          } catch (err) { return json(res, err.codigo || 500, { error: err.codigo ? err.message : 'No se pudo crear la llave.' }); }
        }
        if (req.method === 'POST' && url === '/api/oficina/integraciones/revocar') {
          const nombre = await A.conEmpresa(e, db => apiExterna.revocarLlave(db, f.id));
          if (!nombre) return json(res, 404, { error: 'Esa llave ya no existe.' });
          await registrar(u, 'oficina_integraciones', 'integraciones', nombre, '', '', 'llave revocada en ' + e.nombre);
          return json(res, 200, { ok: true });
        }
        return json(res, 404, { error: 'No existe.' });
      }
      if (req.method === 'GET' && url === '/api/oficina/apis') {
        const eid = Number(new URL(req.url, 'http://localhost').searchParams.get('empresa')) || 0;
        const filas = (await client.query("SELECT id, empresa_id, nombre, tipo, proveedor, plan, costo_mensual, limite_mes, to_char(renovacion, 'YYYY-MM-DD') AS renovacion, llave_fin FROM oficina_apis WHERE empresa_id = $1 ORDER BY tipo, nombre", [eid])).rows;
        const hoyD = hoyLocal();
        return json(res, 200, { apis: filas.map(r => {
          const dias = r.renovacion ? Math.round((Date.parse(r.renovacion) - Date.parse(hoyD)) / 86400000) : null;
          return { ...r, costo_mensual: Number(r.costo_mensual), dias_para_renovar: dias, aviso: dias === null ? '' : dias < 0 ? 'vencido' : dias <= 7 ? 'por_vencer' : '' };
        }) });
      }
      if (req.method === 'POST' && url === '/api/oficina/apis/guardar') {
        const f = await leerCuerpo(req);
        const nombre = String(f.nombre || '').trim().slice(0, 80);
        if (!nombre) return json(res, 400, { error: 'Escribe el nombre del servicio.' });
        const tipo = ['Vuelos', 'Mapas', 'IA', 'WhatsApp', 'Correo', 'Pagos', 'Otro'].includes(f.tipo) ? f.tipo : 'Otro';
        const plan = ['Gratis', 'Prueba', 'Pago'].includes(f.plan) ? f.plan : 'Gratis';
        const costo = Math.max(0, Number(f.costo_mensual) || 0);
        const limite = f.limite_mes === '' || f.limite_mes == null ? null : Math.max(0, parseInt(f.limite_mes, 10) || 0);
        const renov = /^\d{4}-\d{2}-\d{2}$/.test(String(f.renovacion || '')) ? String(f.renovacion) : null;
        const eid = Number(f.empresa_id) || 0;
        const proveedor = String(f.proveedor || '').trim().slice(0, 80);
        const llave = String(f.llave || '').trim();
        const llaveEnc = llave ? cifrarLlave(llave) : null;
        const llaveFin = llave ? llave.slice(-4) : null;
        let id = Number(f.id) || 0;
        if (id) {
          await client.query('UPDATE oficina_apis SET empresa_id=$2, nombre=$3, tipo=$4, proveedor=$5, plan=$6, costo_mensual=$7, limite_mes=$8, renovacion=$9, llave_enc=COALESCE($10, llave_enc), llave_fin=COALESCE($11, llave_fin), actualizado=NOW() WHERE id=$1', [id, eid, nombre, tipo, proveedor, plan, costo, limite, renov, llaveEnc, llaveFin]);
        } else {
          id = (await client.query('INSERT INTO oficina_apis (empresa_id, nombre, tipo, proveedor, plan, costo_mensual, limite_mes, renovacion, llave_enc, llave_fin) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id', [eid, nombre, tipo, proveedor, plan, costo, limite, renov, llaveEnc, llaveFin])).rows[0].id;
        }
        await registrar(u, 'oficina_apis', 'apis', nombre, '', '', llave ? 'llave guardada (cifrada)' : 'sin cambio de llave');
        if (llave && eid) await enviarLlaveAEmpresa(eid, CLAVE_APIS[tipo], llave);
        return json(res, 200, { ok: true, id });
      }
      if (req.method === 'POST' && url === '/api/oficina/apis/borrar') {
        const f = await leerCuerpo(req);
        const previo = (await client.query('SELECT empresa_id, tipo FROM oficina_apis WHERE id = $1', [Number(f.id) || 0])).rows[0];
        await client.query('DELETE FROM oficina_apis WHERE id = $1', [Number(f.id) || 0]);
        await registrar(u, 'oficina_apis', 'apis', f.id, '', '', 'borrado');
        // Si ya no queda ningún servicio de ese tipo en la empresa, se quita la llave que tenía.
        if (previo && previo.empresa_id && CLAVE_APIS[previo.tipo]) {
          const quedan = (await client.query('SELECT 1 FROM oficina_apis WHERE empresa_id = $1 AND tipo = $2 LIMIT 1', [previo.empresa_id, previo.tipo])).rowCount;
          if (!quedan) await enviarLlaveAEmpresa(previo.empresa_id, CLAVE_APIS[previo.tipo], '');
        }
        return json(res, 200, { ok: true });
      }
      if (req.method === 'GET' && url === '/api/oficina/servicios') {
        const lista = (await client.query('SELECT * FROM oficina_enlaces WHERE vigilar = TRUE')).rows;
        return json(res, 200, { servicios: await Promise.all(lista.map(revisarEnlace)) });
      }

      // Cliente: datos de la empresa. El documento fiscal es obligatorio (RUC, DNI, cédula... según el país).
      if (req.method === 'POST' && url === '/api/oficina/cliente/datos') {
        const f = await leerCuerpo(req);
        const e = (await client.query("SELECT id, COALESCE(administracion, 'kaizen') AS administracion FROM empresas WHERE id = $1", [Number(f.empresa_id)])).rows[0];
        if (!e) return json(res, 404, { error: 'Cliente no encontrado.' });
        const admin = ADMINISTRACIONES.includes(f.administracion) ? f.administracion : e.administracion;
        if (!puedeAdmin(u, permisos, e.administracion) || !puedeAdmin(u, permisos, admin)) return json(res, 403, { error: 'No tienes acceso a esta administración.' });
        const doc = texto(f.documento, 60);
        if (!doc) return json(res, 400, { error: 'El documento fiscal es obligatorio (RUC, DNI, cédula u otro según el país).' });
        // Logo del cliente: solo se cambia si se manda uno nuevo.
        const logo = f.logo == null ? null : String(f.logo);
        if (logo && !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(logo)) return json(res, 400, { error: 'El logo debe ser una imagen PNG, JPG o WEBP.' });
        if (logo && logo.length > 200000) return json(res, 400, { error: 'El logo pesa demasiado. Usa una imagen de menos de 150 KB.' });
        if (logo !== null) await client.query('UPDATE empresas SET logo = $2 WHERE id = $1', [e.id, logo]);
        const metodos = Array.isArray(f.metodos_pago) ? f.metodos_pago.map(m => texto(m, 40)).filter(Boolean).slice(0, 20) : [];
        // Contacto, teléfono y correo viven en «Datos de la empresa» (solo se cambian si vienen en el formulario).
        if (f.contacto !== undefined) await client.query('UPDATE empresas SET contacto = $2, telefono = $3, correo_contacto = $4 WHERE id = $1', [e.id, texto(f.contacto, 200), texto(f.telefono, 60), texto(f.correo_contacto, 200)]);
        await client.query('UPDATE empresas SET documento=$2, pais=$3, direccion=$4, web=$5, redes=$6, metodos_pago=$7, administracion=$8, nombre_oficina=COALESCE($9, nombre_oficina), razon_social=COALESCE($10, razon_social) WHERE id=$1',
          [e.id, doc, texto(f.pais, 60), texto(f.direccion, 300), texto(f.web, 200), texto(f.redes, 400), JSON.stringify(metodos), admin, f.nombre_oficina === undefined ? null : texto(f.nombre_oficina, 120), f.razon_social === undefined ? null : texto(f.razon_social, 160)]);
        await registrar(u, 'cliente_datos', 'empresa', e.id, '', '', doc);
        return json(res, 200, { ok: true });
      }
      // Plan de cobro: pago único, o setup con abono y saldo. La mensualidad se configura con la cuota del cliente.
      if (req.method === 'POST' && url === '/api/oficina/cobro/plan') {
        const f = await leerCuerpo(req);
        const e = (await client.query("SELECT id, COALESCE(administracion, 'kaizen') AS administracion, plan_cobro FROM empresas WHERE id = $1", [Number(f.empresa_id)])).rows[0];
        if (!e) return json(res, 404, { error: 'Cliente no encontrado.' });
        if (!puedeAdmin(u, permisos, e.administracion)) return json(res, 403, { error: 'No tienes acceso a esta administración.' });
        if (e.plan_cobro) return json(res, 400, { error: 'Este cliente ya tiene su plan de cobro creado.' });
        const tipo = ['unico', 'abono', 'mensual'].includes(f.plan) ? f.plan : null;
        if (!tipo) return json(res, 400, { error: 'Elige el plan: pago único, setup con abono o solo mensualidad.' });
        const moneda = texto(f.moneda, 5) || 'US$';
        const fechaCobro = fechaValida(f.fecha) ? f.fecha : hoyLocal();
        if (tipo !== 'mensual') {
          const total = monto(f.monto);
          if (!(total > 0)) return json(res, 400, { error: 'Escribe el monto total del setup.' });
          if (tipo === 'unico') {
            await client.query('INSERT INTO oficina_pagos (empresa_id, concepto, monto, moneda, vence) VALUES ($1,$2,$3,$4,$5)', [e.id, texto(f.concepto, 200) || 'Pago único', total, moneda, fechaCobro]);
          } else {
            // El abono puede venir como monto (y se calcula el %) o como porcentaje (y se calcula el monto).
            const montoAbono = monto(f.abono_monto);
            const abono = montoAbono > 0 ? Math.min(total, montoAbono) : Math.round(total * Math.min(99, Math.max(1, Number(f.abono_pct) || 60))) / 100;
            const pct = Math.round(abono * 10000 / total) / 100;
            const saldo = Math.round((total - abono) * 100) / 100;
            const fechaSaldo = fechaValida(f.fecha_saldo) ? f.fecha_saldo : fechaCobro;
            await client.query('INSERT INTO oficina_pagos (empresa_id, concepto, monto, moneda, vence) VALUES ($1,$2,$3,$4,$5)', [e.id, `Abono inicial (${pct}%)`, abono, moneda, fechaCobro]);
            await client.query('INSERT INTO oficina_pagos (empresa_id, concepto, monto, moneda, vence) VALUES ($1,$2,$3,$4,$5)', [e.id, `Saldo (${100 - pct}%) al entregar`, saldo, moneda, fechaSaldo]);
          }
        }
        await client.query('UPDATE empresas SET plan_cobro = $2 WHERE id = $1', [e.id, tipo]);
        await registrar(u, 'cobro_plan', 'empresa', e.id, '', tipo, '');
        return json(res, 200, { ok: true });
      }
      // Cobro pagado: se sube el comprobante (PDF o imagen) y se genera el recibo numerado de esa administración.
      if (req.method === 'POST' && url === '/api/oficina/cobro/pagar') {
        const f = await leerCuerpo(req);
        const p = (await client.query("SELECT p.*, TO_CHAR(p.vence, 'YYYY-MM-DD') AS vence, COALESCE(e.administracion, 'kaizen') AS administracion FROM oficina_pagos p LEFT JOIN empresas e ON e.id = p.empresa_id WHERE p.id = $1", [Number(f.pago_id)])).rows[0];
        if (!p) return json(res, 404, { error: 'Cobro no encontrado.' });
        if (!puedeAdmin(u, permisos, p.administracion)) return json(res, 403, { error: 'No tienes acceso a esta administración.' });
        if (p.pagado_el) return json(res, 400, { error: 'Este cobro ya está pagado.' });
        const fecha = fechaValida(f.fecha) ? f.fecha : hoyLocal();
        const metodo = texto(f.metodo, 60);
        let comprobante = '';
        // Un cobro solo cuenta (y suma a la caja) cuando está pagado con su voucher.
        if (!f.comprobante) return json(res, 400, { error: 'Sube el voucher del pago (PDF o imagen). Sin voucher no se registra el pago.' });
        if (p.moneda !== 'US$' && !(monto(f.recibido_usd) > 0)) return json(res, 400, { error: `Este cobro es en ${p.moneda}: escribe cuánto llegó en US$.` });
        if (f.comprobante) {
          comprobante = String(f.comprobante);
          if (!/^data:(application\/pdf|image\/(png|jpeg|webp));base64,[A-Za-z0-9+\/=]+$/.test(comprobante)) return json(res, 400, { error: 'El comprobante debe ser PDF, PNG, JPG o WEBP.' });
          if (comprobante.length > 2800000) return json(res, 400, { error: 'El comprobante pesa más de 2 MB.' });
        }
        const nombreC = texto(f.comprobante_nombre, 200);
        // ¿Abono (pagó solo una parte)? Lo abonado antes + este abono; si no completa el cobro, el cobro sigue abierto.
        const antes = Number((await client.query('SELECT COALESCE(SUM(monto), 0) AS s FROM oficina_abonos WHERE pago_id = $1', [p.id])).rows[0].s);
        const pendiente = Math.round((Number(p.monto) - antes) * 100) / 100;
        const pagaAhora = f.abono === undefined || f.abono === null || f.abono === '' ? pendiente : monto(f.abono);
        if (!(pagaAhora > 0)) return json(res, 400, { error: 'Escribe cuánto pagó el cliente.' });
        if (pagaAhora > pendiente + 0.009) return json(res, 400, { error: `Es más de lo que falta: el cobro es ${p.monto}${antes ? `, ya abonó ${antes}` : ''} y resta ${pendiente}.` });
        if (antes > 0 || pagaAhora < pendiente - 0.009) return await registrarAbono({ p, f, u, fecha, metodo, comprobante, nombreC, antes, pagaAhora, json, res });
        // Descuentos opcionales (comisión del banco, PayPal, Payoneer, impuesto). Lo recibido se puede escribir a mano.
        const descuentos = (Array.isArray(f.descuentos) ? f.descuentos : []).map(x => ({ nombre: texto(x.nombre, 80) || 'Descuento', monto: monto(x.monto) })).filter(x => x.monto > 0).slice(0, 10);
        const totalDescuentos = Math.round(descuentos.reduce((t, x) => t + x.monto, 0) * 100) / 100;
        let recibido = f.recibido === undefined || f.recibido === null || f.recibido === '' ? null : monto(f.recibido);
        if (recibido === null && descuentos.length) recibido = Math.round((Number(p.monto) - totalDescuentos) * 100) / 100;
        if (recibido !== null) {
          const diferencia = Math.round((Number(p.monto) - recibido - totalDescuentos) * 100) / 100;
          if (Math.abs(diferencia) >= 1) return json(res, 400, { error: `No cuadra: el cobro es ${p.monto}, recibiste ${recibido} y los descuentos suman ${totalDescuentos}. Falta explicar ${diferencia}.` });
        }
        const numero = await siguienteNumero(p.administracion);
        const rec = (await client.query(`INSERT INTO oficina_recibos (administracion, numero, tipo, pago_id, empresa_id, monto, moneda, concepto, metodo, referencia, fecha, detalle)
          VALUES ($1,$2,'cliente',$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
          [p.administracion, numero, p.id, p.empresa_id, p.monto, p.moneda, p.concepto, metodo, texto(f.referencia, 120), fecha, JSON.stringify({ comprobante_nombre: nombreC, descuentos, recibido, lineas: p.lineas || [] })])).rows[0];
        if (p.moneda !== 'US$') await client.query('UPDATE oficina_pagos SET recibido_usd = $2 WHERE id = $1', [p.id, monto(f.recibido_usd)]);
        await client.query('UPDATE oficina_pagos SET pagado_el = $2, forma = $3, comprobante = $4, comprobante_nombre = $5, recibo_id = $6, referencia = $7, recibido = $8, descuentos = $9::jsonb WHERE id = $1', [p.id, fecha, metodo, comprobante, nombreC, rec.id, texto(f.referencia, 120), recibido, JSON.stringify(descuentos)]);
        await registrar(u, 'cobro_pagado', 'pago', p.id, '', fecha, p.concepto);
        await mensualidadAlPanel(p);
        return json(res, 200, { ok: true, recibo_id: rec.id, numero });
      }
      // Cobro pagado sin recibo (ej. marcado pagado antes de que existieran los recibos): se le genera ahora.
      if (req.method === 'POST' && url === '/api/oficina/cobro/recibo') {
        const f = await leerCuerpo(req);
        const adm = (await client.query("SELECT COALESCE(e.administracion, 'kaizen') AS administracion FROM oficina_pagos p LEFT JOIN empresas e ON e.id = p.empresa_id WHERE p.id = $1", [Number(f.id)])).rows[0];
        if (!adm) return json(res, 404, { error: 'Cobro no encontrado.' });
        if (!puedeAdmin(u, permisos, adm.administracion)) return json(res, 403, { error: 'No tienes acceso a esta administración.' });
        const r = await reciboDeCobro(Number(f.id));
        if (!r.ya) await registrar(u, 'recibo_cliente', 'pago', Number(f.id), '', String(r.numero), 'recibo generado');
        return json(res, 200, { ok: true, recibo_id: r.id, numero: r.numero });
      }
      // Varios cobros pagados de una sola vez: un recibo por cada cobro, con su número, y un solo comprobante del pago total.
      if (req.method === 'POST' && url === '/api/oficina/cobro/pagar-varios') {
        const f = await leerCuerpo(req);
        const ids = [...new Set((Array.isArray(f.pago_ids) ? f.pago_ids : []).map(Number).filter(Boolean))].slice(0, 50);
        if (!ids.length) return json(res, 400, { error: 'Marca los cobros que vas a pagar.' });
        const filas = (await client.query(`SELECT p.*, TO_CHAR(p.vence, 'YYYY-MM-DD') AS vence, COALESCE(e.administracion, 'kaizen') AS administracion
          FROM oficina_pagos p LEFT JOIN empresas e ON e.id = p.empresa_id WHERE p.id = ANY($1::int[]) ORDER BY p.vence, p.id`, [ids])).rows;
        if (filas.length !== ids.length) return json(res, 404, { error: 'Algún cobro no existe.' });
        if (filas.some(x => x.pagado_el)) return json(res, 400, { error: 'Algún cobro ya está pagado. Quítalo de la selección.' });
        if (filas.some(x => !puedeAdmin(u, permisos, x.administracion))) return json(res, 403, { error: 'No tienes acceso a esta administración.' });
        const fecha = fechaValida(f.fecha) ? f.fecha : hoyLocal();
        const metodo = texto(f.metodo, 60), referencia = texto(f.referencia, 120), nombreC = texto(f.comprobante_nombre, 200);
        let comprobante = '';
        if (!f.comprobante) return json(res, 400, { error: 'Sube el voucher del pago (PDF o imagen). Sin voucher no se registra el pago.' });
        if (filas.some(x => x.moneda !== 'US$')) return json(res, 400, { error: 'Los cobros en otra moneda se registran uno por uno (para anotar cuánto llegó en US$).' });
        if (f.comprobante) {
          comprobante = String(f.comprobante);
          if (!/^data:(application\/pdf|image\/(png|jpeg|webp));base64,[A-Za-z0-9+\/=]+$/.test(comprobante)) return json(res, 400, { error: 'El comprobante debe ser PDF, PNG, JPG o WEBP.' });
          if (comprobante.length > 2800000) return json(res, 400, { error: 'El comprobante pesa más de 2 MB.' });
        }
        const recibos = [];
        for (const [i, x] of filas.entries()) {
          const numero = await siguienteNumero(x.administracion);
          const rec = (await client.query(`INSERT INTO oficina_recibos (administracion, numero, tipo, pago_id, empresa_id, monto, moneda, concepto, metodo, referencia, fecha, detalle)
            VALUES ($1,$2,'cliente',$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
            [x.administracion, numero, x.id, x.empresa_id, x.monto, x.moneda, x.concepto, metodo, referencia, fecha,
              JSON.stringify({ comprobante_nombre: nombreC, pago_conjunto: ids.length > 1 ? ids : null })])).rows[0];
          await client.query('UPDATE oficina_pagos SET pagado_el = $2, forma = $3, comprobante = $4, comprobante_nombre = $5, recibo_id = $6, referencia = $7 WHERE id = $1',
            [x.id, fecha, metodo, i === 0 ? comprobante : '', nombreC, rec.id, referencia]);
          recibos.push({ id: rec.id, numero, concepto: x.concepto, monto: x.monto });
          await mensualidadAlPanel(x);
        }
        await registrar(u, 'cobro_pagado_varios', 'pago', ids.join(','), '', fecha, String(ids.length) + ' cobros');
        return json(res, 200, { ok: true, recibos });
      }
      // Comprobante de un cobro (se pide solo al abrirlo, para no cargar todos los archivos en cada consulta).
      if (req.method === 'GET' && url === '/api/oficina/cobro/comprobante') {
        const fila = (await client.query("SELECT p.comprobante, p.comprobante_nombre, COALESCE(e.administracion, 'kaizen') AS administracion FROM oficina_pagos p LEFT JOIN empresas e ON e.id = p.empresa_id WHERE p.id = $1", [Number(p.get('id'))])).rows[0];
        if (!fila || !puedeAdmin(u, permisos, fila.administracion)) return json(res, 404, { error: 'Comprobante no encontrado.' });
        return json(res, 200, { comprobante: fila.comprobante, nombre: fila.comprobante_nombre });
      }
      // Recibo para imprimir: datos de la administración (logo, RUC), de la empresa y del recibo.
      // Enlace para compartir un recibo (WhatsApp, correo o copiar): guarda una copia fija y devuelve la dirección.
      if (req.method === 'POST' && url === '/api/oficina/recibo-enlace') {
        const f = await leerCuerpo(req);
        const r = (await client.query('SELECT id, administracion FROM oficina_recibos WHERE id = $1', [Number(f.id)])).rows[0];
        if (!r) return json(res, 404, { error: 'Recibo no encontrado.' });
        if (!puedeAdmin(u, permisos, r.administracion)) return json(res, 403, { error: 'No tienes acceso a esta administración.' });
        const html = String(f.html || '');
        if (!/^<!doctype html>/i.test(html) || html.length > 3000000) return json(res, 400, { error: 'No se pudo preparar el recibo para compartir.' });
        await client.query('CREATE TABLE IF NOT EXISTS oficina_recibo_enlaces (token TEXT PRIMARY KEY, recibo_id INTEGER UNIQUE NOT NULL, html TEXT NOT NULL, creado TIMESTAMPTZ NOT NULL DEFAULT NOW())');
        const previo = (await client.query('SELECT token FROM oficina_recibo_enlaces WHERE recibo_id = $1', [r.id])).rows[0];
        const token = previo ? previo.token : crypto.randomBytes(24).toString('base64url');
        await client.query(`INSERT INTO oficina_recibo_enlaces (token, recibo_id, html) VALUES ($1,$2,$3) ON CONFLICT (recibo_id) DO UPDATE SET html = EXCLUDED.html`, [token, r.id, html]);
        await registrar(u, 'recibo_enlace', 'recibo', r.id, '', '', previo ? 'enlace actualizado' : 'enlace creado');
        return json(res, 200, { ok: true, ruta: '/r/' + token });
      }
      if (req.method === 'GET' && url.startsWith('/api/oficina/recibo/')) {
        const r = (await client.query("SELECT r.*, TO_CHAR(r.fecha, 'YYYY-MM-DD') AS fecha FROM oficina_recibos r WHERE r.id = $1", [Number(url.split('/').pop())])).rows[0];
        if (!r) return json(res, 404, { error: 'Recibo no encontrado.' });
        if (!puedeAdmin(u, permisos, r.administracion)) return json(res, 403, { error: 'No tienes acceso a esta administración.' });
        const adm = (await client.query('SELECT * FROM oficina_administraciones WHERE clave = $1', [r.administracion])).rows[0] || {};
        const emp = r.empresa_id ? (await client.query('SELECT id, nombre, documento, pais, direccion, web, contacto, telefono, correo_contacto FROM empresas WHERE id = $1', [r.empresa_id])).rows[0] : null;
        r.detalle = r.detalle || {};
        if (r.tipo === 'cliente' && !r.detalle.programa && r.pago_id) {
          const pr = (await client.query(`SELECT COALESCE(pl.nombre, pj.nombre) AS n FROM oficina_pagos p LEFT JOIN oficina_planes pl ON pl.id = p.plan_id
            LEFT JOIN oficina_proyectos pj ON pj.id = p.proyecto_id WHERE p.id = $1`, [r.pago_id]).catch(() => ({ rows: [] }))).rows[0];
          if (pr && pr.n) r.detalle.programa = pr.n;
          // Si el cliente tiene un solo programa, es ese.
          if (!r.detalle.programa && r.empresa_id) {
            const uno = (await client.query('SELECT nombre FROM oficina_planes WHERE empresa_id = $1', [r.empresa_id]).catch(() => ({ rows: [] }))).rows;
            if (uno.length === 1) r.detalle.programa = uno[0].nombre;
          }
        }
        r.tiene_comprobante = !!r.comprobante; delete r.comprobante;
        let planes = [], cuenta = null;
        if (r.tipo === 'cliente' && r.empresa_id) {
          // El recibo habla solo del programa que se pagó en él (no de todo el cliente): su mensualidad, lo pagado hasta la fecha del recibo y lo que queda pendiente.
          const pago = r.pago_id ? (await client.query(`SELECT p.plan_id, p.proyecto_id, (SELECT id FROM oficina_planes WHERE proyecto_id = p.proyecto_id LIMIT 1) AS plan_proyecto
            FROM oficina_pagos p WHERE p.id = $1`, [r.pago_id]).catch(() => ({ rows: [] }))).rows[0] : null;
          const todos = (await client.query('SELECT id, proyecto_id, nombre, precio_creacion::float AS precio, mensualidad::float AS mensualidad, moneda, dia_cobro, activo FROM oficina_planes WHERE empresa_id = $1 ORDER BY id', [r.empresa_id]).catch(() => ({ rows: [] }))).rows;
          const planId = (pago && (pago.plan_id || pago.plan_proyecto)) || (todos.length === 1 ? todos[0].id : null);
          const plan = todos.find(x => x.id === planId);
          if (plan) {
            planes = [plan];
            const delPlan = `(p.plan_id = $2 OR (p.plan_id IS NULL AND p.proyecto_id IS NOT NULL AND p.proyecto_id = $3))`;
            // Con abonos: lo pagado suma cada abono hasta la fecha del recibo, y lo pendiente es solo lo que resta.
            const pagado = (await client.query(`SELECT COALESCE(SUM(p.monto) FILTER (WHERE NOT EXISTS (SELECT 1 FROM oficina_abonos a WHERE a.pago_id = p.id)), 0)::float
                + COALESCE((SELECT SUM(a.monto) FROM oficina_abonos a JOIN oficina_pagos q ON q.id = a.pago_id WHERE q.empresa_id = $1 AND ${delPlan.replace(/p\./g, 'q.')} AND a.fecha <= $4), 0)::float AS t
              FROM oficina_pagos p WHERE p.empresa_id = $1 AND ${delPlan} AND p.pagado_el IS NOT NULL AND p.pagado_el <= $4`,
              [r.empresa_id, plan.id, plan.proyecto_id || 0, r.fecha])).rows[0].t;
            const pendientes = (await client.query(`SELECT p.concepto, (p.monto - COALESCE((SELECT SUM(a.monto) FROM oficina_abonos a WHERE a.pago_id = p.id), 0))::float AS monto, p.moneda, TO_CHAR(p.vence, 'YYYY-MM-DD') AS vence FROM oficina_pagos p
              WHERE p.empresa_id = $1 AND ${delPlan} AND p.pagado_el IS NULL ORDER BY p.vence`, [r.empresa_id, plan.id, plan.proyecto_id || 0])).rows;
            // La próxima mensualidad (se paga por adelantado) se recuerda aunque su cobro todavía no esté creado.
            const yaMensual = pendientes.some(x => /mensual/i.test(x.concepto));
            cuenta = { programa: plan.nombre, pagado, pendientes, mensualidad: plan.activo !== false && plan.mensualidad > 0 && !yaMensual ? { monto: plan.mensualidad, moneda: plan.moneda, dia: plan.dia_cobro } : null };
          } else {
            planes = todos;
            const ab = `COALESCE((SELECT SUM(a.monto) FROM oficina_abonos a WHERE a.pago_id = p.id), 0)`;
            cuenta = (await client.query(`SELECT COALESCE(SUM(CASE WHEN p.pagado_el IS NOT NULL THEN p.monto ELSE ${ab} END), 0)::float AS pagado,
                COALESCE(SUM(p.monto - ${ab}) FILTER (WHERE p.pagado_el IS NULL), 0)::float AS pendiente
              FROM oficina_pagos p WHERE p.empresa_id = $1`, [r.empresa_id])).rows[0];
          }
        }
        const panelCliente = r.tipo === 'cliente' && r.empresa_id ? !!(await slugPanelCliente(r.empresa_id)) : false;
        return json(res, 200, { recibo: r, administracion: adm, empresa: emp, planes, cuenta, panel_cliente: panelCliente });
      }
      // Corregir un recibo (de cliente o de socio): datos del pago, programa, dirección corta, nota y voucher.
      // El monto no se cambia aquí: viene del cobro o del retiro, para que la caja siempre cuadre.
      if (req.method === 'POST' && url === '/api/oficina/recibo/editar') {
        const f = await leerCuerpo(req);
        const r = (await client.query('SELECT id, administracion, tipo, pago_id, detalle FROM oficina_recibos WHERE id = $1', [Number(f.id)])).rows[0];
        if (!r) return json(res, 404, { error: 'Recibo no encontrado.' });
        if (!puedeAdmin(u, permisos, r.administracion)) return json(res, 403, { error: 'No tienes acceso a esta administración.' });
        const comp = String(f.comprobante || '');
        if (comp && (!/^data:(application\/pdf|image\/(png|jpeg|webp));base64,[A-Za-z0-9+\/=]+$/.test(comp) || comp.length > 2800000)) return json(res, 400, { error: 'El voucher debe ser PDF o imagen de menos de 2 MB.' });
        const det = { ...(r.detalle || {}) };
        for (const [k, n] of [['programa', 120], ['banco', 120], ['lugar', 200], ['direccion', 160], ['nota', 300]]) if (f[k] !== undefined) det[k] = texto(f[k], n);
        const concepto = f.concepto !== undefined ? texto(f.concepto, 200) : null;
        await client.query(`UPDATE oficina_recibos SET metodo = COALESCE($2, metodo), referencia = COALESCE($3, referencia), concepto = COALESCE(NULLIF($4, ''), concepto),
          fecha = COALESCE($5::date, fecha), detalle = $6 WHERE id = $1`,
          [r.id, f.metodo !== undefined ? texto(f.metodo, 60) : null, f.referencia !== undefined ? texto(f.referencia, 120) : null, concepto, fechaValida(f.fecha) ? f.fecha : null, JSON.stringify(det)]);
        if (comp) await client.query('UPDATE oficina_recibos SET comprobante = $2, comprobante_nombre = $3 WHERE id = $1', [r.id, comp, texto(f.comprobante_nombre, 200)]);
        // El enlace compartido se rehace la próxima vez que se comparta (lleva el recibo corregido).
        await client.query('DELETE FROM oficina_recibo_enlaces WHERE recibo_id = $1', [r.id]).catch(() => {});
        await registrar(u, 'recibo_editado', 'recibo', r.id, '', '', Object.keys(f).filter(k => !['id', 'comprobante'].includes(k)).join(', '));
        return json(res, 200, { ok: true });
      }
      // ---------- Avisos de pago (AP) y proformas (PF) ----------
      if (url === '/api/oficina/documentos' || url.startsWith('/api/oficina/documentos/')) {
        const f = req.method === 'POST' ? await leerCuerpo(req) : {};
        let doc = null;
        if (f.id) {
          doc = (await client.query(`SELECT *, total::float AS total, mensual::float AS mensual, TO_CHAR(fecha, 'YYYY-MM-DD') AS fecha, TO_CHAR(vence, 'YYYY-MM-DD') AS vence FROM oficina_documentos WHERE id = $1`, [Number(f.id)])).rows[0];
          if (!doc) return json(res, 404, { error: 'Ese documento ya no existe.' });
        }
        const adm = doc ? doc.administracion : (ADMINISTRACIONES.includes(req.method === 'GET' ? p.get('administracion') : f.administracion) ? (req.method === 'GET' ? p.get('administracion') : f.administracion) : null);
        if (!adm) return json(res, 400, { error: 'Elige Kaizen IA o Zentralia.' });
        if (!puedeAdmin(u, permisos, adm)) return json(res, 403, { error: 'No tienes acceso a esta administración.' });
        if (req.method === 'GET' && url === '/api/oficina/documentos') {
          const documentos = await documentosDe(adm);
          // Paneles del cliente a los que se puede mandar (cualquiera, de las administraciones que ves).
          const paneles = (await client.query(`SELECT a.slug, e.id AS empresa_id, COALESCE(NULLIF(e.nombre_oficina, ''), e.nombre) AS nombre, COALESCE(e.administracion, 'kaizen') AS administracion
            FROM automatizacion_clientes a JOIN empresas e ON e.id = a.empresa_id ORDER BY e.nombre`).catch(() => ({ rows: [] }))).rows
            .filter(x => puedeAdmin(u, permisos, x.administracion));
          return json(res, 200, { documentos, paneles, porEnviar: documentos.filter(d => d.tipo === 'aviso' && d.estado === 'por_enviar').length, dias_aviso: DIAS_AVISO });
        }
        if (req.method !== 'POST') return json(res, 404, { error: 'No encontrado.' });
        if (url === '/api/oficina/documentos/guardar') {
          // Aviso de pago hecho a mano (o corregir uno): cliente, a quién va dirigido, conceptos con su monto y fecha de vencimiento.
          if ((doc && doc.tipo === 'aviso') || (!doc && f.tipo === 'aviso')) {
            const lineasA = (Array.isArray(f.lineas) ? f.lineas : []).map(l => ({ concepto: texto(l.concepto, 160), monto: monto(l.monto) })).filter(l => l.concepto && l.monto > 0).slice(0, 20);
            if (!lineasA.length) return json(res, 400, { error: 'Agrega al menos un concepto con su monto.' });
            const empresaA = Number(f.empresa_id) || (doc && doc.empresa_id) || null;
            const c = f.cliente || {};
            const base = empresaA ? await clienteDe(empresaA) : {};
            const clienteA = { ...base, ...Object.fromEntries(['nombre', 'documento', 'direccion', 'contacto', 'telefono', 'correo'].filter(k => c[k] !== undefined && String(c[k]).trim()).map(k => [k, texto(c[k], 200)])) };
            if (!clienteA.nombre) return json(res, 400, { error: 'Elige el cliente o escribe a quién va el aviso.' });
            const venceA = fechaValida(f.vence) ? f.vence : null;
            if (!venceA) return json(res, 400, { error: 'Elige la fecha en que vence el pago.' });
            const totalA = Math.round(lineasA.reduce((t, l) => t + l.monto, 0) * 100) / 100;
            const valsA = [empresaA, JSON.stringify(clienteA), JSON.stringify(lineasA), texto(f.moneda, 5) || 'US$', totalA, venceA, texto(f.nota, 1500)];
            let idA = doc ? doc.id : null, numA = doc ? doc.numero : null;
            if (doc) await client.query('UPDATE oficina_documentos SET empresa_id=$1, cliente=$2, lineas=$3, moneda=$4, total=$5, vence=$6, nota=$7 WHERE id=$8', [...valsA, doc.id]);
            else {
              numA = await numeroDocumento(adm, 'aviso');
              idA = (await client.query(`INSERT INTO oficina_documentos (administracion, tipo, numero, empresa_id, cliente, lineas, moneda, total, vence, nota, estado, creado_por, fecha)
                VALUES ($1,'aviso',$2,$3,$4,$5,$6,$7,$8,$9,'por_enviar',$10,$11) RETURNING id`, [adm, numA, ...valsA, u.usuario, hoyLocal()])).rows[0].id;
            }
            await client.query('DELETE FROM oficina_doc_enlaces WHERE documento_id = $1', [idA]);
            await registrar(u, doc ? 'aviso_editar' : 'aviso_crear', 'documento', idA, '', `AP-${String(numA).padStart(4, '0')}`, clienteA.nombre);
            return json(res, 200, { ok: true, id: idA, numero: numA });
          }
          // Proforma: programas con lo que incluye, precio de creación y mensualidad; validez en días.
          if (doc && doc.tipo !== 'proforma') return json(res, 400, { error: 'Solo las proformas se editan aquí.' });
          const lineas = (Array.isArray(f.lineas) ? f.lineas : []).map(l => ({ concepto: texto(l.concepto, 160), detalle: texto(l.detalle, 1200), creacion: monto(l.creacion), mensualidad: monto(l.mensualidad) }))
            .filter(l => l.concepto).slice(0, 20);
          if (!lineas.length) return json(res, 400, { error: 'Agrega al menos un programa con su nombre.' });
          const c = f.cliente || {};
          const cliente = { nombre: texto(c.nombre, 160), documento: texto(c.documento, 60), direccion: texto(c.direccion, 200), contacto: texto(c.contacto, 120), telefono: texto(c.telefono, 60), correo: texto(c.correo, 160) };
          const empresaId = Number(f.empresa_id) || null;
          if (empresaId) Object.assign(cliente, Object.fromEntries(Object.entries(await clienteDe(empresaId)).filter(([k, v]) => v && !cliente[k])));
          if (!cliente.nombre) return json(res, 400, { error: 'Escribe a quién va la proforma (nombre de la empresa o persona).' });
          const fecha = fechaValida(f.fecha) ? f.fecha : hoyLocal();
          const dias = Math.min(90, Math.max(1, Number(f.validez) || 15));
          const vence = new Date(Date.parse(fecha + 'T12:00:00Z') + dias * 864e5).toISOString().slice(0, 10);
          const total = Math.round(lineas.reduce((t, l) => t + l.creacion, 0) * 100) / 100, mensual = Math.round(lineas.reduce((t, l) => t + l.mensualidad, 0) * 100) / 100;
          const vals = [empresaId, JSON.stringify(cliente), JSON.stringify(lineas), texto(f.moneda, 5) || 'US$', total, mensual, fecha, vence, texto(f.nota, 1500)];
          let id = doc ? doc.id : null, numero = doc ? doc.numero : null;
          if (doc) await client.query('UPDATE oficina_documentos SET empresa_id=$1, cliente=$2, lineas=$3, moneda=$4, total=$5, mensual=$6, fecha=$7, vence=$8, nota=$9 WHERE id=$10', [...vals, doc.id]);
          else {
            numero = await numeroDocumento(adm, 'proforma');
            id = (await client.query(`INSERT INTO oficina_documentos (administracion, tipo, numero, empresa_id, cliente, lineas, moneda, total, mensual, fecha, vence, nota, estado, creado_por)
              VALUES ($1,'proforma',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'borrador',$12) RETURNING id`, [adm, numero, ...vals, u.usuario])).rows[0].id;
          }
          await client.query('DELETE FROM oficina_doc_enlaces WHERE documento_id = $1', [id]);
          await registrar(u, doc ? 'proforma_editar' : 'proforma_crear', 'documento', id, '', `PF-${String(numero).padStart(4, '0')}`, cliente.nombre);
          return json(res, 200, { ok: true, id, numero });
        }
        if (!doc) return json(res, 400, { error: 'Elige el documento.' });
        if (url === '/api/oficina/documentos/estado') {
          const validos = doc.tipo === 'aviso' ? ['por_enviar', 'enviado', 'descartado'] : ['borrador', 'enviado', 'aceptada', 'rechazada'];
          if (!validos.includes(f.estado)) return json(res, 400, { error: 'Estado no válido.' });
          await client.query("UPDATE oficina_documentos SET estado = $2::varchar, enviado = CASE WHEN $2::varchar = 'enviado' THEN COALESCE(enviado, NOW()) ELSE enviado END WHERE id = $1", [doc.id, f.estado]);
          // Al enviar una proforma, se agenda solo el seguimiento (llamar al interesado en 3 días).
          if (doc.tipo === 'proforma' && f.estado === 'enviado' && !(await client.query('SELECT 1 FROM oficina_eventos WHERE proforma_id = $1', [doc.id])).rowCount) {
            const cuando = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
            await client.query(`INSERT INTO oficina_eventos (titulo, fecha, tipo, empresa_id, nota, administracion, asignado, creado_por, proforma_id) VALUES ($1,$2,'seguimiento',$3,$4,$5,$6,$7,$8)`,
              [`Seguimiento de proforma PF-${String(doc.numero).padStart(4, '0')} · ${(doc.cliente || {}).nombre || ''}`, cuando, doc.empresa_id, `Llamar para saber si acepta. ${(doc.cliente || {}).telefono || ''}`.trim(), adm, u.usuario, u.usuario, doc.id]);
          }
          await registrar(u, 'documento_estado', 'documento', doc.id, doc.estado, f.estado, `${doc.tipo} ${doc.numero}`);
          return json(res, 200, { ok: true });
        }
        if (url === '/api/oficina/documentos/convertir') {
          // Proforma aceptada → los programas pasan al cliente (con su mensualidad y día de cobro) y queda el cobro de la creación.
          if (doc.tipo !== 'proforma') return json(res, 400, { error: 'Solo una proforma se convierte en cliente.' });
          const e = (await client.query("SELECT id, nombre FROM empresas WHERE id = $1 AND COALESCE(administracion, 'kaizen') = $2", [Number(f.empresa_id), adm])).rows[0];
          if (!e) return json(res, 400, { error: 'Elige el cliente. Si es nuevo, créalo primero en Empresas y demo y vuelve aquí.' });
          const dia = Math.min(31, Math.max(1, Number(f.dia_cobro) || 5));
          for (const l of doc.lineas || []) {
            await client.query('INSERT INTO oficina_planes (empresa_id, nombre, precio_creacion, mensualidad, dia_cobro, moneda) VALUES ($1,$2,$3,$4,$5,$6)', [e.id, l.concepto, Number(l.creacion) || 0, Number(l.mensualidad) || 0, dia, doc.moneda]);
          }
          let pagoId = null;
          if (doc.total > 0) pagoId = (await client.query('INSERT INTO oficina_pagos (empresa_id, concepto, monto, moneda, vence, nota, lineas) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id',
            [e.id, 'Creación del sistema', doc.total, doc.moneda, hoyLocal(), `Proforma PF-${String(doc.numero).padStart(4, '0')}`, JSON.stringify((doc.lineas || []).filter(l => Number(l.creacion) > 0).map(l => ({ concepto: l.concepto, monto: Number(l.creacion) })))])).rows[0].id;
          await client.query("UPDATE oficina_documentos SET estado = 'aceptada', empresa_id = $2 WHERE id = $1", [doc.id, e.id]);
          await registrar(u, 'proforma_convertir', 'documento', doc.id, '', e.nombre, `planes ${(doc.lineas || []).length}`);
          return json(res, 200, { ok: true, pago_id: pagoId });
        }
        if (url === '/api/oficina/documentos/al-panel') {
          // El aviso llega a «Pagos y recibos» del panel del cliente, con el enlace al aviso (cuenta bancaria y condiciones).
          let slug = null;
          if (f.slug) {
            const destino = (await client.query(`SELECT a.slug, COALESCE(e.administracion, 'kaizen') AS administracion FROM automatizacion_clientes a JOIN empresas e ON e.id = a.empresa_id WHERE a.slug = $1`, [texto(f.slug, 30)])).rows[0];
            if (!destino || !puedeAdmin(u, permisos, destino.administracion)) return json(res, 400, { error: 'Ese panel no existe o no es de tus administraciones.' });
            slug = destino.slug;
          } else slug = await slugPanelCliente(doc.empresa_id);
          if (!slug || !A.puente) return json(res, 400, { error: 'Elige a qué panel del cliente se manda.' });
          const origen = String(f.origen || '');
          const html = String(f.html || '');
          if (!/^https?:\/\/[^/\s]+$/.test(origen) || !/^<!doctype html>/i.test(html)) return json(res, 400, { error: 'No se pudo preparar el aviso.' });
          const previo = (await client.query('SELECT token FROM oficina_doc_enlaces WHERE documento_id = $1', [doc.id])).rows[0];
          const token = previo ? previo.token : crypto.randomBytes(24).toString('base64url');
          await client.query('INSERT INTO oficina_doc_enlaces (token, documento_id, html) VALUES ($1,$2,$3) ON CONFLICT (documento_id) DO UPDATE SET html = EXCLUDED.html', [token, doc.id, html]);
          const enlaceDoc = origen + '/r/' + token;
          if (doc.tipo === 'proforma') {
            // La proforma le llega por su chat con Kaizen (con aviso), con el enlace para verla.
            const para = (doc.cliente || {}).contacto ? `Hola ${(doc.cliente || {}).contacto}, ` : 'Hola, ';
            await A.puente.responder(slug, `${para}te comparto la proforma PF-${String(doc.numero).padStart(4, '0')} (${dinero2(doc.total, doc.moneda)}${doc.mensual ? ' + ' + dinero2(doc.mensual, doc.moneda) + ' al mes' : ''}): ${enlaceDoc}`);
            await client.query("UPDATE oficina_documentos SET estado = CASE WHEN estado = 'borrador' THEN 'enviado' ELSE estado END, enviado = COALESCE(enviado, NOW()) WHERE id = $1", [doc.id]);
            await registrar(u, 'proforma_al_panel', 'documento', doc.id, '', slug, `PF-${doc.numero}`);
            return json(res, 200, { ok: true });
          }
          if (!doc.panel_recibo_id || f.slug) {
            const periodo = ((doc.lineas || []).map(l => l.concepto).join(' · ') || 'Mensualidad').slice(0, 60);
            const r = await A.puente.crearRecibo({ usuario: slug, periodo, monto_centavos: Math.round(doc.total * 100), vence: doc.vence, mensaje: `Aviso de pago AP-${String(doc.numero).padStart(4, '0')}${(doc.cliente || {}).contacto ? ' para ' + (doc.cliente || {}).contacto : ''}.`, documento_url: enlaceDoc });
            await client.query('UPDATE oficina_documentos SET panel_recibo_id = $2 WHERE id = $1', [doc.id, r.id]);
          }
          await client.query("UPDATE oficina_documentos SET estado = CASE WHEN estado = 'por_enviar' THEN 'enviado' ELSE estado END, enviado = COALESCE(enviado, NOW()) WHERE id = $1", [doc.id]);
          await registrar(u, 'aviso_al_panel', 'documento', doc.id, '', slug, `AP-${doc.numero}`);
          return json(res, 200, { ok: true });
        }
        if (url === '/api/oficina/documentos/borrar') {
          if (doc.tipo !== 'proforma') return json(res, 400, { error: 'Los avisos no se borran: márcalo como descartado.' });
          await client.query('DELETE FROM oficina_documentos WHERE id = $1', [doc.id]);
          await client.query('DELETE FROM oficina_doc_enlaces WHERE documento_id = $1', [doc.id]);
          await registrar(u, 'proforma_borrar', 'documento', doc.id, '', '', (doc.cliente || {}).nombre || '');
          return json(res, 200, { ok: true });
        }
        if (url === '/api/oficina/documentos/enlace') {
          const html = String(f.html || '');
          if (!/^<!doctype html>/i.test(html) || html.length > 3000000) return json(res, 400, { error: 'No se pudo preparar el documento para compartir.' });
          const previo = (await client.query('SELECT token FROM oficina_doc_enlaces WHERE documento_id = $1', [doc.id])).rows[0];
          const token = previo ? previo.token : crypto.randomBytes(24).toString('base64url');
          await client.query('INSERT INTO oficina_doc_enlaces (token, documento_id, html) VALUES ($1,$2,$3) ON CONFLICT (documento_id) DO UPDATE SET html = EXCLUDED.html', [token, doc.id, html]);
          return json(res, 200, { ok: true, ruta: '/r/' + token });
        }
        return json(res, 404, { error: 'No encontrado.' });
      }
      if (req.method === 'POST' && url === '/api/oficina/recibo-al-panel') {
        const f = await leerCuerpo(req);
        const r = (await client.query('SELECT * FROM oficina_recibos WHERE id = $1', [Number(f.id)])).rows[0];
        if (!r || r.tipo !== 'cliente') return json(res, 404, { error: 'Recibo no encontrado.' });
        if (!puedeAdmin(u, permisos, r.administracion)) return json(res, 403, { error: 'No tienes acceso a esta administración.' });
        const slug = await slugPanelCliente(r.empresa_id);
        if (!slug || !A.puente) return json(res, 400, { error: 'Este cliente no tiene panel del cliente.' });
        const origen = String(f.origen || ''), html = String(f.html || '');
        if (!/^https?:\/\/[^/\s]+$/.test(origen) || !/^<!doctype html>/i.test(html)) return json(res, 400, { error: 'No se pudo preparar el recibo.' });
        await client.query('CREATE TABLE IF NOT EXISTS oficina_recibo_enlaces (token TEXT PRIMARY KEY, recibo_id INTEGER UNIQUE NOT NULL, html TEXT NOT NULL, creado TIMESTAMPTZ NOT NULL DEFAULT NOW())');
        const previo = (await client.query('SELECT token FROM oficina_recibo_enlaces WHERE recibo_id = $1', [r.id])).rows[0];
        const token = previo ? previo.token : crypto.randomBytes(24).toString('base64url');
        await client.query('INSERT INTO oficina_recibo_enlaces (token, recibo_id, html) VALUES ($1,$2,$3) ON CONFLICT (recibo_id) DO UPDATE SET html = EXCLUDED.html', [token, r.id, html]);
        const enlace = origen + '/r/' + token;
        const aviso = r.pago_id ? (await client.query("SELECT panel_recibo_id FROM oficina_documentos WHERE tipo = 'aviso' AND pago_id = $1 AND panel_recibo_id IS NOT NULL", [r.pago_id]).catch(() => ({ rows: [] }))).rows[0] : null;
        let panelId = aviso ? aviso.panel_recibo_id : null;
        if (!panelId) panelId = (await A.puente.crearRecibo({ usuario: slug, periodo: String(r.concepto || 'Pago').slice(0, 60), monto_centavos: Math.round(Number(r.monto) * 100), vence: null, mensaje: `Recibo RC-${String(r.numero).padStart(4, '0')}` })).id;
        await A.puente.reciboPagado(slug, panelId, enlace);
        await registrar(u, 'recibo_al_panel', 'recibo', r.id, '', slug, `RC-${r.numero}`);
        return json(res, 200, { ok: true });
      }
      if (req.method === 'POST' && url === '/api/oficina/recibo-ajustes') {
        const f = await leerCuerpo(req);
        const clave = ADMINISTRACIONES.includes(f.administracion) ? f.administracion : null;
        if (!clave) return json(res, 400, { error: 'Administración no válida.' });
        if (!puedeAdmin(u, permisos, clave)) return json(res, 403, { error: 'No tienes acceso a esta administración.' });
        const b = f.banco || {};
        const banco = { banco: texto(b.banco, 80), tipo: texto(b.tipo, 80), cuenta: texto(b.cuenta, 60), cci: texto(b.cci, 60), titular: texto(b.titular, 120), extra: texto(b.extra, 300) };
        await client.query('UPDATE oficina_administraciones SET recibo_banco = $2, recibo_condiciones = $3 WHERE clave = $1', [clave, JSON.stringify(banco), texto(f.condiciones, 1500)]);
        await registrar(u, 'recibo_ajustes', 'administracion', clave, '', '', 'datos para pagar y condiciones');
        return json(res, 200, { ok: true });
      }
      if (req.method === 'GET' && url === '/api/oficina/recibo-voucher') {
        const r = (await client.query('SELECT administracion, comprobante, comprobante_nombre FROM oficina_recibos WHERE id = $1', [Number(p.get('id'))])).rows[0];
        if (!r || !r.comprobante) return json(res, 404, { error: 'Ese recibo no tiene voucher.' });
        if (!puedeAdmin(u, permisos, r.administracion)) return json(res, 403, { error: 'No tienes acceso a esta administración.' });
        return json(res, 200, { comprobante: r.comprobante, nombre: r.comprobante_nombre });
      }
      // ---------- Caja: estado, gastos, reparto, retiros (con recibo) y deshacer el último ----------
      if (url === '/api/oficina/caja' || url.startsWith('/api/oficina/caja/')) {
        const f = req.method === 'POST' ? await leerCuerpo(req) : {};
        const adm = ADMINISTRACIONES.includes(req.method === 'GET' ? p.get('administracion') : f.administracion) ? (req.method === 'GET' ? p.get('administracion') : f.administracion) : null;
        if (!adm) return json(res, 400, { error: 'Elige Kaizen IA o Zentralia.' });
        if (!puedeAdmin(u, permisos, adm)) return json(res, 403, { error: 'No tienes acceso a esta administración.' });
        if (req.method === 'GET' && url === '/api/oficina/caja') return json(res, 200, await estadoCaja(adm));
        if (req.method !== 'POST') return json(res, 404, { error: 'No encontrado.' });
        const actual = await estadoCaja(adm);
        const fecha = fechaValida(f.fecha) ? f.fecha : hoyLocal();
        const quien = u.nombre || u.usuario;
        if (url === '/api/oficina/caja/gasto') {
          const tipo = ['gasto_creacion', 'gasto_negocio'].includes(f.tipo) ? f.tipo : 'gasto_mensual';
          const concepto = texto(f.concepto, 200);
          if (!concepto) return json(res, 400, { error: 'Escribe qué se pagó.' });
          const mov = { tipo, monto: monto(f.monto), concepto };
          const err = caja.revisar(actual.estado, mov);
          if (err) return json(res, 400, { error: err, disponible: actual.estado.disponible, puedeRetirar: actual.estado.puedeRetirar });
          let plan = Number(f.plan_id) || null;
          if (plan && !(await client.query("SELECT 1 FROM oficina_planes pl JOIN empresas e ON e.id = pl.empresa_id WHERE pl.id = $1 AND COALESCE(e.administracion, 'kaizen') = $2", [plan, adm])).rowCount) plan = null;
          const r = await client.query(`INSERT INTO caja_movimientos (administracion, fecha, tipo, concepto, monto, plan_id, detalle, usuario) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
            [adm, fecha, tipo, concepto, mov.monto, plan, { nota: texto(f.nota, 300) }, quien]);
          await registrar(u, 'caja_gasto', 'caja', r.rows[0].id, '', String(mov.monto), concepto);
          return json(res, 200, { ok: true, id: r.rows[0].id });
        }
        if (url === '/api/oficina/caja/reparto' || url === '/api/oficina/caja/prestamo') {
          return json(res, 400, { error: 'Ya no hace falta: el reparto entre socios es automático.' });
        }
        // Acceso del socio a Oficina (solo lo da el Programador): ve SOLO esta administración, sin Herramientas y en Empresas solo la demo.
        if (url === '/api/oficina/caja/acceso-socio') {
          if (u.grupo !== 'Programador') return json(res, 403, { error: 'Solo el Programador da accesos.' });
          const socio = (await sociosDeAdm(adm)).find(x => x.clave === f.socio);
          if (!socio || socio.clave === 'dueno') return json(res, 400, { error: 'Elige un socio (no el dueño).' });
          const usuario = texto(f.usuario, 50).toLowerCase();
          if (!/^[a-z0-9._-]{3,50}$/.test(usuario)) return json(res, 400, { error: 'El usuario lleva solo minúsculas, números, punto o guion (ej.: jose).' });
          const clave = String(f.clave || '');
          if (clave.length < 8) return json(res, 400, { error: 'La clave temporal debe tener al menos 8 caracteres.' });
          const existe = (await client.query('SELECT id, grupo FROM usuarios WHERE usuario = $1', [usuario])).rows[0];
          if (existe && existe.grupo === 'Programador') return json(res, 400, { error: 'Ese usuario es de un Programador: elige otro nombre.' });
          const grupo = ('Socio ' + (adm === 'kaizen' ? 'Kaizen IA' : 'Zentralia')).slice(0, 40);
          const permisosSocio = { ver_oficina: true, oficina_inicio: true, oficina_negocios: true, oficina_clientes: true, oficina_gastos: true, oficina_gastos_editar: true,
            oficina_creacion: true, oficina_calendario: true, oficina_chat: true, oficina_enlaces: true, oficina_asistente: true, oficina_redes: true, oficina_demo: true,
            entrenar_ia: true, aprobar_ia: true, ver_entrenamiento: true, ['oficina_admin_' + adm]: true };
          await client.query(`INSERT INTO grupos (nombre, permisos) VALUES ($1, $2::jsonb) ON CONFLICT (nombre) DO UPDATE SET permisos = EXCLUDED.permisos`, [grupo, JSON.stringify(permisosSocio)]);
          const hash = require('bcryptjs').hashSync(clave, 10);
          if (existe) await client.query('UPDATE usuarios SET nombre = $2, grupo = $3, password_hash = $4, activo = TRUE, debe_cambiar = TRUE, permisos = $5::jsonb WHERE id = $1', [existe.id, socio.nombre, grupo, hash, '{}']);
          else await client.query(`INSERT INTO usuarios (usuario, nombre, grupo, empresa, password_hash, activo, debe_cambiar, permisos) VALUES ($1,$2,$3,'todas',$4,TRUE,TRUE,'{}'::jsonb)`, [usuario, socio.nombre, grupo, hash]);
          await registrar(u, 'acceso_socio', 'usuario', usuario, '', grupo, socio.nombre);
          return json(res, 200, { ok: true, usuario, grupo });
        }
        // Socios: nombres y porcentajes (suman 100), agregar o quitar; y el fondo que se deja en la empresa.
        if (url === '/api/oficina/caja/socios') {
          const lista = (Array.isArray(f.socios) ? f.socios : []).map((x, i) => ({ clave: texto(x.clave, 10), nombre: texto(x.nombre, 120), pct: Math.round((Number(x.pct) || 0) * 100) / 100, orden: i })).slice(0, 10);
          if (!lista.length || lista.some(x => !x.nombre)) return json(res, 400, { error: 'Cada socio necesita su nombre.' });
          const suma = Math.round(lista.reduce((t, x) => t + x.pct, 0) * 100) / 100;
          if (suma !== 100) return json(res, 400, { error: `Los porcentajes suman ${suma} %: deben sumar 100 %.` });
          if (lista.some(x => x.pct < 0)) return json(res, 400, { error: 'Ningún porcentaje puede ser negativo.' });
          const antes = await sociosDeAdm(adm);
          for (const a of antes) {
            if (lista.some(x => x.clave === a.clave)) continue;
            if (actual.estado.retiros[a.clave] > 0) return json(res, 400, { error: `${a.nombre} ya tiene retiros: no se puede quitar. Ponle 0 % si ya no participa.` });
          }
          await client.query('DELETE FROM oficina_socios WHERE administracion = $1 AND NOT (clave = ANY($2::text[]))', [adm, lista.map(x => x.clave).filter(Boolean)]);
          for (const x of lista) {
            if (x.clave && antes.some(a => a.clave === x.clave)) await client.query('UPDATE oficina_socios SET nombre = $3, pct = $4, orden = $5 WHERE administracion = $1 AND clave = $2', [adm, x.clave, x.nombre, x.pct, x.orden]);
            else {
              const usadas = new Set((await client.query('SELECT clave FROM oficina_socios WHERE administracion = $1', [adm])).rows.map(r => r.clave));
              let k = !usadas.has('dueno') ? 'dueno' : !usadas.has('socio') ? 'socio' : '';
              for (let n = 3; !k; n++) if (!usadas.has('s' + n)) k = 's' + n;
              await client.query('INSERT INTO oficina_socios (administracion, clave, nombre, pct, orden) VALUES ($1,$2,$3,$4,$5)', [adm, k, x.nombre, x.pct, x.orden]);
            }
          }
          // Se mantienen al día los datos de la administración que usan los recibos y el resto de Oficina.
          const nuevos = await sociosDeAdm(adm);
          const so = nuevos.find(x => x.clave === 'socio'), du = nuevos.find(x => x.clave === 'dueno');
          await client.query('UPDATE oficina_administraciones SET socio_nombre = $2, socio_porcentaje = $3, dueno_nombre = $4, caja_reserva = $5 WHERE clave = $1',
            [adm, so ? so.nombre : '', so ? so.pct : 0, du ? du.nombre : '', Math.max(0, monto(f.reserva))]);
          await registrar(u, 'caja_socios', 'administracion', adm, '', nuevos.map(x => `${x.nombre} ${x.pct}%`).join(', '), 'fondo ' + monto(f.reserva));
          return json(res, 200, { ok: true });
        }
        if (url === '/api/oficina/caja/retiro') {
          const socio = f.socio in actual.estado.toca ? f.socio : '';
          const mov = { tipo: 'retiro', socio, monto: monto(f.monto) };
          const comp = String(f.comprobante || '');
          if (comp && (!/^data:(application\/pdf|image\/(png|jpeg|webp));base64,[A-Za-z0-9+\/=]+$/.test(comp) || comp.length > 2800000)) return json(res, 400, { error: 'El voucher debe ser PDF o imagen de menos de 2 MB.' });
          const err = caja.revisar(actual.estado, mov);
          if (err) return json(res, 400, { error: err });
          const nombre = actual.nombres[socio];
          const numero = await siguienteNumero(adm, 'socio');
          const rec = (await client.query(`INSERT INTO oficina_recibos (administracion, numero, tipo, socio, monto, moneda, concepto, metodo, referencia, fecha, periodo, detalle)
            VALUES ($1,$2,'socio',$3,$4,'US$',$5,$6,$7,$8,$9,$10) RETURNING id`,
            [adm, numero, nombre, mov.monto, `Retiro de utilidad · ${nombre}`, texto(f.metodo, 60), texto(f.referencia, 120), fecha, fecha.slice(0, 7),
              JSON.stringify({ caja: true, socio_clave: socio, le_tocaba: actual.estado.disponible[socio], queda: Math.round((actual.estado.disponible[socio] - mov.monto) * 100) / 100,
                utilidad: actual.estado.utilidad, toca: actual.estado.toca[socio], retirado_antes: actual.estado.retiros[socio] || 0, pct: (actual.socios.find(x => x.clave === socio) || {}).pct,
                banco: texto(f.banco, 120), lugar: texto(f.lugar, 200), nota: texto(f.nota, 300) })])).rows[0];
          if (comp) await client.query('UPDATE oficina_recibos SET comprobante = $2, comprobante_nombre = $3 WHERE id = $1', [rec.id, comp, texto(f.comprobante_nombre, 200)]);
          await client.query(`INSERT INTO caja_movimientos (administracion, fecha, tipo, concepto, monto, socio, recibo_id, usuario) VALUES ($1,$2,'retiro',$3,$4,$5,$6,$7)`,
            [adm, fecha, `Retiro · ${nombre}`, mov.monto, socio, rec.id, quien]);
          await registrar(u, 'caja_retiro', 'recibo', rec.id, '', String(mov.monto), nombre);
          return json(res, 200, { ok: true, recibo_id: rec.id, numero });
        }
        if (url === '/api/oficina/caja/plan') {
          const empresaId = Number(f.empresa_id);
          const e = (await client.query("SELECT id, nombre FROM empresas WHERE id = $1 AND COALESCE(administracion, 'kaizen') = $2", [empresaId, adm])).rows[0];
          if (!e) return json(res, 400, { error: 'Elige el cliente del plan.' });
          const nombre = texto(f.nombre, 120);
          if (!nombre) return json(res, 400, { error: 'Escribe el nombre del plan (ej.: Plan de panel de correo).' });
          const dia = Math.min(31, Math.max(1, Number(f.dia_cobro) || 5));
          const vals = [empresaId, nombre, monto(f.precio_creacion), monto(f.mensualidad), dia, f.activo !== false, texto(f.moneda, 5) || 'US$'];
          let id = Number(f.id) || 0;
          if (id) {
            const r = await client.query('UPDATE oficina_planes SET empresa_id=$1, nombre=$2, precio_creacion=$3, mensualidad=$4, dia_cobro=$5, activo=$6, moneda=$7 WHERE id=$8 RETURNING id', [...vals, id]);
            if (!r.rowCount) return json(res, 404, { error: 'Ese plan ya no existe.' });
          } else id = (await client.query('INSERT INTO oficina_planes (empresa_id, nombre, precio_creacion, mensualidad, dia_cobro, activo, moneda) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id', vals)).rows[0].id;
          // Cobros ya pagados y gastos sin plan que son de este plan.
          for (const pid of (Array.isArray(f.cobros) ? f.cobros : []).map(Number).filter(Boolean)) {
            await client.query('UPDATE oficina_pagos SET plan_id = $1 WHERE id = $2 AND empresa_id = $3 AND plan_id IS NULL', [id, pid, empresaId]);
          }
          for (const mid of (Array.isArray(f.gastos) ? f.gastos : []).map(Number).filter(Boolean)) {
            await client.query("UPDATE caja_movimientos SET plan_id = $1 WHERE id = $2 AND administracion = $3 AND tipo LIKE 'gasto%' AND plan_id IS NULL", [id, mid, adm]);
          }
          if (f.paquete !== undefined) {
            await client.query('UPDATE empresas SET cobro_paquete = $1, dia_paquete = $2 WHERE id = $3', [Boolean(f.paquete), Math.min(31, Math.max(1, Number(f.dia_paquete) || dia)), empresaId]);
          }
          await registrar(u, 'caja_plan', 'plan', id, '', nombre, e.nombre);
          return json(res, 200, { ok: true, id });
        }
        // Cobros del mes según los planes: uno por plan con su día, o uno solo en paquete; los extras van como líneas.
        if (url === '/api/oficina/caja/cobrar-mes') {
          const empresaId = Number(f.empresa_id);
          const e = (await client.query("SELECT id, nombre, cobro_paquete, dia_paquete FROM empresas WHERE id = $1 AND COALESCE(administracion, 'kaizen') = $2", [empresaId, adm])).rows[0];
          if (!e) return json(res, 400, { error: 'Elige el cliente.' });
          const mes = /^\d{4}-\d{2}$/.test(f.mes || '') ? f.mes : hoyLocal().slice(0, 7);
          const nombreMes = new Date(mes + '-15T12:00:00Z').toLocaleDateString('es-DO', { month: 'long', year: 'numeric', timeZone: 'UTC' });
          const planes = (await client.query('SELECT * FROM oficina_planes WHERE empresa_id = $1 AND activo = TRUE AND mensualidad > 0 ORDER BY id', [empresaId])).rows;
          const extras = (Array.isArray(f.extras) ? f.extras : []).map(x => ({ concepto: texto(x.concepto, 150), monto: monto(x.monto) })).filter(x => x.concepto && x.monto > 0).slice(0, 10);
          if (!planes.length && !extras.length) return json(res, 400, { error: 'Este cliente no tiene planes con mensualidad.' });
          // Día de cobro; en un mes más corto (ej. 30 en febrero) cae el último día de ese mes.
          const ultimo = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).getUTCDate();
          const dia = d => `${mes}-${String(Math.min(ultimo, Math.max(1, Number(d) || 5))).padStart(2, '0')}`;
          const ya = async (planId, concepto) => (await client.query("SELECT 1 FROM oficina_pagos WHERE empresa_id = $1 AND TO_CHAR(vence, 'YYYY-MM') = $2 AND (plan_id = $3 OR concepto = $4)", [empresaId, mes, planId, concepto])).rowCount > 0;
          const creados = [];
          const crear = async (concepto, lineas, vence, planId, moneda = 'US$') => {
            const total = Math.round(lineas.reduce((t, l) => t + l.monto, 0) * 100) / 100;
            const r = await client.query('INSERT INTO oficina_pagos (empresa_id, concepto, monto, moneda, vence, plan_id, lineas) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id', [empresaId, concepto, total, moneda, vence, planId, JSON.stringify(lineas)]);
            creados.push({ id: r.rows[0].id, concepto, total, vence });
          };
          const lineaPlan = pl => ({ concepto: `Mensualidad ${nombreMes} · ${pl.nombre}`, monto: Number(pl.mensualidad), plan_id: pl.id });
          if (e.cobro_paquete) {
            const concepto = `Mensualidad ${nombreMes} · paquete`;
            if (await ya(null, concepto)) return json(res, 400, { error: `Ya está creado el cobro de ${nombreMes}.` });
            const monedas = [...new Set(planes.map(pl => pl.moneda || 'US$'))];
            if (monedas.length > 1) return json(res, 400, { error: `Los programas de este cliente están en varias monedas (${monedas.join(', ')}): en paquete deben tener la misma.` });
            await crear(concepto, [...planes.map(lineaPlan), ...extras], dia(e.dia_paquete), planes.length === 1 ? planes[0].id : null, monedas[0] || 'US$');
          } else {
            for (const pl of planes) {
              const l = lineaPlan(pl);
              if (await ya(pl.id, l.concepto)) continue;
              await crear(l.concepto, [l, ...(pl === planes[0] ? extras : [])], dia(pl.dia_cobro), pl.id, pl.moneda || 'US$');
            }
            if (!planes.length && extras.length) await crear(`Extras ${nombreMes}`, extras, dia(5), null);
            if (!creados.length) return json(res, 400, { error: `Ya están creados los cobros de ${nombreMes}.` });
          }
          await registrar(u, 'caja_cobrar_mes', 'empresa', empresaId, '', mes, creados.map(c => c.concepto).join(' | '));
          return json(res, 200, { ok: true, creados });
        }
        // Cambiar el grupo de un gasto (creación, mensual, del negocio) o el programa al que se carga.
        if (url === '/api/oficina/caja/clasificar') {
          const m = (await client.query("SELECT * FROM caja_movimientos WHERE id = $1 AND administracion = $2 AND tipo LIKE 'gasto%'", [Number(f.id), adm])).rows[0];
          if (!m) return json(res, 404, { error: 'Ese gasto no existe.' });
          const tipo = ['gasto_creacion', 'gasto_mensual', 'gasto_negocio'].includes(f.tipo) ? f.tipo : m.tipo;
          let plan = f.plan_id === undefined ? m.plan_id : (Number(f.plan_id) || null);
          if (plan && !(await client.query("SELECT 1 FROM oficina_planes pl JOIN empresas e ON e.id = pl.empresa_id WHERE pl.id = $1 AND COALESCE(e.administracion, 'kaizen') = $2", [plan, adm])).rowCount) plan = null;
          await client.query("UPDATE caja_movimientos SET tipo = $2, plan_id = $3, detalle = detalle || $4::jsonb WHERE id = $1", [m.id, tipo, plan, JSON.stringify({ ...(tipo !== m.tipo ? { tipo_manual: true } : {}), ...(plan !== m.plan_id ? { plan_manual: true } : {}) })]);
          await registrar(u, 'caja_clasificar', 'caja', m.id, m.tipo, tipo, m.concepto);
          return json(res, 200, { ok: true });
        }
        if (url === '/api/oficina/caja/editar') {
          const m = (await client.query("SELECT *, TO_CHAR(fecha, 'YYYY-MM-DD') AS f FROM caja_movimientos WHERE id = $1 AND administracion = $2", [Number(f.id), adm])).rows[0];
          if (!m) return json(res, 404, { error: 'Ese movimiento no existe.' });
          if (m.tipo === 'entrada') return json(res, 400, { error: 'Las entradas vienen de los cobros: se corrigen en Clientes (el cobro y su recibo).' });
          const borrar = !!f.borrar;
          const nuevo = { concepto: f.concepto !== undefined ? texto(f.concepto, 200) : null, monto: f.monto !== undefined ? monto(f.monto) : null, fecha: fechaValida(f.fecha) ? f.fecha : null };
          if (!borrar && nuevo.monto !== null && !(nuevo.monto > 0)) return json(res, 400, { error: 'El monto debe ser mayor que 0.' });
          if (!borrar && nuevo.concepto === '') return json(res, 400, { error: 'Escribe el nombre del gasto.' });
          if (m.origen === 'creacion') {
            // Se cambia en Creación de sistema; la caja lo toma de allá.
            if (borrar) await client.query('DELETE FROM oficina_proyecto_gastos WHERE id = $1', [m.origen_id]);
            else await client.query(`UPDATE oficina_proyecto_gastos SET concepto = COALESCE($2, concepto), monto = COALESCE($3, monto), fecha = COALESCE($4::date, fecha) WHERE id = $1`,
              [m.origen_id, nuevo.concepto ? nuevo.concepto.replace(/ · [^·]+$/, '') : null, nuevo.monto, nuevo.fecha]);
          } else if (m.origen && m.origen.startsWith('negocio:')) {
            const vence = m.origen.slice(8);
            const g = (await client.query('SELECT id, frecuencia FROM oficina_gastos WHERE id = $1', [m.origen_id])).rows[0];
            if (!g) return json(res, 404, { error: 'Ese gasto ya no existe en Gastos del negocio.' });
            const pagado = (await client.query('SELECT 1 FROM oficina_gastos_pagados WHERE gasto_id = $1 AND vence = $2', [g.id, vence])).rowCount;
            if (borrar) {
              if (pagado) await client.query('DELETE FROM oficina_gastos_pagados WHERE gasto_id = $1 AND vence = $2', [g.id, vence]);
              else await client.query('UPDATE oficina_gastos SET activo = FALSE WHERE id = $1', [g.id]);
            } else {
              if (nuevo.concepto) await client.query('UPDATE oficina_gastos SET nombre = $2 WHERE id = $1', [g.id, nuevo.concepto.replace(/ \(parte de la plataforma\)$/, '')]);
              if (pagado) {
                if (nuevo.monto !== null) await client.query('UPDATE oficina_gastos_pagados SET monto = $3 WHERE gasto_id = $1 AND vence = $2', [g.id, vence, nuevo.monto]);
                if (nuevo.fecha && nuevo.fecha !== vence) await client.query('UPDATE oficina_gastos_pagados SET vence = $3 WHERE gasto_id = $1 AND vence = $2', [g.id, vence, nuevo.fecha]);
              } else await client.query('UPDATE oficina_gastos SET monto = COALESCE($2, monto), fecha = COALESCE($3::date, fecha) WHERE id = $1', [g.id, nuevo.monto, nuevo.fecha]);
            }
          } else if (borrar) {
            await client.query('DELETE FROM caja_movimientos WHERE id = $1', [m.id]);
            if (m.recibo_id) await client.query("UPDATE oficina_recibos SET detalle = detalle || '{\"anulado\": true}'::jsonb, concepto = concepto || ' (ANULADO)' WHERE id = $1 AND concepto NOT LIKE '%(ANULADO)'", [m.recibo_id]);
          } else {
            if (m.tipo === 'retiro' && nuevo.monto !== null && nuevo.monto !== Number(m.monto)) {
              const err = caja.revisar({ ...actual.estado, puedeRetirar: { ...actual.estado.puedeRetirar, [m.socio]: Math.round((actual.estado.puedeRetirar[m.socio] + Number(m.monto)) * 100) / 100 }, debe: { ...actual.estado.debe, [m.socio]: 0 } }, { tipo: 'retiro', socio: m.socio, monto: nuevo.monto });
              if (err) return json(res, 400, { error: err });
            }
            await client.query('UPDATE caja_movimientos SET concepto = COALESCE($2, concepto), monto = COALESCE($3, monto), fecha = COALESCE($4::date, fecha) WHERE id = $1', [m.id, nuevo.concepto, nuevo.monto, nuevo.fecha]);
            if (m.recibo_id && (nuevo.monto !== null || nuevo.fecha)) await client.query('UPDATE oficina_recibos SET monto = COALESCE($2, monto), fecha = COALESCE($3::date, fecha) WHERE id = $1', [m.recibo_id, nuevo.monto, nuevo.fecha]);
          }
          await registrar(u, borrar ? 'caja_borrar' : 'caja_editar', 'caja', m.id, `${m.concepto} ${m.monto} ${m.f}`, borrar ? '' : JSON.stringify(nuevo), m.origen || 'manual');
          return json(res, 200, { ok: true });
        }
        // Un gasto que se paga cada mes (Claude el 13, el servidor, contador o abogado): se marca una vez como fijo.
        // Desde el mes siguiente Oficina avisa en su día y, al confirmarlo con el monto real, entra a la caja.
        if (url === '/api/oficina/caja/fijo') {
          const m = (await client.query("SELECT *, TO_CHAR(fecha, 'YYYY-MM-DD') AS f FROM caja_movimientos WHERE id = $1 AND administracion = $2 AND tipo LIKE 'gasto%'", [Number(f.id), adm])).rows[0];
          if (!m) return json(res, 404, { error: 'Ese gasto no existe.' });
          if ((m.detalle || {}).fijo_id) return json(res, 400, { error: 'Ese gasto ya es fijo mensual.' });
          const dia = Math.min(31, Math.max(1, Number(f.dia) || Number(m.f.slice(8, 10))));
          const nombre = texto(f.nombre, 200) || m.concepto.replace(/ · [^·]+$/, '');
          const tipo = m.tipo === 'gasto_negocio' ? 'gasto_negocio' : 'gasto_mensual';
          const g = (await client.query(`INSERT INTO oficina_gastos (nombre, categoria, monto, moneda, frecuencia, dia, administracion, caja_tipo, desde, nota)
            VALUES ($1, 'otro', $2, 'US$', 'mensual', $3, $4, $5, $6::date + 1, $7) RETURNING id`,
            [nombre, f.monto !== undefined ? monto(f.monto) : m.monto, dia, adm, tipo, m.f, 'Fijo mensual desde Gastos de la caja'])).rows[0];
          await client.query("UPDATE caja_movimientos SET detalle = detalle || $2::jsonb WHERE id = $1", [m.id, JSON.stringify({ fijo_id: g.id })]);
          await registrar(u, 'caja_fijo', 'gasto', g.id, '', `día ${dia}`, nombre);
          return json(res, 200, { ok: true, gasto_id: g.id });
        }
        if (url === '/api/oficina/caja/deshacer') {
          // Solo el último movimiento hecho a mano (gasto, reparto o retiro), para que las cuentas siempre cuadren.
          const ult = (await client.query("SELECT * FROM caja_movimientos WHERE administracion = $1 AND tipo <> 'entrada' AND detalle->>'origen' IS NULL ORDER BY id DESC LIMIT 1", [adm])).rows[0];
          if (!ult || ult.id !== Number(f.id)) return json(res, 400, { error: 'Solo se puede deshacer el último movimiento que se anotó a mano.' });
          await client.query('DELETE FROM caja_movimientos WHERE id = $1', [ult.id]);
          if (ult.recibo_id) await client.query("UPDATE oficina_recibos SET detalle = detalle || '{\"anulado\": true}'::jsonb, concepto = concepto || ' (ANULADO)' WHERE id = $1", [ult.recibo_id]);
          await registrar(u, 'caja_deshacer', 'caja', ult.id, ult.tipo, String(ult.monto), ult.concepto);
          return json(res, 200, { ok: true });
        }
        return json(res, 404, { error: 'No encontrado.' });
      }
      // Retiro de utilidades del socio: lo que le toca en el mes menos lo que ya retiró.
      if (req.method === 'GET' && url === '/api/oficina/socio/disponible') {
        const clave = ADMINISTRACIONES.includes(p.get('administracion')) ? p.get('administracion') : null;
        if (!clave) return json(res, 400, { error: 'Administración no válida.' });
        if (!puedeAdmin(u, permisos, clave)) return json(res, 403, { error: 'No tienes acceso a esta administración.' });
        const mes = /^\d{4}-\d{2}$/.test(p.get('mes') || '') ? p.get('mes') : hoyLocal().slice(0, 7);
        return json(res, 200, await disponibleSocio(clave, mes));
      }
      if (req.method === 'POST' && url === '/api/oficina/recibo/socio') {
        const f = await leerCuerpo(req);
        const clave = ADMINISTRACIONES.includes(f.administracion) ? f.administracion : null;
        if (!clave) return json(res, 400, { error: 'Administración no válida.' });
        if (!puedeAdmin(u, permisos, clave)) return json(res, 403, { error: 'No tienes acceso a esta administración.' });
        const mes = /^\d{4}-\d{2}$/.test(f.mes || '') ? f.mes : hoyLocal().slice(0, 7);
        const d = await disponibleSocio(clave, mes);
        const cantidad = f.monto === undefined || f.monto === null || f.monto === '' ? d.disponible : monto(f.monto);
        if (!(cantidad > 0)) return json(res, 400, { error: 'El monto del retiro debe ser mayor que 0.' });
        const descuentos = (Array.isArray(f.descuentos) ? f.descuentos : []).map(x => ({ nombre: texto(x.nombre, 80) || 'Descuento', monto: monto(x.monto) })).filter(x => x.monto > 0).slice(0, 10);
        const totalDescuentos = Math.round(descuentos.reduce((t, x) => t + x.monto, 0) * 100) / 100;
        if (totalDescuentos > cantidad) return json(res, 400, { error: 'Los descuentos son más que el monto del retiro.' });
        const recibe = Math.round((cantidad - totalDescuentos) * 100) / 100;
        const fecha = fechaValida(f.fecha) ? f.fecha : hoyLocal();
        const numero = await siguienteNumero(clave, 'socio');
        const ins = (await client.query(`INSERT INTO oficina_recibos (administracion, numero, tipo, socio, monto, moneda, concepto, metodo, referencia, fecha, periodo, detalle)
          VALUES ($1,$2,'socio',$3,$4,'US$',$5,$6,$7,$8,$9,$10) RETURNING id`,
          [clave, numero, d.socio || 'Socio', cantidad, `Adelanto de utilidades · ${mes}`, texto(f.metodo, 60), texto(f.referencia, 120), fecha, mes,
            JSON.stringify({ utilidad: d.utilidad, pct: d.pct, participacion: d.participacion, retirado_antes: d.retirado, disponible_antes: d.disponible, nota: texto(f.nota, 300), descuentos, total_descuentos: totalDescuentos, recibe })])).rows[0];
        await registrar(u, 'recibo_socio', 'recibo', ins.id, '', String(cantidad), mes);
        return json(res, 200, { ok: true, recibo_id: ins.id, numero, queda_negativo: cantidad > d.disponible ? Math.round((cantidad - d.disponible) * 100) / 100 : 0 });
      }
      if (req.method === 'POST' && url === '/api/oficina/administracion/guardar') {
        if (u.grupo !== 'Programador' && !(permisos || {}).oficina_gastos_editar) return json(res, 403, { error: 'Puedes ver los datos, pero no cambiarlos.' });
        const f = await leerCuerpo(req);
        if (!ADMINISTRACIONES.includes(f.clave)) return json(res, 400, { error: 'Administración no válida.' });
        const logo = f.logo == null ? null : String(f.logo);
        if (logo && !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(logo)) return json(res, 400, { error: 'El logo debe ser una imagen PNG, JPG o WEBP.' });
        if (logo && logo.length > 200000) return json(res, 400, { error: 'El logo pesa demasiado. Usa una imagen de menos de 150 KB.' });
        const pct = f.socio_porcentaje === '' || f.socio_porcentaje == null ? null : Math.min(100, Math.max(0, Number(f.socio_porcentaje) || 0));
        await client.query('UPDATE oficina_administraciones SET nombre=$2, legal=$3, documento=$4, direccion=$5, correo=$6, telefono=$7, web=$8, logo=COALESCE($9, logo), socio_nombre=$10, socio_documento=$11, socio_porcentaje=$12, etiqueta_mia=COALESCE($13, etiqueta_mia), etiqueta_socio=COALESCE($14, etiqueta_socio), actualizado=NOW() WHERE clave=$1',
          [f.clave, texto(f.nombre, 120), texto(f.legal, 160), texto(f.documento, 60), texto(f.direccion, 300), texto(f.correo, 120), texto(f.telefono, 40), texto(f.web, 160), logo,
           texto(f.socio_nombre, 120), texto(f.socio_documento, 60), pct, f.etiqueta_mia === undefined ? null : (texto(f.etiqueta_mia, 40) || 'Mi parte'), f.etiqueta_socio === undefined ? null : (texto(f.etiqueta_socio, 40) || 'Parte del socio')]);
        await registrar(u, 'administracion_guardar', 'administracion', f.clave, '', '', texto(f.nombre, 120));
        return json(res, 200, { ok: true });
      }
      if (req.method === 'POST' && url === '/api/oficina/administracion/empresa') {
        if (u.grupo !== 'Programador' && !(permisos || {}).oficina_gastos_editar) return json(res, 403, { error: 'No puedes cambiar esto.' });
        const f = await leerCuerpo(req);
        if (!ADMINISTRACIONES.includes(f.administracion)) return json(res, 400, { error: 'Administración no válida.' });
        const r = await client.query('UPDATE empresas SET administracion = $1 WHERE id = $2', [f.administracion, Number(f.empresa_id)]);
        if (!r.rowCount) return json(res, 404, { error: 'Empresa no encontrada.' });
        await registrar(u, 'administracion_empresa', 'empresa', Number(f.empresa_id), '', f.administracion, '');
        return json(res, 200, { ok: true });
      }

      const g = url.match(/^\/api\/oficina\/(guardar|borrar)\/(pagos|gastos|eventos|enlaces|automatizaciones)$/);
      if (g && req.method === 'POST' && g[2] === 'gastos' && u.grupo !== 'Programador' && !(permisos || {}).oficina_gastos_editar) {
        return json(res, 403, { error: 'Puedes ver los gastos, pero no cambiarlos.' });
      }
      if (g && req.method === 'POST') {
        const f = await leerCuerpo(req);
        if (g[1] === 'guardar') {
          await guardar(g[2], f);
          await registrar(u, 'oficina_guardar', g[2], f.id || 'nuevo', '', '', texto(f.concepto || f.nombre || f.titulo, 120));
        } else {
          let detalle = '';
          if (g[2] === 'pagos') {
            // Antes de borrar, se guarda qué cobro era (la auditoría necesita concepto y monto).
            const c = (await client.query('SELECT empresa_id, concepto, monto, moneda, vence, pagado_el, auto_mes FROM oficina_pagos WHERE id = $1', [Number(f.id)])).rows[0];
            if (!c) return json(res, 404, { error: 'Ese cobro ya no existe.' });
            detalle = `${c.concepto} · ${c.moneda} ${c.monto} · vence ${String(c.vence).slice(0, 10)} · ${c.pagado_el ? 'pagado' : 'pendiente'}`;
            // Si es una mensualidad automática, se recuerda que se borró para que no vuelva a crearse.
            if (c.auto_mes && c.empresa_id) await client.query('INSERT INTO oficina_cobros_borrados (empresa_id, auto_mes) VALUES ($1, $2) ON CONFLICT DO NOTHING', [c.empresa_id, c.auto_mes]);
          }
          await client.query(`DELETE FROM oficina_${g[2]} WHERE id = $1`, [Number(f.id)]);
          await registrar(u, 'oficina_borrar', g[2], f.id, detalle, '', detalle);
        }
        return json(res, 200, { ok: true });
      }

      if (req.method === 'GET' && url === '/api/oficina/diseno') {
        const r = (await client.query('SELECT diseno FROM oficina_diseno WHERE usuario = $1', [u.usuario])).rows[0];
        return json(res, 200, { diseno: r ? r.diseno : null });
      }
      if (req.method === 'POST' && url === '/api/oficina/diseno') {
        const f = await leerCuerpo(req);
        const limpio = limpiarDisenoOficina(f.diseno);
        if (!limpio) return json(res, 400, { error: 'El diseño no es válido.' });
        await client.query(`INSERT INTO oficina_diseno (usuario, diseno, actualizado) VALUES ($1, $2::jsonb, NOW())
          ON CONFLICT (usuario) DO UPDATE SET diseno = EXCLUDED.diseno, actualizado = NOW()`, [u.usuario, JSON.stringify(limpio)]);
        return json(res, 200, { ok: true });
      }
      if (req.method === 'POST' && url === '/api/oficina/evento-hecho') {
        const f = await leerCuerpo(req);
        await client.query('UPDATE oficina_eventos SET hecho = $1 WHERE id = $2', [Boolean(f.hecho), Number(f.id)]);
        return json(res, 200, { ok: true });
      }

      if (req.method === 'POST' && url === '/api/oficina/pagado') {
        const f = await leerCuerpo(req);
        const pago = (await client.query("SELECT *, TO_CHAR(vence, 'YYYY-MM-DD') AS vence FROM oficina_pagos WHERE id = $1", [Number(f.id)])).rows[0];
        if (!pago) return json(res, 404, { error: 'Cobro no encontrado.' });
        if (f.deshacer) {
          await client.query("UPDATE oficina_pagos SET pagado_el = NULL, forma = '' WHERE id = $1", [pago.id]);
          await registrar(u, 'oficina_pago_deshecho', 'pago', pago.id, '', '', pago.concepto);
          return json(res, 200, { ok: true });
        }
        const fecha = fechaValida(f.fecha) ? f.fecha : hoyLocal();
        const comp = String(f.comprobante || '');
        if (!comp) return json(res, 400, { error: 'Sube el voucher del pago (PDF o imagen). Sin voucher no se registra el pago.' });
        if (!/^data:(application\/pdf|image\/(png|jpeg|webp));base64,[A-Za-z0-9+\/=]+$/.test(comp)) return json(res, 400, { error: 'El voucher debe ser PDF, PNG, JPG o WEBP.' });
        if (comp.length > 2800000) return json(res, 400, { error: 'El voucher pesa más de 2 MB.' });
        const usd = pago.moneda === 'US$' ? null : monto(f.recibido_usd);
        if (pago.moneda !== 'US$' && !(usd > 0)) return json(res, 400, { error: `Este cobro es en ${pago.moneda}: escribe cuánto llegó en US$.` });
        await client.query('UPDATE oficina_pagos SET pagado_el = $1, forma = $2, comprobante = $4, comprobante_nombre = $5, referencia = $6, recibido_usd = $7 WHERE id = $3',
          [fecha, texto(f.forma, 60), pago.id, comp, texto(f.comprobante_nombre, 200), texto(f.referencia, 120), usd]);
        // Todo cobro pagado lleva su recibo al cliente.
        const recibo = await reciboDeCobro(pago.id);
        // Si es la mensualidad automática, el panel del cliente también la da por pagada y quita el aviso.
        const avisoQuitado = await mensualidadAlPanel(pago);
        await registrar(u, 'oficina_pago_recibido', 'pago', pago.id, '', fecha, `${pago.concepto} · ${pago.moneda} ${pago.monto}`);
        return json(res, 200, { ok: true, avisoQuitado, recibo_id: recibo.id });
      }

      const ce = url.match(/^\/api\/oficina\/empresa\/(\d+)$/);
      if (ce && req.method === 'POST') {
        const f = await leerCuerpo(req);
        const e = await A.empresa(ce[1]);
        const clave = f.ia_clave === null ? '' : texto(f.ia_clave, 200);
        await client.query(`UPDATE empresas SET plan = $1, contacto = $2, telefono = $3, correo_contacto = $4, notas = $5,
          ia_clave = CASE WHEN $6 = '__borrar__' THEN '' WHEN $6 = '' THEN ia_clave ELSE $6 END WHERE id = $7`,
          [texto(f.plan, 60), texto(f.contacto, 100), texto(f.telefono, 40), texto(f.correo_contacto, 120), texto(f.notas, 2000), f.borrarClave ? '__borrar__' : clave, e.id]);
        cacheClaves.clear();
        await registrar(u, 'oficina_editar_cliente', 'empresa', e.slug, '', '', clave ? 'con clave de IA nueva' : '');
        // Claves que se mandan a la base del panel del cliente (ahí las usa el panel): n8n y OpenRouter.
        const empujar = (nombre, valor) => A.conEmpresa(e, async db => {
          await db.query("CREATE TABLE IF NOT EXISTS zentralia_ajustes (clave TEXT PRIMARY KEY, valor TEXT NOT NULL DEFAULT '')");
          await db.query('INSERT INTO zentralia_ajustes (clave, valor) VALUES ($1, $2) ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor', [nombre, valor]);
        });
        const avisos = [];
        if (f.borrarN8n || texto(f.n8n_clave || '', 300)) {
          const valor = f.borrarN8n ? '' : texto(f.n8n_clave, 300);
          await client.query('UPDATE empresas SET n8n_clave = $1 WHERE id = $2', [valor, e.id]);
          try { await empujar('n8n_clave', valor); await registrar(u, 'oficina_editar_cliente', 'empresa', e.slug, '', '', valor ? 'clave de n8n guardada' : 'clave de n8n quitada'); }
          catch (err) { avisos.push('clave de n8n: ' + err.message); }
        }
        if (f.borrarClave || clave) {
          const valor = f.borrarClave ? '' : clave;
          try { await empujar('ia_clave', valor); await registrar(u, 'oficina_editar_cliente', 'empresa', e.slug, '', '', valor ? 'clave de OpenRouter enviada al panel' : 'clave de OpenRouter quitada del panel'); }
          catch (err) { avisos.push('clave de OpenRouter: ' + err.message); }
        }
        // Correo para leer (Yahoo u otro IMAP): se guarda aquí y el panel del cliente lo lee como un buzón más.
        if (f.borrarCorreo || texto(f.correo_usuario || '', 120)) {
          const usuario = f.borrarCorreo ? '' : texto(f.correo_usuario, 120).trim();
          const host = f.borrarCorreo ? '' : (texto(f.correo_host || '', 120).trim() || 'imap.mail.yahoo.com');
          const clave = f.borrarCorreo ? '' : (f.correo_clave ? texto(f.correo_clave, 200) : (e.correo_clave || ''));
          await client.query('UPDATE empresas SET correo_lectura = $1, correo_host = $2, correo_clave = $3 WHERE id = $4', [usuario, host, clave, e.id]);
          const valor = usuario && clave ? JSON.stringify({ buzon: usuario, imap: { host, puerto: 993, usuario, clave } }) : '';
          try { await empujar('imap_cuenta', valor); await registrar(u, 'oficina_editar_cliente', 'empresa', e.slug, '', '', valor ? 'correo de lectura guardado' : 'correo de lectura quitado'); }
          catch (err) { avisos.push('correo de lectura: ' + err.message); }
        }
        const aviso = avisos.length ? 'Guardado en Oficina, pero no se pudo enviar al panel del cliente (¿está encendido?): ' + avisos.join('; ') : '';
        return json(res, 200, { ok: true, aviso });
      }

      if (url === '/api/oficina/ingresos' || url.startsWith('/api/oficina/ingresos/')) return await ingresos.manejar(req, res, url, u, { json, leerCuerpo, puedeAdmin, permisos });
      // ---------- Catálogo de programas ----------
      if (req.method === 'GET' && url === '/api/oficina/programas') {
        const programas = (await client.query('SELECT * FROM oficina_programas ORDER BY orden, lower(nombre)')).rows.map(x => ({ ...x, precio_creacion: Number(x.precio_creacion), precio_mensual: Number(x.precio_mensual) }));
        const uso = {};
        for (const e of (await client.query("SELECT programas FROM empresas WHERE jsonb_array_length(COALESCE(programas, '[]'::jsonb)) > 0")).rows) for (const x of e.programas || []) uso[x.clave] = (uso[x.clave] || 0) + 1;
        return json(res, 200, { programas: programas.map(x => ({ ...x, empresas: uso[x.clave] || 0 })), configura: CONFIGURA_OK });
      }
      if (req.method === 'POST' && (url === '/api/oficina/programas/guardar' || url === '/api/oficina/programas/borrar')) {
        if (u.grupo !== 'Programador') return json(res, 403, { error: 'Solo el Programador cambia el catálogo de programas.' });
        const f = await leerCuerpo(req);
        if (url.endsWith('/borrar')) {
          const clave = texto(f.clave, 40);
          const usa = (await client.query("SELECT nombre FROM empresas WHERE programas @> $1::jsonb", [JSON.stringify([{ clave }])])).rows.map(x => x.nombre);
          if (usa.length) return json(res, 400, { error: 'No se puede borrar: lo usan ' + usa.join(', ') + '. Puedes desactivarlo para que no salga al crear empresas.' });
          await client.query('DELETE FROM oficina_programas WHERE clave = $1', [clave]);
          await registrar(u, 'programa_borrado', 'programa', clave, '', '', '');
          return json(res, 200, { ok: true });
        }
        const nombre = texto(f.nombre, 120).trim();
        if (!nombre) return json(res, 400, { error: 'Escribe el nombre del programa.' });
        let clave = texto(f.clave, 40).trim();
        if (!clave) {
          clave = nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'programa';
          const base = clave; let n = 2;
          while ((await client.query('SELECT 1 FROM oficina_programas WHERE clave = $1', [clave])).rowCount) clave = base + '-' + n++;
        }
        const lista = (v, ok) => (Array.isArray(v) ? v : []).map(x => texto(x, 40)).filter(x => !ok || ok.includes(x));
        const claves = (await client.query('SELECT clave FROM oficina_programas')).rows.map(x => x.clave);
        await client.query(`INSERT INTO oficina_programas (clave, nombre, icono, descripcion, precio_creacion, precio_mensual, moneda, requiere, configura, activo, orden)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
          ON CONFLICT (clave) DO UPDATE SET nombre = EXCLUDED.nombre, icono = EXCLUDED.icono, descripcion = EXCLUDED.descripcion, precio_creacion = EXCLUDED.precio_creacion,
            precio_mensual = EXCLUDED.precio_mensual, moneda = EXCLUDED.moneda, requiere = EXCLUDED.requiere, configura = EXCLUDED.configura, activo = EXCLUDED.activo, orden = EXCLUDED.orden`,
          [clave, nombre, texto(f.icono, 8) || '📦', texto(f.descripcion, 400), Math.max(0, monto(f.precio_creacion)), Math.max(0, monto(f.precio_mensual)), texto(f.moneda, 5) || 'US$',
            JSON.stringify(lista(f.requiere, claves).filter(x => x !== clave)), JSON.stringify(lista(f.configura, CONFIGURA_OK)), f.activo !== false, Math.max(0, Math.min(9999, Number(f.orden) || 100))]);
        await registrar(u, 'programa_guardado', 'programa', clave, '', nombre, '');
        return json(res, 200, { ok: true, clave });
      }
      // Programas que compró una empresa (con su precio para ella), su tipo de negocio y cómo usa la IA.
      if (req.method === 'POST' && url === '/api/oficina/empresa-programas') {
        if (u.grupo !== 'Programador') return json(res, 403, { error: 'Solo el Programador cambia los programas de una empresa.' });
        const f = await leerCuerpo(req);
        const e = await A.empresa(f.empresa_id);
        const catalogo = new Map((await client.query('SELECT * FROM oficina_programas')).rows.map(x => [x.clave, x]));
        const programas = (Array.isArray(f.programas) ? f.programas : []).filter(x => x && catalogo.has(String(x.clave))).slice(0, 30).map(x => {
          const c = catalogo.get(String(x.clave));
          return { clave: c.clave, nombre: c.nombre, precio_creacion: x.precio_creacion === undefined ? Number(c.precio_creacion) : Math.max(0, monto(x.precio_creacion)),
            precio_mensual: x.precio_mensual === undefined ? Number(c.precio_mensual) : Math.max(0, monto(x.precio_mensual)), moneda: texto(x.moneda, 5) || c.moneda || 'US$' };
        });
        const falta = programas.flatMap(x => (catalogo.get(x.clave).requiere || []).filter(r => !programas.some(y => y.clave === r)).map(r => `${x.nombre} necesita ${(catalogo.get(r) || { nombre: r }).nombre}`));
        if (falta.length) return json(res, 400, { error: falta.join(' · ') });
        const ia = f.ia_cfg || {};
        const iaCfg = { paga: ia.paga === 'empresa' ? 'empresa' : 'kaizen', tope: Math.max(0, Math.min(100000, monto(ia.tope))),
          usos: Object.fromEntries(['chatbot', 'imagenes', 'contable', 'automatizacion'].map(k => [k, Boolean((ia.usos || {})[k])])) };
        await client.query('UPDATE empresas SET programas = $1, rubro = $2, ia_cfg = $3 WHERE id = $4', [JSON.stringify(programas), texto(f.rubro, 60), JSON.stringify(iaCfg), e.id]);
        await registrar(u, 'empresa_programas', 'empresa', e.slug, '', programas.map(x => x.nombre).join(', '), '');
        return json(res, 200, { ok: true, programas, ia_cfg: iaCfg });
      }
      // Correo de lectura (Yahoo u otro IMAP) de cada empresa: ahora se configura en Herramientas → 🧠 Asistente (solo Programador).
      if (url === '/api/oficina/correo-lectura') {
        if (u.grupo !== 'Programador') return json(res, 403, { error: 'Solo el Programador configura el correo de lectura.' });
        if (req.method === 'GET') {
          const e = await A.empresa(p.get('empresa'));
          return json(res, 200, { correo_lectura: e.correo_lectura || '', correo_host: e.correo_host || 'imap.mail.yahoo.com', tieneCorreo: Boolean(e.correo_clave) });
        }
        const f = await leerCuerpo(req);
        const e = await A.empresa(f.empresa_id);
        const usuario = f.borrar ? '' : texto(f.correo_usuario || '', 120).trim();
        if (!f.borrar && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(usuario)) return json(res, 400, { error: 'Escribe el correo completo (ej.: nombre@yahoo.com).' });
        const host = f.borrar ? '' : (texto(f.correo_host || '', 120).trim() || 'imap.mail.yahoo.com');
        if (host && !/^[a-z0-9.-]+$/i.test(host)) return json(res, 400, { error: 'El servidor IMAP no es válido (ej.: imap.mail.yahoo.com).' });
        const clave = f.borrar ? '' : (f.correo_clave ? texto(f.correo_clave, 200) : (e.correo_clave || ''));
        if (!f.borrar && !clave) return json(res, 400, { error: 'Falta la contraseña de aplicación del correo.' });
        await client.query('UPDATE empresas SET correo_lectura = $1, correo_host = $2, correo_clave = $3 WHERE id = $4', [usuario, host, clave, e.id]);
        const valor = usuario && clave ? JSON.stringify({ buzon: usuario, imap: { host, puerto: 993, usuario, clave } }) : '';
        let aviso = '';
        try {
          await A.conEmpresa(e, async db => {
            await db.query("CREATE TABLE IF NOT EXISTS zentralia_ajustes (clave TEXT PRIMARY KEY, valor TEXT NOT NULL DEFAULT '')");
            await db.query('INSERT INTO zentralia_ajustes (clave, valor) VALUES ($1, $2) ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor', ['imap_cuenta', valor]);
          });
        } catch (err) { aviso = 'Guardado en Oficina, pero no se pudo enviar al panel de la empresa (¿está encendido?): ' + err.message; }
        await registrar(u, 'oficina_editar_cliente', 'empresa', e.slug, '', '', valor ? 'correo de lectura guardado' : 'correo de lectura quitado');
        return json(res, 200, { ok: true, aviso });
      }
      if (req.method === 'GET' && url === '/api/oficina/chat/contactos') {
        return json(res, 200, { empresas: await contactosConPanelCliente() });
      }
      if (req.method === 'GET' && url === '/api/oficina/chat/mensajes' && p.get('con') === CLIENTE) {
        const slug = await slugPanelCliente(p.get('empresa'));
        if (!slug || !A.puente) return json(res, 404, { error: 'Esa empresa no tiene panel del cliente.' });
        const r = await A.puente.mensajes(slug);
        // Lo que escribe el cliente marca el chat como leído (igual que en Empresas).
        return json(res, 200, { yo: KAIZEN, mensajes: (r.mensajes || []).map(m => ({ id: m.id, de: m.de === 'kaizen' ? KAIZEN : CLIENTE, texto: m.texto + (m.archivo_nombre ? ` 📎 ${m.archivo_nombre}` : ''), fecha: m.creado, tieneImagen: false })) });
      }
      if (req.method === 'GET' && url === '/api/oficina/chat/mensajes') {
        const e = await A.empresa(p.get('empresa'));
        const con = texto(p.get('con'), 50);
        const r = await A.conEmpresa(e, async db => {
          const yo = await programadorDe(db);
          if (!yo) return { error: 'Esa empresa no tiene un usuario Programador para chatear.' };
          await prepararChat(e, db);
          await db.query('UPDATE mensajes SET leido = TRUE WHERE de = $1 AND para = $2 AND leido = FALSE', [con, yo.usuario]);
          const m = (await db.query(`SELECT id, de, para, texto, fecha, (imagen IS NOT NULL) AS "tieneImagen", (audio IS NOT NULL) AS "tieneAudio", COALESCE(audio_seg, 0) AS "audioSeg", (archivo IS NOT NULL) AS "tieneArchivo", archivo_nombre AS "archivoNombre" FROM (
              SELECT * FROM mensajes WHERE (de = $1 AND para = $2) OR (de = $2 AND para = $1) ORDER BY fecha DESC, id DESC LIMIT 100) t
            ORDER BY fecha, id`, [yo.usuario, con])).rows;
          return { yo: yo.usuario, mensajes: m };
        });
        if (r.error) return json(res, 400, r);
        return json(res, 200, r);
      }
      // Foto, nota de voz o documento de un mensaje del chat (se lee de la base del negocio).
      if (req.method === 'GET' && url === '/api/oficina/chat/adjunto') {
        const e = await A.empresa(p.get('empresa'));
        const tipo = ['imagen', 'audio', 'archivo'].includes(p.get('tipo')) ? p.get('tipo') : 'imagen';
        const fila = await A.conEmpresa(e, async db => {
          const yo = await programadorDe(db);
          if (!yo) return null;
          await prepararChat(e, db);
          return (await db.query(`SELECT ${tipo} AS dato, archivo_nombre FROM mensajes WHERE id = $1 AND (de = $2 OR para = $2)`, [Number(p.get('id')) || 0, yo.usuario])).rows[0] || null;
        });
        const m = fila && String(fila.dato || '').match(tipo === 'imagen' ? TIPOS_IMG : tipo === 'audio' ? TIPOS_AUDIO : TIPOS_DOC);
        if (!m) return json(res, 404, { error: 'No encontrado' });
        const bytes = Buffer.from(m[2], 'base64');
        const cab = { 'Content-Type': m[1], 'Content-Length': bytes.length, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=3600', 'Accept-Ranges': 'bytes' };
        if (tipo === 'archivo') cab['Content-Disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(fila.archivo_nombre || 'documento')}`;
        const rango = tipo === 'audio' && String(req.headers.range || '').match(/bytes=(\d*)-(\d*)/);
        if (rango) {
          const ini = rango[1] ? Number(rango[1]) : 0, fin = rango[2] ? Math.min(Number(rango[2]), bytes.length - 1) : bytes.length - 1;
          res.writeHead(206, { ...cab, 'Content-Length': fin - ini + 1, 'Content-Range': `bytes ${ini}-${fin}/${bytes.length}` });
          return res.end(bytes.subarray(ini, fin + 1));
        }
        res.writeHead(200, cab);
        return res.end(bytes);
      }
      if (req.method === 'POST' && url === '/api/oficina/chat/enviar') {
        const f = await leerCuerpo(req);
        if (f.para === CLIENTE) {
          if (f.imagen || f.audio || f.archivo) return json(res, 400, { error: 'Al panel del cliente por ahora solo se le manda texto.' });
          const slug = await slugPanelCliente(f.empresa);
          const limpio = texto(f.texto, 1000);
          if (!slug || !A.puente) return json(res, 404, { error: 'Esa empresa no tiene panel del cliente.' });
          if (!limpio) return json(res, 400, { error: 'Escribe el mensaje.' });
          await A.puente.responder(slug, limpio);
          await registrar(u, 'oficina_chat', 'empresa', slug, '', 'panel del cliente', '');
          return json(res, 200, { ok: true });
        }
        const e = await A.empresa(f.empresa);
        const limpio = texto(f.texto, 1000).trim();
        if (f.imagen && !adjuntoValido(f.imagen, TIPOS_IMG, 3000000)) return json(res, 400, { error: 'La imagen debe ser PNG, JPG, WEBP o GIF y pesar menos de 2 MB.' });
        if (f.audio && !adjuntoValido(f.audio, TIPOS_AUDIO, 3500000)) return json(res, 400, { error: 'La nota de voz no es válida o es muy larga.' });
        if (f.archivo && !adjuntoValido(f.archivo, TIPOS_DOC, 14 * 1024 * 1024)) return json(res, 400, { error: 'El documento debe ser PDF, Word, Excel, PowerPoint, texto, CSV o ZIP y pesar menos de 10 MB.' });
        if (!limpio && !f.imagen && !f.audio && !f.archivo) return json(res, 400, { error: 'Escribe el mensaje.' });
        const nombreDoc = f.archivo ? (String(f.archivoNombre || 'documento').replace(/[\\/:*?"<>|\r\n]+/g, ' ').trim().slice(0, 120) || 'documento') : null;
        const r = await A.conEmpresa(e, async db => {
          const yo = await programadorDe(db);
          if (!yo) return { error: 'Esa empresa no tiene un usuario Programador para chatear.' };
          const existe = (await db.query("SELECT 1 FROM usuarios WHERE usuario = $1 AND activo = TRUE AND grupo <> 'Programador'", [texto(f.para, 50)])).rowCount;
          if (!existe) return { error: 'Esa persona ya no existe o está desactivada.' };
          await prepararChat(e, db);
          await db.query('INSERT INTO mensajes (de, para, texto, imagen, audio, audio_seg, archivo, archivo_nombre) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
            [yo.usuario, texto(f.para, 50), limpio, f.imagen || null, f.audio || null, f.audio ? Math.max(0, Math.min(Number(f.audioSeg) || 0, 3600)) : null, f.archivo || null, nombreDoc]);
          return { ok: true };
        });
        if (r.error) return json(res, 400, r);
        await registrar(u, 'oficina_chat', 'empresa', e.slug, '', texto(f.para, 50), '');
        return json(res, 200, r);
      }

      return json(res, 404, { error: 'Ruta no encontrada' });
    } catch (e) {
      return json(res, e.codigo || 500, { error: e.message });
    }
  }

  // Recibo compartido por enlace: copia fija del recibo, sin scripts (página aislada), con un enlace imposible de adivinar.
  async function servirReciboPublico(req, res, url) {
    const token = url.slice(3);
    if (!/^[A-Za-z0-9_-]{30,60}$/.test(token)) { res.writeHead(404); return res.end('No encontrado'); }
    const fila = (await client.query('SELECT html FROM oficina_recibo_enlaces WHERE token = $1', [token]).catch(() => ({ rows: [] }))).rows[0]
      || (await client.query('SELECT html FROM oficina_doc_enlaces WHERE token = $1', [token]).catch(() => ({ rows: [] }))).rows[0];
    if (!fila) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Este recibo no existe o el enlace ya no es válido.'); }
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "sandbox allow-modals; default-src 'none'; img-src data: https:; style-src 'unsafe-inline'; font-src data: https:",
      'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'private, max-age=300'
    });
    return res.end(fila.html);
  }

  return { activo, preparar, manejar, conocimiento, redes, apps, servirReciboPublico, metaVuelta, catalogoImagen };
};
