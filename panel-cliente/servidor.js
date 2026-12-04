// © 2026 Kaizen Consulting IA · Zentralia App. Software propietario con licencia de uso: ver LICENCIA.md (no se copia ni se distribuye sin permiso).
// Panel del cliente (PEX Solution y los que sigan). Servidor propio, en su propio puerto.
// No comparte código ni sesiones con Oficina. Oficina lo controla por dentro del servidor con la clave interna.
// Variables: PANEL_CLIENTE_PUERTO (3110), PANEL_CLIENTE_DB (postgres://...), PANEL_CLIENTE_INTERNO (clave para Oficina),
//            PANEL_CLIENTE_SEGURO=1 (cookie solo por HTTPS).
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Pool } = require('pg');

const PUERTO = Number(process.env.PANEL_CLIENTE_PUERTO || 3110);
const SEGURO = process.env.PANEL_CLIENTE_SEGURO === '1';
const INTERNO = process.env.PANEL_CLIENTE_INTERNO || '';
const MAX_CUERPO = 34 * 1024 * 1024;   // un archivo de 24 MB viaja en base64 (≈32 MB)
const MAX_ARCHIVO = 24 * 1024 * 1024;
const MAX_IMAGEN = 1.5 * 1024 * 1024;
const DURACION_SESION_MS = 12 * 60 * 60 * 1000;
const EN_LINEA_MS = 2 * 60 * 1000;
const OPENROUTER = process.env.PANEL_CLIENTE_OPENROUTER || 'https://openrouter.ai/api/v1/chat/completions';   // solo las pruebas lo cambian
const MODELO_POR_DEFECTO = 'anthropic/claude-haiku-5.5';
const pool = new Pool({ connectionString: process.env.PANEL_CLIENTE_DB || 'postgres://localhost/panel_cliente' });
// Sello de autoría y verificación de documentos (4 dic): código ZEN-XXXX-XXXX + QR → página pública /v/<código>.
const { crearSello, baseDe } = require('./sello');
const sello = crearSello((q, p) => pool.query(q, p));
const intentos = new Map();

// Secciones del panel que Oficina enciende o apaga. Si Oficina no dijo nada, están encendidas.
const MODULOS = ['redes', 'conversaciones', 'plantillas', 'chat', 'crm', 'entreno', 'pagos', 'correo'];
const RUTA_MODULO = [['/api/clientes', 'crm'], ['/api/rapidas', 'plantillas'], ['/api/plantillas', 'plantillas'], ['/api/chat', 'chat'],
  ['/api/prompt', 'entreno'], ['/api/archivos', 'entreno'], ['/api/prueba', 'entreno'], ['/api/memoria', 'entreno'], ['/api/recibos', 'pagos'], ['/api/canales', 'conversaciones']];
const CANALES = ['whatsapp', 'instagram', 'facebook', 'tiktok', 'publicidad', 'web'];

// ---------- Utilidades ----------
function texto(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }
function json(res, codigo, cuerpo) {
  res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(cuerpo));
}
function leerCuerpo(req) {
  return new Promise((resolver, rechazar) => {
    let total = 0; const trozos = [];
    req.on('data', t => { total += t.length; if (total > MAX_CUERPO) { rechazar(new Error('cuerpo_grande')); req.destroy(); } else trozos.push(t); });
    req.on('end', () => { try { resolver(trozos.length ? JSON.parse(Buffer.concat(trozos).toString('utf8')) : {}); } catch (e) { rechazar(new Error('json_invalido')); } });
    req.on('error', rechazar);
  });
}
function cookies(req) {
  const salida = {};
  (req.headers.cookie || '').split(';').forEach(par => { const i = par.indexOf('='); if (i > 0) salida[par.slice(0, i).trim()] = decodeURIComponent(par.slice(i + 1).trim()); });
  return salida;
}
function hashClave(clave) {
  const sal = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(clave, sal, 64).toString('hex');
  return 'scrypt$' + sal + '$' + hash;
}
function claveCorrecta(clave, guardada) {
  const [tipo, sal, hash] = String(guardada).split('$');
  if (tipo !== 'scrypt' || !sal || !hash) return false;
  const calculado = crypto.scryptSync(clave, sal, 64);
  const esperado = Buffer.from(hash, 'hex');
  return esperado.length === calculado.length && crypto.timingSafeEqual(esperado, calculado);
}
function sinTildes(t) { return String(t || '').toLowerCase().replace(/[áéíóúü]/g, c => ({ 'á': 'a', 'é': 'e', 'í': 'i', 'ó': 'o', 'ú': 'u', 'ü': 'u' }[c])).replace(/ñ/g, 'n'); }
function enLinea(fecha) { return !!fecha && (Date.now() - new Date(fecha).getTime()) < EN_LINEA_MS; }
function modulosDe(c) { const m = c.modulos || {}; return Object.fromEntries(MODULOS.map(k => [k, m[k] !== false])); }
function archivoDeDataUrl(datos) {
  const m = String(datos || '').match(/^data:([^;,]*)(;[^,]*)?;base64,(.*)$/);
  if (!m) return null;
  return { tipo: texto(m[1] || 'application/octet-stream', 100), base64: m[3], tamano: Math.floor(m[3].length * 3 / 4) };
}

// La clave de OpenRouter se guarda cifrada con una llave sacada de la clave interna del servidor.
function llaveCifrado() { return INTERNO ? crypto.createHash('sha256').update('panel-cliente:' + INTERNO).digest() : null; }
function cifrar(t) {
  const k = llaveCifrado(); if (!k) throw new Error('Falta la clave interna del servidor para guardar claves.');
  const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', k, iv);
  const d = Buffer.concat([c.update(String(t), 'utf8'), c.final()]);
  return 'gcm$' + iv.toString('hex') + '$' + c.getAuthTag().toString('hex') + '$' + d.toString('hex');
}
function descifrar(t) {
  try {
    const [tipo, iv, tag, d] = String(t || '').split('$'); const k = llaveCifrado();
    if (tipo !== 'gcm' || !k) return '';
    const x = crypto.createDecipheriv('aes-256-gcm', k, Buffer.from(iv, 'hex')); x.setAuthTag(Buffer.from(tag, 'hex'));
    return Buffer.concat([x.update(Buffer.from(d, 'hex')), x.final()]).toString('utf8');
  } catch (e) { return ''; }
}

// ---------- Base de datos ----------
async function prepararBase() {
  const sql = fs.readFileSync(path.join(__dirname, 'esquema.sql'), 'utf8');
  await pool.query(sql);
  await sello.preparar();
  // Archivos de antes (sin estado): se vuelven a leer con los lectores nuevos y se parten para buscar (en segundo plano).
  // Así se leen los PDF que antes quedaban sin texto; los escaneados, fotos y planos pasan a la cola de la IA con visión.
  setTimeout(async () => {
    try {
      const viejos = (await pool.query("SELECT id FROM archivos_entrenamiento WHERE estado = '' AND datos <> '' ORDER BY id")).rows;
      for (const x of viejos) await procesarArchivo(x.id).catch(e => console.error('Archivo', x.id, e.message));
    } catch (e) { console.error('No pude leer los archivos de entrenamiento viejos:', e.message); }
  }, 2000);
  setInterval(() => trabajarCola(), 15000);
}
async function sesionDe(req) {
  const token = cookies(req).pc_sesion;
  if (!token) return sesionDeGerenteDesk(req);
  const r = await pool.query(`SELECT c.* FROM sesiones s JOIN cuentas c ON c.id = s.cuenta_id
    WHERE s.token = $1 AND s.expira > now() AND c.activa = TRUE`, [token]);
  return r.rows[0] || null;
}
// El gerente que entró al Desk (aunque no sea el dueño de la cuenta) usa la pantalla de Entrenamiento con su misma sesión del Desk,
// si Kaizen tiene encendido el programa «Entrenamiento» para su empresa (3 dic).
// Quien no es gerente y tiene el permiso «🧠 Entrenamiento» entra solo a esto (prompt, documentos, chat de prueba y memoria), nunca a recibos ni a la clave de la cuenta (4 dic)
const RUTAS_ENTRENO = /^\/api\/(prompt|archivos|archivos-buscar|prueba|memoria)(\/|$)/;
async function sesionDeGerenteDesk(req) {
  if (!cookies(req).zd_sesion) return null;
  const u = await desk.sesion(req).catch(() => null);
  if (!u || !u.desk || !u.cuenta_activa || !desk.puedeEntrenar(u)) return null;
  // El principal, Kaizen y los gerentes siguen como antes; quien tiene solo el permiso especial entra únicamente a Entrenamiento.
  const ruta = String(req.url || '').split('?')[0];
  const soloEntreno = !(u.es_dueno || u.oculto || u.rol === 'gerente');
  if (soloEntreno && !(RUTAS_ENTRENO.test(ruta) || (ruta === '/api/yo' && req.method === 'GET'))) return null;
  if (!desk.programasDe(u.desk_config || {}).entrenamiento) return null;
  const c = (await pool.query('SELECT * FROM cuentas WHERE id = $1 AND activa = TRUE', [u.cuenta_id])).rows[0] || null;
  // Revisión 4 dic: quien solo tiene «🧠 Entrenamiento» no ve en /api/yo los recibos, enlaces de pago ni el usuario de la cuenta.
  if (c && soloEntreno) c._soloEntreno = true;
  return c;
}
async function cuentaDe(req, res) {
  const c = await sesionDe(req);
  if (!c) { json(res, 401, { error: 'Inicia sesión para continuar.' }); return null; }
  if (c.suspendida) { json(res, 403, { error: c.motivo_suspension || 'Tu cuenta está suspendida. Comunícate con Kaizen.', suspendida: true }); return null; }
  return c;
}
async function cuentaPorUsuario(usuario) {
  return (await pool.query('SELECT * FROM cuentas WHERE usuario = $1', [texto(usuario, 60).toLowerCase()])).rows[0] || null;
}
async function ajustesDe(id) {
  await pool.query('INSERT INTO ajustes (cuenta_id) VALUES ($1) ON CONFLICT DO NOTHING', [id]);
  return (await pool.query('SELECT * FROM ajustes WHERE cuenta_id = $1', [id])).rows[0];
}
async function avisarKaizen(c, tipo, t) {
  await pool.query('INSERT INTO avisos_kaizen (cuenta_id, tipo, texto) VALUES ($1, $2, $3)', [c.id, tipo, texto(t, 300)]);
}

// ---------- Rutas ----------
const rutas = {};
function ruta(metodo, patron, fn) { rutas[metodo + ' ' + patron] = { re: new RegExp('^' + patron.replace(/:(\w+)/g, '([^/]+)') + '$'), fn }; }

// ---------- Accesos (3 dic, noche) ----------
// Dirección con la que entraron (ej. somosviajes-desk.kaizenia.app) → empresa de esa dirección.
const hostDe = req => String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().split(':')[0].toLowerCase();
async function cuentaPorDominio(req) { const h = hostDe(req); return h ? (await pool.query("SELECT * FROM cuentas WHERE desk_dominio = $1 AND desk_dominio <> ''", [h])).rows[0] || null : null; }
function agregarCookie(res, cookie) { const previa = res.getHeader('Set-Cookie'); res.setHeader('Set-Cookie', [...(previa ? [].concat(previa) : []), cookie]); }
const hashT = t => crypto.createHash('sha256').update(String(t)).digest('hex');
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
// Programador único de Kaizen: un usuario y clave para el Desk de todas las empresas. La cookie zd_prog le deja cambiar de empresa.
async function programador() { return (await pool.query('SELECT * FROM desk_programador WHERE id = 1')).rows[0] || null; }
async function esProgramador(req) { const t = cookies(req).zd_prog; return t ? Boolean((await pool.query('SELECT 1 FROM desk_prog_sesiones WHERE token_hash = $1 AND expira > now()', [hashT(t)])).rowCount) : false; }
async function sesionClasica(res, cuentaId) {
  const token = crypto.randomBytes(32).toString('hex');
  await pool.query('INSERT INTO sesiones (token, cuenta_id, expira) VALUES ($1, $2, $3)', [token, cuentaId, new Date(Date.now() + DURACION_SESION_MS)]);
  agregarCookie(res, `pc_sesion=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DURACION_SESION_MS / 1000}${SEGURO ? '; Secure' : ''}`);
}
async function programadorEntraA(c, res) { const t = await desk.crearEntrada(c, { tipo: 'kaizen' }); return desk.usarEntrada(t, res, sesionClasica); }
// Usuario del panel de correo de la empresa: el Desk le pregunta a ese panel si el usuario y la clave son correctos y si tiene permiso.
async function entrarConCorreo(c, usuario, clave, res) {
  const secreto = descifrar(c.desk_correo_clave || '');
  if (!c.desk || !c.desk_correo_url || !secreto) return null;
  const cuerpo = JSON.stringify({ usuario: String(usuario), clave: String(clave), t: String(Date.now()) });
  const control = new AbortController(); const reloj = setTimeout(() => control.abort(), 8000);
  let d;
  try {
    const r = await fetch(c.desk_correo_url.replace(/\/+$/, '') + '/api/desk-verificar', { method: 'POST', signal: control.signal,
      headers: { 'Content-Type': 'application/json', 'X-Firma': crypto.createHmac('sha256', secreto).update(cuerpo).digest('hex') }, body: cuerpo });
    d = await r.json().catch(() => ({}));
    if (!r.ok || !d.ok) return { error: d.error || 'Usuario o contraseña incorrectos.' };
  } catch (e) { return { error: 'No pude comprobar tu usuario con el panel de correo. Intenta de nuevo en un momento.' }; }
  finally { clearTimeout(reloj); }
  const token = await desk.crearEntrada(c, { tipo: 'correo', usuario, nombre: d.nombre, gerente: d.gerente });
  return (await desk.usarEntrada(token, res)) ? { ok: true } : { error: 'No se pudo entrar.' };
}

// ---------- Marca de la empresa por su dirección (3 dic): logo, nombre, fondo y datos en la pantalla de entrada y al compartir el enlace ----------
async function marcaDe(req) {
  const c = await cuentaPorDominio(req);
  if (!c) return null;
  const cfg = ((await pool.query("SELECT datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'config' AND id = 'empresa'", [c.id])).rows[0] || {}).datos || {};
  const e = cfg.valor || cfg, a = await ajustesDe(c.id);
  const datos = [e.direccion, e.ruc ? (e.docNombre || 'RUC/NIT') + ': ' + e.ruc : '', e.telefono ? 'Tel. ' + e.telefono : '', e.correo].filter(Boolean);
  // Redes y enlaces de la empresa (⚙️ Ajustes → Redes y enlaces): solo direcciones https.
  const redes = Object.fromEntries(Object.entries(e.redes && typeof e.redes === 'object' ? e.redes : {}).filter(([k, v]) => /^[a-z]{2,12}$/.test(k) && /^https:\/\/\S{3,300}$/.test(String(v))).slice(0, 8));
  return { cuenta: c, nombre: e.nombre || c.nombre_empresa || c.usuario, logoId: e.logoId || '', logoClasico: a.logo || '', fondoId: e.fondoId || '', datos: e.mostrarDatos === false ? [] : datos, redes };
}
ruta('GET', '/api/marca', async (req, res) => {
  const m = await marcaDe(req);
  if (!m) return json(res, 200, { existe: false });
  json(res, 200, { existe: true, nombre: m.nombre, logo: m.logoId || m.logoClasico ? '/api/marca/logo' : '', fondo: m.fondoId ? '/api/marca/fondo' : '', datos: m.datos, redes: m.redes || {} });
});
ruta('GET', '/api/marca/:que', async (req, res, [que]) => {
  const m = await marcaDe(req);
  const id = m && (que === 'logo' ? m.logoId : que === 'fondo' ? m.fondoId : '');
  const a = id && (await pool.query("SELECT tipo, datos FROM desk_archivos WHERE id = $1 AND cuenta_id = $2 AND ambito = 'empresa'", [id, m.cuenta.id])).rows[0];
  if (a && /^image\//.test(a.tipo)) { res.writeHead(200, { 'Content-Type': a.tipo, 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' }); return res.end(a.datos); }
  const d = que === 'logo' && m && String(m.logoClasico).match(/^data:(image\/[a-z+.-]+);base64,(.+)$/);
  if (d) { res.writeHead(200, { 'Content-Type': d[1], 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' }); return res.end(Buffer.from(d[2], 'base64')); }
  json(res, 404, { error: 'No encontrado.' });
});
// Página con el nombre y el logo de la empresa (vista previa de WhatsApp y de las redes al compartir el enlace, y pestaña del navegador).
async function conMarca(req, html) {
  const m = await marcaDe(req).catch(() => null);
  if (!m) return html;
  const host = hostDe(req), titulo = esc(m.nombre);
  const metas = `<meta property="og:title" content="${titulo}"><meta property="og:site_name" content="${titulo}"><meta property="og:description" content="${esc(m.datos[0] || 'Zentralia Desk')}">` +
    (m.logoId || m.logoClasico ? `<meta property="og:image" content="https://${esc(host)}/api/marca/logo"><link rel="icon" href="/api/marca/logo">` : '');
  return html.replace(/<title>[^<]*<\/title>/, `<title>${titulo}</title>`).replace('</head>', metas + '</head>');
}

// Sesión
ruta('POST', '/api/login', async (req, res) => {
  const f = await leerCuerpo(req);
  const usuario = texto(f.usuario, 60).toLowerCase(), clave = String(f.clave || '');
  const cuenta_intentos = intentos.get(usuario) || { n: 0, desde: Date.now() };
  if (Date.now() - cuenta_intentos.desde > 15 * 60 * 1000) { cuenta_intentos.n = 0; cuenta_intentos.desde = Date.now(); }
  if (cuenta_intentos.n >= 10) return json(res, 429, { error: 'Demasiados intentos. Espera 15 minutos.' });
  // ¿Es el Programador de Kaizen? Entra a la empresa de esta dirección, o elige la empresa.
  const prog = await programador();
  if (prog && usuario === prog.usuario) {
    if (!claveCorrecta(clave, prog.clave_hash)) { cuenta_intentos.n++; intentos.set(usuario, cuenta_intentos); return json(res, 401, { error: 'Usuario o contraseña incorrectos.' }); }
    intentos.delete(usuario);
    const t = crypto.randomBytes(32).toString('hex');
    await pool.query("DELETE FROM desk_prog_sesiones WHERE expira < now()");
    await pool.query("INSERT INTO desk_prog_sesiones (token_hash, expira) VALUES ($1, now() + interval '12 hours')", [hashT(t)]);
    agregarCookie(res, `zd_prog=${t}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${12 * 3600}${SEGURO ? '; Secure' : ''}`);
    const cd = await cuentaPorDominio(req);
    if (cd && cd.desk && await programadorEntraA(cd, res)) return json(res, 200, { ok: true, desk: true });
    return json(res, 200, { ok: true, desk: true, ir: '/desk/elegir' });
  }
  const c = await cuentaPorUsuario(usuario);
  if (!c) {   // ¿Es un trabajador de Zentralia Desk?
    const t = await desk.entrarTrabajador(usuario, clave, res);
    if (t.ok) { intentos.delete(usuario); return json(res, 200, { ok: true, desk: true }); }
    if (t.error) return json(res, 403, { error: t.error, suspendida: !!t.suspendida });
    // ¿Es alguien del panel de correo de la empresa de esta dirección (ej. Somos Viajes)? Entra con su misma clave del correo.
    const cd = await cuentaPorDominio(req);
    const rc = cd && await entrarConCorreo(cd, usuario, clave, res);
    if (rc && rc.ok) { intentos.delete(usuario); return json(res, 200, { ok: true, desk: true }); }
    if (rc && rc.error) { cuenta_intentos.n++; intentos.set(usuario, cuenta_intentos); return json(res, 401, { error: rc.error }); }
  }
  if (!c || !claveCorrecta(clave, c.clave_hash)) { cuenta_intentos.n++; intentos.set(usuario, cuenta_intentos); return json(res, 401, { error: 'Usuario o contraseña incorrectos.' }); }
  if (!c.activa) return json(res, 403, { error: 'Esta cuenta está desactivada. Comunícate con Kaizen.' });
  intentos.delete(usuario);
  if (c.suspendida) return json(res, 403, { error: c.motivo_suspension || 'Tu cuenta está suspendida. Comunícate con Kaizen.', suspendida: true });
  const token = crypto.randomBytes(32).toString('hex');
  await pool.query('INSERT INTO sesiones (token, cuenta_id, expira) VALUES ($1, $2, $3)', [token, c.id, new Date(Date.now() + DURACION_SESION_MS)]);
  await pool.query('UPDATE cuentas SET visto = now() WHERE id = $1', [c.id]);
  res.setHeader('Set-Cookie', `pc_sesion=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DURACION_SESION_MS / 1000}${SEGURO ? '; Secure' : ''}`);
  json(res, 200, { ok: true, desk: await desk.alEntrarCuenta(c, res) });
});
ruta('POST', '/api/logout', async (req, res) => {
  const token = cookies(req).pc_sesion;
  if (token) await pool.query('DELETE FROM sesiones WHERE token = $1', [token]);
  await desk.salir(req);
  res.setHeader('Set-Cookie', [`pc_sesion=; Path=/; HttpOnly; Max-Age=0${SEGURO ? '; Secure' : ''}`, desk.borrarCookie]);
  json(res, 200, { ok: true });
});

// Datos generales (también marca que el cliente está en línea)
ruta('GET', '/api/yo', async (req, res) => {
  const c = await sesionDe(req);
  if (!c) return json(res, 401, { error: 'Inicia sesión para continuar.' });
  if (c.suspendida) return json(res, 403, { error: c.motivo_suspension || 'Tu cuenta está suspendida.', suspendida: true });
  await pool.query('UPDATE cuentas SET visto = now() WHERE id = $1', [c.id]);
  const a = await ajustesDe(c.id);
  const n = (await pool.query('SELECT count(*)::int AS n FROM notificaciones WHERE cuenta_id = $1 AND leida = FALSE', [c.id])).rows[0].n;
  const recibos = (await pool.query(`SELECT id, periodo, monto_centavos, to_char(vence, 'YYYY-MM-DD') AS vence, mensaje, enlace_pago, documento_url FROM recibos
    WHERE cuenta_id = $1 AND estado <> 'Pagado' ORDER BY id DESC LIMIT 3`, [c.id])).rows;
  const anuncios = (await pool.query('SELECT id, titulo, texto, creado FROM anuncios WHERE cuenta_id = $1 AND cerrado IS NULL ORDER BY id DESC LIMIT 3', [c.id])).rows;
  json(res, 200, {
    cuenta: { usuario: c._soloEntreno ? '' : c.usuario, nombre: c.nombre_empresa, estado: c.estado || 'activa', motivo: c.estado === 'pausada' ? c.motivo_suspension : '' },
    desk: !!c.desk,
    modulos: modulosDe(c),
    redes: c.redes || {},
    ajustes: { logo: a.logo || '', banner: a.banner || '', ia_activa: a.ia_activa !== false, prueba_activa: !!a.prueba_activa, ia_conectada: !!descifrar(a.ia_clave) },
    kaizen_conectado: enLinea(c.kaizen_visto),
    notificaciones_sin_leer: n,
    recibos_pendientes: c._soloEntreno ? [] : recibos,
    anuncios: c._soloEntreno ? [] : anuncios
  });
});
ruta('POST', '/api/anuncios/:id/cerrar', async (req, res, [id]) => {
  const c = await cuentaDe(req, res); if (!c) return;
  await pool.query('UPDATE anuncios SET cerrado = now() WHERE id = $1 AND cuenta_id = $2', [Number(id) || 0, c.id]);
  json(res, 200, { ok: true });
});
ruta('POST', '/api/marca', async (req, res) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const f = await leerCuerpo(req);
  const nombre = texto(f.nombre, 80) || c.nombre_empresa;
  await pool.query('UPDATE cuentas SET nombre_empresa = $1 WHERE id = $2', [nombre, c.id]);
  await ajustesDe(c.id);
  for (const campo of ['logo', 'banner']) {
    const valor = typeof f[campo] === 'string' ? f[campo] : null;
    if (valor === null) continue;
    if (valor && (!/^data:image\/(png|jpeg|webp|gif);base64,/.test(valor) || valor.length > MAX_IMAGEN * 1.4)) return json(res, 400, { error: 'La imagen debe ser PNG, JPG, WEBP o GIF de hasta 1.5 MB.' });
    await pool.query(`UPDATE ajustes SET ${campo} = $2 WHERE cuenta_id = $1`, [c.id, valor]);
  }
  json(res, 200, { ok: true, nombre });
});
ruta('POST', '/api/ia', async (req, res) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const f = await leerCuerpo(req);
  await ajustesDe(c.id);
  await pool.query('UPDATE ajustes SET ia_activa = $2 WHERE cuenta_id = $1', [c.id, !!f.activa]);
  json(res, 200, { ok: true, ia_activa: !!f.activa });
});
ruta('POST', '/api/clave', async (req, res) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const f = await leerCuerpo(req);
  if (!claveCorrecta(String(f.actual || ''), c.clave_hash)) return json(res, 400, { error: 'La contraseña actual no es correcta.' });
  if (String(f.nueva || '').length < 8) return json(res, 400, { error: 'La contraseña nueva debe tener al menos 8 caracteres.' });
  await pool.query('UPDATE cuentas SET clave_hash = $1 WHERE id = $2', [hashClave(String(f.nueva)), c.id]);
  json(res, 200, { ok: true });
});

// Entrenamiento: la base la pone Kaizen desde Oficina; el cliente agrega sus ajustes, con historial.
ruta('GET', '/api/prompt', async (req, res) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const a = await ajustesDe(c.id);
  json(res, 200, { prompt: a.prompt, bienvenida: a.bienvenida, prompt_base: a.prompt_base, bienvenida_base: a.bienvenida_base });
});
ruta('POST', '/api/prompt', async (req, res) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const f = await leerCuerpo(req);
  // Sin recortes escondidos (3 dic): el prompt del cliente puede ser largo (PEX ~48 mil caracteres). Si pasa el límite, se avisa.
  const MAX_PROMPT = 200000, MAX_BIENVENIDA = 2000;
  if (String(f.prompt || '').trim().length > MAX_PROMPT) return json(res, 400, { error: `Las instrucciones tienen más de ${MAX_PROMPT.toLocaleString('es')} caracteres. Pasa lo más largo (listas de precios, fichas técnicas) a «Archivos de entrenamiento».` });
  if (String(f.bienvenida || '').trim().length > MAX_BIENVENIDA) return json(res, 400, { error: `El mensaje de bienvenida tiene más de ${MAX_BIENVENIDA.toLocaleString('es')} caracteres.` });
  const prompt = texto(f.prompt, MAX_PROMPT), bienvenida = texto(f.bienvenida, MAX_BIENVENIDA);
  const a = await ajustesDe(c.id);
  if (!prompt && !a.prompt_base) return json(res, 400, { error: 'Escribe las instrucciones.' });
  await pool.query('UPDATE ajustes SET prompt = $2, bienvenida = $3 WHERE cuenta_id = $1', [c.id, prompt, bienvenida]);
  await pool.query('INSERT INTO prompt_versiones (cuenta_id, prompt, bienvenida) VALUES ($1, $2, $3)', [c.id, prompt, bienvenida]);
  json(res, 200, { ok: true });
});
ruta('GET', '/api/prompt/versiones', async (req, res) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const r = await pool.query('SELECT id, creada FROM prompt_versiones WHERE cuenta_id = $1 ORDER BY id DESC LIMIT 30', [c.id]);
  json(res, 200, { versiones: r.rows });
});
ruta('POST', '/api/prompt/restaurar', async (req, res) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const f = await leerCuerpo(req);
  const v = (await pool.query('SELECT prompt, bienvenida FROM prompt_versiones WHERE id = $1 AND cuenta_id = $2', [Number(f.id) || 0, c.id])).rows[0];
  if (!v) return json(res, 404, { error: 'Esa versión ya no existe.' });
  await ajustesDe(c.id);
  await pool.query('UPDATE ajustes SET prompt = $2, bienvenida = $3 WHERE cuenta_id = $1', [c.id, v.prompt, v.bienvenida]);
  await pool.query('INSERT INTO prompt_versiones (cuenta_id, prompt, bienvenida) VALUES ($1, $2, $3)', [c.id, v.prompt, v.bienvenida]);
  json(res, 200, { ok: true });
});
ruta('GET', '/api/archivos', async (req, res) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const r = await pool.query(`SELECT a.id, a.nombre, a.tamano, a.creado, (a.texto <> '') AS leido, LENGTH(a.texto) AS caracteres, a.estado, a.motivo, a.paginas, a.editado,
      (SELECT COUNT(*)::int FROM fragmentos_entrenamiento f WHERE f.archivo_id = a.id) AS partes
    FROM archivos_entrenamiento a WHERE a.cuenta_id = $1 ORDER BY a.id DESC`, [c.id]);
  const total = r.rows.reduce((t, x) => t + Number(x.caracteres || 0), 0);
  json(res, 200, { archivos: r.rows, total_caracteres: total, completo: total <= MAX_TODO, lector_pdf: Boolean(lectorPdf()) });
});
// Ver lo que la IA aprendió de un archivo (para revisarlo y corregirlo).
ruta('GET', '/api/archivos/:id', async (req, res, [id]) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const x = (await pool.query('SELECT id, nombre, texto, estado, motivo, paginas, editado FROM archivos_entrenamiento WHERE id = $1 AND cuenta_id = $2', [Number(id) || 0, c.id])).rows[0];
  if (!x) return json(res, 404, { error: 'Archivo no encontrado.' });
  json(res, 200, { archivo: x });
});
ruta('POST', '/api/archivos/:id/texto', async (req, res, [id]) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const f = await leerCuerpo(req);
  const t = String(f.texto || '').slice(0, MAX_TEXTO_ARCHIVO);
  if (!t.trim()) return json(res, 400, { error: 'El texto no puede quedar vacío. Si no quieres este archivo, quítalo.' });
  const x = (await pool.query("UPDATE archivos_entrenamiento SET texto = $3, editado = TRUE, estado = 'leido', motivo = '' WHERE id = $1 AND cuenta_id = $2 RETURNING id, cuenta_id, nombre, texto", [Number(id) || 0, c.id, t])).rows[0];
  if (!x) return json(res, 404, { error: 'Archivo no encontrado.' });
  const partes = await guardarPartes(x);
  json(res, 200, { ok: true, partes });
});
ruta('POST', '/api/archivos/:id/releer', async (req, res, [id]) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const x = (await pool.query('SELECT id FROM archivos_entrenamiento WHERE id = $1 AND cuenta_id = $2', [Number(id) || 0, c.id])).rows[0];
  if (!x) return json(res, 404, { error: 'Archivo no encontrado.' });
  await procesarArchivo(x.id, { forzar: true });
  setTimeout(() => trabajarCola(), 200);
  json(res, 200, { ok: true });
});
// «¿Qué encuentra la IA?»: las partes que usaría para responder esa pregunta.
ruta('GET', '/api/archivos-buscar', async (req, res, _p, url) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const q = String(url.searchParams.get('q') || '').slice(0, 500);
  const r = await partesRelevantes(c.id, q, 6);
  // Se muestra el trozo alrededor de la primera palabra encontrada (no el comienzo de la parte).
  const pal = palabrasDe(q).sort((x, y) => y.length - x.length);
  const trozo = t => {
    const bajo = t.toLowerCase();
    const i = pal.map(w => bajo.indexOf(w)).filter(k => k >= 0).sort((x, y) => x - y)[0];
    if (i === undefined || t.length <= 700) return t.slice(0, 700);
    const desde = Math.max(0, i - 250);
    return (desde ? '…' : '') + t.slice(desde, desde + 700) + (desde + 700 < t.length ? '…' : '');
  };
  json(res, 200, { partes: r.map(p => ({ nombre: p.nombre, texto: trozo(p.texto) })) });
});
ruta('POST', '/api/archivos', async (req, res) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const f = await leerCuerpo(req);
  const nombre = texto(f.nombre, 200), a = archivoDeDataUrl(f.datos);
  if (!nombre || !a) return json(res, 400, { error: 'Archivo no válido.' });
  if (a.tamano > MAX_ARCHIVO) return json(res, 400, { error: 'El archivo es muy grande (máximo 24 MB).' });
  // Se lee (PDF, Word, Excel, PowerPoint, texto) y se parte para buscar; escaneados, fotos y planos los lee la IA con visión en cola.
  const id = (await pool.query('INSERT INTO archivos_entrenamiento (cuenta_id, nombre, tamano, datos, tipo) VALUES ($1, $2, $3, $4, $5) RETURNING id', [c.id, nombre, a.tamano, a.base64, a.tipo])).rows[0].id;
  await procesarArchivo(id);
  const x = (await pool.query("SELECT id, nombre, tamano, creado, (texto <> '') AS leido, LENGTH(texto) AS caracteres, estado, motivo, paginas FROM archivos_entrenamiento WHERE id = $1", [id])).rows[0];
  if (x.estado === 'leyendo_ia') setTimeout(() => trabajarCola(), 200);
  json(res, 200, { ok: true, archivo: x, aviso: x.estado === 'leido' ? '' : x.estado === 'leyendo_ia' ? `${x.motivo || 'Escaneado, foto o plano'}: la IA lo está leyendo (puede tardar un par de minutos).` : 'Se guardó, pero no se pudo leer: ' + (x.motivo || 'sin texto.') });
});
ruta('DELETE', '/api/archivos/:id', async (req, res, [id]) => {
  const c = await cuentaDe(req, res); if (!c) return;
  await pool.query('DELETE FROM archivos_entrenamiento WHERE id = $1 AND cuenta_id = $2', [Number(id) || 0, c.id]);
  json(res, 200, { ok: true });
});
// Prueba de la IA: si Kaizen ya conectó la clave de OpenRouter, responde de verdad con la base + los ajustes del cliente.
async function responderIA(a, pregunta) {
  const clave = descifrar(a.ia_clave);
  if (!clave) return 'Todavía no hay IA conectada. Kaizen la conecta desde Oficina; mientras tanto no hay respuesta real.';
  const sistema = [bloqueMaestro(a), a.prompt_base, a.prompt ? 'Ajustes del cliente:\n' + a.prompt : '',
    (a.bienvenida || a.bienvenida_base) ? 'Mensaje de bienvenida: ' + (a.bienvenida || a.bienvenida_base) : ''].filter(Boolean).join('\n\n') || 'Eres un asistente amable y breve.';
  const control = new AbortController(); const reloj = setTimeout(() => control.abort(), 25000);
  try {
    const r = await fetch(OPENROUTER, { method: 'POST', signal: control.signal, headers: { Authorization: 'Bearer ' + clave, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: a.ia_modelo || MODELO_POR_DEFECTO, max_tokens: 600, messages: [{ role: 'system', content: sistema }, { role: 'user', content: pregunta }] }) });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401 || r.status === 403) return 'La clave de IA no es válida. Avísale a Kaizen.';
    if (!r.ok) return 'La IA no respondió (código ' + r.status + '). Intenta de nuevo.';
    const t = d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content;
    return String(t || '').trim() || 'La IA respondió vacío. Intenta de nuevo.';
  } catch (e) { return 'La IA tardó demasiado o no se pudo conectar. Intenta de nuevo.'; } finally { clearTimeout(reloj); }
}
// ---------- Entrenar la IA: conversaciones, memoria 👍/👎, archivos y planos ----------
// La IA arma sus instrucciones con: la base de Kaizen + los ajustes del cliente + su memoria (lo que aprobó o corrigió)
// + el texto de sus archivos de entrenamiento. Lo mismo se usa en la prueba y en las respuestas reales (Oficina lo pide).
const MODELO_VISION = 'anthropic/claude-sonnet-5.5';
const { leerExcel, abrirZip } = require('./lector-xlsx');
// Memoria amplia: si todo lo que sabe cabe, va completo; si no, la IA recibe el índice de archivos + las partes que tienen que ver con la pregunta.
// Más memoria (pedido de PEX, 3 dic): que lea los documentos completos y recuerde más.
const MAX_TODO = 160000;         // caracteres: hasta aquí van todos los archivos completos en cada respuesta
const PRESUPUESTO_PARTES = 100000; // caracteres de partes relevantes cuando hay más que eso
const TAM_PARTE = 1800;           // tamaño de cada parte buscable
const MAX_TEXTO_ARCHIVO = 1500000;
let pdfParse;   // el lector de PDF (pdf-parse); si no está instalado, los PDF los lee la IA con visión
function lectorPdf() {
  if (pdfParse === undefined) { try { pdfParse = require('pdf-parse/lib/pdf-parse.js'); } catch (e) { pdfParse = null; } }
  return pdfParse;
}
const xmlATexto = s => String(s || '').replace(/<\/w:p>|<\/a:p>/g, '\n').replace(/<w:tab\/>/g, '\t').replace(/<[^>]+>/g, '')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (m, n) => String.fromCharCode(Number(n)));
// Saca el texto de un archivo con lectores locales. Devuelve { texto, paginas, necesitaIA, motivo }.
async function leerArchivo(nombre, tipo, base64) {
  const buf = Buffer.from(base64, 'base64');
  const ext = String(nombre).toLowerCase().split('.').pop();
  try {
    if (['txt', 'csv', 'md', 'json'].includes(ext) || /^text\/(plain|csv|markdown)/.test(tipo)) return { texto: buf.toString('utf8'), paginas: 0 };
    if (['html', 'htm'].includes(ext)) return { texto: buf.toString('utf8').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' '), paginas: 0 };
    if (ext === 'xlsx') {
      return { paginas: 0, texto: leerExcel(buf).map(h => `Hoja ${h.nombre}:\n` + (h.filas || []).map(f => Object.values(f.celdas || f).map(c => (c && c.v !== undefined ? c.v : c)).filter(x => x !== '' && x != null).join(' | ')).filter(Boolean).join('\n')).join('\n\n') };
    }
    if (ext === 'docx') return { texto: xmlATexto(abrirZip(buf)('word/document.xml') || ''), paginas: 0 };
    if (ext === 'pptx') {
      const zip = abrirZip(buf), partes = [];
      for (let i = 1; i <= 300; i++) { const x = zip(`ppt/slides/slide${i}.xml`); if (!x) break; partes.push(`Diapositiva ${i}:\n` + xmlATexto(x).replace(/\n{2,}/g, '\n').trim()); }
      return { texto: partes.join('\n\n'), paginas: partes.length };
    }
    if (ext === 'pdf' || tipo === 'application/pdf') {
      const lector = lectorPdf();
      if (!lector) return { texto: '', paginas: 0, necesitaIA: true, motivo: 'PDF leído con la IA (el lector de PDF no está instalado)' };
      const r = await lector(buf);
      const t = String(r.text || ''), pags = Number(r.numpages) || 0;
      // Muy poco texto por página: es escaneado (fotos de hojas). Lo lee la IA con visión.
      if (t.replace(/\s/g, '').length < Math.max(80, pags * 60)) return { texto: t, paginas: pags, necesitaIA: true, motivo: 'PDF escaneado' };
      return { texto: t, paginas: pags };
    }
    if (/^image\//.test(tipo) || ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)) return { texto: '', paginas: 1, necesitaIA: true, motivo: 'Foto o plano' };
    if (['doc', 'xls', 'ppt'].includes(ext)) return { texto: '', paginas: 0, motivo: `Formato viejo (.${ext}): ábrelo y guárdalo como .${ext}x o PDF, y súbelo de nuevo.` };
  } catch (e) { return { texto: '', paginas: 0, motivo: 'No se pudo abrir el archivo (¿está dañado o con contraseña?).' }; }
  return { texto: '', paginas: 0, motivo: 'Este tipo de archivo no se puede leer. Usa PDF, Word, Excel, PowerPoint, texto o fotos.' };
}
// Compatibilidad: el chat de prueba saca el texto de un adjunto con esto.
async function textoDeArchivo(nombre, tipo, base64) { return (await leerArchivo(nombre, tipo, base64)).texto || ''; }
const esVisual = (nombre, tipo) => /^image\//.test(tipo) || /\.(png|jpe?g|webp|gif)$/i.test(nombre) || /\.pdf$/i.test(nombre) || tipo === 'application/pdf';

// Parte el texto en pedazos buscables. En Excel, cada parte lleva el nombre de la hoja y la fila de encabezados.
function fragmentar(t) {
  const res = []; let buf = '', pre = '', hoja = null, cab = null;
  const sacar = () => { if (buf.trim()) res.push((pre ? pre + '\n' : '') + buf.trim()); buf = ''; };
  for (let l of String(t || '').replace(/\r/g, '').split('\n')) {
    if (/^Hoja .+:$/.test(l)) { sacar(); hoja = l; cab = null; pre = hoja; continue; }
    if (hoja && cab === null && l.trim()) { cab = l; pre = hoja + '\nEncabezados: ' + cab; continue; }
    while (l.length > TAM_PARTE) { sacar(); res.push((pre ? pre + '\n' : '') + l.slice(0, TAM_PARTE)); l = l.slice(TAM_PARTE); }
    if (buf.length + l.length + 1 > TAM_PARTE) sacar();
    buf += l + '\n';
  }
  sacar();
  return res;
}
async function guardarPartes(archivo) {
  await pool.query('DELETE FROM fragmentos_entrenamiento WHERE archivo_id = $1', [archivo.id]);
  const partes = fragmentar(archivo.texto);
  for (let i = 0; i < partes.length; i += 200) {
    const lote = partes.slice(i, i + 200);
    await pool.query(`INSERT INTO fragmentos_entrenamiento (archivo_id, cuenta_id, orden, texto, tsv)
      SELECT $1, $2, o, t, setweight(to_tsvector('spanish', $3), 'A') || to_tsvector('spanish', t) || to_tsvector('simple', t)
      FROM unnest($4::int[], $5::text[]) AS x(o, t)`, [archivo.id, archivo.cuenta_id, archivo.nombre, lote.map((_, k) => i + k), lote]);
  }
  return partes.length;
}
// Lee (o vuelve a leer) un archivo: lector local; si es escaneado, foto o plano, queda en cola para la IA con visión.
async function procesarArchivo(id, { forzar = false } = {}) {
  const x = (await pool.query('SELECT id, cuenta_id, nombre, tipo, datos, texto, editado FROM archivos_entrenamiento WHERE id = $1', [id])).rows[0];
  if (!x) return;
  if (x.editado && !forzar) { await guardarPartes(x); return; }
  const r = await leerArchivo(x.nombre, x.tipo, x.datos);
  const t = String(r.texto || '').slice(0, MAX_TEXTO_ARCHIVO);
  const estado = r.necesitaIA ? 'leyendo_ia' : t.trim() ? 'leido' : 'sin_texto';
  await pool.query('UPDATE archivos_entrenamiento SET texto = $2, paginas = $3, estado = $4, motivo = $5, editado = FALSE WHERE id = $1', [id, t, r.paginas || 0, estado, r.motivo || '']);
  await guardarPartes({ ...x, texto: t });
}
// Cola: la IA con visión transcribe escaneados, fotos y planos (una sola vez por archivo; con la clave de IA del cliente).
const INSTRUCCION_TRANSCRIBIR = 'Eres un transcriptor exacto. Transcribe TODO el texto de este documento tal como aparece, en su idioma, sin resumir ni omitir nada: títulos, códigos, descripciones, precios, cantidades, medidas, notas y letra pequeña. ' +
  'Las tablas escríbelas una fila por línea, con las columnas separadas por " | " y la fila de encabezados primero. Si hay varias páginas, pon «--- Página N ---» antes de cada una. ' +
  'Si es un plano, dibujo o foto, además de transcribir lo escrito describe con detalle lo que muestra: medidas, cantidades, materiales, ubicaciones y anotaciones. No inventes nada que no se vea.';
let leyendo = false;
async function trabajarCola() {
  if (leyendo) return;
  leyendo = true;
  try {
    const x = (await pool.query(`SELECT a.id, a.cuenta_id, a.nombre, a.tipo, a.datos, a.texto FROM archivos_entrenamiento a
      WHERE a.estado = 'leyendo_ia' OR (a.estado = 'sin_texto' AND a.motivo LIKE 'Falta conectar la IA%') ORDER BY a.id LIMIT 1`)).rows[0];
    if (!x) return;
    const ajustes = await ajustesDe(x.cuenta_id);
    const clave = descifrar(ajustes.ia_clave);
    if (!clave) {
      await pool.query("UPDATE archivos_entrenamiento SET estado = 'sin_texto', motivo = 'Falta conectar la IA (Kaizen la conecta) para leer escaneados, fotos y planos.' WHERE id = $1 AND estado <> 'sin_texto'", [x.id]);
      return;
    }
    const tipo = x.tipo || (/\.pdf$/i.test(x.nombre) ? 'application/pdf' : 'image/jpeg');
    const url = `data:${tipo};base64,${x.datos}`;
    const parte = /^image\//.test(tipo) ? { type: 'image_url', image_url: { url } } : { type: 'file', file: { filename: x.nombre, file_data: url } };
    const control = new AbortController(); const reloj = setTimeout(() => control.abort(), 240000);
    let texto = '', motivo = '', estado = 'leido_ia';
    try {
      const r = await fetch(OPENROUTER, { method: 'POST', signal: control.signal, headers: { Authorization: 'Bearer ' + clave, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: MODELO_VISION, max_tokens: 16000, messages: [{ role: 'user', content: [{ type: 'text', text: INSTRUCCION_TRANSCRIBIR }, parte] }] }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error('la IA respondió ' + r.status + (d.error && d.error.message ? ': ' + String(d.error.message).slice(0, 160) : ''));
      const ch = d.choices && d.choices[0];
      texto = String((ch && ch.message && ch.message.content) || '').trim();
      if (!texto) throw new Error('la IA no devolvió texto');
      if (ch.finish_reason === 'length') motivo = 'Es muy largo: la IA leyó una parte. Para que lo lea completo, súbelo en partes más pequeñas.';
      // Si el lector ya había sacado algo de texto (PDF a medias), se junta.
      if (x.texto && x.texto.replace(/\s/g, '').length > 200 && !texto.includes(x.texto.slice(0, 60))) texto = x.texto + '\n\n--- Leído por la IA ---\n' + texto;
    } catch (e) {
      estado = x.texto && x.texto.trim() ? 'leido' : 'error';
      motivo = 'La IA no pudo leerlo (' + (e.name === 'AbortError' ? 'tardó demasiado' : e.message) + '). Puedes darle «Volver a leer».';
      texto = x.texto || '';
    } finally { clearTimeout(reloj); }
    await pool.query('UPDATE archivos_entrenamiento SET texto = $2, estado = $3, motivo = $4 WHERE id = $1', [x.id, texto.slice(0, MAX_TEXTO_ARCHIVO), estado, motivo]);
    await guardarPartes({ ...x, texto: texto.slice(0, MAX_TEXTO_ARCHIVO) });
  } catch (e) { console.error('Cola de lectura de archivos:', e.message); }
  finally { leyendo = false; }
}

// Palabras de la pregunta para buscar en lo aprendido.
const VACIAS = new Set('de la el los las un una unos unas y o a en con por para que se su sus al del lo le les me te mi tu es son hay como cual cuanto cuanta cuantos cuantas cuando donde quiero tienen tiene tengo hola buenas buenos dias tardes noches gracias favor porfa the and for you'.split(' '));
function palabrasDe(q) {
  return [...new Set((String(q || '').toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) || []).filter(w => !VACIAS.has(w)))].slice(0, 40);
}
async function partesRelevantes(cuentaId, consulta, limite = 80) {
  const pal = palabrasDe(consulta);
  if (!pal.length) return [];
  const q = pal.join(' | ');
  return (await pool.query(`SELECT f.archivo_id, f.orden, f.texto, a.nombre, ts_rank_cd(f.tsv, x.q) AS rango
    FROM fragmentos_entrenamiento f JOIN archivos_entrenamiento a ON a.id = f.archivo_id,
    (SELECT to_tsquery('spanish', $2) || to_tsquery('simple', $2) AS q) x
    WHERE f.cuenta_id = $1 AND f.tsv @@ x.q ORDER BY rango DESC, f.id LIMIT $3`, [cuentaId, q, limite]).catch(() => ({ rows: [] }))).rows;
}
// Lo que el cliente fue enseñando (sin la base de Kaizen): ajustes, bienvenida, memoria y archivos.
// consulta = lo que se está preguntando (para elegir las partes de los archivos y de la memoria que tienen que ver).
async function contextoAprendido(cuentaId, a, consulta = '') {
  // Memoria 👍/👎: completa hasta 300; si hay más, las 150 más nuevas + las 150 que más tienen que ver con la pregunta.
  const totalMem = Number((await pool.query('SELECT COUNT(*) AS n FROM ia_memoria WHERE cuenta_id = $1 AND activo', [cuentaId])).rows[0].n);
  let memoria;
  if (totalMem <= 300) memoria = (await pool.query('SELECT id, tipo, pregunta, respuesta FROM ia_memoria WHERE cuenta_id = $1 AND activo ORDER BY id', [cuentaId])).rows;
  else {
    const nuevas = (await pool.query('SELECT id, tipo, pregunta, respuesta FROM ia_memoria WHERE cuenta_id = $1 AND activo ORDER BY id DESC LIMIT 150', [cuentaId])).rows;
    const pal = palabrasDe(consulta);
    const afines = pal.length ? (await pool.query(`SELECT id, tipo, pregunta, respuesta FROM ia_memoria WHERE cuenta_id = $1 AND activo
      AND to_tsvector('spanish', pregunta || ' ' || respuesta) @@ to_tsquery('spanish', $2) ORDER BY ts_rank_cd(to_tsvector('spanish', pregunta || ' ' || respuesta), to_tsquery('spanish', $2)) DESC LIMIT 150`, [cuentaId, pal.join(' | ')]).catch(() => ({ rows: [] }))).rows : [];
    const vistos = new Set(); memoria = [...afines, ...nuevas].filter(m => !vistos.has(m.id) && vistos.add(m.id)).sort((x, y) => x.id - y.id);
  }
  // Archivos.
  const archivos = (await pool.query("SELECT id, nombre, paginas, LENGTH(texto) AS largo FROM archivos_entrenamiento WHERE cuenta_id = $1 AND texto <> '' ORDER BY id", [cuentaId])).rows;
  const total = archivos.reduce((t, x) => t + Number(x.largo), 0);
  let bloqueArchivos = '';
  if (archivos.length && total <= MAX_TODO) {
    const textos = (await pool.query("SELECT nombre, texto FROM archivos_entrenamiento WHERE cuenta_id = $1 AND texto <> '' ORDER BY id", [cuentaId])).rows;
    bloqueArchivos = 'Información del negocio (archivos de entrenamiento, completos). Usa SOLO estos datos para precios y productos; si un dato no está, dilo y ofrece consultarlo (no lo inventes):\n' + textos.map(x => `### ${x.nombre}\n${x.texto}`).join('\n\n');
  } else if (archivos.length) {
    // Muchos documentos: las partes que tienen que ver con la conversación y, si sobra espacio, el comienzo de cada archivo.
    const elegidas = []; let usado = 0; const ya = new Set();
    const tomar = p => { const k = p.archivo_id + ':' + p.orden; if (ya.has(k) || usado + p.texto.length > PRESUPUESTO_PARTES) return; ya.add(k); usado += p.texto.length; elegidas.push(p); };
    for (const p of await partesRelevantes(cuentaId, consulta)) tomar(p);
    if (usado < PRESUPUESTO_PARTES * 0.6) {
      const primeras = (await pool.query(`SELECT f.archivo_id, f.orden, f.texto, a.nombre FROM fragmentos_entrenamiento f JOIN archivos_entrenamiento a ON a.id = f.archivo_id
        WHERE f.cuenta_id = $1 AND f.orden < 3 ORDER BY f.orden, f.archivo_id DESC`, [cuentaId])).rows;
      for (const p of primeras) { if (usado > PRESUPUESTO_PARTES * 0.9) break; tomar(p); }
    }
    const porArchivo = new Map();
    for (const p of elegidas.sort((x, y) => x.archivo_id - y.archivo_id || x.orden - y.orden)) (porArchivo.get(p.nombre) || porArchivo.set(p.nombre, []).get(p.nombre)).push(p.texto);
    bloqueArchivos = `Información del negocio: tienes ${archivos.length} archivos de entrenamiento (${Math.round(total / 1000)} mil caracteres). Índice: ` +
      archivos.map(x => x.nombre + (x.paginas ? ` (${x.paginas} págs.)` : '')).join(' · ') +
      '.\nAquí van las partes de esos archivos que tienen que ver con la conversación. Usa SOLO estos datos para precios y productos; si un dato no aparece aquí, dilo y ofrece consultarlo (no lo inventes):\n' +
      [...porArchivo].map(([n, ts]) => `### ${n}\n${ts.join('\n…\n')}`).join('\n\n');
  }
  const partes = [
    a.prompt ? 'Ajustes del cliente:\n' + a.prompt : '',
    (a.bienvenida || a.bienvenida_base) ? 'Mensaje de bienvenida: ' + (a.bienvenida || a.bienvenida_base) : '',
    memoria.length ? 'Memoria (lo que el cliente aprobó 👍 o corrigió 👎; síguelo siempre):\n' + memoria.map(m => m.tipo === 'correccion'
      ? `- Cuando pregunten algo como «${m.pregunta}», la respuesta correcta es: ${m.respuesta}`
      : `- Buena respuesta a «${m.pregunta}»: ${m.respuesta}`).join('\n') : '',
    bloqueArchivos
  ];
  return partes.filter(Boolean).join('\n\n');
}
// Prompt maestro: lo pone Kaizen (Oficina → ficha → Panel del cliente) y manda sobre todo lo demás, en cada respuesta.
function bloqueMaestro(a) { return a && a.prompt_maestro ? 'INSTRUCCIONES MAESTRAS DE LA EMPRESA (síguelas siempre, por encima de todo lo demás):\n' + a.prompt_maestro : ''; }
// Todo lo que se le enseñó a la IA de una cuenta (lo descarga el dueño desde el Desk: IA del negocio → Descargar todo).
async function respaldoIA(cuentaId) {
  const filas = async (sql) => (await pool.query(sql, [cuentaId]).catch(() => ({ rows: [] }))).rows;
  const c = (await filas('SELECT usuario, nombre_empresa FROM cuentas WHERE id = $1'))[0] || {};
  const conversaciones = await filas('SELECT id, titulo, creado, actualizado FROM prueba_conversaciones WHERE cuenta_id = $1 ORDER BY id');
  const mensajes = await filas(`SELECT m.conversacion_id, m.rol, m.texto, m.archivo_nombre, m.voto, m.creado FROM prueba_mensajes m
    JOIN prueba_conversaciones p ON p.id = m.conversacion_id WHERE p.cuenta_id = $1 ORDER BY m.id`);
  return {
    cuenta: c.usuario, empresa: c.nombre_empresa, fecha: new Date().toISOString(),
    ajustes: (await filas('SELECT prompt, bienvenida, prompt_base, bienvenida_base, prompt_maestro FROM ajustes WHERE cuenta_id = $1'))[0] || {},
    memoria: await filas('SELECT tipo, pregunta, respuesta, activo, creado FROM ia_memoria WHERE cuenta_id = $1 ORDER BY id'),
    chats_de_prueba: conversaciones.map(cv => ({ ...cv, mensajes: mensajes.filter(m => m.conversacion_id === cv.id).map(({ conversacion_id, ...m }) => m) })),
    archivos: await filas('SELECT nombre, tipo, tamano, texto, datos, creado FROM archivos_entrenamiento WHERE cuenta_id = $1 ORDER BY id'),
    documentos_del_desk: await filas('SELECT * FROM desk_ia_docs WHERE cuenta_id = $1 ORDER BY 1')
  };
}
async function sistemaDe(c, a, consulta = '') {
  return [bloqueMaestro(a), a.prompt_base || 'Eres un asistente amable y breve.', await contextoAprendido(c.id, a, consulta),
    'Si te mandan un plano, foto o documento, míralo con cuidado: describe lo que ves, saca medidas y cantidades, y si te piden cotizar, cotiza con los precios de los archivos del negocio (si falta un precio, dilo).'].filter(Boolean).join('\n\n');
}
async function llamarIA(a, sistema, mensajes, visual) {
  const clave = descifrar(a.ia_clave);
  if (!clave) return { texto: 'Todavía no hay IA conectada. Kaizen la conecta desde Oficina; mientras tanto no hay respuesta real.', modelo: '' };
  const modelo = visual ? MODELO_VISION : (a.ia_modelo || MODELO_POR_DEFECTO);
  const control = new AbortController(); const reloj = setTimeout(() => control.abort(), 90000);
  try {
    const r = await fetch(OPENROUTER, { method: 'POST', signal: control.signal, headers: { Authorization: 'Bearer ' + clave, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: modelo, max_tokens: 4000, messages: [{ role: 'system', content: sistema }, ...mensajes] }) });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401 || r.status === 403) return { texto: 'La clave de IA no es válida. Avísale a Kaizen.', modelo };
    if (!r.ok) return { texto: 'La IA no respondió (código ' + r.status + (d.error && d.error.message ? ': ' + String(d.error.message).slice(0, 160) : '') + '). Intenta de nuevo.', modelo };
    const ch = d.choices && d.choices[0];
    let t = String((ch && ch.message && ch.message.content) || '').trim();
    if (ch && ch.finish_reason === 'length') t += '\n\n(La respuesta era muy larga y se cortó: pídele «continúa».)';
    return { texto: t || 'La IA respondió vacío. Intenta de nuevo.', modelo };
  } catch (e) { return { texto: 'La IA tardó demasiado o no se pudo conectar. Intenta de nuevo.', modelo }; } finally { clearTimeout(reloj); }
}
// El mensaje para la IA: el texto y, si trae plano/foto/PDF, el archivo para que lo vea.
function contenidoDe(m, conArchivo) {
  if (!m.archivo_nombre) return m.texto || '';
  if (!conArchivo || !m.archivo_datos) return `${m.texto || ''}\n(Adjuntó: ${m.archivo_nombre})`.trim();
  const url = `data:${m.archivo_tipo || 'application/octet-stream'};base64,${m.archivo_datos}`;
  const partes = [{ type: 'text', text: m.texto || 'Revisa este archivo.' }];
  if (/^image\//.test(m.archivo_tipo)) partes.push({ type: 'image_url', image_url: { url } });
  else if (/pdf/.test(m.archivo_tipo) || /\.pdf$/i.test(m.archivo_nombre)) partes.push({ type: 'file', file: { filename: m.archivo_nombre, file_data: url } });
  else partes[0].text += `\n\nContenido de ${m.archivo_nombre}:\n` + (m.texto_archivo || '');
  return partes;
}
async function conversacionDe(c, id) {
  return (await pool.query('SELECT * FROM prueba_conversaciones WHERE id = $1 AND cuenta_id = $2', [Number(id) || 0, c.id])).rows[0] || null;
}
ruta('GET', '/api/prueba/conversaciones', async (req, res) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const r = await pool.query(`SELECT p.id, p.titulo, p.creado, p.actualizado, (SELECT COUNT(*)::int FROM prueba_mensajes m WHERE m.conversacion_id = p.id) AS mensajes,
      (SELECT COUNT(*)::int FROM prueba_mensajes m WHERE m.conversacion_id = p.id AND m.voto = 'bien') AS buenas
    FROM prueba_conversaciones p WHERE p.cuenta_id = $1 ORDER BY p.actualizado DESC LIMIT 200`, [c.id]);
  const a = await ajustesDe(c.id);
  json(res, 200, { conversaciones: r.rows, ia_conectada: !!descifrar(a.ia_clave) });
});
ruta('POST', '/api/prueba/conversaciones', async (req, res) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const r = await pool.query('INSERT INTO prueba_conversaciones (cuenta_id) VALUES ($1) RETURNING id, titulo, creado, actualizado', [c.id]);
  json(res, 200, { ok: true, conversacion: r.rows[0] });
});
ruta('GET', '/api/prueba/conversaciones/:id', async (req, res, [id]) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const conv = await conversacionDe(c, id); if (!conv) return json(res, 404, { error: 'Conversación no encontrada.' });
  const m = (await pool.query('SELECT id, rol, texto, archivo_nombre, archivo_tipo, voto, modelo, creado FROM prueba_mensajes WHERE conversacion_id = $1 ORDER BY id', [conv.id])).rows;
  json(res, 200, { conversacion: conv, mensajes: m });
});
ruta('DELETE', '/api/prueba/conversaciones/:id', async (req, res, [id]) => {
  const c = await cuentaDe(req, res); if (!c) return;
  await pool.query('DELETE FROM prueba_conversaciones WHERE id = $1 AND cuenta_id = $2', [Number(id) || 0, c.id]);
  json(res, 200, { ok: true });
});
ruta('GET', '/api/prueba/archivo/:id', async (req, res, [id]) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const m = (await pool.query(`SELECT m.archivo_nombre, m.archivo_tipo, m.archivo_datos FROM prueba_mensajes m JOIN prueba_conversaciones p ON p.id = m.conversacion_id
    WHERE m.id = $1 AND p.cuenta_id = $2 AND m.archivo_nombre <> ''`, [Number(id) || 0, c.id])).rows[0];
  if (!m) return json(res, 404, { error: 'Archivo no encontrado.' });
  res.writeHead(200, { 'Content-Type': m.archivo_tipo || 'application/octet-stream', 'Content-Disposition': 'inline; filename="' + encodeURIComponent(m.archivo_nombre) + '"', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'" });
  res.end(Buffer.from(m.archivo_datos, 'base64'));
});
// Enviar un mensaje de prueba (con emojis y, si quieres, un plano o documento): la IA ve toda la conversación.
ruta('POST', '/api/prueba/enviar', async (req, res) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const f = await leerCuerpo(req);
  let conv = await conversacionDe(c, f.conversacion_id);
  if (!conv) conv = (await pool.query('INSERT INTO prueba_conversaciones (cuenta_id) VALUES ($1) RETURNING *', [c.id])).rows[0];
  const t = texto(f.texto, 4000);
  let archivo = null;
  if (f.archivo) {
    archivo = archivoDeDataUrl(f.archivo.datos);
    if (!archivo || !texto(f.archivo.nombre, 200)) return json(res, 400, { error: 'Archivo no válido.' });
    if (archivo.tamano > MAX_ARCHIVO) return json(res, 400, { error: 'El archivo es muy grande (máximo 24 MB).' });
    archivo.nombre = texto(f.archivo.nombre, 200);
  }
  if (!t && !archivo) return json(res, 400, { error: 'Escribe el mensaje o adjunta un archivo.' });
  const yo = (await pool.query(`INSERT INTO prueba_mensajes (conversacion_id, rol, texto, archivo_nombre, archivo_tipo, archivo_datos) VALUES ($1, 'cliente', $2, $3, $4, $5) RETURNING id, rol, texto, archivo_nombre, archivo_tipo, voto, creado`,
    [conv.id, t, archivo ? archivo.nombre : '', archivo ? archivo.tipo : '', archivo ? archivo.base64 : ''])).rows[0];
  if (conv.titulo === 'Conversación nueva') await pool.query('UPDATE prueba_conversaciones SET titulo = $2 WHERE id = $1', [conv.id, (t || archivo.nombre).slice(0, 60)]);
  await pool.query('UPDATE ajustes SET prueba_activa = TRUE WHERE cuenta_id = $1', [c.id]);
  const a = await ajustesDe(c.id);
  const hist = (await pool.query('SELECT id, rol, texto, archivo_nombre, archivo_tipo, archivo_datos FROM prueba_mensajes WHERE conversacion_id = $1 ORDER BY id DESC LIMIT 60', [conv.id])).rows.reverse();
  const ultimo = hist[hist.length - 1];
  if (ultimo && ultimo.archivo_nombre && !esVisual(ultimo.archivo_nombre, ultimo.archivo_tipo)) ultimo.texto_archivo = await textoDeArchivo(ultimo.archivo_nombre, ultimo.archivo_tipo, ultimo.archivo_datos);
  const mensajes = hist.map(m => ({ role: m.rol === 'ia' ? 'assistant' : 'user', content: m.rol === 'ia' ? m.texto : contenidoDe(m, m === ultimo) }));
  const visual = !!(ultimo && ultimo.archivo_nombre && esVisual(ultimo.archivo_nombre, ultimo.archivo_tipo));
  // Para buscar en lo aprendido: lo último que preguntó el cliente (con más peso el último mensaje).
  const consulta = hist.filter(m => m.rol !== 'ia').slice(-3).map(m => m.texto || '').concat(t).join(' ');
  const r = await llamarIA(a, await sistemaDe(c, a, consulta), mensajes, visual);
  const ia = (await pool.query("INSERT INTO prueba_mensajes (conversacion_id, rol, texto, modelo) VALUES ($1, 'ia', $2, $3) RETURNING id, rol, texto, archivo_nombre, archivo_tipo, voto, modelo, creado", [conv.id, r.texto, r.modelo])).rows[0];
  await pool.query('UPDATE prueba_conversaciones SET actualizado = now() WHERE id = $1', [conv.id]);
  json(res, 200, { ok: true, conversacion_id: conv.id, mensajes: [yo, ia] });
});
// 👍 guarda la respuesta como ejemplo bueno; 👎 guarda cómo debió responder. Ambas quedan en la memoria de la IA.
ruta('POST', '/api/prueba/voto', async (req, res) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const f = await leerCuerpo(req);
  const m = (await pool.query(`SELECT m.* FROM prueba_mensajes m JOIN prueba_conversaciones p ON p.id = m.conversacion_id WHERE m.id = $1 AND p.cuenta_id = $2 AND m.rol = 'ia'`, [Number(f.mensaje_id) || 0, c.id])).rows[0];
  if (!m) return json(res, 404, { error: 'Respuesta no encontrada.' });
  const voto = f.voto === 'bien' ? 'bien' : f.voto === 'mal' ? 'mal' : '';
  const antes = (await pool.query("SELECT texto, archivo_nombre FROM prueba_mensajes WHERE conversacion_id = $1 AND id < $2 AND rol = 'cliente' ORDER BY id DESC LIMIT 1", [m.conversacion_id, m.id])).rows[0] || {};
  const pregunta = texto(antes.texto || (antes.archivo_nombre ? 'Archivo: ' + antes.archivo_nombre : ''), 1000);
  await pool.query('DELETE FROM ia_memoria WHERE cuenta_id = $1 AND mensaje_id = $2', [c.id, m.id]);
  if (voto === 'bien') await pool.query("INSERT INTO ia_memoria (cuenta_id, tipo, pregunta, respuesta, mensaje_id) VALUES ($1, 'bien', $2, $3, $4)", [c.id, pregunta, texto(m.texto, 4000), m.id]);
  if (voto === 'mal') {
    const correccion = texto(f.correccion, 4000);
    if (!correccion) return json(res, 400, { error: 'Escribe cómo debió responder: eso es lo que aprende.' });
    await pool.query("INSERT INTO ia_memoria (cuenta_id, tipo, pregunta, respuesta, mensaje_id) VALUES ($1, 'correccion', $2, $3, $4)", [c.id, pregunta, correccion, m.id]);
  }
  await pool.query('UPDATE prueba_mensajes SET voto = $2 WHERE id = $1', [m.id, voto]);
  json(res, 200, { ok: true });
});
// Memoria: ver, editar, apagar o borrar lo aprendido.
ruta('GET', '/api/memoria', async (req, res) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const r = await pool.query(`SELECT i.id, i.tipo, i.pregunta, i.respuesta, i.activo, i.creado, i.mensaje_id, m.conversacion_id FROM ia_memoria i LEFT JOIN prueba_mensajes m ON m.id = i.mensaje_id
    WHERE i.cuenta_id = $1 ORDER BY i.id DESC`, [c.id]);
  json(res, 200, { memoria: r.rows });
});
ruta('POST', '/api/memoria', async (req, res) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const f = await leerCuerpo(req);
  const pregunta = texto(f.pregunta, 1000), respuesta = texto(f.respuesta, 4000);
  if (!respuesta) return json(res, 400, { error: 'Escribe lo que debe recordar.' });
  if (f.id) await pool.query('UPDATE ia_memoria SET pregunta = $3, respuesta = $4, activo = $5 WHERE id = $1 AND cuenta_id = $2', [Number(f.id), c.id, pregunta, respuesta, f.activo !== false]);
  else await pool.query("INSERT INTO ia_memoria (cuenta_id, tipo, pregunta, respuesta) VALUES ($1, 'correccion', $2, $3)", [c.id, pregunta, respuesta]);
  json(res, 200, { ok: true });
});
ruta('DELETE', '/api/memoria/:id', async (req, res, [id]) => {
  const c = await cuentaDe(req, res); if (!c) return;
  await pool.query('DELETE FROM ia_memoria WHERE id = $1 AND cuenta_id = $2', [Number(id) || 0, c.id]);
  json(res, 200, { ok: true });
});
// Oficina (respuestas reales por WhatsApp) pide lo aprendido para sumarlo a la base.
ruta('GET', '/api/interno/ia-contexto', async (req, res, _p, url) => {
  const c = await cuentaInterna(req, res, url.searchParams.get('usuario')); if (!c) return;
  // q = el mensaje que llegó (para elegir las partes de los archivos que tienen que ver).
  json(res, 200, { contexto: await contextoAprendido(c.id, await ajustesDe(c.id), String(url.searchParams.get('q') || '').slice(0, 2000)) });
});

ruta('POST', '/api/prueba', async (req, res) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const f = await leerCuerpo(req);
  let a = await ajustesDe(c.id);
  if (f.encender !== undefined) { await pool.query('UPDATE ajustes SET prueba_activa = $2 WHERE cuenta_id = $1', [c.id, !!f.encender]); a = await ajustesDe(c.id); }
  const t = texto(f.texto, 1000);
  let respuesta = null;
  if (t) respuesta = a.prueba_activa ? await responderIA(a, t) : 'La IA de prueba está apagada. Enciéndela para ver la respuesta.';
  json(res, 200, { ok: true, prueba_activa: !!a.prueba_activa, respuesta, ia_conectada: !!descifrar(a.ia_clave) });
});

// CRM
ruta('GET', '/api/clientes', async (req, res, _p, url) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const q = sinTildes(texto(url.searchParams.get('q'), 80)).replace(/\s/g, '');
  const r = await pool.query(`SELECT id, nombre, telefono, correo FROM clientes WHERE cuenta_id = $1 AND (
      $2 = '' OR translate(lower(nombre), 'áéíóúüñ', 'aeiouun') LIKE '%' || $2 || '%' OR replace(telefono, ' ', '') LIKE '%' || $2 || '%') ORDER BY nombre`, [c.id, q]);
  json(res, 200, { clientes: r.rows });
});
ruta('POST', '/api/clientes', async (req, res) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const f = await leerCuerpo(req);
  const nombre = texto(f.nombre, 120);
  if (!nombre) return json(res, 400, { error: 'Escribe el nombre del cliente.' });
  const r = await pool.query('INSERT INTO clientes (cuenta_id, nombre, telefono, correo) VALUES ($1, $2, $3, $4) RETURNING id, nombre, telefono, correo',
    [c.id, nombre, texto(f.telefono, 40), texto(f.correo, 150)]);
  json(res, 200, { ok: true, cliente: r.rows[0] });
});
ruta('GET', '/api/clientes/:id', async (req, res, [id]) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const cl = (await pool.query('SELECT id, nombre, telefono, correo FROM clientes WHERE id = $1 AND cuenta_id = $2', [Number(id) || 0, c.id])).rows[0];
  if (!cl) return json(res, 404, { error: 'Cliente no encontrado.' });
  const etiquetas = (await pool.query('SELECT id, texto FROM cliente_etiquetas WHERE cliente_id = $1 ORDER BY id', [cl.id])).rows;
  const notas = (await pool.query('SELECT id, texto, creada FROM cliente_notas WHERE cliente_id = $1 ORDER BY id DESC', [cl.id])).rows;
  json(res, 200, { cliente: cl, etiquetas, notas });
});
ruta('POST', '/api/clientes/:id/etiquetas', async (req, res, [id]) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const f = await leerCuerpo(req);
  const t = texto(f.texto, 40);
  if (!t) return json(res, 400, { error: 'Escribe la etiqueta.' });
  if (!(await pool.query('SELECT 1 FROM clientes WHERE id = $1 AND cuenta_id = $2', [Number(id) || 0, c.id])).rowCount) return json(res, 404, { error: 'Cliente no encontrado.' });
  await pool.query('INSERT INTO cliente_etiquetas (cliente_id, texto) VALUES ($1, $2)', [Number(id), t]);
  json(res, 200, { ok: true });
});
ruta('DELETE', '/api/clientes/:id/etiquetas/:eid', async (req, res, [id, eid]) => {
  const c = await cuentaDe(req, res); if (!c) return;
  await pool.query(`DELETE FROM cliente_etiquetas WHERE id = $1 AND cliente_id IN (SELECT id FROM clientes WHERE id = $2 AND cuenta_id = $3)`, [Number(eid) || 0, Number(id) || 0, c.id]);
  json(res, 200, { ok: true });
});
ruta('POST', '/api/clientes/:id/notas', async (req, res, [id]) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const f = await leerCuerpo(req);
  const t = texto(f.texto, 1000);
  if (!t) return json(res, 400, { error: 'Escribe la nota.' });
  if (!(await pool.query('SELECT 1 FROM clientes WHERE id = $1 AND cuenta_id = $2', [Number(id) || 0, c.id])).rowCount) return json(res, 404, { error: 'Cliente no encontrado.' });
  await pool.query('INSERT INTO cliente_notas (cliente_id, texto) VALUES ($1, $2)', [Number(id), t]);
  json(res, 200, { ok: true });
});

// Respuestas rápidas y plantillas (las que crea el cliente esperan la aprobación de Kaizen)
ruta('GET', '/api/rapidas', async (req, res) => {
  const c = await cuentaDe(req, res); if (!c) return;
  json(res, 200, { rapidas: (await pool.query('SELECT id, titulo, texto FROM respuestas_rapidas WHERE cuenta_id = $1 ORDER BY id', [c.id])).rows });
});
ruta('POST', '/api/rapidas', async (req, res) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const f = await leerCuerpo(req);
  const t = texto(f.titulo, 80), x = texto(f.texto, 1000);
  if (!t || !x) return json(res, 400, { error: 'Escribe el nombre y el texto.' });
  await pool.query('INSERT INTO respuestas_rapidas (cuenta_id, titulo, texto) VALUES ($1, $2, $3)', [c.id, t, x]);
  json(res, 200, { ok: true });
});
ruta('DELETE', '/api/rapidas/:id', async (req, res, [id]) => {
  const c = await cuentaDe(req, res); if (!c) return;
  await pool.query('DELETE FROM respuestas_rapidas WHERE id = $1 AND cuenta_id = $2', [Number(id) || 0, c.id]);
  json(res, 200, { ok: true });
});
ruta('GET', '/api/plantillas', async (req, res) => {
  const c = await cuentaDe(req, res); if (!c) return;
  json(res, 200, { plantillas: (await pool.query('SELECT id, nombre, tipo, texto, estado, motivo, origen, creada FROM plantillas_whatsapp WHERE cuenta_id = $1 ORDER BY id', [c.id])).rows });
});
ruta('POST', '/api/plantillas', async (req, res) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const f = await leerCuerpo(req);
  const nombre = texto(f.nombre, 60).toLowerCase();
  const tipo = f.tipo === 'Utilidad' ? 'Utilidad' : 'Marketing';
  const t = String(f.texto || '').trim().slice(0, 1024);
  if (!/^[a-z0-9_]{3,60}$/.test(nombre)) return json(res, 400, { error: 'El nombre solo lleva minúsculas, números y _ (por ejemplo: promo_diciembre).' });
  if (t.length < 10) return json(res, 400, { error: 'Escribe el texto de la plantilla.' });
  if ((await pool.query('SELECT 1 FROM plantillas_whatsapp WHERE cuenta_id = $1 AND nombre = $2', [c.id, nombre])).rowCount) return json(res, 400, { error: 'Ya tienes una plantilla con ese nombre.' });
  await pool.query(`INSERT INTO plantillas_whatsapp (cuenta_id, nombre, tipo, texto, estado, origen) VALUES ($1, $2, $3, $4, 'Por aprobar (Kaizen)', 'cliente')`, [c.id, nombre, tipo, t]);
  await avisarKaizen(c, 'plantilla', `${c.nombre_empresa} creó la plantilla ${nombre}: espera tu aprobación.`);
  json(res, 200, { ok: true });
});

// Chat con Kaizen (con documentos)
ruta('GET', '/api/chat', async (req, res) => {
  const c = await cuentaDe(req, res); if (!c) return;
  await pool.query('UPDATE cuentas SET visto = now() WHERE id = $1', [c.id]);
  const m = (await pool.query(`SELECT id, de, texto, creado, archivo_nombre FROM mensajes_kaizen WHERE cuenta_id = $1 ORDER BY id DESC LIMIT 200`, [c.id])).rows.reverse();
  json(res, 200, { mensajes: m, kaizen_conectado: enLinea(c.kaizen_visto) });
});
ruta('POST', '/api/chat', async (req, res) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const f = await leerCuerpo(req);
  const t = texto(f.texto, 1000);
  let archivo = null;
  if (f.archivo) {
    archivo = archivoDeDataUrl(f.archivo.datos);
    if (!archivo || !texto(f.archivo.nombre, 200)) return json(res, 400, { error: 'Documento no válido.' });
    if (archivo.tamano > MAX_ARCHIVO) return json(res, 400, { error: 'El documento es muy grande (máximo 24 MB).' });
    archivo.nombre = texto(f.archivo.nombre, 200);
  }
  if (!t && !archivo) return json(res, 400, { error: 'Escribe el mensaje o adjunta un documento.' });
  await pool.query(`INSERT INTO mensajes_kaizen (cuenta_id, de, texto, archivo_nombre, archivo_tipo, archivo_datos) VALUES ($1, 'cliente', $2, $3, $4, $5)`,
    [c.id, t, archivo ? archivo.nombre : '', archivo ? archivo.tipo : '', archivo ? archivo.base64 : '']);
  await avisarKaizen(c, 'mensaje', `${c.nombre_empresa} te escribió en el chat${archivo ? ' (1 documento: ' + archivo.nombre + ')' : ''}: ${t.slice(0, 120)}`);
  json(res, 200, { ok: true });
});
ruta('GET', '/api/chat/archivo/:id', async (req, res, [id]) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const m = (await pool.query("SELECT archivo_nombre, archivo_tipo, archivo_datos FROM mensajes_kaizen WHERE id = $1 AND cuenta_id = $2 AND archivo_nombre <> ''", [Number(id) || 0, c.id])).rows[0];
  if (!m) return json(res, 404, { error: 'Documento no encontrado.' });
  enviarArchivo(res, m);
});
function enviarArchivo(res, m) {
  res.writeHead(200, { 'Content-Type': m.archivo_tipo || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store',
    'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(m.archivo_nombre)}` });
  res.end(Buffer.from(m.archivo_datos, 'base64'));
}

// Recibos y avisos
ruta('GET', '/api/recibos', async (req, res) => {
  const c = await cuentaDe(req, res); if (!c) return;
  json(res, 200, { recibos: (await pool.query(`SELECT id, periodo, monto_centavos, to_char(vence, 'YYYY-MM-DD') AS vence, estado, mensaje, enlace_pago, documento_url, recibo_url, pagado_el FROM recibos WHERE cuenta_id = $1 ORDER BY id DESC`, [c.id])).rows });
});
ruta('GET', '/api/notificaciones', async (req, res) => {
  const c = await cuentaDe(req, res); if (!c) return;
  json(res, 200, { notificaciones: (await pool.query('SELECT id, texto, creada, leida FROM notificaciones WHERE cuenta_id = $1 ORDER BY id DESC LIMIT 30', [c.id])).rows });
});
ruta('POST', '/api/notificaciones/leer', async (req, res) => {
  const c = await cuentaDe(req, res); if (!c) return;
  await pool.query('UPDATE notificaciones SET leida = TRUE WHERE cuenta_id = $1', [c.id]);
  json(res, 200, { ok: true });
});
ruta('GET', '/api/canales', async (req, res) => {
  const c = await cuentaDe(req, res); if (!c) return;
  json(res, 200, { conectado: false, motivo: 'Las conversaciones se conectan en la siguiente etapa.' });
});

// ---------- Puente con Oficina (solo con la clave interna, solo dentro del servidor) ----------
function internoOk(req, res) {
  const dada = Buffer.from(String(req.headers['x-clave-interna'] || ''));
  const esperada = Buffer.from(INTERNO);
  if (!INTERNO || dada.length !== esperada.length || !crypto.timingSafeEqual(dada, esperada)) { json(res, 403, { error: 'No autorizado.' }); return false; }
  return true;
}
async function cuentaInterna(req, res, usuario) {
  if (!internoOk(req, res)) return null;
  const c = await cuentaPorUsuario(usuario);
  if (!c) { json(res, 404, { error: 'No existe la cuenta ' + texto(usuario, 60) + '.' }); return null; }
  return c;
}
async function resumenCuenta(c) {
  const n = async (sql) => (await pool.query(sql, [c.id])).rows[0].n;
  return {
    usuario: c.usuario, nombre: c.nombre_empresa, estado: c.suspendida ? 'suspendida' : (c.estado || 'activa'), motivo: c.motivo_suspension || '',
    en_linea: enLinea(c.visto), visto: c.visto, modulos: modulosDe(c), redes: c.redes || {},
    plantillas_por_aprobar: await n("SELECT count(*)::int AS n FROM plantillas_whatsapp WHERE cuenta_id = $1 AND estado = 'Por aprobar (Kaizen)'"),
    mensajes_sin_leer: await n("SELECT count(*)::int AS n FROM mensajes_kaizen WHERE cuenta_id = $1 AND de = 'cliente' AND leido = FALSE"),
    recibos_por_pagar: await n("SELECT count(*)::int AS n FROM recibos WHERE cuenta_id = $1 AND estado <> 'Pagado'"),
    desk: await desk.estadoInterno(c),
    prompt_maestro: (await ajustesDe(c.id)).prompt_maestro || '', ia_modelo_imagen: (await ajustesDe(c.id)).ia_modelo_imagen || '',
    desk_dominio: c.desk_dominio || '', desk_correo: !!(c.desk_correo_url && c.desk_correo_clave),
    woo: await woo.estado(c)
  };
}

ruta('GET', '/api/interno/cuentas', async (req, res) => {
  if (!internoOk(req, res)) return;
  const filas = (await pool.query('SELECT * FROM cuentas ORDER BY usuario')).rows;
  json(res, 200, { cuentas: await Promise.all(filas.map(resumenCuenta)) });
});
ruta('GET', '/api/interno/estado', async (req, res, _p, url) => {
  const c = await cuentaInterna(req, res, url.searchParams.get('usuario')); if (!c) return;
  json(res, 200, await resumenCuenta(c));
});
// Oficina crea la cuenta del cliente y le pone la clave (el cliente no se registra solo).
ruta('POST', '/api/interno/cuenta', async (req, res) => {
  if (!internoOk(req, res)) return;
  const f = await leerCuerpo(req);
  const usuario = texto(f.usuario, 60).toLowerCase(), clave = String(f.clave || '');
  if (!/^[a-z0-9._-]{3,60}$/.test(usuario)) return json(res, 400, { error: 'El usuario solo lleva minúsculas, números, punto, guion o _.' });
  if (clave.length < 8) return json(res, 400, { error: 'La contraseña debe tener al menos 8 caracteres.' });
  const existe = await cuentaPorUsuario(usuario);
  if (existe) {
    await pool.query('UPDATE cuentas SET clave_hash = $2 WHERE id = $1', [existe.id, hashClave(clave)]);
    await pool.query('DELETE FROM sesiones WHERE cuenta_id = $1', [existe.id]);
    return json(res, 200, { ok: true, creada: false });
  }
  const r = await pool.query('INSERT INTO cuentas (usuario, nombre_empresa, clave_hash) VALUES ($1, $2, $3) RETURNING id', [usuario, texto(f.nombre, 80) || usuario, hashClave(clave)]);
  await ajustesDe(r.rows[0].id);
  json(res, 200, { ok: true, creada: true });
});
// Todo lo que Oficina decide del cliente: nombre, módulos, estado (activa, pausada, suspendida), redes y la IA.
ruta('POST', '/api/interno/configurar', async (req, res) => {
  const f = await leerCuerpo(req);
  const c = await cuentaInterna(req, res, f.usuario); if (!c) return;
  if (f.nombre) await pool.query('UPDATE cuentas SET nombre_empresa = $2 WHERE id = $1', [c.id, texto(f.nombre, 80)]);
  if (f.modulos && typeof f.modulos === 'object') {
    const m = Object.fromEntries(MODULOS.map(k => [k, f.modulos[k] === undefined ? modulosDe(c)[k] : !!f.modulos[k]]));
    await pool.query('UPDATE cuentas SET modulos = $2 WHERE id = $1', [c.id, m]);
  }
  if (f.estado) {
    const motivo = texto(f.motivo, 300);
    if (f.estado === 'suspendida') {
      await pool.query("UPDATE cuentas SET estado = 'suspendida', suspendida = TRUE, motivo_suspension = $2 WHERE id = $1", [c.id, motivo || 'Tu servicio está suspendido. Comunícate con Kaizen.']);
      await pool.query('DELETE FROM sesiones WHERE cuenta_id = $1', [c.id]);
    } else if (f.estado === 'pausada') {
      await pool.query("UPDATE cuentas SET estado = 'pausada', suspendida = FALSE, motivo_suspension = $2 WHERE id = $1", [c.id, motivo || 'Tu servicio está en pausa. La IA no responde mientras tanto.']);
    } else if (f.estado === 'activa') {
      await pool.query("UPDATE cuentas SET estado = 'activa', suspendida = FALSE, motivo_suspension = '' WHERE id = $1", [c.id]);
    } else return json(res, 400, { error: 'El estado debe ser activa, pausada o suspendida.' });
  }
  if (f.redes && typeof f.redes === 'object') {
    const redes = {};
    for (const canal of CANALES) {
      const x = f.redes[canal];
      if (!x || typeof x !== 'object') continue;
      redes[canal] = Object.fromEntries(Object.entries(x).slice(0, 8).map(([k, v]) => [texto(k, 30), texto(v, 160)]));
    }
    await pool.query('UPDATE cuentas SET redes = $2 WHERE id = $1', [c.id, redes]);
  }
  if (f.ia && typeof f.ia === 'object') {
    await ajustesDe(c.id);
    if (typeof f.ia.prompt_base === 'string') await pool.query('UPDATE ajustes SET prompt_base = $2 WHERE cuenta_id = $1', [c.id, texto(f.ia.prompt_base, 60000)]);
    if (typeof f.ia.bienvenida_base === 'string') await pool.query('UPDATE ajustes SET bienvenida_base = $2 WHERE cuenta_id = $1', [c.id, texto(f.ia.bienvenida_base, 500)]);
    if (typeof f.ia.prompt_maestro === 'string') await pool.query('UPDATE ajustes SET prompt_maestro = $2 WHERE cuenta_id = $1', [c.id, texto(f.ia.prompt_maestro, 60000)]);
    if (typeof f.ia.modelo_imagen === 'string') await pool.query('UPDATE ajustes SET ia_modelo_imagen = $2 WHERE cuenta_id = $1', [c.id, texto(f.ia.modelo_imagen, 120).replace(/[^\w.:\/-]/g, '')]);
    if (typeof f.ia.modelo === 'string') await pool.query('UPDATE ajustes SET ia_modelo = $2 WHERE cuenta_id = $1', [c.id, texto(f.ia.modelo, 100)]);
    if (typeof f.ia.clave === 'string') {
      const clave = f.ia.clave.trim();
      await pool.query('UPDATE ajustes SET ia_clave = $2 WHERE cuenta_id = $1', [c.id, clave ? cifrar(clave) : '']);
    }
  }
  if (typeof f.desk_dominio === 'string') {
    const dom = f.desk_dominio.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (dom && !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(dom)) return json(res, 400, { error: 'Dirección no válida (ej. somosviajes-desk.kaizenia.app).' });
    if (dom && (await pool.query('SELECT 1 FROM cuentas WHERE desk_dominio = $1 AND id <> $2', [dom, c.id])).rowCount) return json(res, 400, { error: 'Esa dirección ya la usa otra empresa.' });
    await pool.query('UPDATE cuentas SET desk_dominio = $2 WHERE id = $1', [c.id, dom]);
  }
  if (typeof f.desk_correo_url === 'string') await pool.query('UPDATE cuentas SET desk_correo_url = $2 WHERE id = $1', [c.id, texto(f.desk_correo_url, 200)]);
  if (f.desk && typeof f.desk === 'object') {
    await desk.configurar(c, f.desk);
    // Clave del video con IA: se guarda cifrada; nunca vuelve a Oficina.
    if (f.desk.video_ia && typeof f.desk.video_ia === 'object') {
      const c2 = await cuentaPorUsuario(c.usuario);
      await pool.query('UPDATE cuentas SET desk_config = $2 WHERE id = $1', [c.id, redes.configurarVideo({ ...(c2.desk_config || {}) }, f.desk.video_ia)]);
    }
  }
  // Tienda WooCommerce → Desk: la clave secreta nueva se devuelve una sola vez (para pegarla en el webhook).
  const wooSecreto = f.woocommerce && typeof f.woocommerce === 'object' ? await woo.configurar(c, f.woocommerce) : '';
  const actual = await cuentaPorUsuario(c.usuario);
  json(res, 200, { ok: true, estado: await resumenCuenta(actual), ...(wooSecreto ? { woo_secreto: wooSecreto } : {}) });
});
// Oficina → Desk (4 dic): el entrenamiento que la empresa tiene en Oficina (🧠 Conocimiento: documentos publicados,
// instrucciones del asistente y respuestas aprobadas) pasa a «Entrenamiento» del Desk. Lo traído lleva «[Oficina]» y se reemplaza al volver a traerlo.
ruta('POST', '/api/interno/ia-importar', async (req, res) => {
  const f = await leerCuerpo(req);
  const c = await cuentaInterna(req, res, f.usuario); if (!c) return;
  const a = await ajustesDe(c.id);
  let archivos = 0, memoria = 0, instrucciones = '';
  const lista = (Array.isArray(f.archivos) ? f.archivos : []).slice(0, 400).filter(x => x && texto(x.nombre, 200) && String(x.texto || '').trim());
  if (lista.length) await pool.query("DELETE FROM archivos_entrenamiento WHERE cuenta_id = $1 AND nombre LIKE '[Oficina] %'", [c.id]);
  for (const x of lista) {
    const t = String(x.texto).slice(0, 2000000), nombre = '[Oficina] ' + texto(x.nombre, 180).replace(/\.(txt)?$/i, '') + '.txt';
    const r = await pool.query('INSERT INTO archivos_entrenamiento (cuenta_id, nombre, tipo, tamano, datos) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [c.id, nombre, 'text/plain', Buffer.byteLength(t), Buffer.from(t, 'utf8').toString('base64')]);
    await procesarArchivo(r.rows[0].id).catch(e => console.error('Importar entrenamiento:', e.message));
    archivos++;
  }
  for (const m of (Array.isArray(f.memoria) ? f.memoria : []).slice(0, 500)) {
    const pregunta = texto(m.pregunta, 2000), respuesta = texto(m.respuesta, 6000);
    if (!pregunta || !respuesta) continue;
    const ya = await pool.query('SELECT 1 FROM ia_memoria WHERE cuenta_id = $1 AND pregunta = $2', [c.id, pregunta]);
    if (ya.rowCount) continue;
    await pool.query("INSERT INTO ia_memoria (cuenta_id, tipo, pregunta, respuesta) VALUES ($1, 'bien', $2, $3)", [c.id, pregunta, respuesta]);
    memoria++;
  }
  // Las instrucciones del asistente van a la «Base que puso Kaizen» solo si está vacía: nunca se pisa lo que ya hay.
  const ins = texto(f.instrucciones, 60000);
  if (ins) {
    if (!String(a.prompt_base || '').trim()) { await pool.query('UPDATE ajustes SET prompt_base = $2 WHERE cuenta_id = $1', [c.id, ins]); instrucciones = 'puestas'; }
    else if (String(a.prompt_base).includes(ins.slice(0, 200))) instrucciones = 'ya estaban';
    else instrucciones = 'no se cambiaron (ya hay una base)';
  }
  json(res, 200, { ok: true, archivos, memoria, instrucciones });
});
// Oficina: el usuario Programador único (usuario y clave) para el Desk de todas las empresas.
ruta('GET', '/api/interno/desk-programador', async (req, res) => {
  if (!internoOk(req, res)) return;
  const p = await programador();
  json(res, 200, { usuario: p ? p.usuario : '', configurado: !!p });
});
ruta('POST', '/api/interno/desk-programador', async (req, res) => {
  if (!internoOk(req, res)) return;
  const f = await leerCuerpo(req);
  const usuario = texto(f.usuario, 40).toLowerCase(), clave = String(f.clave || '');
  if (!/^[a-z0-9._-]{4,40}$/.test(usuario)) return json(res, 400, { error: 'Usuario: de 4 a 40 letras, números, punto o guion, sin espacios.' });
  const p = await programador();
  if (!p && clave.length < 10) return json(res, 400, { error: 'La contraseña debe tener al menos 10 caracteres.' });
  if (clave && clave.length < 10) return json(res, 400, { error: 'La contraseña debe tener al menos 10 caracteres.' });
  const choca = (await pool.query('SELECT 1 FROM cuentas WHERE usuario = $1 UNION ALL SELECT 1 FROM desk_usuarios WHERE usuario = $1', [usuario])).rowCount;
  if (choca) return json(res, 400, { error: 'Ese usuario ya lo usa una empresa o un trabajador. Elige otro (ej. kaizen.programador).' });
  await pool.query(`INSERT INTO desk_programador (id, usuario, clave_hash) VALUES (1, $1, $2)
    ON CONFLICT (id) DO UPDATE SET usuario = EXCLUDED.usuario, clave_hash = CASE WHEN $3 THEN EXCLUDED.clave_hash ELSE desk_programador.clave_hash END, actualizado = now()`,
    [usuario, clave ? hashClave(clave) : (p ? p.clave_hash : ''), Boolean(clave)]);
  if (clave) await pool.query('DELETE FROM desk_prog_sesiones');
  json(res, 200, { ok: true, usuario });
});
// Oficina: los usuarios del Desk de una empresa (para «Usuarios y accesos»).
ruta('GET', '/api/interno/desk-usuarios', async (req, res, _p, url) => {
  const c = await cuentaInterna(req, res, url.searchParams.get('usuario')); if (!c) return;
  const r = await pool.query(`SELECT id, usuario, nombre, cargo, rol, activo, es_dueno, oculto, origen, visto, entrenar, ajustes, (clave_hash IS NOT NULL AND clave_hash <> '') AS tiene_clave
    FROM desk_usuarios WHERE cuenta_id = $1 ORDER BY es_dueno DESC, oculto, lower(nombre)`, [c.id]);
  json(res, 200, { usuarios: r.rows.map(x => ({ ...x, puede_entrenar: desk.puedeEntrenar(x), puede_ajustes: desk.puedeAjustes(x) })), roles: Object.keys(desk.ROLES), dominio: c.desk_dominio, correo: !!(c.desk_correo_url && c.desk_correo_clave) });
});
ruta('POST', '/api/interno/desk-usuarios', async (req, res) => {
  const f = await leerCuerpo(req);
  const c = await cuentaInterna(req, res, f.usuario); if (!c) return;
  // Crear un usuario del Desk desde Oficina (ej. alguien que revisa, sin cuenta en el panel de correo): entra con su usuario y clave.
  if (f.accion === 'crear') {
    if (!c.desk) return json(res, 400, { error: 'Primero enciende Zentralia Desk para esta empresa.' });
    const nuevo = texto(f.nuevo_usuario, 60).toLowerCase(), clave = String(f.clave || ''), rol = desk.ROLES[f.rol] ? f.rol : 'crm';
    if (!/^[a-z0-9._-]{3,60}$/.test(nuevo)) return json(res, 400, { error: 'Usuario: de 3 a 60 letras, números, punto o guion, sin espacios.' });
    if (clave.length < 8) return json(res, 400, { error: 'La contraseña debe tener al menos 8 caracteres.' });
    const p = await programador();
    if ((p && p.usuario === nuevo) || (await pool.query('SELECT 1 FROM cuentas WHERE usuario = $1 UNION ALL SELECT 1 FROM desk_usuarios WHERE usuario = $1', [nuevo])).rowCount) return json(res, 400, { error: 'Ese usuario ya existe. Prueba con otro, por ejemplo nombre.' + c.usuario + '.' });
    const r = await pool.query(`INSERT INTO desk_usuarios (cuenta_id, usuario, nombre, cargo, rol, mods, clave_hash, color, origen) VALUES ($1, $2, $3, $4, $5, $6, $7, '#7c3aed', 'oficina') RETURNING id`,
      [c.id, nuevo, texto(f.nombre, 80) || nuevo, texto(f.cargo, 60), rol, JSON.stringify(desk.ROLES[rol]), hashClave(clave)]);
    return json(res, 200, { ok: true, id: r.rows[0].id });
  }
  const u = (await pool.query('SELECT * FROM desk_usuarios WHERE id = $1 AND cuenta_id = $2', [Number(f.id) || 0, c.id])).rows[0];
  if (!u) return json(res, 404, { error: 'Ese usuario no existe en esta empresa.' });
  if (f.accion === 'clave') {
    const clave = String(f.clave || '');
    if (clave.length < 8) return json(res, 400, { error: 'La contraseña debe tener al menos 8 caracteres.' });
    // El usuario principal entra con la clave de la cuenta.
    if (u.es_dueno) { await pool.query('UPDATE cuentas SET clave_hash = $2 WHERE id = $1', [c.id, hashClave(clave)]); await pool.query('DELETE FROM sesiones WHERE cuenta_id = $1', [c.id]); }
    else await pool.query('UPDATE desk_usuarios SET clave_hash = $2 WHERE id = $1', [u.id, hashClave(clave)]);
    await pool.query('DELETE FROM desk_sesiones WHERE usuario_id = $1', [u.id]);
    return json(res, 200, { ok: true });
  }
  // Permiso especial «🧠 Entrenamiento de la IA» (lo enciende Kaizen en Oficina).
  if (f.accion === 'entrenar') {
    if (u.es_dueno || u.oculto) return json(res, 400, { error: 'El principal y el usuario de Kaizen siempre lo tienen.' });
    await pool.query('UPDATE desk_usuarios SET entrenar = $2 WHERE id = $1', [u.id, f.entrenar === true]);
    return json(res, 200, { ok: true });
  }
  // Permiso especial «⚙️ Ajustes» (lo enciende Kaizen en Oficina).
  if (f.accion === 'ajustes') {
    if (u.es_dueno || u.oculto) return json(res, 400, { error: 'El principal y el usuario de Kaizen siempre lo tienen.' });
    await pool.query('UPDATE desk_usuarios SET ajustes = $2 WHERE id = $1', [u.id, f.ajustes === true]);
    return json(res, 200, { ok: true });
  }
  // Eliminar (4 dic): cualquiera menos el principal, que es la cuenta misma de la empresa (a ese se le cambia nombre o clave).
  if (f.accion === 'borrar') {
    if (u.es_dueno) return json(res, 400, { error: 'El usuario principal es la cuenta de la empresa: no se elimina. Cámbiale el nombre o la clave.' });
    await pool.query('DELETE FROM desk_sesiones WHERE usuario_id = $1', [u.id]);
    await pool.query('DELETE FROM desk_usuarios WHERE id = $1', [u.id]);
    return json(res, 200, { ok: true });
  }
  if (f.accion === 'activo') {
    if (u.es_dueno) return json(res, 400, { error: 'El usuario principal no se desactiva (para eso, pausa el servicio).' });
    await pool.query('UPDATE desk_usuarios SET activo = $2 WHERE id = $1', [u.id, f.activo === true]);
    if (f.activo !== true) await pool.query('DELETE FROM desk_sesiones WHERE usuario_id = $1', [u.id]);
    return json(res, 200, { ok: true });
  }
  const nombre = texto(f.nombre, 80) || u.nombre, cargo = texto(f.cargo, 60);
  const rol = u.es_dueno ? 'gerente' : (desk.ROLES[f.rol] ? f.rol : u.rol);
  const nuevoUsuario = texto(f.nuevo_usuario || u.usuario, 60).toLowerCase();
  if (nuevoUsuario !== u.usuario) {
    if (u.es_dueno || u.origen === 'correo' || u.oculto) return json(res, 400, { error: 'Este usuario no se puede renombrar (es el principal, viene del panel de correo o es de Kaizen).' });
    if (!/^[a-z0-9._-]{3,60}$/.test(nuevoUsuario)) return json(res, 400, { error: 'Usuario no válido (letras, números, punto o guion).' });
    if ((await pool.query('SELECT 1 FROM cuentas WHERE usuario = $1 UNION ALL SELECT 1 FROM desk_usuarios WHERE usuario = $1', [nuevoUsuario])).rowCount) return json(res, 400, { error: 'Ese usuario ya existe.' });
  }
  await pool.query('UPDATE desk_usuarios SET nombre = $2, cargo = $3, rol = $4, mods = CASE WHEN rol = $4 THEN mods ELSE $5 END, usuario = $6 WHERE id = $1',
    [u.id, nombre, cargo, rol, JSON.stringify(desk.ROLES[rol]), nuevoUsuario]);
  json(res, 200, { ok: true });
});
// Oficina pide la clave para el botón del Desk del panel de correo de la empresa (se genera una nueva cada vez).
ruta('POST', '/api/interno/desk-correo-clave', async (req, res) => {
  const f = await leerCuerpo(req);
  const c = await cuentaInterna(req, res, f.usuario); if (!c) return;
  if (!c.desk) return json(res, 400, { error: 'Primero enciende Zentralia Desk para esta empresa.' });
  const clave = crypto.randomBytes(32).toString('base64url');
  await pool.query('UPDATE cuentas SET desk_correo_clave = $2 WHERE id = $1', [c.id, cifrar(clave)]);
  json(res, 200, { ok: true, clave });
});
// Oficina pide un enlace de entrada al Desk de una cuenta (Kaizen, o una persona del panel de correo de esa empresa).
ruta('POST', '/api/interno/desk-entrar', async (req, res) => {
  const f = await leerCuerpo(req);
  const c = await cuentaInterna(req, res, f.usuario); if (!c) return;
  const token = await desk.crearEntrada(c, f.como || {});
  json(res, 200, { ok: true, ruta: '/desk/entrar?t=' + token });
});
ruta('GET', '/api/interno/plantillas', async (req, res, _p, url) => {
  const c = await cuentaInterna(req, res, url.searchParams.get('usuario')); if (!c) return;
  json(res, 200, { plantillas: (await pool.query('SELECT id, nombre, tipo, texto, estado, motivo, origen, creada FROM plantillas_whatsapp WHERE cuenta_id = $1 ORDER BY id', [c.id])).rows });
});
// Oficina carga las plantillas oficiales: reemplaza las de Kaizen y deja las del cliente.
ruta('POST', '/api/interno/plantillas/cargar', async (req, res) => {
  const f = await leerCuerpo(req);
  const c = await cuentaInterna(req, res, f.usuario); if (!c) return;
  if (!Array.isArray(f.plantillas)) return json(res, 400, { error: 'Faltan las plantillas.' });
  await pool.query("DELETE FROM plantillas_whatsapp WHERE cuenta_id = $1 AND origen = 'kaizen'", [c.id]);
  for (const p of f.plantillas.slice(0, 100)) {
    await pool.query(`INSERT INTO plantillas_whatsapp (cuenta_id, nombre, tipo, texto, estado, motivo, origen) VALUES ($1, $2, $3, $4, $5, $6, 'kaizen')`,
      [c.id, texto(p.nombre, 60), texto(p.tipo, 30), String(p.texto || '').slice(0, 1024), texto(p.estado, 60) || 'Pendiente de envío a Meta', texto(p.motivo, 300)]);
  }
  json(res, 200, { ok: true, cargadas: Math.min(f.plantillas.length, 100) });
});
ruta('POST', '/api/interno/plantillas/decidir', async (req, res) => {
  const f = await leerCuerpo(req);
  const c = await cuentaInterna(req, res, f.usuario); if (!c) return;
  const p = (await pool.query('SELECT * FROM plantillas_whatsapp WHERE id = $1 AND cuenta_id = $2', [Number(f.id) || 0, c.id])).rows[0];
  if (!p) return json(res, 404, { error: 'Esa plantilla ya no existe.' });
  const aprobar = f.aprobar === true;
  const motivo = texto(f.motivo, 300);
  if (!aprobar && !motivo) return json(res, 400, { error: 'Escribe el motivo del rechazo para que el cliente lo corrija.' });
  await pool.query('UPDATE plantillas_whatsapp SET estado = $2, motivo = $3 WHERE id = $1', [p.id, aprobar ? 'Aprobada por Kaizen · pendiente de envío a Meta' : 'Rechazada por Kaizen', aprobar ? '' : motivo]);
  await pool.query('INSERT INTO notificaciones (cuenta_id, texto) VALUES ($1, $2)', [c.id, aprobar ? `Kaizen aprobó tu plantilla ${p.nombre}.` : `Kaizen rechazó tu plantilla ${p.nombre}: ${motivo}`]);
  json(res, 200, { ok: true });
});
ruta('POST', '/api/interno/recibo', async (req, res) => {
  const f = await leerCuerpo(req);
  const c = await cuentaInterna(req, res, f.usuario); if (!c) return;
  const periodo = texto(f.periodo, 60), monto = Math.round(Number(f.monto_centavos));
  if (!periodo || !Number.isFinite(monto) || monto <= 0) return json(res, 400, { error: 'Falta el periodo o el monto del recibo.' });
  const vence = /^\d{4}-\d{2}-\d{2}$/.test(String(f.vence || '')) ? f.vence : null;
  const enlace = texto(f.enlace_pago, 300);
  if (enlace && !/^https:\/\/\S+$/i.test(enlace)) return json(res, 400, { error: 'El enlace de pago debe empezar con https://' });
  const doc = texto(f.documento_url, 300);
  if (doc && !/^https?:\/\/\S+\/r\/[A-Za-z0-9_-]+$/.test(doc)) return json(res, 400, { error: 'El enlace del aviso no es válido.' });
  const r = await pool.query(`INSERT INTO recibos (cuenta_id, periodo, monto_centavos, vence, estado, mensaje, enlace_pago, documento_url) VALUES ($1, $2, $3, $4, 'Por pagar', $5, $6, $7) RETURNING id`,
    [c.id, periodo, monto, vence, texto(f.mensaje, 600), enlace, doc]);
  await pool.query('INSERT INTO notificaciones (cuenta_id, texto) VALUES ($1, $2)', [c.id, `Nuevo recibo: ${periodo} · US$ ${(monto / 100).toFixed(2)}`]);
  json(res, 200, { ok: true, id: r.rows[0].id });
});
ruta('GET', '/api/interno/recibos', async (req, res, _p, url) => {
  const c = await cuentaInterna(req, res, url.searchParams.get('usuario')); if (!c) return;
  json(res, 200, { recibos: (await pool.query(`SELECT id, periodo, monto_centavos, to_char(vence, 'YYYY-MM-DD') AS vence, estado, mensaje, enlace_pago, documento_url, recibo_url, creado, pagado_el FROM recibos WHERE cuenta_id = $1 ORDER BY id DESC LIMIT 24`, [c.id])).rows });
});
ruta('POST', '/api/interno/recibo/pagado', async (req, res) => {
  const f = await leerCuerpo(req);
  const c = await cuentaInterna(req, res, f.usuario); if (!c) return;
  const ru = texto(f.recibo_url, 300);
  if (ru && !/^https?:\/\/\S+\/r\/[A-Za-z0-9_-]+$/.test(ru)) return json(res, 400, { error: 'El enlace del recibo no es válido.' });
  const r = await pool.query("UPDATE recibos SET estado = 'Pagado', pagado_el = COALESCE(pagado_el, now()), recibo_url = CASE WHEN $3 <> '' THEN $3 ELSE recibo_url END WHERE id = $1 AND cuenta_id = $2 RETURNING periodo", [Number(f.id) || 0, c.id, ru]);
  if (!r.rowCount) return json(res, 404, { error: 'Ese recibo no existe.' });
  await pool.query('INSERT INTO notificaciones (cuenta_id, texto) VALUES ($1, $2)', [c.id, `Kaizen registró tu pago de ${r.rows[0].periodo}. Gracias.`]);
  json(res, 200, { ok: true });
});
// «Probar todo» del alta de clientes (4 dic): una pregunta corta a la IA de la empresa para ver que responde de verdad.
ruta('POST', '/api/interno/ia-probar', async (req, res) => {
  const f = await leerCuerpo(req);
  const c = await cuentaInterna(req, res, f.usuario); if (!c) return;
  const a = await ajustesDe(c.id);
  if (!descifrar(a.ia_clave)) return json(res, 200, { ok: false, texto: 'No hay clave de IA conectada para esta empresa.' });
  const r = await llamarIA(a, `Eres el asistente de ${c.nombre_empresa || c.usuario}. Responde en una sola frase corta.`, [{ role: 'user', content: 'Prueba de conexión: ¿estás funcionando? Responde solo «Sí, estoy listo».' }]);
  const fallo = /^(Todavía no hay IA|La clave de IA no es válida|La IA no respondió|La IA tardó|La IA respondió vacío)/.test(r.texto);
  json(res, 200, { ok: Boolean(r.modelo) && !fallo, texto: String(r.texto || '').slice(0, 300), modelo: r.modelo || '' });
});
// Vouchers que subieron desde el Desk (4 dic): Oficina los trae, los marca como traídos y devuelve el resultado; también deja los datos para pagar.
ruta('GET', '/api/interno/vouchers', async (req, res, _p, url) => {
  const c = await cuentaInterna(req, res, url.searchParams.get('usuario')); if (!c) return;
  json(res, 200, { vouchers: (await pool.query('SELECT * FROM desk_vouchers WHERE cuenta_id = $1 AND NOT importado ORDER BY id LIMIT 20', [c.id])).rows });
});
ruta('POST', '/api/interno/vouchers/importados', async (req, res) => {
  const f = await leerCuerpo(req);
  const c = await cuentaInterna(req, res, f.usuario); if (!c) return;
  const ids = (Array.isArray(f.ids) ? f.ids : []).map(Number).filter(Boolean);
  if (ids.length) await pool.query('UPDATE desk_vouchers SET importado = TRUE WHERE cuenta_id = $1 AND id = ANY($2::int[])', [c.id, ids]);
  json(res, 200, { ok: true });
});
ruta('POST', '/api/interno/voucher/resultado', async (req, res) => {
  const f = await leerCuerpo(req);
  const c = await cuentaInterna(req, res, f.usuario); if (!c) return;
  const estado = f.estado === 'aprobado' ? 'aprobado' : 'rechazado';
  const r = await pool.query("UPDATE desk_vouchers SET estado = $3, motivo = $4 WHERE id = $1 AND cuenta_id = $2 AND estado = 'enviado' RETURNING id", [Number(f.id) || 0, c.id, estado, texto(f.motivo, 300)]);
  if (r.rowCount) await pool.query('INSERT INTO notificaciones (cuenta_id, texto) VALUES ($1, $2)', [c.id, estado === 'aprobado' ? 'Kaizen aprobó tu voucher de pago. Gracias.' : `Kaizen no pudo aprobar tu voucher: ${texto(f.motivo, 200) || 'revisa los datos y súbelo otra vez.'}`]);
  json(res, 200, { ok: true, cambiado: r.rowCount });
});
ruta('POST', '/api/interno/datos-pago', async (req, res) => {
  const f = await leerCuerpo(req);
  const c = await cuentaInterna(req, res, f.usuario); if (!c) return;
  await pool.query('UPDATE cuentas SET datos_pago = $2 WHERE id = $1', [c.id, texto(f.datos, 2000)]);
  json(res, 200, { ok: true });
});
ruta('POST', '/api/interno/anuncio', async (req, res) => {
  const f = await leerCuerpo(req);
  const c = await cuentaInterna(req, res, f.usuario); if (!c) return;
  const t = texto(f.texto, 1000);
  if (!t) return json(res, 400, { error: 'Escribe el anuncio.' });
  await pool.query('INSERT INTO anuncios (cuenta_id, titulo, texto) VALUES ($1, $2, $3)', [c.id, texto(f.titulo, 120) || 'Aviso de Kaizen IA', t]);
  await pool.query('INSERT INTO notificaciones (cuenta_id, texto) VALUES ($1, $2)', [c.id, texto(f.titulo, 120) || 'Aviso de Kaizen IA']);
  json(res, 200, { ok: true });
});
// Reporte de anuncios de Meta de la cuenta (lo manda Oficina después de cada lectura).
ruta('POST', '/api/interno/reporte-anuncios', async (req, res) => {
  const f = await leerCuerpo(req);
  const c = await cuentaInterna(req, res, f.usuario); if (!c) return;
  const datos = f.datos && typeof f.datos === 'object' ? f.datos : null;
  if (!datos || JSON.stringify(datos).length > 200000) return json(res, 400, { error: 'Reporte no válido.' });
  await pool.query(`INSERT INTO reporte_anuncios (cuenta_id, datos, actualizado) VALUES ($1, $2::jsonb, now())
    ON CONFLICT (cuenta_id) DO UPDATE SET datos = EXCLUDED.datos, actualizado = now()`, [c.id, JSON.stringify(datos)]);
  json(res, 200, { ok: true });
});
ruta('GET', '/api/reporte-anuncios', async (req, res) => {
  const c = await cuentaDe(req, res); if (!c) return;
  const r = (await pool.query('SELECT datos, actualizado FROM reporte_anuncios WHERE cuenta_id = $1', [c.id])).rows[0];
  json(res, 200, r ? { ...r.datos, actualizado: r.actualizado } : { vacio: true });
});
ruta('POST', '/api/interno/presencia', async (req, res) => {
  const f = await leerCuerpo(req);
  const c = await cuentaInterna(req, res, f.usuario); if (!c) return;
  await pool.query('UPDATE cuentas SET kaizen_visto = now() WHERE id = $1', [c.id]);
  json(res, 200, { ok: true });
});
// Mientras Kaizen tiene Oficina abierta, todos sus clientes lo ven conectado.
ruta('POST', '/api/interno/presencia-todos', async (req, res) => {
  if (!internoOk(req, res)) return;
  await pool.query('UPDATE cuentas SET kaizen_visto = now()');
  json(res, 200, { ok: true });
});
ruta('GET', '/api/interno/mensajes', async (req, res, _p, url) => {
  const c = await cuentaInterna(req, res, url.searchParams.get('usuario')); if (!c) return;
  const m = (await pool.query('SELECT id, de, texto, creado, archivo_nombre, leido FROM mensajes_kaizen WHERE cuenta_id = $1 ORDER BY id DESC LIMIT 200', [c.id])).rows.reverse();
  await pool.query("UPDATE mensajes_kaizen SET leido = TRUE WHERE cuenta_id = $1 AND de = 'cliente' AND leido = FALSE", [c.id]);
  await pool.query('UPDATE cuentas SET kaizen_visto = now() WHERE id = $1', [c.id]);
  json(res, 200, { mensajes: m, en_linea: enLinea(c.visto) });
});
ruta('POST', '/api/interno/mensaje', async (req, res) => {
  const f = await leerCuerpo(req);
  const c = await cuentaInterna(req, res, f.usuario); if (!c) return;
  const t = texto(f.texto, 1000);
  if (!t) return json(res, 400, { error: 'Mensaje vacío.' });
  await pool.query("INSERT INTO mensajes_kaizen (cuenta_id, de, texto, leido) VALUES ($1, 'kaizen', $2, TRUE)", [c.id, t]);
  await pool.query('UPDATE cuentas SET kaizen_visto = now() WHERE id = $1', [c.id]);
  await pool.query('INSERT INTO notificaciones (cuenta_id, texto) VALUES ($1, $2)', [c.id, 'Kaizen te escribió en el chat']);
  json(res, 200, { ok: true });
});
ruta('GET', '/api/interno/archivo', async (req, res, _p, url) => {
  const c = await cuentaInterna(req, res, url.searchParams.get('usuario')); if (!c) return;
  const m = (await pool.query("SELECT archivo_nombre, archivo_tipo, archivo_datos FROM mensajes_kaizen WHERE id = $1 AND cuenta_id = $2 AND archivo_nombre <> ''", [Number(url.searchParams.get('id')) || 0, c.id])).rows[0];
  if (!m) return json(res, 404, { error: 'Documento no encontrado.' });
  enviarArchivo(res, m);
});
// Avisos para la campanita de Oficina (todas las cuentas).
ruta('GET', '/api/interno/avisos', async (req, res, _p, url) => {
  if (!internoOk(req, res)) return;
  const r = await pool.query(`SELECT a.id, a.tipo, a.texto, a.creado, a.leido, c.usuario, c.nombre_empresa FROM avisos_kaizen a JOIN cuentas c ON c.id = a.cuenta_id
    WHERE ($1 = 'todos' OR a.leido = FALSE) ORDER BY a.id DESC LIMIT 50`, [url.searchParams.get('ver') === 'todos' ? 'todos' : 'nuevos']);
  json(res, 200, { avisos: r.rows });
});
ruta('POST', '/api/interno/avisos/leidos', async (req, res) => {
  if (!internoOk(req, res)) return;
  const f = await leerCuerpo(req);
  const ids = (Array.isArray(f.ids) ? f.ids : []).map(Number).filter(Number.isInteger).slice(0, 200);
  if (ids.length) await pool.query('UPDATE avisos_kaizen SET leido = TRUE WHERE id = ANY($1::int[])', [ids]);
  json(res, 200, { ok: true });
});

// ---------- Zentralia Desk ----------
const woo = require('./woocommerce')({ ruta, pool, json, texto, cifrar, descifrar });
const desk = require('./desk')({ ruta, pool, json, leerCuerpo, texto, cookies, hashClave, claveCorrecta, cifrar, descifrar, SEGURO, llamarIA, ajustesDe, OPENROUTER, leerArchivo, contextoAprendido, bloqueMaestro, respaldoIA, sello, baseDe });
// Redes sociales con IA (3 dic): crear, aprobar y programar publicaciones; Oficina las publica en Meta.
const redes = require('./redes')({ ruta, pool, json, leerCuerpo, texto, cifrar, descifrar, desk, llamarIA, ajustesDe, OPENROUTER, contextoAprendido, bloqueMaestro, internoOk, cuentaInterna, leerArchivo });
ruta('GET', '/api/interno/desk-modelos', async (req, res) => {
  if (!internoOk(req, res)) return;
  json(res, 200, { modelos: await desk.modelos() });
});
ruta('POST', '/api/interno/desk-modelos', async (req, res) => {
  if (!internoOk(req, res)) return;
  json(res, 200, { ok: true, clave: await desk.guardarModelo(await leerCuerpo(req)) });
});
ruta('POST', '/api/interno/desk-modelos/borrar', async (req, res) => {
  if (!internoOk(req, res)) return;
  await desk.borrarModelo(texto((await leerCuerpo(req)).clave, 40));
  json(res, 200, { ok: true });
});
ruta('POST', '/api/interno/desk-catalogo-base', async (req, res) => {
  const f = await leerCuerpo(req);
  const c = await cuentaInterna(req, res, f.usuario); if (!c) return;
  json(res, 200, { ok: true, nuevos: await desk.sembrar(c.id, (c.desk_config || {}).modelo || 'otro', true) });
});
ruta('POST', '/api/interno/desk-mantenimiento', async (req, res) => {
  const f = await leerCuerpo(req);
  const c = await cuentaInterna(req, res, f.usuario); if (!c) return;
  await desk.mantenimiento(c, texto(f.mant_usuario, 60).toLowerCase(), String(f.clave || ''));
  json(res, 200, { ok: true });
});

// ---------- Servidor ----------
const INDEX = path.join(__dirname, 'index.html');
const DESK = path.join(__dirname, 'desk.html');
function moduloDeRuta(ruta) { const m = RUTA_MODULO.find(([pre]) => ruta === pre || ruta.startsWith(pre + '/')); return m ? m[1] : null; }
const servidor = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    // Verificar un documento (público, sin sesión): lo abre quien escanea el QR del documento.
    if (req.method === 'GET' && (url.pathname === '/v' || url.pathname.startsWith('/v/'))) return await sello.pagina(req, res, url.pathname);
    // Programador de Kaizen: elegir la empresa (lista) y entrar a una.
    if (req.method === 'GET' && (url.pathname === '/desk/elegir' || url.pathname === '/desk/programador')) {
      const pagina = (cuerpo, codigo = 200) => { res.writeHead(codigo, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end(`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Elegir empresa · Zentralia Desk</title><style>body{font-family:system-ui,sans-serif;background:#f1f5f9;margin:0;padding:24px;color:#0f172a}main{max-width:620px;margin:0 auto}h1{font-size:22px}a.e{display:flex;justify-content:space-between;align-items:center;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:14px 16px;margin:8px 0;color:inherit;text-decoration:none;font-weight:600}a.e:hover{border-color:#f08a1c}small{color:#64748b;font-weight:400}</style></head><body><main>${cuerpo}</main></body></html>`); };
      if (!await esProgramador(req)) return pagina('<h1>Zentralia Desk</h1><p>Entra primero con tu usuario Programador.</p><p><a href="/">Ir a entrar</a></p>', 401);
      if (url.pathname === '/desk/programador') {
        const c = await cuentaPorUsuario(url.searchParams.get('c') || '');
        if (!c || !c.desk) return pagina('<p>Esa empresa no tiene Zentralia Desk encendido. <a href="/desk/elegir">Volver</a></p>', 404);
        await desk.salir(req).catch(() => {});
        if (!await programadorEntraA(c, res)) return pagina('<p>No se pudo entrar. <a href="/desk/elegir">Volver</a></p>', 500);
        res.writeHead(302, { Location: '/desk' }); return res.end();
      }
      const lista = (await pool.query("SELECT usuario, nombre_empresa, desk_dominio FROM cuentas WHERE desk AND activa ORDER BY lower(nombre_empresa)")).rows;
      return pagina(`<h1>¿A qué empresa entras?</h1><p><small>Entras como Kaizen IA (Programador). Puedes cambiar de empresa cuando quieras desde tu menú del Desk.</small></p>${lista.map(x => `<a class="e" href="/desk/programador?c=${encodeURIComponent(x.usuario)}">${esc(x.nombre_empresa || x.usuario)}<small>${esc(x.desk_dominio || x.usuario)}</small></a>`).join('') || '<p>Todavía no hay empresas con Zentralia Desk encendido.</p>'}`);
    }
    // Entrada sin contraseña (enlace de un solo uso que da Oficina o el panel de correo).
    if (req.method === 'GET' && url.pathname === '/desk/entrar') {
      const u = await desk.usarEntrada(url.searchParams.get('t'), res, async (r, cuentaId) => {
        const token = crypto.randomBytes(32).toString('hex');
        await pool.query('INSERT INTO sesiones (token, cuenta_id, expira) VALUES ($1, $2, $3)', [token, cuentaId, new Date(Date.now() + DURACION_SESION_MS)]);
        const previa = r.getHeader('Set-Cookie');
        r.setHeader('Set-Cookie', [...(previa ? [].concat(previa) : []), `pc_sesion=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DURACION_SESION_MS / 1000}${SEGURO ? '; Secure' : ''}`]);
      });
      if (!u) { res.writeHead(410, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end('<!doctype html><meta charset="utf-8"><body style="font-family:sans-serif;padding:40px">Este enlace ya se usó o venció (dura 2 minutos). Vuelve a pulsar el botón para entrar. <a href="/">Ir a Zentralia Desk</a></body>'); }
      res.writeHead(302, { Location: '/desk' }); return res.end();
    }
    // Botón «🖥️ Zentralia Desk» del panel de correo: enlace firmado (HMAC) por ese panel, vale 2 minutos y una sola vez.
    if (req.method === 'GET' && url.pathname === '/desk/correo') {
      const q = url.searchParams, c = await cuentaPorUsuario(texto(q.get('c'), 60).toLowerCase());
      // Si la empresa tiene su propia dirección (ej. somosviajes-desk.kaizenia.app), se entra por esa: el enlace sigue valiendo (2 minutos, una vez).
      const hostActual = hostDe(req);
      if (c && c.desk_dominio && hostActual && hostActual !== c.desk_dominio && !/^(127\.|localhost$)/.test(hostActual)) {
        res.writeHead(302, { Location: 'https://' + c.desk_dominio + url.pathname + url.search }); return res.end();
      }
      const clave = c && descifrar(c.desk_correo_clave || '');
      const datos = ['c', 'u', 'n', 'g', 't'].map(k => q.get(k) || '').join('|');
      const esperada = clave ? crypto.createHmac('sha256', clave).update(datos).digest('hex') : '';
      const firma = String(q.get('f') || '');
      const vigente = Math.abs(Date.now() - Number(q.get('t'))) < 2 * 60 * 1000;
      const malo = msg => { res.writeHead(403, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(`<!doctype html><meta charset="utf-8"><body style="font-family:sans-serif;padding:40px">${msg} <a href="/">Ir a Zentralia Desk</a></body>`); };
      if (!esperada || firma.length !== esperada.length || !crypto.timingSafeEqual(Buffer.from(firma), Buffer.from(esperada)) || !vigente) return malo('Este enlace no es válido o venció (dura 2 minutos). Vuelve a pulsar el botón en tu panel de correo.');
      await pool.query('DELETE FROM desk_firmas_usadas WHERE expira < now()');
      const usada = await pool.query("INSERT INTO desk_firmas_usadas (firma_hash, expira) VALUES ($1, now() + interval '5 minutes') ON CONFLICT DO NOTHING", [crypto.createHash('sha256').update(firma).digest('hex')]);
      if (!usada.rowCount) return malo('Este enlace ya se usó. Vuelve a pulsar el botón en tu panel de correo.');
      try {
        const token = await desk.crearEntrada(c, { tipo: 'correo', usuario: q.get('u'), nombre: q.get('n'), gerente: q.get('g') === '1' });
        if (!await desk.usarEntrada(token, res)) return malo('No se pudo entrar.');
      } catch (e) { return malo(e.message); }
      res.writeHead(302, { Location: '/desk' }); return res.end();
    }
    if (req.method === 'GET' && (url.pathname === '/desk' || url.pathname === '/desk.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN' });
      return res.end(await conMarca(req, fs.readFileSync(DESK, 'utf8')));
    }
    if (req.method === 'GET' && /^\/encuesta\/[a-z0-9._-]{3,60}$/.test(url.pathname)) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
      return res.end(desk.PAGINA_ENCUESTA);
    }
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html') && !url.searchParams.has('clasico')) {
      const dz = await desk.sesion(req).catch(() => null);
      if (dz && dz.desk) { res.writeHead(302, { Location: '/desk' }); return res.end(); }
    }
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
      return res.end(await conMarca(req, fs.readFileSync(INDEX, 'utf8')));
    }
    if (!url.pathname.startsWith('/api/')) return json(res, 404, { error: 'No encontrado.' });
    // Lo que Oficina apaga deja de funcionar también aquí, no solo en la pantalla.
    const modulo = moduloDeRuta(url.pathname);
    if (modulo) {
      const c = await sesionDe(req);
      if (c && !modulosDe(c)[modulo]) return json(res, 403, { error: 'Esta sección no está activa en tu plan. Comunícate con Kaizen.', modulo });
    }
    for (const clave of Object.keys(rutas)) {
      const [metodo] = clave.split(' ');
      if (metodo !== req.method) continue;
      const r = rutas[clave];
      const m = r.re.exec(url.pathname);
      if (!m) continue;
      return await r.fn(req, res, m.slice(1), url);
    }
    json(res, 404, { error: 'No encontrado.' });
  } catch (e) {
    if (e.message === 'cuerpo_grande') return json(res, 413, { error: 'El envío es muy grande.' });
    if (e.message === 'json_invalido') return json(res, 400, { error: 'Envío no válido.' });
    if (e.codigo) return json(res, e.codigo, { error: e.message });
    console.error('[panel-cliente]', e);
    json(res, 500, { error: 'Algo salió mal. Intenta de nuevo.' });
  }
});

if (require.main === module) {
  prepararBase().then(() => servidor.listen(PUERTO, '127.0.0.1', () => console.log('Panel del cliente en http://127.0.0.1:' + PUERTO)))
    .catch(e => { console.error('No se pudo preparar la base:', e.message); process.exit(1); });
}
module.exports = { servidor, pool, prepararBase, hashClave, claveCorrecta };
