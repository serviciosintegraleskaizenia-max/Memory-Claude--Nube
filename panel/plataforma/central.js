// © 2026 Kaizen Consulting IA · Zentralia App. Software propietario con licencia de uso: ver LICENCIA.md (no se copia ni se distribuye sin permiso).
// Panel central de Kaizen IA: pestaña Empresas (solo programador, solo si config.central.activo = true).
// Crea empresas nuevas (base de datos propia + su panel en otro puerto), las enciende, pausa y cobra,
// manda anuncios y maneja la demo de ventas con accesos de 48 horas.
//
// Cada empresa:
//   - Base de datos propia (panel_<nombre>) en el mismo PostgreSQL: los datos nunca se mezclan.
//   - Su propio panel (el mismo programa) en su puerto: http://IP-de-la-PC:puerto, o nombre.kaizenia.app en el servidor.
//   - Sus claves (correo, IA) solo en su archivo empresas/<nombre>/config.js. Nunca se vuelven a mostrar.

const fs = require('fs');
const path = require('path');
const os = require('os');
const net = require('net');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { Client } = require('pg');
const bcrypt = require('bcryptjs');
const { MODULOS, TEXTOS_PAGO, etapaPago, hoyLocal } = require('./cuenta');
const { sembrarDemo, GRUPOS } = require('./demo');
const { crearPuente } = require('./puente-cliente');

// Modelo de IA por defecto (el mismo de Somos Viajes). Debe leer imágenes: el motor manda las capturas.
const MODELO_DEFECTO = 'anthropic/claude-haiku-5.5';
const MODELO_VALIDO = /^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._:-]*$/i;
// Si OpenRouter no responde, se ofrecen estos.
const MODELOS_RESPALDO = [
  { id: 'anthropic/claude-haiku-5.5', nombre: 'Anthropic: Claude Haiku 5.5', imagenes: true },
  { id: 'anthropic/claude-sonnet-5.5', nombre: 'Anthropic: Claude Sonnet 5.5', imagenes: true }
];

// Subdominios que no puede usar un cliente: la web de Kaizen IA, tu consola de trabajo y los servicios.
const RESERVADOS = new Set(['admin', 'www', 'api', 'app', 'mail', 'correo', 'central', 'kaizen', 'kaizenia', 'panel', 'chat', 'n8n', 'pruebas',
  'consola', 'oficina', 'hq', 'soporte', 'ayuda', 'pagos', 'pago', 'cotizar', 'tienda', 'blog', 'status', 'estado', 'docs', 'login', 'cuenta', 'clientes', 'ventas']);
const SLUG = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;

// Lo que el socio puede elegir para cada acceso de la demo, y cuánto dura (pedido del dueño, 2 dic).
const MODULOS_DEMO = [
  { clave: 'correo', nombre: 'Panel de correo (reservas)' },
  { clave: 'operaciones', nombre: 'Operaciones' },
  { clave: 'crm', nombre: 'CRM' },
  { clave: 'redes', nombre: 'Redes sociales' }
];
const DIAS_DEMO = [1, 2, 7, 14];
function claveAleatoria(n = 10) {
  // Sin letras que se confunden (0/O, 1/l/I).
  const letras = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.randomBytes(n), b => letras[b % letras.length]).join('');
}

// IP de esta PC en la red de la oficina. Primero 192.168.x.x y 10.x.x.x (WiFi o cable);
// las 172.x.x.x suelen ser redes virtuales de Docker o WSL.
function ipLocal() {
  const todas = [];
  for (const [nombre, lista] of Object.entries(os.networkInterfaces())) {
    for (const x of lista || []) if (x.family === 'IPv4' && !x.internal) todas.push({ nombre, ip: x.address });
  }
  const puntos = x => (/^192\.168\./.test(x.ip) ? 3 : /^10\./.test(x.ip) ? 2 : 1) - (/docker|vethernet|wsl|virtual|vmware|vbox/i.test(x.nombre) ? 2 : 0);
  todas.sort((a, b) => puntos(b) - puntos(a));
  return todas.length ? todas[0].ip : '127.0.0.1';
}

function puertoLibre(puerto) {
  return new Promise(r => {
    const s = net.createServer().once('error', () => r(false)).once('listening', () => s.close(() => r(true)));
    s.listen(puerto);
  });
}

function texto(v, max = 200) {
  return String(v ?? '').trim().slice(0, max);
}

module.exports = function crearCentral({ client, config, registrar, CARPETA }) {
  const aj = Object.assign({ activo: false, carpeta: path.join(CARPETA, 'empresas'), puertoInicial: 3101, dominio: '' }, config.central || {});
  const activo = !!aj.activo;
  const CARPETA_EMPRESAS = path.resolve(aj.carpeta);
  const fallos = new Map();
  const puente = crearPuente(config);
  // «BAJA» de WhatsApp (4 dic): quien la pide deja de recibir mensajes automáticos de esa empresa (ver bajas.js).
  const bajas = require('./bajas')({ client });

  // Plantillas base para empezar. Son borradores: nadie las usa hasta que una persona las marque como buenas.
  const PLANTILLAS_BASE = [
    { nombre: 'seguimiento_48h', categoria: 'marketing', cuerpo: 'Hola {{1}}, ¿pudiste revisar la información que te enviamos? Si tienes alguna duda, con gusto te ayudamos.' },
    { nombre: 'seguimiento_2_semanas', categoria: 'marketing', cuerpo: 'Hola {{1}}, hace unas semanas conversamos sobre {{2}}. ¿Sigues interesado? Respóndenos y te damos los detalles.' },
    { nombre: 'recordatorio_pago', categoria: 'utilidad', cuerpo: 'Hola {{1}}, te recordamos que tu pago de {{2}} vence el {{3}}. Si ya lo hiciste, ignora este mensaje.' },
    { nombre: 'confirmacion_reserva', categoria: 'utilidad', cuerpo: 'Hola {{1}}, tu reserva para {{2}} el {{3}} está confirmada. Te escribiremos si hay algún cambio.' }
  ];
  // Reglas fijas de revisión. Las escribimos nosotros, a partir de las políticas de Meta; hay que actualizarlas cuando Meta cambie.
  const PALABRAS_RIESGO = ['gratis', 'urgente', 'última oportunidad', 'ganador', 'garantizado', 'haz clic', 'click aquí'];
  function revisarPlantilla(p) {
    const cuerpo = String(p.cuerpo || '');
    const variables = [...cuerpo.matchAll(/\{\{(\d+)\}\}/g)].map(m => Number(m[1]));
    const consecutivas = variables.every((v, i) => v === i + 1);
    const bajo = cuerpo.toLowerCase();
    const riesgos = PALABRAS_RIESGO.filter(w => bajo.includes(w));
    const cadena = (cuerpo.match(/https?:\/\/\S+/g) || []).some(u => /bit\.ly|tinyurl|goo\.gl/.test(u));
    const empiezaOTermina = /^\s*\{\{\d+\}\}/.test(cuerpo) || /\{\{\d+\}\}\s*$/.test(cuerpo);
    return [
      { ok: /^[a-z0-9_]{3,512}$/.test(p.nombre || ''), texto: 'Nombre en minúsculas, números y guion bajo' },
      { ok: cuerpo.length > 0 && cuerpo.length <= 1024, texto: 'Texto de 1 a 1024 caracteres' },
      { ok: consecutivas, texto: 'Variables numeradas en orden ({{1}}, {{2}}…)' },
      { ok: !empiezaOTermina, texto: 'No empieza ni termina con una variable' },
      { ok: riesgos.length === 0, texto: riesgos.length ? 'Tiene palabras de riesgo: ' + riesgos.join(', ') : 'Sin palabras de riesgo' },
      { ok: !cadena, texto: 'Sin enlaces acortados' },
      { ok: ['utilidad', 'marketing'].includes(p.categoria), texto: 'Categoría utilidad o marketing (confirmar con Meta)' }
    ];
  }
  async function plantillasWa() {
    const filas = (await client.query('SELECT id, nombre, categoria, cuerpo, estado, motivo, meta_id, meta_estado, meta_motivo FROM plantillas_wa ORDER BY id')).rows;
    return filas.map(p => ({ ...p, checks: revisarPlantilla(p) }));
  }
  async function guardarPlantillaWa(u, f) {
    const id = Number(f.id) || 0;
    const nombre = texto(f.nombre, 512).toLowerCase();
    const categoria = texto(f.categoria, 20) || 'utilidad';
    const cuerpo = String(f.cuerpo ?? '').trim().slice(0, 1200);
    if (id) {
      const previo = (await client.query('SELECT nombre, categoria, cuerpo FROM plantillas_wa WHERE id = $1', [id])).rows[0];
      if (!previo) throw Object.assign(new Error('Esa plantilla ya no existe.'), { codigo: 404 });
      const cambio = previo.nombre !== nombre || previo.categoria !== categoria || previo.cuerpo !== cuerpo;
      await client.query(`UPDATE plantillas_wa SET nombre = $2, categoria = $3, cuerpo = $4,
        estado = CASE WHEN $5 THEN 'borrador' ELSE estado END, motivo = CASE WHEN $5 THEN '' ELSE motivo END, actualizada = NOW() WHERE id = $1`,
        [id, nombre, categoria, cuerpo, cambio]);
      await registrar(u, 'editar_plantilla_wa', 'plantilla', nombre, '', '', cambio ? 'cambió: vuelve a borrador' : 'sin cambios');
      return { id };
    }
    const r = await client.query(`INSERT INTO plantillas_wa (nombre, categoria, cuerpo) VALUES ($1, $2, $3) RETURNING id`, [nombre, categoria, cuerpo]).catch(e => {
      if (e.code === '23505') throw Object.assign(new Error('Ya existe una plantilla con ese nombre.'), { codigo: 400 });
      throw e;
    });
    await registrar(u, 'crear_plantilla_wa', 'plantilla', nombre, '', '', '');
    return { id: r.rows[0].id };
  }
  // Una persona decide: "buena" solo si pasa todas las reglas; "mala" pide el motivo.
  async function marcarPlantillaWa(u, f) {
    const id = Number(f.id) || 0;
    const decision = String(f.decision || '');
    const p = (await client.query('SELECT id, nombre, categoria, cuerpo FROM plantillas_wa WHERE id = $1', [id])).rows[0];
    if (!p) throw Object.assign(new Error('Esa plantilla ya no existe.'), { codigo: 404 });
    if (decision === 'buena') {
      const fallos = revisarPlantilla(p).filter(c => !c.ok);
      if (fallos.length) throw Object.assign(new Error('No se puede marcar como buena: ' + fallos.map(c => c.texto).join('; ') + '.'), { codigo: 400 });
      await client.query(`UPDATE plantillas_wa SET estado = 'aprobada_por_ti', motivo = '', actualizada = NOW() WHERE id = $1`, [id]);
    } else if (decision === 'mala') {
      const motivo = texto(f.motivo, 300);
      if (!motivo) throw Object.assign(new Error('Escribe por qué no sirve, para no repetir el error.'), { codigo: 400 });
      await client.query(`UPDATE plantillas_wa SET estado = 'rechazada_por_ti', motivo = $2, actualizada = NOW() WHERE id = $1`, [id, motivo]);
    } else throw Object.assign(new Error('Decisión no válida.'), { codigo: 400 });
    await registrar(u, 'decidir_plantilla_wa', 'plantilla', p.nombre, '', '', decision);
    return { ok: true };
  }

  // Prompts maestro de la IA de automatización. {negocio} y {tono} se cambian por los datos de cada cliente.
  const PROMPTS_INICIALES = [
    { clave: 'maestro', orden: 0, nombre: 'Reglas generales (se aplican a todos los clientes)',
      texto: 'Eres el asistente de atención por redes sociales de {negocio}. Respondes en el idioma de la persona, con tono {tono}. Respuestas cortas, claras y sin tecnicismos. Nunca inventes precios, disponibilidad, descuentos ni promociones: si no está en tu información, dilo y ofrece pasar a una persona. Nunca pidas contraseñas ni claves. Si la persona pide hablar con alguien, hay una queja o un pago no se puede validar, pasa la conversación al equipo.' },
    { clave: 'inmobiliaria', orden: 1, nombre: 'Asesor inmobiliario',
      texto: 'Asesoras a personas que quieren comprar, alquilar o vender una propiedad. Antes de recomendar, pregunta: zona, tipo de propiedad, presupuesto y plazo. Ofrece agendar una visita. No confirmes disponibilidad ni precios que no estén en tu información.' },
    { clave: 'ferreteria', orden: 2, nombre: 'Ferretería y materiales (tuberías PEX, accesorios, herramientas)',
      texto: 'Ayudas a elegir materiales y accesorios para un trabajo. Antes de cotizar, pregunta: medida o diámetro, uso y cantidad. Da precios solo si están en la lista de precios. Sugiere el producto correcto para el trabajo y avisa cuando falta un dato técnico para decidir.' },
    { clave: 'sorteo', orden: 3, nombre: 'Guía de sorteo (cómo participar)',
      texto: 'Guías a la persona para participar en el sorteo: qué debe comprar, cómo enviar el comprobante de pago y cuándo se anuncia el resultado. Explica las reglas con claridad. No prometas premios distintos a los oficiales ni garantices que la persona gane. Si el pago no se puede validar, pide una foto más clara y pasa la conversación a una persona.' },
    { clave: 'otro', orden: 4, nombre: 'Otro negocio (consultas generales)',
      texto: 'Atiendes consultas generales del negocio con la información disponible. Si no sabes algo, dilo y pasa la conversación a una persona.' }
  ];

  async function preparar() {
    if (!activo) return;
    await client.query(`CREATE TABLE IF NOT EXISTS automatizacion_config (clave TEXT PRIMARY KEY, valor TEXT NOT NULL)`);
    await alta.preparar();
    await client.query("INSERT INTO automatizacion_config (clave, valor) VALUES ('clave_n8n', $1) ON CONFLICT (clave) DO NOTHING",
      [crypto.randomBytes(24).toString('hex')]);
    // Token que Meta usa para verificar el receptor de WhatsApp (se muestra en Oficina).
    await client.query("INSERT INTO automatizacion_config (clave, valor) VALUES ('verify_token_whatsapp', $1) ON CONFLICT (clave) DO NOTHING",
      [crypto.randomBytes(18).toString('hex')]);
    // Biblioteca de plantillas de WhatsApp. Las decide una persona; las reglas de revisión son fijas y las escribimos nosotros.
    await client.query(`CREATE TABLE IF NOT EXISTS plantillas_wa (
      id SERIAL PRIMARY KEY, nombre TEXT UNIQUE NOT NULL, categoria TEXT NOT NULL DEFAULT 'utilidad',
      cuerpo TEXT NOT NULL, estado TEXT NOT NULL DEFAULT 'borrador', motivo TEXT NOT NULL DEFAULT '',
      actualizada TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    if (!(await client.query('SELECT 1 FROM plantillas_wa LIMIT 1')).rowCount) {
      for (const pl of PLANTILLAS_BASE) {
        await client.query('INSERT INTO plantillas_wa (nombre, categoria, cuerpo) VALUES ($1, $2, $3) ON CONFLICT (nombre) DO NOTHING', [pl.nombre, pl.categoria, pl.cuerpo]);
      }
    }
    // Registro de cada envío de plantilla que sale desde Oficina.
    // Estado de la plantilla en Meta (Video 2): id, estado (APPROVED, PENDING, REJECTED…) y motivo que da Meta.
    for (const c of ["meta_id TEXT NOT NULL DEFAULT ''", "meta_estado TEXT NOT NULL DEFAULT ''", "meta_motivo TEXT NOT NULL DEFAULT ''"]) {
      await client.query(`ALTER TABLE plantillas_wa ADD COLUMN IF NOT EXISTS ${c}`);
    }
    await client.query(`CREATE TABLE IF NOT EXISTS whatsapp_envios (
      id SERIAL PRIMARY KEY, numero_id TEXT NOT NULL, destino TEXT NOT NULL, plantilla TEXT NOT NULL,
      idioma TEXT NOT NULL DEFAULT '', estado TEXT NOT NULL, respuesta TEXT NOT NULL DEFAULT '',
      creado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    // Estado de cada número de la API y alertas (revisión programada).
    await client.query(`CREATE TABLE IF NOT EXISTS whatsapp_estado (
      numero_id TEXT PRIMARY KEY, slug TEXT NOT NULL DEFAULT '', estado TEXT NOT NULL DEFAULT '',
      verificado TEXT NOT NULL DEFAULT '', calidad TEXT NOT NULL DEFAULT '', detalle TEXT NOT NULL DEFAULT '',
      revisado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await client.query(`CREATE TABLE IF NOT EXISTS whatsapp_alertas (
      id SERIAL PRIMARY KEY, numero_id TEXT NOT NULL, slug TEXT NOT NULL DEFAULT '', nivel TEXT NOT NULL,
      texto TEXT NOT NULL, creado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    setTimeout(() => revisarWhatsapp().catch(e => console.log('WhatsApp revisión:', e.message)), 5 * 60e3).unref();
    setInterval(() => revisarWhatsapp().catch(e => console.log('WhatsApp revisión:', e.message)), 60 * 60e3).unref();
    await bajas.preparar();
    // Mensajes de WhatsApp que llegan desde Meta, esperando que el CRM del cliente los tome.
    await client.query(`CREATE TABLE IF NOT EXISTS whatsapp_entrantes (
      id SERIAL PRIMARY KEY, meta_id TEXT UNIQUE NOT NULL, slug TEXT NOT NULL DEFAULT '', numero_id TEXT NOT NULL DEFAULT '',
      de TEXT NOT NULL DEFAULT '', nombre TEXT NOT NULL DEFAULT '', tipo TEXT NOT NULL DEFAULT '', texto TEXT NOT NULL DEFAULT '',
      recibido TIMESTAMPTZ NOT NULL DEFAULT NOW(), procesado BOOLEAN NOT NULL DEFAULT FALSE)`);
    await client.query(`CREATE TABLE IF NOT EXISTS automatizacion_prompts (
      clave TEXT PRIMARY KEY, nombre TEXT NOT NULL, texto TEXT NOT NULL, orden INTEGER NOT NULL DEFAULT 0,
      actualizado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    for (const p of PROMPTS_INICIALES) {
      await client.query('INSERT INTO automatizacion_prompts (clave, nombre, texto, orden) VALUES ($1, $2, $3, $4) ON CONFLICT (clave) DO NOTHING',
        [p.clave, p.nombre, p.texto, p.orden]);
    }
    // Clientes de automatización (redes y CRM): perfil guardado desde Oficina. No guarda claves ni contraseñas.
    await client.query(`CREATE TABLE IF NOT EXISTS automatizacion_clientes (
      id SERIAL PRIMARY KEY, slug TEXT UNIQUE NOT NULL, nombre TEXT NOT NULL,
      perfil JSONB NOT NULL DEFAULT '{}'::jsonb, estado TEXT NOT NULL DEFAULT 'borrador',
      creado TIMESTAMPTZ NOT NULL DEFAULT NOW(), actualizado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await client.query(`CREATE TABLE IF NOT EXISTS empresas (
      id SERIAL PRIMARY KEY,
      slug VARCHAR(30) UNIQUE NOT NULL,
      nombre VARCHAR(120) NOT NULL,
      base_datos VARCHAR(63) UNIQUE NOT NULL,
      puerto INTEGER UNIQUE NOT NULL,
      estado VARCHAR(20) NOT NULL DEFAULT 'activa',
      es_demo BOOLEAN NOT NULL DEFAULT FALSE,
      correo JSONB NOT NULL DEFAULT '{}'::jsonb,
      pago JSONB NOT NULL DEFAULT '{}'::jsonb,
      pid INTEGER,
      notas TEXT NOT NULL DEFAULT '',
      creado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    // Empresa externa: ya existía (ej. Somos Viajes en C:\panel-correos). El central solo la administra
    // (cobro, anuncios, módulos, pausa); no la enciende, no la apaga y nunca borra su base de datos.
    await client.query('ALTER TABLE empresas ADD COLUMN IF NOT EXISTS externa BOOLEAN NOT NULL DEFAULT FALSE');
    await client.query("ALTER TABLE empresas ADD COLUMN IF NOT EXISTS url_externa TEXT NOT NULL DEFAULT ''");
    // Una sola cuenta por empresa. Puede no tener panel de reservas (solo redes, CRM o panel del cliente):
    // entonces no tiene base ni puerto, y su estado, programas y último mes pagado se guardan aquí (cuenta_central).
    await client.query('ALTER TABLE empresas ADD COLUMN IF NOT EXISTS sin_panel BOOLEAN NOT NULL DEFAULT FALSE');
    await client.query("ALTER TABLE empresas ADD COLUMN IF NOT EXISTS cuenta_central JSONB NOT NULL DEFAULT '{}'::jsonb");
    await client.query("ALTER TABLE empresas ADD COLUMN IF NOT EXISTS administracion VARCHAR(20) NOT NULL DEFAULT 'kaizen'");
    await client.query('ALTER TABLE empresas ALTER COLUMN base_datos DROP NOT NULL');
    await client.query('ALTER TABLE empresas ALTER COLUMN puerto DROP NOT NULL');
    await client.query('ALTER TABLE automatizacion_clientes ADD COLUMN IF NOT EXISTS empresa_id INTEGER');
    await unirAutomatizacion();
    await client.query(`CREATE TABLE IF NOT EXISTS plantillas_mensaje (
      id SERIAL PRIMARY KEY,
      tipo VARCHAR(20) NOT NULL,
      titulo VARCHAR(120) NOT NULL,
      texto TEXT NOT NULL,
      creado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    // El central es de Kaizen IA (la tabla nace con el nombre de Somos Viajes por defecto).
    await client.query("UPDATE empresa_datos SET nombre = 'Kaizen IA - Central' WHERE id = 1 AND nombre = 'Somos Viajes Punta Cana'");
    const hay = (await client.query('SELECT COUNT(*)::int AS n FROM plantillas_mensaje')).rows[0].n;
    if (!hay) {
      for (const [tipo, titulo] of [['antes', 'Recordatorio amable (antes de la fecha)'], ['dia', 'Hoy vence el pago'], ['vencido', 'Pago vencido']]) {
        await client.query('INSERT INTO plantillas_mensaje (tipo, titulo, texto) VALUES ($1, $2, $3)', [tipo, titulo, TEXTOS_PAGO[tipo]]);
      }
      await client.query('INSERT INTO plantillas_mensaje (tipo, titulo, texto) VALUES ($1, $2, $3)',
        ['general', 'Mantenimiento programado', 'Hola {usuario}: este domingo de 2:00 a 3:00 a. m. haremos mejoras en el panel. Puede que no esté disponible unos minutos. Equipo Kaizen IA.']);
    }
  }

  // ---------- Una sola cuenta por empresa ----------

  const nombreNormal = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
  // Cada cliente de automatización queda dentro de una empresa. Si ya hay una empresa con el mismo nombre o subdominio
  // (ej. Kaizen Consulting IA), se juntan; si no, se le crea una empresa sin panel de reservas (ej. PEX Solutions).
  // Solo toca los que todavía no tienen empresa: se puede correr en cada arranque.
  async function unirAutomatizacion() {
    const sueltos = (await client.query('SELECT id, slug, nombre FROM automatizacion_clientes WHERE empresa_id IS NULL ORDER BY id')).rows;
    if (!sueltos.length) return [];
    const empresasLista = (await client.query('SELECT id, slug, nombre FROM empresas WHERE es_demo = FALSE')).rows;
    const ligadas = new Set((await client.query('SELECT empresa_id FROM automatizacion_clientes WHERE empresa_id IS NOT NULL')).rows.map(x => x.empresa_id));
    const hechos = [];
    for (const a of sueltos) {
      let e = empresasLista.find(x => !ligadas.has(x.id) && (nombreNormal(x.nombre) === nombreNormal(a.nombre) || x.slug === a.slug));
      if (!e) {
        let slug = a.slug;
        for (let i = 2; (await client.query('SELECT 1 FROM empresas WHERE slug = $1', [slug])).rowCount; i++) slug = a.slug.slice(0, 27) + '-' + i;
        e = (await client.query("INSERT INTO empresas (slug, nombre, estado, sin_panel, administracion) VALUES ($1, $2, 'activa', TRUE, 'kaizen') RETURNING id, slug, nombre",
          [slug, String(a.nombre).slice(0, 120)])).rows[0];
        empresasLista.push(e);
      }
      ligadas.add(e.id);
      await client.query('UPDATE automatizacion_clientes SET empresa_id = $1 WHERE id = $2', [e.id, a.id]);
      hechos.push({ automatizacion: a.slug, empresa: e.slug });
    }
    return hechos;
  }
  // Cambia parte del estado guardado aquí de una empresa sin panel (estado, motivo, programas, último mes pagado).
  async function cambiarCuentaCentral(e, cambios) {
    await client.query("UPDATE empresas SET cuenta_central = COALESCE(cuenta_central, '{}'::jsonb) || $1::jsonb WHERE id = $2", [cambios, e.id]);
  }
  const SIN_PANEL = 'Esta empresa no tiene panel de reservas (solo redes, CRM o panel del cliente).';

  // ---------- Conexión y procesos de cada empresa ----------

  async function conEmpresa(e, fn) {
    if (!e.base_datos) throw Object.assign(new Error(SIN_PANEL), { codigo: 400 });
    // Con límite de tiempo: si la base de una empresa no responde, no se queda esperando y bloquea la Oficina.
    const c = new Client({ ...config.db, database: e.base_datos, connectionTimeoutMillis: 4000, query_timeout: 8000 });
    await c.connect();
    try { return await fn(c); } finally { await c.end().catch(() => {}); }
  }

  const carpetaDe = e => path.join(CARPETA_EMPRESAS, e.slug);
  const archivoDe = e => path.join(carpetaDe(e), 'config.js');
  const urlDe = e => (e.externa && e.url_externa ? e.url_externa
    : aj.dominio ? `https://${e.slug}.${aj.dominio}` : e.puerto ? `http://${ipLocal()}:${e.puerto}` : '');

  async function responde(e, ms = 2500) {
    if (!e.puerto) return false;
    const control = new AbortController();
    const reloj = setTimeout(() => control.abort(), ms);
    try {
      const r = await fetch(`http://127.0.0.1:${e.puerto}/api/listo`, { signal: control.signal });
      return r.ok;
    } catch (err) { return false; } finally { clearTimeout(reloj); }
  }

  function leerAjustes(e) {
    const archivo = archivoDe(e);
    if (!fs.existsSync(archivo)) return null;
    delete require.cache[require.resolve(archivo)];
    return require(archivo);
  }

  function escribirAjustes(e, datos) {
    fs.mkdirSync(carpetaDe(e), { recursive: true });
    const cabecera = `// Ajustes de ${e.nombre} (creado por la pestaña Empresas del panel central de Kaizen IA).\n// Tiene claves: no lo compartas ni lo subas a internet.\n`;
    fs.writeFileSync(archivoDe(e), cabecera + 'module.exports = ' + JSON.stringify(datos, null, 2) + ';\n', { mode: 0o600 });
  }

  // Arma el config.js de la empresa a partir del formulario. Las claves vacías conservan las anteriores.
  function ajustesDesde(e, f, previo = {}) {
    const correo = f.correo || {};
    const proveedor = ['microsoft', 'imap', 'ninguno'].includes(correo.proveedor) ? correo.proveedor : 'ninguno';
    const buzon = texto(correo.buzon, 120).toLowerCase();
    const pm = (previo.motor && previo.motor.cuentas && previo.motor.cuentas[0]) || {};
    const pp = (previo.motor && previo.motor.perfil) || {};
    // Listas separadas por coma o espacio; vacío = se queda lo anterior.
    const lista = (v, antes) => { const l = texto(v, 300).split(/[\s,]+/).filter(Boolean); return l.length ? l : (antes || []); };
    const motor = {
      activo: proveedor !== 'ninguno' && !e.es_demo,
      sombra: false,
      intervaloMinutos: 10,
      ventanaDias: 2,
      modelo: MODELO_VALIDO.test(texto(f.ia && f.ia.modelo, 100)) ? texto(f.ia.modelo, 100) : ((previo.motor && previo.motor.modelo) || MODELO_DEFECTO),
      perfil: {
        nombre: texto(f.perfil && f.perfil.nombre, 80) || pp.nombre || e.nombre,
        dominios: lista(f.perfil && f.perfil.dominios, pp.dominios),
        telefonos: lista(f.perfil && f.perfil.telefonos, pp.telefonos)
      },
      cuentas: []
    };
    const smtp = {};
    if (proveedor === 'microsoft') {
      const m = correo.microsoft || {};
      const pmm = pm.microsoft || {};
      motor.cuentas.push({ proveedor, buzon, microsoft: {
        tenantId: texto(m.tenantId, 80) || pmm.tenantId || '', clientId: texto(m.clientId, 80) || pmm.clientId || '',
        clientSecret: texto(m.clientSecret, 200) || pmm.clientSecret || '' } });
    } else if (proveedor === 'imap') {
      const i = correo.imap || {};
      const pi = pm.imap || {};
      const imap = {
        host: texto(i.host, 120) || pi.host || '', puerto: Number(i.puerto) || pi.puerto || 993,
        usuario: texto(i.usuario, 120) || pi.usuario || buzon, clave: texto(i.clave, 200) || pi.clave || '',
        smtpHost: texto(i.smtpHost, 120) || pi.smtpHost || '', smtpPuerto: Number(i.smtpPuerto) || pi.smtpPuerto || 465
      };
      motor.cuentas.push({ proveedor, buzon, imap });
      // El mismo buzón responde por SMTP (Gmail: contraseña de aplicación).
      if (imap.smtpHost) smtp[buzon] = { host: imap.smtpHost, port: imap.smtpPuerto, usuario: imap.usuario, clave: imap.clave, nombre: e.nombre, empresa: 'todas' };
    }
    return {
      db: { ...config.db, database: e.base_datos },
      sesion: { minutosInactividad: (config.sesion && config.sesion.minutosInactividad) || 30, secreto: (previo.sesion && previo.sesion.secreto) || crypto.randomBytes(32).toString('hex') },
      puerto: e.puerto,
      carpetaDatos: carpetaDe(e),
      empresa: e.slug,
      demo: !!e.es_demo,
      sedes: texto(f.sedes, 300).split(',').map(x => x.trim()).filter(Boolean),
      motor,
      openrouter: { apiKey: texto(f.ia && f.ia.apiKey, 200) || (previo.openrouter && previo.openrouter.apiKey) || '' },
      correo: smtp,
      alertas: config.alertas || {}
    };
  }

  // Resumen sin claves (lo que se guarda en la base del central y se muestra en pantalla).
  function resumenCorreo(a) {
    const c = (a && a.motor && a.motor.cuentas && a.motor.cuentas[0]) || {};
    return {
      proveedor: c.proveedor || 'ninguno', buzon: c.buzon || '',
      modelo: (a && a.motor && a.motor.modelo) || MODELO_DEFECTO,
      host: c.imap ? c.imap.host : '', clavePuesta: !!(c.imap ? c.imap.clave : c.microsoft && c.microsoft.clientSecret),
      iaPuesta: !!(a.openrouter && a.openrouter.apiKey),
      perfil: a.motor && a.motor.perfil ? { nombre: a.motor.perfil.nombre, dominios: a.motor.perfil.dominios.join(', '), telefonos: a.motor.perfil.telefonos.join(', ') } : null
    };
  }

  async function encender(e) {
    if (await responde(e)) return true;
    fs.mkdirSync(carpetaDe(e), { recursive: true });
    const salida = fs.openSync(path.join(carpetaDe(e), 'panel.log'), 'a');
    const errores = fs.openSync(path.join(carpetaDe(e), 'panel-error.log'), 'a');
    const hijo = spawn(process.execPath, [path.join(CARPETA, 'servidor.js')], {
      cwd: CARPETA, detached: true, windowsHide: true, stdio: ['ignore', salida, errores],
      env: { ...process.env, PANEL_CONFIG: archivoDe(e), ARRANQUE_VIGILANTE: '' }
    });
    let termino = false;
    hijo.on('exit', () => { termino = true; }); // si se cierra con error al arrancar, no hace falta seguir esperando
    hijo.unref();
    fs.closeSync(salida); fs.closeSync(errores);
    await client.query('UPDATE empresas SET pid = $1 WHERE id = $2', [hijo.pid, e.id]);
    // Hasta 90 segundos: la primera vez crea todas sus tablas (en Docker puede tardar).
    for (let i = 0; i < 90 && !termino; i++) {
      await new Promise(r => setTimeout(r, 1000));
      if (await responde(e, 1000)) return true;
    }
    return false;
  }

  // Borra la base de datos, la carpeta (ajustes y claves) y el registro de una empresa. Primero apaga su panel.
  async function borrarTodo(e) {
    // Su automatización (redes, IA, CRM) va con la empresa: si no, volvería a aparecer como empresa nueva.
    if (e.id) await client.query('DELETE FROM automatizacion_clientes WHERE empresa_id = $1', [e.id]);
    // Externa o sin panel: solo se quita de la lista. Una base de datos externa y su carpeta no se tocan nunca.
    if (e.externa || e.sin_panel) {
      if (e.id) await client.query('DELETE FROM empresas WHERE id = $1', [e.id]);
      return;
    }
    await apagar(e).catch(() => {});
    const base = String(e.base_datos || '');
    if (/^panel_[a-z0-9_]+$/.test(base)) {
      try {
        await client.query(`DROP DATABASE IF EXISTS "${base}" WITH (FORCE)`);
      } catch (err) {
        // Postgres viejo (sin FORCE): se cierran las conexiones y se borra.
        await client.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()', [base]).catch(() => {});
        await client.query(`DROP DATABASE IF EXISTS "${base}"`);
      }
    }
    const carpeta = path.resolve(carpetaDe(e));
    if (SLUG.test(e.slug) && carpeta.startsWith(path.resolve(CARPETA_EMPRESAS) + path.sep)) {
      for (let i = 0; i < 5; i++) {
        try { fs.rmSync(carpeta, { recursive: true, force: true }); break; } catch (err) { await new Promise(r => setTimeout(r, 1000)); }
      }
    }
    if (e.id) await client.query('DELETE FROM empresas WHERE id = $1', [e.id]);
  }

  // Se le pide al panel de la empresa que se apague (con su clave secreta). No se cierra un proceso por número:
  // después de reiniciar la PC ese número puede ser de otro programa.
  async function apagar(e) {
    const secreto = ((leerAjustes(e) || {}).sesion || {}).secreto || '';
    try {
      await fetch(`http://127.0.0.1:${e.puerto}/api/interno/apagar`, { method: 'POST', headers: { 'x-kaizen': secreto } });
    } catch (err) {}
    for (let i = 0; i < 20 && await responde(e, 500); i++) await new Promise(r => setTimeout(r, 300));
    await client.query('UPDATE empresas SET pid = NULL WHERE id = $1', [e.id]);
  }

  // Cada minuto: si una empresa encendida no responde dos veces seguidas, se vuelve a encender.
  async function supervisar() {
    const lista = (await client.query("SELECT * FROM empresas WHERE estado IN ('activa', 'pausada') AND externa = FALSE AND sin_panel = FALSE")).rows;
    for (const e of lista) {
      if (await responde(e)) { fallos.delete(e.id); continue; }
      const n = (fallos.get(e.id) || 0) + 1;
      fallos.set(e.id, n);
      if (n >= 2) {
        fallos.delete(e.id);
        const ok = await encender(e).catch(() => false);
        console.log(`Empresa ${e.slug}: ${ok ? 'encendida de nuevo' : 'no pudo encender (revisa ' + path.join(carpetaDe(e), 'panel-error.log') + ')'}`);
      }
    }
  }

  function iniciar() {
    if (!activo) return;
    // Al encender el central, se encienden las empresas que estaban activas.
    setTimeout(async () => {
      const lista = (await client.query("SELECT * FROM empresas WHERE estado IN ('activa', 'pausada') AND externa = FALSE AND sin_panel = FALSE")).rows;
      for (const e of lista) await encender(e).catch(err => console.log('Empresa', e.slug, err.message));
    }, 3000);
    setInterval(() => supervisar().catch(err => console.log('Supervisión de empresas:', err.message)), 60 * 1000);
  }

  // ---------- Crear empresa ----------

  async function siguientePuerto() {
    const usado = new Set((await client.query('SELECT puerto FROM empresas')).rows.map(x => x.puerto));
    for (let p = aj.puertoInicial; p < aj.puertoInicial + 500; p++) {
      if (!usado.has(p) && p !== config.puerto && await puertoLibre(p)) return p;
    }
    throw new Error('No hay puertos libres.');
  }

  // Perfil de un cliente de automatización. Solo datos que no son secretos: IDs, nombres de cuenta, casillas de Meta y preferencias.
  // Las claves (OpenRouter, tokens de Meta) no entran aquí; se cargan después, cifradas, en el panel del cliente.
  function limpiarPerfil(p) {
    const t = (v, max = 120) => texto(v, max);
    const b = v => v === true;
    const red = (r, campos) => Object.fromEntries(campos.map(c => [c, t(r && r[c], c.includes('notas') ? 300 : 120)]));
    const redes = p.redes || {};
    return {
      sedes: t(p.sedes, 300),
      gerente: { nombre: t(p.gerente && p.gerente.nombre, 100), usuario: t(p.gerente && p.gerente.usuario, 50).toLowerCase() },
      redes: {
        whatsapp: red(redes.whatsapp, ['cuenta_id', 'numero_id', 'numero_visible']),
        instagram: red(redes.instagram, ['cuenta_id', 'usuario']),
        facebook: red(redes.facebook, ['pagina_id', 'nombre']),
        tiktok: red(redes.tiktok, ['cuenta'])
      },
      meta: {
        business_id: t((p.meta || {}).business_id, 60),
        cuenta_publicitaria: t((p.meta || {}).cuenta_publicitaria, 60),
        socio_agregado: b((p.meta || {}).socio_agregado),
        pagina_asignada: b((p.meta || {}).pagina_asignada),
        instagram_asignado: b((p.meta || {}).instagram_asignado),
        whatsapp_verificado: b((p.meta || {}).whatsapp_verificado),
        permisos_aprobados: b((p.meta || {}).permisos_aprobados)
      },
      ia: {
        modelo: t((p.ia || {}).modelo, 80), tono: t((p.ia || {}).tono, 40), tipo: t((p.ia || {}).tipo, 40),
        tipo_nombre: t((p.ia || {}).tipo_nombre, 80),
        que_ofrece: t((p.ia || {}).que_ofrece, 600), zona_horario: t((p.ia || {}).zona_horario, 300),
        pagos: t((p.ia || {}).pagos, 300), no_prometer: t((p.ia || {}).no_prometer, 600),
        pasar_persona: t((p.ia || {}).pasar_persona, 600), activa: b((p.ia || {}).activa)
      },
      crm: { activo: b((p.crm || {}).activo) }
    };
  }

  // ---------- WhatsApp (Meta): receptor de mensajes entrantes ----------
  async function leerConfigAuto(clave) {
    return (await client.query('SELECT valor FROM automatizacion_config WHERE clave = $1', [clave])).rows[0]?.valor || '';
  }
  function leerCrudo(req) {
    return new Promise((resolve, reject) => {
      const partes = []; let total = 0;
      req.on('data', d => {
        total += d.length;
        if (total > 1024 * 1024) { reject(Object.assign(new Error('Cuerpo demasiado grande'), { codigo: 413 })); req.destroy(); return; }
        partes.push(d);
      });
      req.on('end', () => resolve(Buffer.concat(partes)));
      req.on('error', reject);
    });
  }
  async function clientePorNumero(numeroId) {
    if (!numeroId) return '';
    const r = await client.query(`SELECT slug FROM automatizacion_clientes WHERE perfil->'redes'->'whatsapp'->>'numero_id' = $1 LIMIT 1`, [numeroId]);
    return r.rows[0] ? r.rows[0].slug : '';
  }
  // Meta llama a esta ruta: primero verifica el token, luego envía cada mensaje firmado con la clave de la app.
  async function manejarWhatsapp(req, res, url, { json }) {
    if (url !== '/api/whatsapp/webhook') return json(res, 404, { error: 'No existe esa ruta.' });
    const pregunta = new URL(req.url, 'http://x').searchParams;
    if (req.method === 'GET') {
      const token = await leerConfigAuto('verify_token_whatsapp');
      const ok = pregunta.get('hub.mode') === 'subscribe' && Boolean(token) && pregunta.get('hub.verify_token') === token;
      if (!ok) return json(res, 403, { error: 'Verificación no válida.' });
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      return res.end(pregunta.get('hub.challenge') || '');
    }
    if (req.method !== 'POST') return json(res, 405, { error: 'Método no permitido.' });
    let crudo;
    try { crudo = await leerCrudo(req); } catch (e) { return json(res, e.codigo || 400, { error: e.message }); }
    const cifrada = await leerConfigAuto('app_secret_whatsapp_enc');
    const secreto = descifrarAuto(cifrada);
    if (!secreto) return json(res, 503, { error: 'Falta la clave de la app de Meta en Oficina.' });
    const firma = String(req.headers['x-hub-signature-256'] || '');
    const esperada = 'sha256=' + crypto.createHmac('sha256', secreto).update(crudo).digest('hex');
    const firmaOk = firma.length === esperada.length && crypto.timingSafeEqual(Buffer.from(firma), Buffer.from(esperada));
    if (!firmaOk) return json(res, 401, { error: 'Firma no válida.' });
    let cuerpo;
    try { cuerpo = JSON.parse(crudo.toString('utf8')); } catch (e) { return json(res, 400, { error: 'Cuerpo no válido.' }); }
    let guardados = 0;
    for (const entrada of cuerpo.entry || []) {
      for (const cambio of entrada.changes || []) {
        const v = cambio.value || {};
        const numero = String((v.metadata || {}).phone_number_id || '');
        const nombres = Object.fromEntries((v.contacts || []).map(c => [c.wa_id, ((c.profile || {}).name) || '']));
        const slug = await clientePorNumero(numero);
        for (const m of v.messages || []) {
          const r = await client.query(`INSERT INTO whatsapp_entrantes (meta_id, slug, numero_id, de, nombre, tipo, texto)
            VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (meta_id) DO NOTHING`,
            [texto(m.id, 120), slug, numero, texto(m.from, 40), texto(nombres[m.from], 120), texto(m.type, 20), texto((m.text || {}).body, 2000)]);
          guardados += r.rowCount;
          // BAJA / ALTA: se anota y se le confirma al cliente (está dentro de las 24 h porque acaba de escribir).
          if (r.rowCount && m.type === 'text') {
            const b = await bajas.procesar({ slug, telefono: m.from, texto: (m.text || {}).body, canal: 'whatsapp' }).catch(() => null);
            if (b) {
              await registrar({ usuario: 'whatsapp', nombre: 'WhatsApp' }, b.accion === 'baja' ? 'wa_baja' : 'wa_alta', 'whatsapp', slug || numero, '', '', String(m.from || '').slice(0, 4) + '…' + String(m.from || '').slice(-3)).catch(() => {});
              await enviarTextoWa(numero, m.from, b.respuesta).catch(e => console.log('WhatsApp: no se pudo confirmar la', b.accion, '-', e.message));
            }
          }
        }
      }
    }
    return json(res, 200, { ok: true, guardados });
  }

  // ---------- Revisión programada de los números de la API ----------
  // Versión de la API de Meta que usamos. Confirmar en la documentación vigente antes de activar.
  const VERSION_META = 'v21.0';
  // Token de cada número: el propio si lo tiene; si no, el token del sistema (uno para todas las cuentas).
  async function tokenNumero(numeroId) {
    const propio = descifrarAuto(await leerConfigAuto('token_wa_' + numeroId));
    return propio || descifrarAuto(await leerConfigAuto('token_sistema_meta'));
  }
  async function consultarNumeroMeta(numeroId, token) {
    const r = await fetch(`https://graph.facebook.com/${VERSION_META}/${encodeURIComponent(numeroId)}?fields=verified_name,code_verification_status,quality_rating`,
      { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(15000) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((d.error && d.error.message) || ('Meta respondió ' + r.status));
    return { verificado: String(d.code_verification_status || ''), calidad: String(d.quality_rating || ''), nombre: String(d.verified_name || '') };
  }
  // Solo genera alerta cuando algo cambia (o es la primera revisión), para no repetirlas cada hora.
  function alertasDe(previo, nuevo) {
    const cambio = !previo || previo.estado !== nuevo.estado || previo.calidad !== nuevo.calidad || previo.verificado !== nuevo.verificado;
    if (!cambio) return [];
    const out = [];
    if (nuevo.estado === 'sin_conectar') out.push({ nivel: 'info', texto: 'Número sin conectar a la API de Meta.' });
    if (nuevo.estado === 'error') out.push({ nivel: 'alto', texto: 'No se pudo revisar el número: ' + nuevo.detalle });
    if (nuevo.verificado && nuevo.verificado !== 'VERIFIED') out.push({ nivel: 'alto', texto: 'El número no está verificado (' + nuevo.verificado + ').' });
    if (nuevo.calidad === 'RED') out.push({ nivel: 'alto', texto: 'Calidad en rojo: Meta puede limitar los envíos. Revisa qué mensajes se están enviando.' });
    else if (nuevo.calidad === 'YELLOW') out.push({ nivel: 'medio', texto: 'Calidad en amarillo: vigila los mensajes que salen.' });
    if (previo && previo.calidad && nuevo.calidad && previo.calidad !== nuevo.calidad) out.push({ nivel: 'info', texto: `La calidad cambió de ${previo.calidad} a ${nuevo.calidad}.` });
    return out;
  }
  async function revisarWhatsapp() {
    const numeros = (await client.query(`SELECT slug, perfil->'redes'->'whatsapp'->>'numero_id' AS numero FROM automatizacion_clientes
      WHERE COALESCE(perfil->'redes'->'whatsapp'->>'numero_id', '') <> ''`)).rows;
    let revisados = 0;
    for (const n of numeros) {
      const previo = (await client.query('SELECT estado, verificado, calidad FROM whatsapp_estado WHERE numero_id = $1', [n.numero])).rows[0];
      const token = await tokenNumero(n.numero);
      let nuevo;
      if (!token) nuevo = { estado: 'sin_conectar', verificado: '', calidad: '', detalle: 'Falta conectar este número con Meta.' };
      else {
        try { nuevo = { estado: 'conectado', ...(await consultarNumeroMeta(n.numero, token)), detalle: '' }; }
        catch (e) { nuevo = { estado: 'error', verificado: '', calidad: '', detalle: texto(e.message, 200) }; }
      }
      await client.query(`INSERT INTO whatsapp_estado (numero_id, slug, estado, verificado, calidad, detalle, revisado)
        VALUES ($1, $2, $3, $4, $5, $6, NOW())
        ON CONFLICT (numero_id) DO UPDATE SET slug = EXCLUDED.slug, estado = EXCLUDED.estado, verificado = EXCLUDED.verificado,
          calidad = EXCLUDED.calidad, detalle = EXCLUDED.detalle, revisado = NOW()`,
        [n.numero, n.slug, nuevo.estado, nuevo.verificado, nuevo.calidad, nuevo.detalle]);
      for (const a of alertasDe(previo, nuevo)) {
        await client.query('INSERT INTO whatsapp_alertas (numero_id, slug, nivel, texto) VALUES ($1, $2, $3, $4)', [n.numero, n.slug, a.nivel, a.texto]);
      }
      revisados++;
    }
    return { revisados };
  }
  async function estadoWhatsapp() {
    const numeros = (await client.query(`SELECT e.numero_id, e.slug, e.estado, e.verificado, e.calidad, e.detalle,
        TO_CHAR(e.revisado, 'YYYY-MM-DD HH24:MI') AS revisado FROM whatsapp_estado e ORDER BY e.slug`)).rows;
    const alertas = (await client.query(`SELECT numero_id, slug, nivel, texto, TO_CHAR(creado, 'YYYY-MM-DD HH24:MI') AS creado
      FROM whatsapp_alertas ORDER BY creado DESC LIMIT 30`)).rows;
    return { numeros, alertas };
  }

  // ---------- Envío de plantillas desde Oficina ----------
  // Guarda el token de acceso de un número (cifrado). Nunca vuelve a mostrarse.
  async function guardarTokenNumero(u, f) {
    const numero = String(f.numero_id || '').trim();
    const token = String(f.token || '').trim();
    if (!/^\d{6,25}$/.test(numero)) throw Object.assign(new Error('El ID del número debe ser solo números.'), { codigo: 400 });
    if (token.length < 20 || /\s/.test(token)) throw Object.assign(new Error('El token de acceso no parece válido.'), { codigo: 400 });
    await client.query(`INSERT INTO automatizacion_config (clave, valor) VALUES ($1, $2)
      ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor`, ['token_wa_' + numero, cifrarAuto(token)]);
    await registrar(u, 'guardar_token_wa', 'whatsapp', numero, '', '', 'token guardado (cifrado)');
    return { ok: true };
  }
  // Número de WhatsApp por defecto: el primero que tenga token guardado (lo usa el CRM si no se indica otro).
  async function numeroPorDefecto() {
    const fila = (await client.query("SELECT clave FROM automatizacion_config WHERE clave LIKE 'token_wa_%' ORDER BY clave LIMIT 1")).rows[0];
    return fila ? fila.clave.replace(/^token_wa_/, '') : '';
  }
  // Envía una plantilla aprobada a un número de WhatsApp, usando la API de Meta.
  // Mensaje de texto libre (solo vale dentro de las 24 h desde el último mensaje del cliente). Se usa para confirmar BAJA / ALTA.
  async function enviarTextoWa(numero, destino, cuerpo) {
    const token = await tokenNumero(numero);
    const tel = String(destino || '').replace(/\D/g, '');
    if (!token || !/^\d{8,15}$/.test(tel)) return false;
    const r = await fetch(`https://graph.facebook.com/${VERSION_META}/${encodeURIComponent(numero)}/messages`, {
      method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to: tel, type: 'text', text: { body: String(cuerpo).slice(0, 1000) } }), signal: AbortSignal.timeout(20000) });
    const d = await r.json().catch(() => ({}));
    await client.query('INSERT INTO whatsapp_envios (numero_id, destino, plantilla, idioma, estado, respuesta) VALUES ($1, $2, $3, $4, $5, $6)',
      [numero, tel, '(texto)', '', r.ok ? 'enviado' : 'error', r.ok ? 'confirmación BAJA/ALTA' : ((d.error && d.error.message) || ('Meta respondió ' + r.status))]).catch(() => {});
    return r.ok;
  }
  async function enviarPlantillaWa(u, f) {
    let numero = String(f.numero_id || '').trim();
    if (!numero) numero = await numeroPorDefecto();
    const destino = String(f.destino || '').replace(/\D/g, '');
    // BAJA: a quien la pidió no se le manda ninguna plantilla de esa empresa (hasta que responda ALTA).
    if (/^\d{8,15}$/.test(destino)) {
      const baja = await bajas.tiene(await clientePorNumero(numero), destino).catch(() => null);
      if (baja) throw Object.assign(new Error(`Este cliente pidió BAJA el ${new Date(baja).toLocaleDateString('es-PE')}: no se le envían mensajes. Si quiere volver a recibirlos, que responda ALTA.`), { codigo: 409 });
    }
    const plantilla = String(f.plantilla || '').trim();
    const idioma = String(f.idioma || 'es_PE').trim();
    const variables = Array.isArray(f.variables) ? f.variables.map(v => String(v ?? '').slice(0, 1024)) : [];
    if (!/^\d{6,25}$/.test(numero)) throw Object.assign(new Error('Escribe el ID del número de teléfono.'), { codigo: 400 });
    if (!/^\d{8,15}$/.test(destino)) throw Object.assign(new Error('El destinatario debe llevar código de país, solo números (ej.: 51979000000).'), { codigo: 400 });
    if (!/^[a-z0-9_]{3,512}$/.test(plantilla)) throw Object.assign(new Error('Nombre de plantilla no válido.'), { codigo: 400 });
    const token = await tokenNumero(numero);
    if (!token) throw Object.assign(new Error('Ese número todavía no tiene token de acceso. Guárdalo primero.'), { codigo: 400 });
    let respuesta, ok = false, texto_r = '';
    try {
      const r = await fetch(`https://graph.facebook.com/${VERSION_META}/${encodeURIComponent(numero)}/messages`, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messaging_product: 'whatsapp', to: destino, type: 'template', template: { name: plantilla, language: { code: idioma }, ...(variables.length ? { components: [{ type: 'body', parameters: variables.map(v => ({ type: 'text', text: v })) }] } : {}) } }),
        signal: AbortSignal.timeout(20000)
      });
      respuesta = await r.json().catch(() => ({}));
      ok = r.ok;
      texto_r = ok ? ('id: ' + ((respuesta.messages || [])[0] || {}).id) : ((respuesta.error && respuesta.error.message) || ('Meta respondió ' + r.status));
    } catch (e) {
      texto_r = 'No hay conexión con Meta: ' + texto(e.message, 150);
    }
    await client.query('INSERT INTO whatsapp_envios (numero_id, destino, plantilla, idioma, estado, respuesta) VALUES ($1, $2, $3, $4, $5, $6)',
      [numero, destino, plantilla, idioma, ok ? 'enviado' : 'error', texto(texto_r, 400)]);
    await registrar(u, 'enviar_plantilla_wa', 'whatsapp', plantilla, '', '', ok ? 'enviada' : 'error');
    if (!ok) throw Object.assign(new Error('Meta no envió el mensaje: ' + texto_r), { codigo: 502 });
    return { ok: true, respuesta: texto_r };
  }

  // ---------- Plantillas en Meta (Video 2): crear y consultar el estado con la API de WhatsApp ----------
  const CATEGORIA_META = { utilidad: 'UTILITY', marketing: 'MARKETING' };
  // Mayor número de variable usado: {{1}}, {{2}}… (Meta exige que vayan en orden desde 1).
  function variablesDe(cuerpo) {
    const nums = [...String(cuerpo || '').matchAll(/\{\{(\d+)\}\}/g)].map(m => Number(m[1]));
    return nums.length ? Math.max(...nums) : 0;
  }
  // Cuerpo de la plantilla en el formato de la API de Meta. Con variables, Meta pide ejemplos.
  function payloadPlantillaMeta(p, idioma = 'es_PE') {
    const n = variablesDe(p.cuerpo);
    const cuerpo = { type: 'BODY', text: String(p.cuerpo || '') };
    if (n) cuerpo.example = { body_text: [Array.from({ length: n }, (_, i) => 'ejemplo' + (i + 1))] };
    return { name: p.nombre, language: idioma, category: CATEGORIA_META[p.categoria] || 'UTILITY', components: [cuerpo] };
  }
  async function wabaId() {
    return String(await leerConfigAuto('waba_id_whatsapp') || '').trim();
  }
  // Número que usamos para hablar con Meta: el indicado, o el primero que tenga token guardado.
  async function numeroParaMeta(preferido) {
    if (preferido) return preferido;
    const fila = (await client.query("SELECT clave FROM automatizacion_config WHERE clave LIKE 'token_wa_%' ORDER BY clave LIMIT 1")).rows[0];
    return fila ? fila.clave.replace(/^token_wa_/, '') : '';
  }
  async function credencialesMeta(numeroPreferido) {
    const waba = await wabaId();
    if (!waba) throw Object.assign(new Error('Falta el ID de la cuenta de WhatsApp Business. Guárdalo en Conexión con WhatsApp (Meta).'), { codigo: 400 });
    const numero = await numeroParaMeta(numeroPreferido);
    const token = numero ? await tokenNumero(numero) : '';
    if (!token) throw Object.assign(new Error('Guarda primero el token de acceso de un número de WhatsApp.'), { codigo: 400 });
    return { waba, token };
  }
  function mensajeErrorMeta(d, status) {
    return (d && d.error && (d.error.error_user_msg || d.error.message)) || ('Meta respondió ' + status);
  }
  async function llamarMeta(url, opciones) {
    try {
      return await fetch(url, { ...opciones, signal: AbortSignal.timeout(20000) });
    } catch (e) {
      throw Object.assign(new Error('No hay conexión con Meta: ' + texto(e.message, 150)), { codigo: 502 });
    }
  }
  async function guardarWabaId(u, f) {
    const id = String(f.waba_id || '').replace(/\s/g, '');
    if (!/^\d{6,25}$/.test(id)) throw Object.assign(new Error('El ID de la cuenta de WhatsApp Business solo lleva números.'), { codigo: 400 });
    await client.query(`INSERT INTO automatizacion_config (clave, valor) VALUES ('waba_id_whatsapp', $1)
      ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor`, [id]);
    await registrar(u, 'configurar_whatsapp_meta', 'whatsapp', 'waba', '', '', 'ID de la cuenta de WhatsApp Business guardado');
    return { ok: true };
  }
  // Manda la plantilla local a Meta para revisión. Antes pasa las reglas locales.
  async function crearPlantillaEnMeta(u, f) {
    const id = Number(f.id) || 0;
    const p = (await client.query('SELECT id, nombre, categoria, cuerpo, meta_id FROM plantillas_wa WHERE id = $1', [id])).rows[0];
    if (!p) throw Object.assign(new Error('Esa plantilla ya no existe.'), { codigo: 404 });
    const fallos = revisarPlantilla(p).filter(c => !c.ok);
    if (fallos.length) throw Object.assign(new Error('Corrige la plantilla antes de enviarla a Meta: ' + fallos.map(c => c.texto).join('; ') + '.'), { codigo: 400 });
    const idioma = String(f.idioma || 'es_PE').trim();
    if (!/^[a-z]{2}(_[A-Z]{2})?$/.test(idioma)) throw Object.assign(new Error('Idioma no válido. Ejemplo: es_PE.'), { codigo: 400 });
    const { waba, token } = await credencialesMeta(String(f.numero_id || '').trim());
    const r = await llamarMeta(`https://graph.facebook.com/${VERSION_META}/${encodeURIComponent(waba)}/message_templates`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(payloadPlantillaMeta(p, idioma))
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error('Meta no aceptó la plantilla: ' + mensajeErrorMeta(d, r.status)), { codigo: 502 });
    const estado = String(d.status || 'PENDING');
    await client.query(`UPDATE plantillas_wa SET meta_id = $2, meta_estado = $3, meta_motivo = '', actualizada = NOW() WHERE id = $1`, [id, String(d.id || ''), estado]);
    await registrar(u, 'enviar_plantilla_meta', 'plantilla', p.nombre, '', '', estado);
    return { ok: true, estado };
  }
  // Pide a Meta el estado de todas las plantillas de la cuenta y lo guarda junto a cada plantilla local.
  async function sincronizarPlantillasMeta(u, f) {
    const { waba, token } = await credencialesMeta(String(f.numero_id || '').trim());
    let url = `https://graph.facebook.com/${VERSION_META}/${encodeURIComponent(waba)}/message_templates?fields=id,name,status,rejected_reason&limit=100`;
    const enMeta = [];
    for (let pagina = 0; url && pagina < 10; pagina++) {
      const r = await llamarMeta(url, { headers: { Authorization: 'Bearer ' + token } });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw Object.assign(new Error('Meta no devolvió las plantillas: ' + mensajeErrorMeta(d, r.status)), { codigo: 502 });
      enMeta.push(...(d.data || []));
      url = (d.paging && d.paging.next) || '';
    }
    const locales = (await client.query('SELECT id, nombre FROM plantillas_wa')).rows;
    const sinEnMeta = [];
    let actualizadas = 0;
    for (const p of locales) {
      const m = enMeta.find(x => x.name === p.nombre);
      if (!m) { sinEnMeta.push(p.nombre); continue; }
      await client.query(`UPDATE plantillas_wa SET meta_id = $2, meta_estado = $3, meta_motivo = $4, actualizada = NOW() WHERE id = $1`,
        [p.id, String(m.id || ''), String(m.status || ''), m.rejected_reason && m.rejected_reason !== 'NONE' ? texto(m.rejected_reason, 300) : '']);
      actualizadas++;
    }
    await registrar(u, 'sincronizar_plantillas_meta', 'whatsapp', 'plantillas', '', '', `${actualizadas} actualizadas`);
    return { ok: true, actualizadas, sin_en_meta: sinEnMeta };
  }

  // Configuración de la conexión con Meta (solo Programador, desde Oficina).
  async function configWhatsapp() {
    return { verify_token: await leerConfigAuto('verify_token_whatsapp'), app_secret_configurada: Boolean(descifrarAuto(await leerConfigAuto('app_secret_whatsapp_enc'))), token_sistema_configurado: Boolean(descifrarAuto(await leerConfigAuto('token_sistema_meta'))), waba_id: await wabaId() };
  }
  // Un solo token para todas las cuentas (usuario del sistema de Kaizen). Va cifrado y no se vuelve a mostrar.
  async function guardarTokenSistema(u, f) {
    const token = String(f.token || '').trim();
    if (token.length < 20 || /\s/.test(token)) throw Object.assign(new Error('El token no parece válido. Pega el token completo que genera Meta.'), { codigo: 400 });
    await client.query(`INSERT INTO automatizacion_config (clave, valor) VALUES ('token_sistema_meta', $1)
      ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor`, [cifrarAuto(token)]);
    await registrar(u, 'guardar_token_sistema_meta', 'whatsapp', 'sistema', '', '', 'token del sistema guardado (cifrado)');
    return { ok: true };
  }
  async function guardarSecretoWhatsapp(u, f) {
    const secreto = String(f.app_secret || '').trim();
    if (!/^[a-f0-9]{16,64}$/i.test(secreto)) throw Object.assign(new Error('La clave de la app debe ser el código de 32 caracteres de Meta.'), { codigo: 400 });
    await client.query(`INSERT INTO automatizacion_config (clave, valor) VALUES ('app_secret_whatsapp_enc', $1)
      ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor`, [cifrarAuto(secreto)]);
    await registrar(u, 'configurar_whatsapp_meta', 'whatsapp', 'app', '', '', 'clave de la app guardada (cifrada)');
    return { ok: true };
  }

  // Lo usa el flujo de n8n de cada cliente: entrega el prompt armado y la clave de OpenRouter del cliente.
  // No tiene sesión: se protege con la clave de n8n (cabecera x-clave-n8n).
  async function manejarN8n(req, res, url, { json }) {
    const esperada = await claveN8n();
    const dada = String(req.headers['x-clave-n8n'] || '');
    const ok = Boolean(esperada) && dada.length === esperada.length && crypto.timingSafeEqual(Buffer.from(dada), Buffer.from(esperada));
    if (!ok) return json(res, 401, { error: 'Clave de n8n no válida.' });
    if (req.method !== 'GET' || url !== '/api/n8n/automatizacion') return json(res, 404, { error: 'No existe esa ruta.' });
    const slug = texto(new URL(req.url, 'http://x').searchParams.get('slug'), 30).toLowerCase();
    const fila = (await client.query('SELECT nombre, slug, perfil FROM automatizacion_clientes WHERE slug = $1', [slug])).rows[0];
    if (!fila) return json(res, 404, { error: 'No hay cliente de automatización con ese subdominio.' });
    const perfil = fila.perfil || {};
    const ia = perfil.ia || {};
    const modelo = /sonnet/i.test(ia.modelo || '') ? 'anthropic/claude-sonnet-5.5' : 'anthropic/claude-haiku-5.5';
    // Lo que el cliente le enseñó en su panel (ajustes, memoria 👍/👎 y archivos) también va en las respuestas reales.
    let aprendido = '';
    // El flujo puede mandar el mensaje que llegó (?q=...): así se eligen las partes de los archivos que tienen que ver.
    const consulta = String(new URL(req.url, 'http://x').searchParams.get('q') || new URL(req.url, 'http://x').searchParams.get('mensaje') || '').slice(0, 2000);
    try { aprendido = (await puente.iaContexto(fila.slug, consulta)).contexto || ''; } catch (err) { /* sin panel del cliente: solo la base */ }
    return json(res, 200, {
      activo: ia.activa === true,
      nombre: fila.nombre, slug: fila.slug, modelo,
      prompt: [armarPrompt(perfil, fila.nombre, await promptsList()), aprendido].filter(Boolean).join('\n\n'),
      openrouter_key: descifrarAuto(ia.clave_openrouter_enc) || await claveIAGeneral()
    });
  }

  async function promptsList() {
    return (await client.query('SELECT clave, nombre, texto, orden FROM automatizacion_prompts ORDER BY orden, clave')).rows;
  }

  // Arma el prompt final de un cliente: reglas generales + tipo de negocio + datos del cliente.
  function armarPrompt(perfil, nombreCliente, prompts) {
    const ia = perfil.ia || {};
    const mapa = Object.fromEntries(prompts.map(p => [p.clave, p.texto]));
    const cambios = { negocio: nombreCliente || 'el negocio', tono: ia.tono || 'amable y directo' };
    const base = (mapa.maestro || '').replace(/\{(\w+)\}/g, (_, k) => (cambios[k] !== undefined ? cambios[k] : ''));
    const tipo = mapa[ia.tipo] || mapa.otro || '';
    const datos = [
      ['Qué vende o qué ofrece', ia.que_ofrece], ['Zona y horario', ia.zona_horario], ['Formas de pago', ia.pagos],
      ['La IA NO puede prometer', ia.no_prometer], ['Cuándo pasar a una persona', ia.pasar_persona]
    ].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('\n');
    return [base, tipo && 'Tipo de negocio: ' + tipo, datos && 'Datos del cliente:\n' + datos].filter(Boolean).join('\n\n');
  }

  // Cifrado de la clave de OpenRouter de cada cliente (misma técnica que Operaciones; la clave nunca vuelve al navegador).
  const llaveAuto = () => crypto.createHash('sha256').update('automatizacion|' + String((config.sesion && config.sesion.secreto) || '')).digest();
  function cifrarAuto(t) {
    if (!t) return '';
    const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', llaveAuto(), iv);
    const d = Buffer.concat([c.update(String(t), 'utf8'), c.final()]);
    return Buffer.concat([iv, c.getAuthTag(), d]).toString('base64');
  }
  function descifrarAuto(b) {
    if (!b) return '';
    try {
      const x = Buffer.from(b, 'base64');
      const d = crypto.createDecipheriv('aes-256-gcm', llaveAuto(), x.subarray(0, 12));
      d.setAuthTag(x.subarray(12, 28));
      return Buffer.concat([d.update(x.subarray(28)), d.final()]).toString('utf8');
    } catch (e) { return ''; }
  }
  async function claveN8n() {
    return (await client.query("SELECT valor FROM automatizacion_config WHERE clave = 'clave_n8n'")).rows[0]?.valor || '';
  }
  // Clave de OpenRouter de Kaizen: la usan los clientes que no tengan una propia.
  async function claveIAGeneral() {
    return descifrarAuto(await leerConfigAuto('openrouter_enc'));
  }
  async function guardarClaveIA(u, f) {
    const clave = String(f.clave || '').trim();
    if (!clave) throw Object.assign(new Error('Escribe la clave de OpenRouter.'), { codigo: 400 });
    await client.query(`INSERT INTO automatizacion_config (clave, valor) VALUES ('openrouter_enc', $1)
      ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor`, [cifrarAuto(clave)]);
    await registrar(u, 'editar_clave_ia', 'automatizacion', 'openrouter', '', '', '');
    return { ok: true };
  }

  function claveDe(t) {
    return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '').slice(0, 36) || 'tipo';
  }
  // Busca una plantilla por nombre (sin distinguir mayúsculas) o por clave. Devuelve la clave o null.
  function tipoExistente(nombre, prompts) {
    const n = String(nombre || '').trim().toLowerCase();
    if (!n || n === 'maestro') return null;
    const p = prompts.find(x => x.clave !== 'maestro' && (x.nombre.toLowerCase() === n || x.clave === n));
    return p ? p.clave : null;
  }
  // Crea una plantilla nueva. Si no se escribe texto, empieza con el de "otro negocio" para que la edites después.
  async function insertarPlantilla(u, nombre, textoPlantilla) {
    const prompts = await promptsList();
    const base = claveDe(nombre);
    let clave = base, n = 2;
    while (prompts.some(p => p.clave === clave)) clave = base + '_' + (n++);
    const orden = Math.max(0, ...prompts.map(p => Number(p.orden) || 0)) + 1;
    await client.query('INSERT INTO automatizacion_prompts (clave, nombre, texto, orden) VALUES ($1, $2, $3, $4)', [clave, nombre, textoPlantilla, orden]);
    await registrar(u, 'crear_plantilla_ia', 'prompt', clave, '', '', nombre);
    return clave;
  }
  // Al guardar un cliente: si el tipo escrito no existe, se crea su plantilla.
  async function resolverTipo(u, nombre) {
    const n = texto(nombre, 80);
    if (!n) return 'otro';
    const existente = tipoExistente(n, await promptsList());
    if (existente) return existente;
    const otro = (await promptsList()).find(p => p.clave === 'otro');
    return insertarPlantilla(u, n, otro ? otro.texto : '');
  }
  async function crearPrompt(u, f) {
    const nombre = texto(f.nombre, 80);
    const nuevo = String(f.texto ?? '').trim().slice(0, 4000);
    if (!nombre) throw Object.assign(new Error('Escribe el nombre del tipo de negocio.'), { codigo: 400 });
    if (!nuevo) throw Object.assign(new Error('Escribe el texto de la plantilla.'), { codigo: 400 });
    if (tipoExistente(nombre, await promptsList())) throw Object.assign(new Error('Ya existe una plantilla con ese nombre. Edítala abajo.'), { codigo: 400 });
    return { clave: await insertarPlantilla(u, nombre, nuevo) };
  }

  // Solo el Programador edita los prompts (la ruta ya lo exige: Empresas es solo Programador).
  async function guardarPrompt(u, f) {
    const clave = texto(f.clave, 40);
    const nuevo = String(f.texto ?? '').trim().slice(0, 4000);
    if (!nuevo) throw Object.assign(new Error('El texto del prompt no puede quedar vacío.'), { codigo: 400 });
    const r = await client.query('UPDATE automatizacion_prompts SET texto = $2, actualizado = NOW() WHERE clave = $1 RETURNING clave', [clave, nuevo]);
    if (!r.rowCount) throw Object.assign(new Error('Ese prompt no existe.'), { codigo: 404 });
    await registrar(u, 'editar_prompt_ia', 'prompt', clave, '', '', '');
    return { ok: true };
  }

  async function guardarAutomatizacion(u, f) {
    const nombre = texto(f.nombre, 120);
    const slug = texto(f.slug, 30).toLowerCase();
    if (!nombre) throw Object.assign(new Error('Falta el nombre del cliente.'), { codigo: 400 });
    if (!SLUG.test(slug) || RESERVADOS.has(slug) || slug === 'demo') {
      throw Object.assign(new Error(`Subdominio: "${slug}" no sirve o está reservado. Usa de 3 a 30 letras minúsculas, números o guiones (ej.: premios-carrasco).`), { codigo: 400, campo: 'slug' });
    }
    const id = Number(f.id) || 0;
    const ocupado = (await client.query('SELECT id FROM automatizacion_clientes WHERE slug = $1', [slug])).rows[0];
    if (ocupado && ocupado.id !== id) throw Object.assign(new Error('Ya hay un cliente de automatización con ese subdominio.'), { codigo: 400, campo: 'slug' });
    // La automatización va dentro de una empresa. Si no se dice cuál, al crearla se le arma una empresa sin panel.
    const actual = id ? (await client.query('SELECT empresa_id FROM automatizacion_clientes WHERE id = $1', [id])).rows[0] : null;
    let empresaId = Number(f.empresa_id) || (actual && actual.empresa_id) || null;
    // Sin empresa dicha: si hay una con el mismo subdominio y sin automatización, va dentro de esa.
    if (!empresaId) {
      const misma = (await client.query(`SELECT e.id FROM empresas e WHERE e.slug = $1
        AND NOT EXISTS (SELECT 1 FROM automatizacion_clientes a WHERE a.empresa_id = e.id AND a.id <> $2)`, [slug, id])).rows[0];
      if (misma) empresaId = misma.id;
    }
    if (empresaId) {
      if (!(await client.query('SELECT 1 FROM empresas WHERE id = $1', [empresaId])).rowCount) throw Object.assign(new Error('Esa empresa ya no existe.'), { codigo: 404 });
      const otra = (await client.query('SELECT id FROM automatizacion_clientes WHERE empresa_id = $1 AND id <> $2', [empresaId, id])).rows[0];
      if (otra) throw Object.assign(new Error('Esa empresa ya tiene su automatización.'), { codigo: 400 });
    }
    if ((await client.query('SELECT 1 FROM empresas WHERE slug = $1 AND id IS DISTINCT FROM $2', [slug, empresaId])).rowCount) {
      throw Object.assign(new Error('Ese subdominio ya lo usa otra empresa.'), { codigo: 400, campo: 'slug' });
    }
    const entrada = f.perfil || {};
    const claveTipo = await resolverTipo(u, (entrada.ia || {}).tipo_nombre);
    const previo = id ? (await client.query('SELECT perfil FROM automatizacion_clientes WHERE id = $1', [id])).rows[0] : null;
    const claveNueva = String((entrada.ia || {}).clave_openrouter || '').trim();
    const encPrevio = previo && previo.perfil && previo.perfil.ia ? previo.perfil.ia.clave_openrouter_enc : '';
    const perfilLimpio = limpiarPerfil({ ...entrada, ia: { ...(entrada.ia || {}), tipo: claveTipo } });
    perfilLimpio.ia.clave_openrouter_enc = claveNueva ? cifrarAuto(claveNueva) : (encPrevio || '');
    const perfil = JSON.stringify(perfilLimpio);
    if (id) {
      const r = await client.query('UPDATE automatizacion_clientes SET slug = $1, nombre = $2, perfil = $3::jsonb, empresa_id = COALESCE($5, empresa_id), actualizado = NOW() WHERE id = $4 RETURNING id',
        [slug, nombre, perfil, id, empresaId]);
      if (!r.rows[0]) throw Object.assign(new Error('Ese cliente ya no existe.'), { codigo: 404 });
    } else {
      const r = await client.query('INSERT INTO automatizacion_clientes (slug, nombre, perfil, empresa_id) VALUES ($1, $2, $3::jsonb, $4) RETURNING id', [slug, nombre, perfil, empresaId]);
      if (!empresaId) await unirAutomatizacion();
      await registrar(u, 'crear_automatizacion', 'cliente', slug, '', '', nombre);
      return { id: r.rows[0].id };
    }
    await registrar(u, 'editar_automatizacion', 'cliente', slug, '', '', nombre);
    return { id };
  }

  async function crearEmpresa(u, f, esDemo) {
    const slug = esDemo ? 'demo' : texto(f.slug, 30).toLowerCase();
    const nombre = esDemo ? 'Demo de ventas' : texto(f.nombre, 120);
    if (!nombre) throw Object.assign(new Error('Falta el nombre de la empresa.'), { codigo: 400 });
    if (!SLUG.test(slug) || (!esDemo && (RESERVADOS.has(slug) || slug === 'demo'))) {
      const motivo = RESERVADOS.has(slug) || slug === 'demo'
        ? `"${slug}" es una palabra reservada. Usa otra (ej.: ${slug}-viajes).`
        : `"${slug}" no sirve: usa de 3 a 30 letras minúsculas, números o guiones, sin espacios ni acentos (ej.: viajes-caribe).`;
      throw Object.assign(new Error('Subdominio: ' + motivo), { codigo: 400, campo: 'slug' });
    }
    if ((await client.query('SELECT 1 FROM empresas WHERE slug = $1', [slug])).rowCount) {
      throw Object.assign(new Error('Ya existe una empresa con ese subdominio.'), { codigo: 400 });
    }
    if (!esDemo && (await client.query('SELECT 1 FROM automatizacion_clientes WHERE slug = $1', [slug])).rowCount) {
      throw Object.assign(new Error('Ese subdominio ya lo usa la automatización de otra empresa.'), { codigo: 400, campo: 'slug' });
    }
    const admin = esDemo ? null : { usuario: texto(f.admin && f.admin.usuario, 50).toLowerCase(), nombre: texto(f.admin && f.admin.nombre, 100) };
    if (admin && (!/^[a-z0-9._-]{3,50}$/.test(admin.usuario) || !admin.nombre)) {
      throw Object.assign(new Error('El usuario principal necesita nombre y un usuario de 3 a 50 letras o números (sin espacios).'), { codigo: 400 });
    }
    if (admin && admin.usuario === u.usuario) throw Object.assign(new Error('El usuario principal no puede llamarse igual que el programador.'), { codigo: 400 });

    const base = 'panel_' + slug.replace(/-/g, '_');
    const existe = (await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [base])).rowCount;
    if (existe) throw Object.assign(new Error(`Ya hay una base de datos llamada ${base}. Elige otro subdominio.`), { codigo: 400 });
    const puerto = await siguientePuerto();
    await client.query(`CREATE DATABASE "${base}"`);
    let e = { slug, base_datos: base, puerto };
    try {
      e = (await client.query(
        "INSERT INTO empresas (slug, nombre, base_datos, puerto, es_demo, estado, administracion) VALUES ($1, $2, $3, $4, $5, 'creando', $6) RETURNING *",
        [slug, nombre, base, puerto, !!esDemo, f.administracion === 'centralia' ? 'centralia' : 'kaizen'])).rows[0];
      const r = await terminarCreacion(u, f, esDemo, e, admin);
      await client.query("UPDATE empresas SET estado = 'activa' WHERE id = $1", [e.id]);
      return r;
    } catch (err) {
      // Si algo falla a mitad, se deshace todo: no quedan empresas a medias.
      await borrarTodo(e).catch(x => console.log('No se pudo deshacer la empresa', slug, x.message));
      throw Object.assign(new Error('No se creó la empresa (se deshizo todo, puedes volver a intentarlo): ' + err.message), { codigo: err.codigo || 500 });
    }
  }

  async function terminarCreacion(u, f, esDemo, e, admin) {
    const { slug, nombre, base_datos: base, puerto } = e;
    const ajustes = ajustesDesde(e, esDemo ? {} : f);
    escribirAjustes(e, ajustes);
    await client.query('UPDATE empresas SET correo = $1 WHERE id = $2', [resumenCorreo(ajustes), e.id]);

    if (!(await encender(e))) {
      let detalle = '';
      try { detalle = fs.readFileSync(path.join(carpetaDe(e), 'panel-error.log'), 'utf8').trim().split('\n').slice(-3).join(' ').slice(0, 300); } catch (err) {}
      throw Object.assign(new Error('su panel no encendió.' + (detalle ? ' Detalle: ' + detalle : ' Revisa que Postgres (Docker) esté encendido.')), { codigo: 500 });
    }
    // El panel nuevo ya creó sus tablas. Ahora: grupos, usuarios, nombre y módulos.
    const yo = (await client.query('SELECT usuario, nombre, password_hash FROM usuarios WHERE usuario = $1', [u.usuario])).rows[0];
    const claveAdmin = claveAleatoria(10);
    await conEmpresa(e, async db => {
      for (const [g, permisos] of Object.entries(GRUPOS)) {
        if (!esDemo && g.startsWith('Visitante')) continue;
        await db.query('INSERT INTO grupos (nombre, permisos, protegido) VALUES ($1, $2, FALSE) ON CONFLICT (nombre) DO NOTHING', [g, permisos]);
      }
      // El programador entra a todas las empresas con su mismo usuario y clave del central.
      await db.query(`INSERT INTO usuarios (usuario, nombre, grupo, empresa, password_hash, activo, debe_cambiar, permisos)
        VALUES ($1, $2, 'Programador', 'todas', $3, TRUE, FALSE, '{}') ON CONFLICT (usuario) DO NOTHING`, [yo.usuario, yo.nombre, yo.password_hash]);
      if (admin) {
        await db.query(`INSERT INTO usuarios (usuario, nombre, grupo, empresa, password_hash, activo, debe_cambiar, permisos)
          VALUES ($1, $2, 'Gerencia', 'todas', $3, TRUE, TRUE, '{}')`, [admin.usuario, admin.nombre, bcrypt.hashSync(claveAdmin, 10)]);
      }
      await db.query('UPDATE empresa_datos SET nombre = $1 WHERE id = 1', [esDemo ? 'Agencia Demo Caribe' : nombre]);
      const modulos = Object.fromEntries(Object.keys(MODULOS).map(k => [k, f.modulos ? f.modulos[k] === true : MODULOS[k].porDefecto]));
      await db.query('UPDATE cuenta SET modulos = $1, pago = $2 WHERE id = 1', [modulos, admin ? { usuario: admin.usuario } : {}]);
      if (esDemo) await sembrarDemo(db);
    });
    await registrar(u, esDemo ? 'crear_demo' : 'crear_empresa', 'empresa', slug, '', base, `${nombre} en el puerto ${puerto}`);
    return { ok: true, id: e.id, url: urlDe(e), puerto, admin: admin ? { usuario: admin.usuario, clave: claveAdmin } : null };
  }

  // ---------- Lista y detalle ----------

  async function detalle(e) {
    if (e.sin_panel) {
      const c = e.cuenta_central || {};
      const pago = e.pago || {};
      return {
        id: e.id, slug: e.slug, nombre: e.nombre, puerto: null, estado: e.estado, es_demo: e.es_demo, url: urlDe(e),
        externa: false, sin_panel: true, base_datos: null, administracion: e.administracion || 'kaizen',
        creado: e.creado, correo: {}, pagoCentral: pago, vivo: false, numeros: {}, usuarios: [], motor: null,
        cuenta: { estado: c.estado || 'activa', motivo: c.motivo || '', pago, pagado: c.pagado || null },
        etapaPago: pago.activo ? etapaPago(pago, c.pagado || null) : null,
        modulos: Object.fromEntries(Object.keys(MODULOS).map(k => [k, Boolean(c.modulos && c.modulos[k])]))
      };
    }
    const vivo = await responde(e);
    let info = {};
    try {
      info = await conEmpresa(e, async db => {
        const c = (await db.query('SELECT estado, motivo, modulos, pago, pagado FROM cuenta WHERE id = 1')).rows[0] || {};
        const n = (await db.query(`SELECT
            (SELECT COUNT(*)::int FROM usuarios WHERE activo = TRUE AND grupo <> 'Programador' AND vence IS NULL) AS usuarios,
            (SELECT COUNT(*)::int FROM clasificacion WHERE creado >= date_trunc('day', NOW())) AS correos_hoy,
            (SELECT MAX(creado) FROM clasificacion) AS ultimo_correo`)).rows[0];
        const motor = (await db.query("SELECT mensaje, fin FROM motor_estado WHERE id = 1").catch(() => ({ rows: [] }))).rows[0] || null;
        const usuarios = (await db.query("SELECT usuario, nombre, grupo FROM usuarios WHERE activo = TRUE AND grupo <> 'Programador' AND vence IS NULL ORDER BY nombre")).rows;
        return { cuenta: c, numeros: n, motor, usuarios };
      });
    } catch (err) { info = { error: 'Sin conexión con su base de datos: ' + err.message }; }
    const c = info.cuenta || {};
    const etapa = c.pago ? etapaPago({ ...c.pago, activo: c.pago.activo }, c.pagado) : null;
    return {
      id: e.id, slug: e.slug, nombre: e.nombre, puerto: e.puerto, estado: e.estado, es_demo: e.es_demo, url: urlDe(e),
      externa: e.externa, sin_panel: false, base_datos: e.base_datos, administracion: e.administracion || 'kaizen',
      creado: e.creado, correo: e.correo, pagoCentral: e.pago, vivo, ...info, etapaPago: etapa,
      modulos: Object.fromEntries(Object.keys(MODULOS).map(k => [k, c.modulos && typeof c.modulos[k] === 'boolean' ? c.modulos[k] : MODULOS[k].porDefecto]))
    };
  }

  async function empresa(id) {
    const e = (await client.query('SELECT * FROM empresas WHERE id = $1', [Number(id)])).rows[0];
    if (!e) throw Object.assign(new Error('Empresa no encontrada.'), { codigo: 404 });
    return e;
  }

  async function plantillasPorId() {
    return new Map((await client.query('SELECT * FROM plantillas_mensaje')).rows.map(x => [x.id, x]));
  }

  // Lleva el ajuste de cobro (con los textos de las plantillas elegidas) a la base de la empresa.
  async function aplicarPago(e) {
    const p = e.pago || {};
    const plantillas = await plantillasPorId();
    const mensajes = {};
    for (const etapa of ['antes', 'dia', 'vencido']) {
      const t = p.plantillas && plantillas.get(Number(p.plantillas[etapa]));
      mensajes[etapa] = t ? t.texto : TEXTOS_PAGO[etapa];
    }
    await conEmpresa(e, db => db.query('UPDATE cuenta SET pago = $1, actualizado = NOW() WHERE id = 1', [{
      activo: !!p.activo, dia: p.dia, monto: p.monto, moneda: p.moneda, diasAntes: p.diasAntes, usuario: p.usuario, desde: p.desde, mensajes
    }]));
  }

  // ---------- Demo: accesos de 48 horas ----------

  async function demo() {
    return (await client.query('SELECT * FROM empresas WHERE es_demo = TRUE LIMIT 1')).rows[0] || null;
  }

  // ---------- Inteligencia artificial (OpenRouter) ----------

  const OPENROUTER = (aj.openrouterUrl || 'https://openrouter.ai/api/v1').replace(/\/$/, '');
  let modelosGuardados = null;

  // Modelos de OpenRouter que leen imágenes (el motor manda las capturas de reservas), con su precio.
  async function modelos() {
    if (modelosGuardados && Date.now() - modelosGuardados.en < 3600000) return modelosGuardados.lista;
    try {
      const control = new AbortController();
      const reloj = setTimeout(() => control.abort(), 15000);
      const r = await fetch(OPENROUTER + '/models', { signal: control.signal }).finally(() => clearTimeout(reloj));
      const d = await r.json();
      const porMillon = v => (Number(v) > 0 ? Math.round(Number(v) * 1e6 * 100) / 100 : 0);
      const lista = (d.data || [])
        .filter(m => MODELO_VALIDO.test(m.id || '') && ((m.architecture && (m.architecture.input_modalities || []).includes('image')) || /image/.test((m.architecture && m.architecture.modality) || '')))
        .map(m => ({ id: m.id, nombre: m.name || m.id, imagenes: true, entrada: porMillon(m.pricing && m.pricing.prompt), salida: porMillon(m.pricing && m.pricing.completion) }))
        .sort((a, b) => a.nombre.localeCompare(b.nombre));
      if (!lista.length) throw new Error('lista vacía');
      modelosGuardados = { en: Date.now(), lista };
      return lista;
    } catch (err) {
      return MODELOS_RESPALDO;
    }
  }

  // Prueba real: una pregunta mínima al modelo con esa clave (cuesta una fracción de centavo).
  async function probarIA(apiKey, modelo) {
    if (!apiKey) return { ok: false, error: 'Falta la clave de OpenRouter.' };
    if (!MODELO_VALIDO.test(modelo || '')) return { ok: false, error: 'El nombre del modelo no es válido (ej.: anthropic/claude-haiku-5.5).' };
    const control = new AbortController();
    const reloj = setTimeout(() => control.abort(), 30000);
    try {
      const r = await fetch(OPENROUTER + '/chat/completions', {
        method: 'POST', signal: control.signal,
        headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: modelo, max_tokens: 5, messages: [{ role: 'user', content: 'Responde solo: OK' }] })
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.choices) {
        let saldo = null;
        try {
          const k = await (await fetch(OPENROUTER + '/key', { headers: { Authorization: 'Bearer ' + apiKey } })).json();
          if (k && k.data && k.data.limit_remaining !== undefined && k.data.limit_remaining !== null) saldo = Math.round(k.data.limit_remaining * 100) / 100;
        } catch (err) {}
        return { ok: true, mensaje: `La clave funciona y el modelo ${modelo} respondió.` + (saldo !== null ? ` Le quedan US$ ${saldo} de límite.` : '') };
      }
      const detalle = (d.error && (d.error.message || d.error)) || ('código ' + r.status);
      const motivo = r.status === 401 ? 'La clave de OpenRouter no es válida.'
        : r.status === 402 ? 'La cuenta de OpenRouter no tiene saldo.'
        : r.status === 404 || /model/i.test(String(detalle)) ? `OpenRouter no encontró el modelo "${modelo}".`
        : 'OpenRouter respondió con error: ' + String(detalle).slice(0, 200);
      return { ok: false, error: motivo };
    } catch (err) {
      return { ok: false, error: err.name === 'AbortError' ? 'OpenRouter tardó demasiado en responder.' : 'No hay conexión con OpenRouter: ' + err.message };
    } finally {
      clearTimeout(reloj);
    }
  }

  // ---------- Panel del cliente (pestaña "Panel del cliente" en la ficha de automatización) ----------
  // Oficina manda al panel del cliente lo que decide el dueño; el cliente nunca entra a Oficina.
  const MODULOS_PANEL = ['redes', 'conversaciones', 'plantillas', 'chat', 'crm', 'entreno', 'pagos', 'correo'];
  // Zentralia Desk vive en una sola dirección para todas las empresas (cada una entra con su usuario): desk.kaizenia.app → panel del cliente (3110).
  const deskBase = () => String((config.panelCliente && config.panelCliente.urlDesk) || ('https://desk.' + (aj.dominio || 'kaizenia.app'))).replace(/\/+$/, '');
  // Botón «Zentralia Desk» del panel de correo de esta misma empresa (la del central, ej. Somos Viajes): su cliente de automatización con el Desk encendido.
  const cacheDesk = { t: 0, v: null };
  async function deskDelCorreo() {
    if (!puente) return null;
    if (Date.now() - cacheDesk.t < 60000) return cacheDesk.v;
    let v = null;
    try {
      const base = (config.db && config.db.database) || '';
      const e = (await client.query('SELECT id, slug FROM empresas WHERE base_datos = $1 LIMIT 1', [base])).rows[0];
      const auto = e && (await client.query('SELECT slug FROM automatizacion_clientes WHERE empresa_id = $1 OR slug = $2 ORDER BY (empresa_id = $1) DESC NULLS LAST LIMIT 1', [e.id, e.slug])).rows[0];
      const est = auto && await puente.estado(auto.slug).catch(() => null);
      if (est && est.desk && est.desk.activo) v = { slug: auto.slug };
    } catch (err) { v = null; }
    cacheDesk.t = Date.now(); cacheDesk.v = v;
    return v;
  }
  async function deskEntrarCorreo(u) {
    const d = await deskDelCorreo();
    if (!d) throw Object.assign(new Error('Zentralia Desk no está encendido para esta empresa.'), { codigo: 404 });
    const r = await puente.deskEntrar(d.slug, { tipo: 'correo', usuario: u.usuario, nombre: u.nombre || u.usuario, gerente: ['Gerente', 'Programador'].includes(u.grupo) });
    return deskBase() + r.ruta;
  }
  // Botón «🖥️ Zentralia Desk» en el panel de correo de la empresa (sirve para cualquier panel, también los externos como Somos Viajes):
  // se guarda en la base de ese panel la dirección del Desk, la cuenta y una clave para firmar el enlace de entrada.
  async function vincularDeskCorreo(c) {
    const fila = (await client.query('SELECT empresa_id FROM automatizacion_clientes WHERE id = $1', [c.id])).rows[0];
    const e = fila && fila.empresa_id && (await client.query('SELECT * FROM empresas WHERE id = $1', [fila.empresa_id])).rows[0];
    if (!e) return { ok: false, motivo: 'Este cliente no está unido a una empresa con panel de correo.' };
    if (e.sin_panel || !e.base_datos) return { ok: false, motivo: 'Esta empresa no tiene panel de correo.' };
    const r = await puente.deskCorreoClave(c.slug);
    // El Desk le pregunta a este panel (en el mismo servidor) si el usuario y la clave del correo son correctos.
    const est = await puente.configurar({ usuario: c.slug, desk_correo_url: e.puerto ? `http://127.0.0.1:${e.puerto}` : '' });
    const dom = est && est.estado && est.estado.desk_dominio;
    const valor = JSON.stringify({ url: dom ? 'https://' + dom : deskBase(), cuenta: c.slug, clave: r.clave });
    await conEmpresa(e, async db => {
      await db.query("CREATE TABLE IF NOT EXISTS zentralia_ajustes (clave TEXT PRIMARY KEY, valor TEXT NOT NULL DEFAULT '')");
      await db.query("INSERT INTO zentralia_ajustes (clave, valor) VALUES ('desk_vinculo', $1) ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor", [valor]);
    });
    return { ok: true, empresa: e.nombre };
  }
  async function desvincularDeskCorreo(c) {
    const fila = (await client.query('SELECT empresa_id FROM automatizacion_clientes WHERE id = $1', [c.id])).rows[0];
    const e = fila && fila.empresa_id && (await client.query('SELECT * FROM empresas WHERE id = $1', [fila.empresa_id])).rows[0];
    if (!e || e.sin_panel || !e.base_datos) return;
    await conEmpresa(e, db => db.query("DELETE FROM zentralia_ajustes WHERE clave = 'desk_vinculo'")).catch(() => {});
  }
  async function clienteAuto(slug) {
    const fila = (await client.query('SELECT id, slug, nombre, perfil FROM automatizacion_clientes WHERE slug = $1', [texto(slug, 30).toLowerCase()])).rows[0];
    if (!fila) throw Object.assign(new Error('No existe ese cliente de automatización.'), { codigo: 404 });
    return fila;
  }
  // El estado de cada red sale de lo que ya marcaste en Conexiones: sin dato = sin conectar; con permisos de Meta y activo asignado = activo.
  function redesParaPanel(perfil) {
    const r = perfil.redes || {}, m = perfil.meta || {};
    const estado = (tiene, listo) => !tiene ? 'Sin conectar' : (m.permisos_aprobados && listo ? 'Activo' : 'Pendiente de aprobación de Meta');
    const wa = r.whatsapp || {}, ig = r.instagram || {}, fb = r.facebook || {}, tk = r.tiktok || {};
    return {
      whatsapp: { numero: wa.numero_visible || '', estado: estado(wa.numero_id || wa.numero_visible, m.whatsapp_verificado) },
      instagram: { usuario: ig.usuario || '', estado: estado(ig.cuenta_id || ig.usuario, m.instagram_asignado) },
      facebook: { pagina: fb.nombre || '', estado: estado(fb.pagina_id || fb.nombre, m.pagina_asignada) },
      tiktok: { cuenta: tk.cuenta || '', estado: tk.cuenta ? 'Pendiente de aprobación de TikTok' : 'Sin conectar' },
      publicidad: { cuenta: m.cuenta_publicitaria || '', estado: estado(m.cuenta_publicitaria, false) }
    };
  }
  // Empresas de Oficina que ya tienen Chatwoot (para conectar la Bandeja del Desk sin volver a escribir el token).
  async function empresasConChatwoot() {
    try {
      return (await client.query("SELECT id, nombre, chatwoot->>'cuenta' AS cuenta FROM empresas WHERE COALESCE(chatwoot->>'token', '') <> '' AND COALESCE(chatwoot->>'cuenta', '') <> '' ORDER BY nombre")).rows;
    } catch (e) { return []; }
  }
  async function manejarPanelCliente(req, res, url, u, { json, leerCuerpo }) {
    const q = new URL(req.url, 'http://x').searchParams;
    const accion = url.slice('/api/central/panel-cliente/'.length);
    const dominioDe = slug => `${slug}.${aj.dominio || 'kaizenia.app'}`;

    if (req.method === 'GET' && accion === 'avisos') {
      await puente.presenciaTodos().catch(() => {});
      return json(res, 200, await puente.avisos());
    }
    if (req.method === 'POST' && accion === 'avisos/leidos') {
      const f = await leerCuerpo(req);
      return json(res, 200, await puente.avisosLeidos(Array.isArray(f.ids) ? f.ids : []));
    }
    // Programas del Desk por empresa (3 dic): todos los Desk son iguales y aquí se enciende lo que cada empresa tiene.
    if (req.method === 'GET' && accion === 'desk-programas') {
      const autos = (await client.query('SELECT a.slug, a.nombre, a.empresa_id, e.nombre AS empresa FROM automatizacion_clientes a LEFT JOIN empresas e ON e.id = a.empresa_id ORDER BY lower(a.nombre)')).rows;
      const filas = [];
      let nombres = null;
      for (const a of autos) {
        const est = await puente.estado(a.slug).catch(() => null);
        if (!est || !est.desk || !est.desk.activo) continue;
        nombres = nombres || est.desk.programas_nombres || null;
        filas.push({ slug: a.slug, nombre: a.empresa || a.nombre, programas: est.desk.programas || {}, video_ia: est.desk.video_ia || {} });
      }
      return json(res, 200, { empresas: filas, nombres: nombres || {} });
    }
    if (req.method === 'POST' && accion === 'desk-programas') {
      const f = await leerCuerpo(req);
      const c = await clienteAuto(f.slug);
      const programas = Object.fromEntries(Object.entries(f.programas || {}).filter(([k, v]) => /^[a-z_]{2,30}$/.test(k) && typeof v === 'boolean'));
      const r = await puente.configurar({ usuario: c.slug, desk: { programas } });
      await registrar(u, 'desk_programas', 'automatizacion', c.slug, '', JSON.stringify(programas).slice(0, 300), '');
      return json(res, 200, { ok: true, programas: ((r.estado || {}).desk || {}).programas || null });
    }
    if (req.method === 'POST' && accion === 'desk-ia-importar') {
      const f = await leerCuerpo(req);
      const c = await clienteAuto(f.slug);
      const e = (await client.query('SELECT a.empresa_id, e.* FROM automatizacion_clientes a JOIN empresas e ON e.id = a.empresa_id WHERE a.slug = $1', [c.slug]).catch(() => ({ rows: [] }))).rows[0];
      if (!e) return json(res, 400, { error: 'Esta automatización no está unida a una empresa de Oficina.' });
      // Todos los documentos de 🧠 Conocimiento (publicados y borradores; de cada nombre, el publicado o el borrador más nuevo).
      const docs = (await client.query(`SELECT DISTINCT ON (lower(nombre)) nombre, carpeta, subcarpeta, estado, documentos FROM conocimiento_archivos
        WHERE empresa_id = $1 AND estado IN ('publicado', 'borrador') ORDER BY lower(nombre), (estado = 'publicado') DESC, id DESC`, [e.empresa_id]).catch(() => ({ rows: [] }))).rows;
      const textoDoc = d => (Array.isArray(d.documentos) ? d.documentos : []).map(x => [x.titulo ? '# ' + x.titulo : '', Array.isArray(x.lineas) ? x.lineas.join('\n') : (x.texto || '')].filter(Boolean).join('\n')).join('\n\n');
      const archivos = docs.map(d => ({ nombre: [d.carpeta === 'chatbot' ? '' : d.carpeta, d.subcarpeta, d.nombre].filter(Boolean).join(' · '), texto: textoDoc(d) }));
      // Lo que el equipo le enseñó al asistente en el panel de correo (Entrenamiento → reglas aprobadas).
      let reglas = [];
      if (e.base_datos && !e.sin_panel) {
        try { reglas = await conEmpresa(e, async db => (await db.query("SELECT texto, estado FROM reglas_entrenamiento WHERE estado IN ('aprobada', 'confirmada', 'por_aprobar') ORDER BY id")).rows); }
        catch (err) { reglas = []; }
      }
      const aprobadas = reglas.filter(x => x.estado === 'aprobada'), otras = reglas.filter(x => x.estado !== 'aprobada');
      if (aprobadas.length) archivos.push({ nombre: 'Reglas aprobadas del panel de correo', texto: 'Reglas que el equipo le enseñó al asistente (aprobadas):\n\n' + aprobadas.map((x, n) => `${n + 1}. ${x.texto}`).join('\n') });
      if (otras.length) archivos.push({ nombre: 'Reglas por aprobar del panel de correo', texto: 'Reglas que el equipo propuso y todavía no se aprobaron (úsalas con cuidado):\n\n' + otras.map((x, n) => `${n + 1}. ${x.texto}`).join('\n') });
      const ejemplos = (await client.query("SELECT cliente, ideal FROM conocimiento_ejemplos WHERE empresa_id = $1 AND estado = 'aprobado' AND ideal <> '' ORDER BY id DESC LIMIT 300", [e.empresa_id]).catch(() => ({ rows: [] }))).rows;
      const aj = e.conocimiento_ajustes || {};
      const r = await puente.iaImportar(c.slug, { archivos, memoria: ejemplos.map(x => ({ pregunta: x.cliente, respuesta: x.ideal })), instrucciones: aj.instrucciones || '' });
      await registrar(u, 'desk_ia_importar', 'automatizacion', c.slug, '', `${r.archivos} doc · ${r.memoria} resp. · ${reglas.length} reglas`, '');
      return json(res, 200, { ...r, documentos_oficina: docs.length, borradores: docs.filter(d => d.estado === 'borrador').length, reglas_correo: reglas.length, respuestas_oficina: ejemplos.length,
        nombres: archivos.map(a => a.nombre), empresa: e.nombre });
    }
    if (req.method === 'POST' && accion === 'desk-video') {
      const f = await leerCuerpo(req);
      const c = await clienteAuto(f.slug);
      await puente.configurar({ usuario: c.slug, desk: { video_ia: { clave: typeof f.clave === 'string' ? f.clave : undefined, modelo: texto(f.modelo, 120) } } });
      await registrar(u, 'desk_video_ia', 'automatizacion', c.slug, '', f.clave ? 'clave puesta' : (f.clave === '' ? 'clave quitada' : 'modelo'), '');
      return json(res, 200, { ok: true });
    }
    if (req.method === 'GET' && accion === 'desk-modelos') return json(res, 200, await puente.deskModelos());
    // Modelos que crean imágenes en OpenRouter (4 dic): la lista real del día, para elegir el de cada empresa.
    if (req.method === 'GET' && accion === 'modelos-imagen') {
      let r = null; try { r = await fetch(process.env.OPENROUTER_MODELOS || 'https://openrouter.ai/api/v1/models', { signal: AbortSignal.timeout(20000) }); } catch (e) { r = null; }
      const d = r && r.ok ? await r.json().catch(() => ({})) : {};
      const modelos = (Array.isArray(d.data) ? d.data : []).filter(m => ((m.architecture || {}).output_modalities || []).includes('image'))
        .map(m => ({ id: texto(m.id, 120), nombre: texto(m.name, 120), salida: Number((m.pricing || {}).completion) || 0 })).sort((x, y) => x.nombre.localeCompare(y.nombre));
      return json(res, 200, { modelos, error: r && r.ok ? '' : 'No se pudo leer la lista de OpenRouter (¿hay internet en el servidor?). Puedes escribir el modelo a mano.' });
    }
    if (req.method === 'POST' && accion === 'desk-modelo-imagen') {
      const f = await leerCuerpo(req);
      const c = await clienteAuto(f.slug);
      const modelo = texto(f.modelo, 120);
      if (modelo && !/^[\w.:/-]+$/.test(modelo)) return json(res, 400, { error: 'El nombre del modelo no es válido (ej. google/gemini-2.5-flash-image).' });
      await puente.configurar({ usuario: c.slug, ia: { modelo_imagen: modelo } });
      await registrar(u, 'desk_modelo_imagen', 'automatizacion', c.slug, '', modelo || '(el de siempre)', '');
      return json(res, 200, { ok: true });
    }
    if (req.method === 'POST' && accion === 'desk-modelo-guardar') {
      const f = await leerCuerpo(req);
      const r = await puente.deskGuardarModelo(f.modelo || {});
      await registrar(u, 'desk_modelo', 'automatizacion', r.clave, '', texto((f.modelo || {}).n, 60), '');
      return json(res, 200, r);
    }
    if (req.method === 'POST' && accion === 'desk-modelo-borrar') {
      const f = await leerCuerpo(req);
      await puente.deskBorrarModelo(texto(f.clave, 40));
      await registrar(u, 'desk_modelo_borrar', 'automatizacion', texto(f.clave, 40), '', '', '');
      return json(res, 200, { ok: true });
    }
    if (req.method === 'GET' && accion === 'estado') {
      const c = await clienteAuto(q.get('slug'));
      let estado = null;
      try { estado = await puente.estado(c.slug); } catch (e) { if (e.codigo !== 404) throw e; }
      if (!estado) return json(res, 200, { existe: false, usuario: c.slug, dominio: dominioDe(c.slug) });
      const [pl, rc] = await Promise.all([puente.plantillas(c.slug), puente.recibos(c.slug)]);
      return json(res, 200, { existe: true, usuario: c.slug, dominio: dominioDe(c.slug), desk_url: deskBase(), estado, plantillas: pl.plantillas, recibos: rc.recibos, chatwoot_empresas: await empresasConChatwoot() });
    }
    if (req.method === 'GET' && accion === 'desk-usuarios') {
      const c = await clienteAuto(q.get('slug'));
      return json(res, 200, await puente.deskUsuarios(c.slug));
    }
    if (req.method === 'GET' && accion === 'desk-programador') return json(res, 200, await puente.deskProgramador());
    if (req.method === 'POST' && accion === 'desk-programador') {
      const f = await leerCuerpo(req);
      const r = await puente.deskGuardarProgramador(String(f.usuario || ''), String(f.clave || ''));
      await registrar(u, 'desk_programador', 'desk', r.usuario || '', '', '', f.clave ? 'usuario y clave' : 'usuario');
      return json(res, 200, r);
    }
    // Para «Usuarios y accesos»: qué cliente de automatización (cuenta del Desk) tiene cada empresa.
    if (req.method === 'GET' && accion === 'por-empresa') {
      const fila = (await client.query('SELECT slug FROM automatizacion_clientes WHERE empresa_id = $1 ORDER BY id LIMIT 1', [Number(q.get('empresa_id')) || 0])).rows[0];
      if (!fila) return json(res, 200, { slug: '' });
      const estado = await puente.estado(fila.slug).catch(() => null);
      return json(res, 200, { slug: fila.slug, estado, desk_url: deskBase() });
    }
    if (req.method === 'GET' && accion === 'chat') {
      const c = await clienteAuto(q.get('slug'));
      return json(res, 200, await puente.mensajes(c.slug));
    }
    if (req.method === 'GET' && accion === 'archivo') {
      const c = await clienteAuto(q.get('slug'));
      const a = await puente.archivo(c.slug, q.get('id'));
      res.writeHead(200, { 'Content-Type': a.tipo, 'Content-Disposition': a.disposicion || 'attachment', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
      return res.end(a.datos);
    }
    if (req.method !== 'POST') return json(res, 404, { error: 'No encontrado' });
    const f = await leerCuerpo(req);
    const c = await clienteAuto(f.slug);

    if (accion === 'cuenta') {
      const clave = String(f.clave || '');
      if (clave.length < 8) return json(res, 400, { error: 'La contraseña del cliente debe tener al menos 8 caracteres.' });
      const r = await puente.crearCuenta(c.slug, clave, c.nombre);
      await registrar(u, 'panel_cliente_cuenta', 'automatizacion', c.slug, '', '', r.creada ? 'cuenta creada' : 'contraseña cambiada');
      return json(res, 200, { ok: true, creada: r.creada });
    }
    if (accion === 'enviar') {
      const perfil = c.perfil || {}, ia = perfil.ia || {};
      const modulos = Object.fromEntries(MODULOS_PANEL.map(k => [k, !!(f.modulos && f.modulos[k])]));
      const clave = descifrarAuto(ia.clave_openrouter_enc) || await claveIAGeneral();
      const r = await puente.configurar({
        usuario: c.slug, nombre: c.nombre, modulos, redes: redesParaPanel(perfil),
        ia: { prompt_base: armarPrompt(perfil, c.nombre, await promptsList()), modelo: /sonnet/i.test(ia.modelo || '') ? 'anthropic/claude-sonnet-5.5' : 'anthropic/claude-haiku-5.5', ...(clave ? { clave } : {}) }
      });
      await registrar(u, 'panel_cliente_enviar', 'automatizacion', c.slug, '', JSON.stringify(modulos), clave ? 'con clave de IA' : 'sin clave de IA');
      return json(res, 200, { ok: true, estado: r.estado, ia_con_clave: Boolean(clave) });
    }
    if (accion === 'servicio') {
      if (!['activa', 'pausada', 'suspendida'].includes(f.estado)) return json(res, 400, { error: 'El estado debe ser activa, pausada o suspendida.' });
      const r = await puente.configurar({ usuario: c.slug, estado: f.estado, motivo: texto(f.motivo, 300) });
      await registrar(u, 'panel_cliente_servicio', 'automatizacion', c.slug, '', f.estado, texto(f.motivo, 200));
      return json(res, 200, { ok: true, estado: r.estado });
    }
    if (accion === 'plantilla') {
      await puente.decidirPlantilla(c.slug, Number(f.id), f.aprobar === true, texto(f.motivo, 300));
      await registrar(u, 'panel_cliente_plantilla', 'automatizacion', c.slug, '', f.aprobar === true ? 'aprobada' : 'rechazada', texto(f.motivo, 200));
      return json(res, 200, { ok: true });
    }
    if (accion === 'recibo') {
      const monto = Number(String(f.monto || '').replace(',', '.'));
      if (!Number.isFinite(monto) || monto <= 0) return json(res, 400, { error: 'Escribe el monto del recibo.' });
      const r = await puente.crearRecibo({ usuario: c.slug, periodo: texto(f.periodo, 60), monto_centavos: Math.round(monto * 100), vence: texto(f.vence, 10), mensaje: texto(f.mensaje, 600), enlace_pago: texto(f.enlace_pago, 300) });
      await registrar(u, 'panel_cliente_recibo', 'automatizacion', c.slug, '', texto(f.periodo, 60), String(monto));
      return json(res, 200, { ok: true, id: r.id });
    }
    if (accion === 'recibo-pagado') {
      await puente.reciboPagado(c.slug, Number(f.id));
      await registrar(u, 'panel_cliente_pagado', 'automatizacion', c.slug, '', String(f.id), '');
      return json(res, 200, { ok: true });
    }
    if (accion === 'anuncio') {
      await puente.anuncio(c.slug, texto(f.titulo, 120), texto(f.texto, 1000));
      await registrar(u, 'panel_cliente_anuncio', 'automatizacion', c.slug, '', texto(f.titulo, 120), texto(f.texto, 200));
      return json(res, 200, { ok: true });
    }
    if (accion === 'chat') {
      await puente.responder(c.slug, texto(f.texto, 1000));
      return json(res, 200, { ok: true });
    }
    // Zentralia Desk: encender o apagar, modelo de negocio y la Bandeja (Chatwoot). El token viaja por dentro del servidor y el panel lo guarda cifrado.
    if (accion === 'desk') {
      const desk = { activo: f.activo === true, modelo: texto(f.modelo, 30) || 'otro' };
      if (f.chatwoot_empresa) {
        const e = (await client.query('SELECT chatwoot FROM empresas WHERE id = $1', [Number(f.chatwoot_empresa)]).catch(() => ({ rows: [] }))).rows[0];
        const cw = (e && e.chatwoot) || {};
        if (!cw.token || !cw.cuenta) return json(res, 400, { error: 'Esa empresa no tiene Chatwoot configurado.' });
        desk.chatwoot = { url: cw.url || 'http://localhost:3000', cuenta: Number(cw.cuenta), token: cw.token };
      } else if (f.cw_cuenta || f.cw_token) {
        desk.chatwoot = { url: texto(f.cw_url, 200) || 'http://localhost:3000', cuenta: Number(f.cw_cuenta) || 0, ...(f.cw_token ? { token: String(f.cw_token).trim() } : {}) };
      }
      const perfil = c.perfil || {}, ia = perfil.ia || {};
      const clave = descifrarAuto(ia.clave_openrouter_enc) || await claveIAGeneral();
      const r = await puente.configurar({ usuario: c.slug, nombre: c.nombre, desk, ...(desk.activo && clave ? { ia: { clave } } : {}) });
      await registrar(u, 'panel_cliente_desk', 'automatizacion', c.slug, '', desk.activo ? 'encendido · ' + desk.modelo : 'apagado', desk.chatwoot ? 'con Bandeja' : '');
      // El botón del panel de correo se pone (o se quita) solo.
      let correo = '';
      try { if (desk.activo) { const v = await vincularDeskCorreo(c); correo = v.ok ? 'Botón del Desk puesto en el panel de correo de ' + v.empresa + '.' : ''; } else await desvincularDeskCorreo(c); }
      catch (err) { correo = 'No se pudo poner el botón en su panel de correo (¿está encendido?): ' + err.message; }
      return json(res, 200, { ok: true, estado: r.estado, correo });
    }
    // Dirección propia del Desk de esta empresa (ej. somosviajes-desk.kaizenia.app). En Cloudflare va a http://localhost:3110.
    if (accion === 'desk-dominio') {
      const r = await puente.configurar({ usuario: c.slug, desk_dominio: String(f.dominio || '') });
      await registrar(u, 'panel_cliente_desk_dominio', 'automatizacion', c.slug, '', r.estado.desk_dominio || '(ninguna)', '');
      // Si ya tiene el botón en su panel de correo, se actualiza con la dirección nueva.
      if (r.estado.desk_correo) await vincularDeskCorreo(c).catch(() => {});
      return json(res, 200, { ok: true, estado: r.estado });
    }
    // Usuarios del Desk de la empresa (Oficina → Usuarios y accesos).
    if (accion === 'desk-usuario') {
      const r = await puente.deskGuardarUsuario({ ...f, usuario: c.slug });
      await registrar(u, 'panel_cliente_desk_usuario', 'automatizacion', c.slug, '', String(f.accion || 'editar'), String(f.id || ''));
      return json(res, 200, r);
    }
    // Conectar el Desk con el panel de correo de la empresa (botón que reemplaza al CRM).
    if (accion === 'desk-correo') {
      const v = await vincularDeskCorreo(c);
      if (!v.ok) return json(res, 400, { error: v.motivo });
      await registrar(u, 'panel_cliente_desk_correo', 'automatizacion', c.slug, '', v.empresa, 'botón del Desk en su panel de correo');
      return json(res, 200, { ok: true, empresa: v.empresa });
    }
    // «Entrar a su Desk» (Programador): enlace de un solo uso, sin contraseña, con el usuario oculto de Kaizen.
    if (accion === 'desk-entrar') {
      const r = await puente.deskEntrar(c.slug, { tipo: 'kaizen' });
      const est = await puente.estado(c.slug).catch(() => null);
      await registrar(u, 'panel_cliente_desk_entrar', 'automatizacion', c.slug, '', '', 'Kaizen entró al Desk');
      return json(res, 200, { ok: true, url: (est && est.desk_dominio ? 'https://' + est.desk_dominio : deskBase()) + r.ruta });
    }
    // Tienda WooCommerce → Zentralia Desk: encender/apagar, dirección de la tienda y clave secreta del webhook (se muestra una vez).
    if (accion === 'woocommerce') {
      const w = { activo: f.activo === true, tienda: String(f.tienda || ''), nuevo_secreto: f.nuevo_secreto === true };
      const r = await puente.configurar({ usuario: c.slug, woocommerce: w });
      await registrar(u, 'panel_cliente_woocommerce', 'automatizacion', c.slug, '', w.activo ? 'encendida' : 'apagada', w.nuevo_secreto ? 'clave nueva' : '');
      return json(res, 200, { ok: true, estado: r.estado, secreto: r.woo_secreto || '', url: `${deskBase()}/api/woocommerce/${c.slug}` });
    }
    // Prompt maestro de la empresa: la IA lo usa siempre primero (chat, Desk y respuestas). Lo manda el dueño de la empresa a Kaizen.
    if (accion === 'prompt-maestro') {
      const t = String(f.texto || '').slice(0, 60000);
      const r = await puente.configurar({ usuario: c.slug, nombre: c.nombre, ia: { prompt_maestro: t } });
      await registrar(u, 'panel_cliente_prompt_maestro', 'automatizacion', c.slug, '', t ? t.length + ' caracteres' : 'quitado', '');
      return json(res, 200, { ok: true, estado: r.estado });
    }
    if (accion === 'desk-catalogo-base') {
      const r = await puente.deskCatalogoBase(c.slug);
      await registrar(u, 'desk_catalogo_base', 'automatizacion', c.slug, '', String(r.nuevos), '');
      return json(res, 200, r);
    }
    if (accion === 'desk-mantenimiento') {
      const mant = texto(f.mant_usuario, 60).toLowerCase(), claveMant = String(f.clave || '');
      if (claveMant.length < 10) return json(res, 400, { error: 'La contraseña de mantenimiento debe tener al menos 10 caracteres.' });
      await puente.deskMantenimiento(c.slug, mant, claveMant);
      await registrar(u, 'panel_cliente_desk_mant', 'automatizacion', c.slug, '', mant, '');
      return json(res, 200, { ok: true });
    }
    return json(res, 404, { error: 'No encontrado' });
  }

  // ---------- Rutas ----------

  // ---------- Accesos de la demo (2 dic): el socio los crea para sus clientes y elige qué ven ----------
  // Las claves de permisos de cada parte del panel demo. Lo que no se elige queda apagado para ese acceso.
  const PERMISOS_CORREO = ['ver_reservas', 'cambiar_estado', 'responder_correo', 'enviar_correo', 'editar_reservas', 'recibir_reservas', 'editar_ia', 'usar_chat',
    'ver_correo_completo', 'mostrar_imagenes', 'descargar_adjuntos', 'guardar_copia', 'supervisar', 'ver_control', 'ver_todas_empresas', 'exportar_datos'];
  const PERMISOS_OPERACIONES = ['ver_operaciones', 'ver_reservas_op', 'ver_vuelos', 'asignar_servicios', 'imprimir_operativo', 'ver_choferes_vivo', 'crear_reservas', 'ver_precios', 'ver_reportes_op'];
  const PERMISOS_CRM = ['ver_crm'];
  function permisosAccesoDemo(enPanel) {
    const p = {};
    for (const k of PERMISOS_CORREO) p[k] = enPanel.includes('correo');
    for (const k of PERMISOS_OPERACIONES) p[k] = enPanel.includes('operaciones');
    for (const k of PERMISOS_CRM) p[k] = enPanel.includes('crm');
    p.administrar_usuarios = false; p.ver_auditoria = false;
    return p;
  }
  async function columnasAccesoDemo(db) {
    await db.query("ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS creado_por TEXT NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS modulos JSONB");
  }
  // Grupo para la entrada a la Oficina de un acceso con Redes sociales: uno sin permisos (lo que vale es lo del usuario).
  async function grupoMinimo() {
    await client.query("INSERT INTO grupos (nombre, permisos, protegido) VALUES ('Visitante demo', '{}', TRUE) ON CONFLICT (nombre) DO NOTHING");
    return 'Visitante demo';
  }

  async function manejar(req, res, url, u, { json, leerCuerpo, permisos = {} }) {
    if (!activo) return json(res, 404, { error: 'Este panel no es el central.' });
    // Solo la empresa demo: quien tenga el permiso "oficina_demo" puede crearla y verla. Lo demás es del programador.
    const demoPermitida = Boolean(permisos.oficina_demo) && ((url === '/api/central/demo' && req.method === 'GET') || (url === '/api/central/demo/crear' && req.method === 'POST')
      || (url === '/api/central/demo/acceso' && req.method === 'POST'));
    if (u.grupo !== 'Programador' && !demoPermitida) return json(res, 403, { error: 'Solo el programador puede usar Empresas.' });
    // Acciones delicadas: se vuelve a pedir la contraseña del programador.
    const confirmar = async clave => {
      const r = (await client.query('SELECT password_hash FROM usuarios WHERE id = $1', [u.id])).rows[0];
      if (!r || !(await bcrypt.compare(String(clave || ''), r.password_hash))) {
        throw Object.assign(new Error('Contraseña incorrecta. Para esta acción hay que confirmar tu contraseña.'), { codigo: 403 });
      }
    };
    try {
      const m = url.match(/^\/api\/central\/empresas\/(\d+)\/([a-z-]+)$/);

      if (req.method === 'GET' && url === '/api/central/empresas') {
        const lista = (await client.query('SELECT * FROM empresas ORDER BY es_demo, nombre')).rows;
        const detalles = await Promise.all(lista.map(detalle));
        let administraciones = [{ clave: 'kaizen', nombre: 'Kaizen IA' }, { clave: 'centralia', nombre: 'Zentralia' }];
        try {
          const filas = (await client.query("SELECT clave, nombre FROM oficina_administraciones WHERE clave IN ('kaizen', 'centralia') ORDER BY clave = 'kaizen' DESC")).rows;
          if (filas.length) administraciones = filas.map(a => ({ clave: a.clave, nombre: a.nombre || (a.clave === 'kaizen' ? 'Kaizen IA' : 'Zentralia') }));
        } catch (err) { /* sin la tabla de Oficina: nombres por defecto */ }
        return json(res, 200, { empresas: detalles, modulos: MODULOS, ip: ipLocal(), dominio: aj.dominio, hoy: hoyLocal(), administraciones });
      }

      if (req.method === 'POST' && url === '/api/central/empresas') {
        const f = await leerCuerpo(req);
        await confirmar(f.confirmar);
        return json(res, 200, await crearEmpresa(u, f, false));
      }

      if (req.method === 'POST' && url === '/api/central/empresas/sin-panel') {
        const f = await leerCuerpo(req);
        const nombre = texto(f.nombre, 120);
        const slug = texto(f.slug, 30).toLowerCase();
        const administracion = f.administracion === 'centralia' ? 'centralia' : 'kaizen';
        if (!nombre) return json(res, 400, { error: 'Falta el nombre de la empresa.', campo: 'nombre' });
        if (!SLUG.test(slug) || RESERVADOS.has(slug) || slug === 'demo') return json(res, 400, { error: `Subdominio: "${slug}" no sirve o está reservado. Usa de 3 a 30 letras minúsculas, números o guiones.`, campo: 'slug' });
        if ((await client.query('SELECT 1 FROM empresas WHERE slug = $1', [slug])).rowCount || (await client.query('SELECT 1 FROM automatizacion_clientes WHERE slug = $1', [slug])).rowCount) {
          return json(res, 400, { error: 'Ese subdominio ya lo usa otra empresa.', campo: 'slug' });
        }
        const r = await client.query("INSERT INTO empresas (slug, nombre, estado, sin_panel, administracion) VALUES ($1, $2, 'activa', TRUE, $3) RETURNING id", [slug, nombre, administracion]);
        await registrar(u, 'crear_empresa_sin_panel', 'empresa', slug, '', administracion, nombre);
        return json(res, 200, { ok: true, id: r.rows[0].id });
      }
      if (req.method === 'POST' && url === '/api/central/empresas/administracion') {
        const f = await leerCuerpo(req);
        const e = await empresa(f.id);
        const administracion = f.administracion === 'centralia' ? 'centralia' : 'kaizen';
        await client.query('UPDATE empresas SET administracion = $1 WHERE id = $2', [administracion, e.id]);
        await registrar(u, 'administracion_empresa', 'empresa', e.slug, e.administracion || 'kaizen', administracion, '');
        return json(res, 200, { ok: true });
      }

      // Clientes de automatización (redes y CRM), separados del motor de correo.
      if (req.method === 'GET' && url === '/api/central/automatizacion') {
        const clientes = (await client.query('SELECT id, slug, nombre, perfil, estado, empresa_id, TO_CHAR(actualizado, \'YYYY-MM-DD HH24:MI\') AS actualizado FROM automatizacion_clientes ORDER BY nombre')).rows;
        const sinClave = [];
        for (const c of clientes) {
          const p = { ...(c.perfil || {}), ia: { ...((c.perfil || {}).ia || {}) } };
          p.ia.clave_configurada = Boolean(p.ia.clave_openrouter_enc);
          delete p.ia.clave_openrouter_enc;
          // Últimos mensajes de WhatsApp que llegaron a este cliente (por su número de API).
          const entrantes = (await client.query('SELECT de, nombre, tipo, texto, recibido FROM whatsapp_entrantes WHERE slug = $1 ORDER BY id DESC LIMIT 20', [c.slug])).rows;
          sinClave.push({ ...c, perfil: p, entrantes });
        }
        return json(res, 200, { clientes: sinClave, clave_general_configurada: Boolean(await leerConfigAuto('openrouter_enc')) });
      }
      if (req.method === 'POST' && url === '/api/central/automatizacion/clave-ia/guardar') {
        return json(res, 200, await guardarClaveIA(u, await leerCuerpo(req)));
      }
      if (req.method === 'GET' && url === '/api/central/whatsapp/config') return json(res, 200, await configWhatsapp());
      if (req.method === 'GET' && url === '/api/central/whatsapp/estado') return json(res, 200, await estadoWhatsapp());
      if (req.method === 'POST' && url === '/api/central/whatsapp/token/guardar') return json(res, 200, await guardarTokenNumero(u, await leerCuerpo(req)));
      if (req.method === 'POST' && url === '/api/central/whatsapp/enviar') return json(res, 200, await enviarPlantillaWa(u, await leerCuerpo(req)));
      if (req.method === 'GET' && url === '/api/central/whatsapp/plantillas') return json(res, 200, { plantillas: await plantillasWa() });
      if (req.method === 'POST' && url === '/api/central/whatsapp/plantillas/guardar') return json(res, 200, await guardarPlantillaWa(u, await leerCuerpo(req)));
      if (req.method === 'POST' && url === '/api/central/whatsapp/plantillas/marcar') return json(res, 200, await marcarPlantillaWa(u, await leerCuerpo(req)));
      if (req.method === 'POST' && url === '/api/central/whatsapp/plantillas/meta/crear') return json(res, 200, await crearPlantillaEnMeta(u, await leerCuerpo(req)));
      if (req.method === 'POST' && url === '/api/central/whatsapp/plantillas/meta/sincronizar') return json(res, 200, await sincronizarPlantillasMeta(u, await leerCuerpo(req)));
      if (req.method === 'POST' && url === '/api/central/whatsapp/waba/guardar') return json(res, 200, await guardarWabaId(u, await leerCuerpo(req)));
      if (req.method === 'POST' && url === '/api/central/whatsapp/revisar') return json(res, 200, await revisarWhatsapp());
      if (req.method === 'POST' && url === '/api/central/whatsapp/config/guardar') return json(res, 200, await guardarSecretoWhatsapp(u, await leerCuerpo(req)));
      if (req.method === 'POST' && url === '/api/central/whatsapp/token-sistema/guardar') return json(res, 200, await guardarTokenSistema(u, await leerCuerpo(req)));
      if (req.method === 'GET' && url === '/api/central/automatizacion/clave-n8n') {
        return json(res, 200, { clave: await claveN8n() });
      }
      if (req.method === 'GET' && url === '/api/central/automatizacion/prompts') {
        return json(res, 200, { prompts: await promptsList() });
      }
      if (req.method === 'POST' && url === '/api/central/automatizacion/prompts/crear') {
        return json(res, 200, await crearPrompt(u, await leerCuerpo(req)));
      }
      if (req.method === 'POST' && url === '/api/central/automatizacion/prompts/guardar') {
        return json(res, 200, await guardarPrompt(u, await leerCuerpo(req)));
      }
      // Muestra el prompt final que recibirá la IA de un cliente (sin guardar nada).
      if (req.method === 'POST' && url === '/api/central/automatizacion/prompt-vista') {
        const f = await leerCuerpo(req);
        const prompts = await promptsList();
        const perfil = limpiarPerfil(f.perfil || {});
        perfil.ia.tipo = tipoExistente(perfil.ia.tipo_nombre, prompts) || 'otro';
        return json(res, 200, { texto: armarPrompt(perfil, texto(f.nombre, 120), prompts) });
      }
      if (req.method === 'POST' && url === '/api/central/automatizacion/guardar') {
        return json(res, 200, await guardarAutomatizacion(u, await leerCuerpo(req)));
      }
      if (url.startsWith('/api/central/panel-cliente/')) return await manejarPanelCliente(req, res, url, u, { json, leerCuerpo });
      // 🚀 Alta de clientes (4 dic): empresa + Desk + gerente + dirección en Cloudflare + Chatwoot, «Probar todo» y manuales.
      if (url === '/api/central/alta' || url.startsWith('/api/central/alta/')) return await alta.manejar(req, res, url, u, { json, leerCuerpo });

      // Agregar una empresa que ya funciona (ej. Somos Viajes) para administrarla desde aquí.
      if (req.method === 'POST' && url === '/api/central/existente') {
        const f = await leerCuerpo(req);
        await confirmar(f.confirmar);
        const nombre = texto(f.nombre, 120);
        const slug = texto(f.slug, 30).toLowerCase();
        const base = texto(f.base_datos, 63);
        const puerto = Number(f.puerto);
        const direccion = texto(f.url, 200);
        if (!nombre) return json(res, 400, { error: 'Falta el nombre de la empresa.' });
        if (!SLUG.test(slug) || RESERVADOS.has(slug) || slug === 'demo') return json(res, 400, { error: 'Subdominio: usa de 3 a 30 letras minúsculas, números o guiones (ej.: somosviajes).' });
        if (!/^[A-Za-z0-9_]{1,63}$/.test(base)) return json(res, 400, { error: 'El nombre de la base de datos solo lleva letras, números y _ (ej.: correos).' });
        if (base === (config.db && config.db.database)) return json(res, 400, { error: 'Esa es la base del propio panel central.' });
        if (!Number.isInteger(puerto) || puerto < 1024 || puerto > 65535) return json(res, 400, { error: 'El puerto debe ser un número (ej.: 3001).' });
        if (direccion && !/^https?:\/\/\S+$/i.test(direccion)) return json(res, 400, { error: 'La dirección debe empezar con http:// o https://' });
        if ((await client.query('SELECT 1 FROM empresas WHERE slug = $1 OR base_datos = $2 OR puerto = $3', [slug, base, puerto])).rowCount) {
          return json(res, 400, { error: 'Ya hay una empresa en la lista con ese subdominio, esa base de datos o ese puerto.' });
        }
        if (!(await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [base])).rowCount) {
          return json(res, 400, { error: `No existe la base de datos "${base}" en este Postgres.` });
        }
        const lista = await conEmpresa({ base_datos: base }, async db => (await db.query(
          "SELECT to_regclass('public.cuenta') IS NOT NULL AS cuenta, to_regclass('public.usuarios') IS NOT NULL AS usuarios")).rows[0]);
        if (!lista.usuarios) return json(res, 400, { error: `La base "${base}" no es de un panel de reservas.` });
        if (!lista.cuenta) return json(res, 400, { error: 'Esa empresa todavía tiene una versión vieja del panel. Instálale primero la versión nueva y enciéndela una vez.' });
        await client.query(`INSERT INTO empresas (slug, nombre, base_datos, puerto, estado, externa, url_externa)
          VALUES ($1, $2, $3, $4, 'activa', TRUE, $5)`, [slug, nombre, base, puerto, direccion]);
        await registrar(u, 'agregar_empresa_existente', 'empresa', slug, '', base, `${nombre} (puerto ${puerto})`);
        return json(res, 200, { ok: true });
      }

      // Contraseñas de una empresa (Kaizen IA o Zentralia): quién puede entrar, para ponerle una contraseña nueva.
      // Sirve para su panel de reservas (usuarios de su base) y para el panel del cliente (la cuenta principal).
      if (m && req.method === 'GET' && m[2] === 'accesos') {
        const e = await empresa(m[1]);
        const accesos = [];
        const auto = (await client.query('SELECT slug FROM automatizacion_clientes WHERE empresa_id = $1 LIMIT 1', [e.id]).catch(() => ({ rows: [] }))).rows[0];
        if (auto) accesos.push({ tipo: 'cliente', id: auto.slug, usuario: auto.slug, nombre: 'Cuenta principal del panel del cliente', grupo: 'Panel del cliente', activo: true });
        if (e.base_datos) {
          try {
            const filas = await conEmpresa(e, async db => (await db.query("SELECT id, usuario, nombre, grupo, activo FROM usuarios WHERE grupo <> 'Programador' ORDER BY (grupo = 'Gerente') DESC, activo DESC, id")).rows);
            for (const x of filas) accesos.push({ tipo: 'panel', id: x.id, usuario: x.usuario, nombre: x.nombre || '', grupo: x.grupo || '', activo: x.activo });
          } catch (err) { return json(res, 200, { accesos, error: 'No se pudo leer su panel de reservas: ' + err.message }); }
        }
        return json(res, 200, { accesos });
      }
      if (m && req.method === 'POST' && m[2] === 'clave') {
        const e = await empresa(m[1]);
        const f = await leerCuerpo(req);
        await confirmar(f.confirmar);
        const clave = String(f.clave || '');
        if (clave.length < 8) return json(res, 400, { error: 'La contraseña nueva debe tener al menos 8 caracteres.' });
        if (f.tipo === 'cliente') {
          const auto = (await client.query('SELECT slug, nombre FROM automatizacion_clientes WHERE empresa_id = $1 AND slug = $2', [e.id, texto(f.id, 30)])).rows[0];
          if (!auto) return json(res, 404, { error: 'Esa empresa no tiene panel del cliente.' });
          await puente.crearCuenta(auto.slug, clave, auto.nombre);
        } else {
          if (!e.base_datos) return json(res, 400, { error: SIN_PANEL });
          const hecho = await conEmpresa(e, async db => (await db.query("UPDATE usuarios SET password_hash = $1, debe_cambiar = $3, activo = TRUE WHERE id = $2 AND grupo <> 'Programador'", [bcrypt.hashSync(clave, 10), Number(f.id), f.cambiar !== false])).rowCount);
          if (!hecho) return json(res, 404, { error: 'Ese usuario ya no existe.' });
        }
        await registrar(u, 'empresa_clave', 'empresa', e.slug, '', '', `${f.tipo === 'cliente' ? 'panel del cliente' : 'usuario #' + Number(f.id)}`);
        return json(res, 200, { ok: true });
      }
      if (m && req.method === 'POST') {
        const e = await empresa(m[1]);
        const accion = m[2];
        const f = await leerCuerpo(req);
        if (e.externa && ['encender', 'apagar', 'correo'].includes(accion)) {
          return json(res, 400, { error: 'Esta empresa se maneja en su propia carpeta: la enciende su vigilante y su correo se cambia en su config.js.' });
        }
        if (e.sin_panel && ['encender', 'apagar', 'correo'].includes(accion)) return json(res, 400, { error: SIN_PANEL });

        if (accion === 'encender') {
          await client.query("UPDATE empresas SET estado = CASE WHEN estado = 'apagada' THEN 'activa' ELSE estado END WHERE id = $1", [e.id]);
          const ok = await encender(e);
          return ok ? json(res, 200, { ok: true }) : json(res, 500, { error: 'No encendió. Revisa ' + path.join(carpetaDe(e), 'panel-error.log') });
        }
        if (accion === 'apagar') {
          await client.query("UPDATE empresas SET estado = 'apagada' WHERE id = $1", [e.id]);
          await apagar(e);
          await registrar(u, 'apagar_empresa', 'empresa', e.slug, '', '', '');
          return json(res, 200, { ok: true });
        }
        if (accion === 'eliminar') {
          await confirmar(f.confirmar);
          if (texto(f.slug, 30).toLowerCase() !== e.slug) {
            return json(res, 400, { error: `Para eliminar escribe exactamente el subdominio: ${e.slug}` });
          }
          await borrarTodo(e);
          await registrar(u, 'eliminar_empresa', 'empresa', e.slug, e.base_datos, '',
            e.externa ? `${e.nombre} quitada de la lista (su base de datos no se tocó)` : `${e.nombre} eliminada con su base de datos`);
          return json(res, 200, { ok: true });
        }
        if (accion === 'pausar' || accion === 'reanudar') {
          const pausar = accion === 'pausar';
          const motivo = texto(f.motivo, 300);
          if (e.sin_panel) await cambiarCuentaCentral(e, { estado: pausar ? 'pausada' : 'activa', motivo: pausar ? motivo : '' });
          else await conEmpresa(e, db => db.query('UPDATE cuenta SET estado = $1, motivo = $2, actualizado = NOW() WHERE id = 1', [pausar ? 'pausada' : 'activa', pausar ? motivo : '']));
          await client.query('UPDATE empresas SET estado = $1 WHERE id = $2', [pausar ? 'pausada' : 'activa', e.id]);
          await registrar(u, pausar ? 'pausar_empresa' : 'reanudar_empresa', 'empresa', e.slug, '', '', motivo);
          return json(res, 200, { ok: true });
        }
        if (accion === 'modulos') {
          const modulos = Object.fromEntries(Object.keys(MODULOS).map(k => [k, !!(f.modulos && f.modulos[k])]));
          if (e.sin_panel) await cambiarCuentaCentral(e, { modulos });
          else await conEmpresa(e, db => db.query('UPDATE cuenta SET modulos = $1, actualizado = NOW() WHERE id = 1', [modulos]));
          await registrar(u, 'modulos_empresa', 'empresa', e.slug, '', JSON.stringify(modulos), '');
          return json(res, 200, { ok: true });
        }
        if (accion === 'pago') {
          const pago = {
            activo: !!f.activo,
            dia: Math.min(28, Math.max(1, Number(f.dia) || 1)),
            monto: texto(f.monto, 20), moneda: texto(f.moneda, 5) || 'US$',
            diasAntes: Math.min(15, Math.max(0, Number(f.diasAntes) || 0)),
            usuario: texto(f.usuario, 50),
            plantillas: { antes: Number(f.plantillas && f.plantillas.antes) || null, dia: Number(f.plantillas && f.plantillas.dia) || null, vencido: Number(f.plantillas && f.plantillas.vencido) || null },
            // El cobro empieza a contar desde el mes en que se activa (no se cobran meses anteriores).
            desde: (e.pago && e.pago.desde) || hoyLocal().slice(0, 7)
          };
          e.pago = pago;
          await client.query('UPDATE empresas SET pago = $1 WHERE id = $2', [pago, e.id]);
          if (!e.sin_panel) await aplicarPago(e);
          await registrar(u, 'pago_empresa', 'empresa', e.slug, '', JSON.stringify(pago), '');
          return json(res, 200, { ok: true });
        }
        if (accion === 'pagado') {
          // Marca pagado el mes que se está cobrando (o el actual) y apaga el aviso.
          const info = e.sin_panel ? { pago: e.pago || {}, pagado: (e.cuenta_central || {}).pagado || null }
            : await conEmpresa(e, async db => (await db.query('SELECT pago, pagado FROM cuenta WHERE id = 1')).rows[0]);
          const etapa = etapaPago(info.pago, info.pagado);
          const periodo = /^\d{4}-\d{2}$/.test(f.periodo || '') ? f.periodo : (etapa ? etapa.periodo : hoyLocal().slice(0, 7));
          if (e.sin_panel) await cambiarCuentaCentral(e, { pagado: periodo });
          else await conEmpresa(e, db => db.query("UPDATE cuenta SET pagado = $1, aviso_pago = '', actualizado = NOW() WHERE id = 1", [periodo]));
          await registrar(u, 'pago_recibido', 'empresa', e.slug, info.pagado || '', periodo, '');
          return json(res, 200, { ok: true, periodo });
        }
        if (accion === 'anuncio') {
          let textoAnuncio = texto(f.texto, 2000);
          if (!textoAnuncio && f.plantilla) {
            const p = (await client.query('SELECT texto FROM plantillas_mensaje WHERE id = $1', [Number(f.plantilla)])).rows[0];
            textoAnuncio = p ? p.texto : '';
          }
          if (!textoAnuncio) return json(res, 400, { error: 'Escribe el mensaje o elige uno del banco.' });
          if (e.sin_panel) {
            // Sin panel de reservas: el anuncio va a su panel del cliente, si tiene uno.
            const a = (await client.query('SELECT slug FROM automatizacion_clientes WHERE empresa_id = $1', [e.id])).rows[0];
            if (!a) return json(res, 400, { error: 'Esta empresa no tiene un panel donde mostrar el anuncio.' });
            await puente.anuncio(a.slug, texto(f.titulo, 120) || 'Aviso de Kaizen IA', textoAnuncio.replace(/\{usuario\}|\{empresa\}/g, e.nombre));
            await registrar(u, 'anuncio_empresa', 'empresa', e.slug, '', '1', textoAnuncio.slice(0, 200));
            return json(res, 200, { ok: true, enviados: 1 });
          }
          const n = await conEmpresa(e, async db => {
            const destino = f.para === '*'
              ? (await db.query("SELECT usuario, nombre FROM usuarios WHERE activo = TRUE AND grupo <> 'Programador'")).rows
              : (await db.query('SELECT usuario, nombre FROM usuarios WHERE activo = TRUE AND usuario = $1', [texto(f.para, 50)])).rows;
            const empresaNombre = ((await db.query('SELECT nombre FROM empresa_datos WHERE id = 1')).rows[0] || {}).nombre || e.nombre;
            for (const d of destino) {
              const t = textoAnuncio.replace(/\{usuario\}/g, d.nombre || d.usuario).replace(/\{empresa\}/g, empresaNombre);
              await db.query('INSERT INTO anuncios (para, titulo, texto, por) VALUES ($1, $2, $3, $4)', [d.usuario, texto(f.titulo, 120) || 'Aviso de Kaizen IA', t, u.usuario]);
              await db.query('INSERT INTO avisos (para, texto) VALUES ($1, $2)', [d.usuario, (texto(f.titulo, 120) || 'Aviso de Kaizen IA') + ': ' + t.slice(0, 200)]);
            }
            return destino.length;
          });
          await registrar(u, 'anuncio_empresa', 'empresa', e.slug, '', String(n), textoAnuncio.slice(0, 200));
          return json(res, 200, { ok: true, enviados: n });
        }
        if (accion === 'correo') {
          await confirmar(f.confirmar);
          const previo = leerAjustes(e) || {};
          const nuevos = ajustesDesde(e, { ...f, sedes: f.sedes !== undefined ? f.sedes : (previo.sedes || []).join(', ') }, previo);
          escribirAjustes(e, nuevos);
          await client.query('UPDATE empresas SET correo = $1 WHERE id = $2', [resumenCorreo(nuevos), e.id]);
          await apagar(e);
          await new Promise(r => setTimeout(r, 800));
          const ok = await encender(e);
          await registrar(u, 'correo_empresa', 'empresa', e.slug, '', resumenCorreo(nuevos).proveedor, 'Ajustes de correo/IA cambiados');
          return json(res, 200, { ok, aviso: ok ? '' : 'Se guardó, pero el panel no volvió a encender.' });
        }
        return json(res, 404, { error: 'Acción no válida.' });
      }

      // Modelos de IA y prueba de la clave
      if (url === '/api/central/modelos' && req.method === 'GET') {
        return json(res, 200, { defecto: MODELO_DEFECTO, modelos: await modelos() });
      }
      if (url === '/api/central/probar-ia' && req.method === 'POST') {
        const f = await leerCuerpo(req);
        let apiKey = texto(f.apiKey, 200);
        // Sin clave escrita: se prueba la que ya tiene guardada esa empresa (sin mostrarla).
        if (!apiKey && f.empresa) {
          const e = await empresa(f.empresa);
          apiKey = ((leerAjustes(e) || {}).openrouter || {}).apiKey || '';
        }
        return json(res, 200, await probarIA(apiKey, texto(f.modelo, 100) || MODELO_DEFECTO));
      }

      // Banco de mensajes
      if (url === '/api/central/plantillas') {
        if (req.method === 'GET') return json(res, 200, (await client.query('SELECT * FROM plantillas_mensaje ORDER BY tipo, id')).rows);
        const f = await leerCuerpo(req);
        const tipo = ['antes', 'dia', 'vencido', 'general'].includes(f.tipo) ? f.tipo : 'general';
        if (f.borrar && f.id) {
          await client.query('DELETE FROM plantillas_mensaje WHERE id = $1', [Number(f.id)]);
          return json(res, 200, { ok: true });
        }
        if (!texto(f.titulo) || !texto(f.texto, 2000)) return json(res, 400, { error: 'Pon un título y el texto del mensaje.' });
        if (f.id) {
          await client.query('UPDATE plantillas_mensaje SET tipo = $1, titulo = $2, texto = $3 WHERE id = $4', [tipo, texto(f.titulo, 120), texto(f.texto, 2000), Number(f.id)]);
          // Las empresas que usan este mensaje reciben el texto nuevo.
          const usan = (await client.query("SELECT * FROM empresas WHERE pago->'plantillas' IS NOT NULL")).rows
            .filter(e => Object.values(e.pago.plantillas || {}).map(Number).includes(Number(f.id)));
          for (const e of usan) await aplicarPago(e).catch(() => {});
        } else {
          await client.query('INSERT INTO plantillas_mensaje (tipo, titulo, texto) VALUES ($1, $2, $3)', [tipo, texto(f.titulo, 120), texto(f.texto, 2000)]);
        }
        return json(res, 200, { ok: true });
      }

      // Demo de ventas
      if (url === '/api/central/demo' && req.method === 'GET') {
        const e = await demo();
        if (!e) return json(res, 200, { existe: false });
        const esProg = u.grupo === 'Programador';
        const accesos = await conEmpresa(e, async db => {
          await columnasAccesoDemo(db);
          return (await db.query(`SELECT id, usuario, nombre, grupo, vence, nota, activo, creado_por, modulos FROM usuarios WHERE vence IS NOT NULL
            ${esProg ? '' : 'AND creado_por = $1'} ORDER BY vence DESC LIMIT 100`, esProg ? [] : [u.usuario])).rows;
        }).catch(() => []);
        return json(res, 200, { existe: true, url: urlDe(e), vivo: await responde(e), accesos, modulos: MODULOS_DEMO, dias: DIAS_DEMO });
      }
      if (url === '/api/central/demo/crear' && req.method === 'POST') {
        if (await demo()) return json(res, 400, { error: 'La demo ya existe.' });
        const r = await crearEmpresa(u, {}, true);
        return json(res, 200, r);
      }
      if (url === '/api/central/demo/reiniciar' && req.method === 'POST') {
        const e = await demo();
        if (!e) return json(res, 400, { error: 'Primero crea la demo.' });
        const n = await conEmpresa(e, db => sembrarDemo(db));
        await registrar(u, 'reiniciar_demo', 'empresa', 'demo', '', String(n), 'Datos de ejemplo reiniciados');
        return json(res, 200, { ok: true });
      }
      if (url === '/api/central/demo/acceso' && req.method === 'POST') {
        const e = await demo();
        if (!e) return json(res, 400, { error: 'Primero crea la demo.' });
        const f = await leerCuerpo(req);
        const esProg = u.grupo === 'Programador';
        // Quien no es programador (el socio) solo toca los accesos que él creó.
        const suyo = async (db, id) => {
          await columnasAccesoDemo(db);
          const fila = (await db.query('SELECT usuario, creado_por FROM usuarios WHERE id = $1 AND vence IS NOT NULL', [Number(id)])).rows[0];
          if (!fila) throw Object.assign(new Error('Ese acceso no existe.'), { codigo: 404 });
          if (!esProg && fila.creado_por !== u.usuario) throw Object.assign(new Error('Ese acceso no lo creaste tú.'), { codigo: 403 });
          return fila;
        };
        if (f.borrar) {
          const fila = await conEmpresa(e, async db => { const x = await suyo(db, f.borrar); await db.query('DELETE FROM usuarios WHERE id = $1', [Number(f.borrar)]); return x; });
          // Si tenía Redes sociales, también se borra su entrada a la Oficina (solo de la demo).
          await client.query('DELETE FROM usuarios WHERE usuario = $1 AND vence IS NOT NULL AND oficina_empresas = $2::jsonb', [fila.usuario, JSON.stringify([e.id])]).catch(() => {});
          await registrar(u, 'borrar_acceso_demo', 'usuario', fila.usuario, '', '', '');
          return json(res, 200, { ok: true });
        }
        if (f.alargar) {
          const dias = DIAS_DEMO.includes(Number(f.dias)) ? Number(f.dias) : 2;
          const fila = await conEmpresa(e, async db => {
            const x = await suyo(db, f.alargar);
            await db.query('UPDATE usuarios SET vence = NOW() + make_interval(days => $2), activo = TRUE WHERE id = $1', [Number(f.alargar), dias]);
            return x;
          });
          await client.query('UPDATE usuarios SET vence = NOW() + make_interval(days => $2), activo = TRUE WHERE usuario = $1 AND vence IS NOT NULL AND oficina_empresas = $3::jsonb',
            [fila.usuario, dias, JSON.stringify([e.id])]).catch(() => {});
          await registrar(u, 'alargar_acceso_demo', 'usuario', fila.usuario, '', dias + ' días', '');
          return json(res, 200, { ok: true });
        }
        const para = texto(f.nombre, 100);
        if (!para) return json(res, 400, { error: 'Escribe para quién es el acceso (ej.: Viajes del Mar - Pedro).' });
        // Días: 1, 2, 7 o 14 (el socio elige). El programador puede seguir mandando horas.
        const horas = DIAS_DEMO.includes(Number(f.dias)) ? Number(f.dias) * 24 : esProg ? Math.min(24 * 14, Math.max(1, Number(f.horas) || 48)) : 48;
        // Qué ve: correo, operaciones, CRM y/o redes sociales. Sin elegir nada = correo (como antes).
        const mods = [...new Set((Array.isArray(f.modulos) ? f.modulos : []).map(String))].filter(k => MODULOS_DEMO.some(m => m.clave === k));
        const elegidos = mods.length ? mods : ['correo'];
        const enPanel = elegidos.filter(k => k !== 'redes');
        const grupo = f.rol === 'asesora' ? 'Visitante asesora' : 'Visitante gerencia';
        const clave = claveAleatoria(10);
        const acceso = await conEmpresa(e, async db => {
          await columnasAccesoDemo(db);
          // Lo elegido se enciende en la demo (es solo de ejemplo): Operaciones visible y servicio CRM.
          if (elegidos.includes('operaciones')) await db.query("INSERT INTO op_config (clave, valor) VALUES ('publico', 'true') ON CONFLICT (clave) DO UPDATE SET valor = 'true'").catch(() => {});
          if (elegidos.includes('crm')) await db.query(`UPDATE cuenta SET modulos = COALESCE(modulos, '{}'::jsonb) || '{"crm": true}'::jsonb WHERE id = 1`).catch(() => {});
          const permisos = permisosAccesoDemo(enPanel);
          for (let i = 0; i < 5; i++) {
            const usuario = 'demo' + crypto.randomInt(1000, 9999);
            // El mismo nombre de usuario tampoco puede existir en la Oficina (por si lleva Redes sociales).
            if (elegidos.includes('redes') && (await client.query('SELECT 1 FROM usuarios WHERE usuario = $1', [usuario])).rowCount) continue;
            const r = await db.query(`INSERT INTO usuarios (usuario, nombre, grupo, empresa, password_hash, activo, debe_cambiar, permisos, vence, nota, creado_por, modulos)
              VALUES ($1, $2, $3, 'todas', $4, $8, FALSE, $7, NOW() + make_interval(hours => $5), $6, $9, $10)
              ON CONFLICT (usuario) DO NOTHING RETURNING usuario, vence`,
              [usuario, para, grupo, bcrypt.hashSync(clave, 10), horas, texto(f.nota, 200), JSON.stringify(permisos), enPanel.length > 0, u.usuario, JSON.stringify(elegidos)]);
            if (r.rows[0]) return r.rows[0];
          }
          throw new Error('No se pudo crear el usuario. Intenta otra vez.');
        });
        // Redes sociales de la demo: entrada a la Oficina con la misma clave, que solo ve la empresa demo y solo Redes sociales.
        let oficina = null;
        if (elegidos.includes('redes')) {
          await client.query(`INSERT INTO usuarios (usuario, nombre, grupo, empresa, password_hash, activo, debe_cambiar, permisos, vence, oficina_empresas)
            VALUES ($1, $2, $3, 'todas', $4, TRUE, FALSE, $5, $6, $7)`,
            [acceso.usuario, para, await grupoMinimo(), bcrypt.hashSync(clave, 10), JSON.stringify({ ver_oficina: true, oficina_redes: true }), acceso.vence, JSON.stringify([e.id])]);
          const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
          oficina = host ? (/^(localhost|127\.)/.test(host) ? 'http://' : 'https://') + host + '/oficina' : '';
        }
        await registrar(u, 'crear_acceso_demo', 'usuario', acceso.usuario, '', Math.round(horas / 24 * 10) / 10 + ' días · ' + elegidos.join(', '), para);
        return json(res, 200, { ok: true, url: enPanel.length ? urlDe(e) : '', oficina, usuario: acceso.usuario, clave, vence: acceso.vence, modulos: elegidos });
      }

      return json(res, 404, { error: 'No encontrado' });
    } catch (err) {
      return json(res, err.codigo || 500, { error: err.message, campo: err.campo || '' });
    }
  }

  // Lo que usa Oficina (plataforma/oficina.js) para leer cada empresa sin repetir código.
  // Para la IA de comentarios de Facebook e Instagram (Oficina → Redes): prompt y clave del cliente de automatización de la empresa.
  async function iaAutomatizacion(empresaId, consulta) {
    const fila = (await client.query('SELECT nombre, slug, perfil FROM automatizacion_clientes WHERE empresa_id = $1 LIMIT 1', [Number(empresaId) || 0]).catch(() => ({ rows: [] }))).rows[0];
    if (!fila) return null;
    const perfil = fila.perfil || {}, ia = perfil.ia || {};
    let aprendido = '';
    try { aprendido = (await puente.iaContexto(fila.slug, consulta)).contexto || ''; } catch (err) { /* sin panel del cliente: solo la base */ }
    return {
      prompt: [armarPrompt(perfil, fila.nombre, await promptsList()), aprendido].filter(Boolean).join('\n\n'),
      clave: descifrarAuto(ia.clave_openrouter_enc) || await claveIAGeneral(),
      modelo: /sonnet/i.test(ia.modelo || '') ? 'anthropic/claude-sonnet-5.5' : 'anthropic/claude-haiku-5.5'
    };
  }
  const secretoAppMeta = async () => descifrarAuto(await leerConfigAuto('app_secret_whatsapp_enc'));
  const ayudantes = { urlDe, responde, conEmpresa, leerAjustes, empresa, detalle, OPENROUTER, aplicarPago, puente, iaAutomatizacion, secretoAppMeta, cifrarAuto, descifrarAuto };
  // Lo usa el CRM (retomar conversación): envía la plantilla por la misma vía que Oficina.
  async function enviarPlantilla(f) {
    return enviarPlantillaWa({ usuario: 'crm', nombre: 'CRM' }, f);
  }
  const alta = require('./alta-clientes')({ client, puente, registrar, cifrar: cifrarAuto, descifrar: descifrarAuto, leerConfig: leerConfigAuto, claveIA: claveIAGeneral });
  return { activo, deskDelCorreo, deskEntrarCorreo, preparar, iniciar, manejar, manejarN8n, manejarWhatsapp, ayudantes, enviarPlantilla, bajas, _probar: { alertasDe, revisarPlantilla, variablesDe, payloadPlantillaMeta } };
};
