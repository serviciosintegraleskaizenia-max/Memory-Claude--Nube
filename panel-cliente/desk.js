// © 2026 Kaizen Consulting IA · Zentralia App. Software propietario con licencia de uso: ver LICENCIA.md (no se copia ni se distribuye sin permiso).
// Zentralia Desk: el panel de cada empresa, por trabajador (2 dic). Vive dentro del panel del cliente (mismo servidor y base).
// Se enciende por cuenta desde Oficina (/api/interno/configurar → desk). El dueño entra con el usuario de la cuenta;
// cada trabajador con el suyo. Chatwoot queda escondido como motor de la Bandeja.
// Lo sensible: las cuentas bancarias de la nómina se guardan cifradas; la nómina la ven solo el gerente y administración;
// la ficha y los documentos de los trabajadores, solo el gerente y el dueño.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DURACION_MS = 12 * 60 * 60 * 1000;
const MAX_DOC = 400 * 1024;              // un registro (sin fotos: las fotos van como archivo)
const MAX_ARCHIVO = 16 * 1024 * 1024;     // foto, comprobante, documento o nota de voz
const MODULOS = ['inicio', 'bandeja', 'clientes', 'agenda', 'negocio', 'catalogo', 'ventas', 'inventario', 'compras', 'gastos', 'impuestos', 'gerente', 'reportes', 'redes', 'equipo', 'ia'];
// Programas que Kaizen enciende por empresa en Oficina (3 dic). Todos los Desk son iguales; lo que cambia es lo que está encendido.
// Al encender uno, su parte aparece en el menú y en «Equipo y permisos», y el gerente decide quién lo usa.
const PROGRAMAS = {
  ia_panel: { n: 'IA del panel', porDefecto: true },
  entrenamiento: { n: 'Entrenamiento de la IA (chat de prueba, documentos y memoria)', porDefecto: true },
  catalogo_ia: { n: 'Catálogo con IA', porDefecto: false },
  redes: { n: 'Redes sociales: crear con IA', porDefecto: false },
  redes_publicar: { n: 'Redes sociales: publicar y programar', porDefecto: false },
  video_ia: { n: 'Reels y video con IA', porDefecto: false }
};
// Quién ve «Entrenamiento» (chat de prueba, documentos y memoria): el dueño, Kaizen, y quien tenga el permiso especial (por defecto, el gerente).
// Quién cambia «⚙️ Ajustes» (logo, datos fiscales, entrada, redes, país y hora): el dueño, Kaizen y quien tenga el permiso (por defecto, el gerente).
const puedeAjustes = u => Boolean(u && (u.es_dueno || u.oculto || (u.ajustes === true) || ((u.ajustes === null || u.ajustes === undefined) && u.rol === 'gerente')));
const puedeEntrenar = u => Boolean(u && (u.es_dueno || u.oculto || (u.entrenar === true) || ((u.entrenar === null || u.entrenar === undefined) && u.rol === 'gerente')));
const programasDe = cfg => Object.fromEntries(Object.entries(PROGRAMAS).map(([k, v]) => [k, cfg && cfg.programas && typeof cfg.programas[k] === 'boolean' ? cfg.programas[k] : v.porDefecto]));
const ROLES = {
  gerente: MODULOS,
  redes: ['inicio', 'bandeja', 'clientes', 'agenda', 'redes'],
  crm: ['inicio', 'clientes', 'agenda'],
  citas: ['inicio', 'agenda', 'clientes'],
  admin: ['inicio', 'negocio', 'catalogo', 'ventas', 'inventario', 'compras', 'gastos', 'impuestos', 'reportes'],
  vendedor: ['inicio', 'ventas', 'catalogo'],
  personal: ['inicio']
};
// Quién lee y quién escribe cada colección (por parte del panel). El gerente puede todo.
const COLECCIONES = {
  clientes: { lee: ['clientes', 'bandeja', 'agenda', 'ventas', 'gerente', 'reportes'], escribe: ['clientes', 'bandeja', 'agenda', 'ventas'] },
  citas: { lee: ['agenda', 'clientes', 'bandeja', 'gerente', 'reportes'], escribe: ['agenda', 'clientes', 'bandeja'] },
  productos: { lee: ['catalogo', 'inventario', 'ventas', 'compras', 'negocio', 'reportes'], escribe: ['catalogo', 'inventario', 'compras', 'ventas'] },
  categorias: { lee: ['catalogo', 'inventario', 'ventas', 'compras', 'negocio', 'reportes'], escribe: ['catalogo', 'inventario'] },
  ventas: { lee: ['ventas', 'negocio', 'reportes', 'gerente', 'impuestos'], escribe: ['ventas'] },
  cotizaciones: { lee: ['ventas', 'negocio', 'reportes', 'gerente'], escribe: ['ventas'] },
  compras: { lee: ['compras', 'negocio', 'inventario', 'reportes', 'gastos', 'impuestos'], escribe: ['compras', 'inventario'] },
  proveedores: { lee: ['compras', 'gastos', 'inventario'], escribe: ['compras'] },
  gastos: { lee: ['gastos', 'negocio', 'reportes'], escribe: ['gastos'] },
  // Caja diaria (4 dic): cajas por local y sus aperturas/cierres (expediente diario).
  cajas: { lee: ['ventas', 'negocio', 'reportes', 'gerente'], escribe: ['ventas'] },
  cierres: { lee: ['ventas', 'negocio', 'reportes', 'gerente'], escribe: ['ventas'] },
  encuestas: { lee: ['gerente', 'reportes', 'bandeja', 'clientes'], escribe: ['gerente'] },   // las escribe el cliente desde la página pública
  nomina: { especial: 'nomina' },
  fichas: { especial: 'gerente' },
  tareas: { lee: MODULOS, escribe: MODULOS },
  config: { lee: MODULOS, escribe: [] }   // cada clave de config tiene su propio permiso (abajo)
};
const CONFIG_PERMISO = { etapas: ['clientes'], motivos: ['agenda'], citasCats: ['agenda'], gastoCats: ['gastos'], ticket: ['impuestos'], pais: ['impuestos'],
  avisos: ['inventario'], capital: ['gastos', 'negocio'], rapidas: ['bandeja'], recordatorios: ['agenda'], empresa: [], ia: [], indicadores: [], portada: [] };
const PARTES_TAREA = ['inventario', 'agenda', 'gastos', 'ventas', 'clientes', 'general'];

const { crearPdf } = require('./pdf-simple');
module.exports = function instalarDesk(ctx) {
  const { ruta, pool, json, leerCuerpo, texto, cookies, hashClave, claveCorrecta, cifrar, descifrar, SEGURO, llamarIA, ajustesDe, leerArchivo } = ctx;
  const OPENROUTER = ctx.OPENROUTER;
  const MODELO_IMAGEN = process.env.PANEL_CLIENTE_MODELO_IMAGEN || 'google/gemini-2.5-flash-image';
  const BASE = JSON.parse(fs.readFileSync(path.join(__dirname, 'modelos-negocio.json'), 'utf8'));
  delete BASE._nota;
  // Modelos = los de fábrica (modelos-negocio.json) + los que Kaizen crea o amplía en Oficina (tabla desk_modelos).
  let propios = null;
  async function modelos() {
    if (!propios) { propios = {}; for (const f of (await pool.query('SELECT clave, datos FROM desk_modelos')).rows) propios[f.clave] = { ...f.datos, propio: true }; }
    return { ...BASE, ...propios };
  }
  const nuevoId = () => crypto.randomBytes(9).toString('base64url');
  const error = (msg, codigo = 400) => Object.assign(new Error(msg), { codigo });

  // ---------- Sesión ----------
  async function sesion(req) {
    const token = cookies(req).zd_sesion;
    if (!token) return null;
    const r = await pool.query(`SELECT u.*, c.usuario AS cuenta_usuario, c.nombre_empresa, c.activa AS cuenta_activa, c.suspendida, c.motivo_suspension, c.estado AS cuenta_estado,
        c.desk, c.desk_config FROM desk_sesiones s JOIN desk_usuarios u ON u.id = s.usuario_id JOIN cuentas c ON c.id = u.cuenta_id
      WHERE s.token = $1 AND s.expira > now() AND u.activo = TRUE`, [token]);
    return r.rows[0] || null;
  }
  async function quien(req, res) {
    const u = await sesion(req);
    if (!u) { json(res, 401, { error: 'Inicia sesión para continuar.' }); return null; }
    if (!u.cuenta_activa || !u.desk) { json(res, 403, { error: 'Zentralia Desk no está activo para esta empresa. Comunícate con Kaizen.' }); return null; }
    if (u.suspendida) { json(res, 403, { error: u.motivo_suspension || 'El servicio está suspendido. Comunícate con Kaizen.', suspendida: true }); return null; }
    return u;
  }
  const esGerente = u => u.rol === 'gerente' || u.es_dueno || u.oculto;
  const tiene = (u, m) => esGerente(u) || (Array.isArray(u.mods) && u.mods.includes(m));
  const algunMod = (u, lista) => esGerente(u) || lista.some(m => tiene(u, m));
  function puedeColeccion(u, col, escribir) {
    const c = COLECCIONES[col];
    if (!c) return false;
    if (c.especial === 'gerente') return esGerente(u);
    if (c.especial === 'nomina') return esGerente(u) || (tiene(u, 'gastos') && u.rol === 'admin');
    return algunMod(u, escribir ? c.escribe : c.lee);
  }
  function crearSesion(res, usuarioId) {
    const token = crypto.randomBytes(32).toString('hex'), previa = res.getHeader('Set-Cookie');
    res.setHeader('Set-Cookie', [...(previa ? [].concat(previa) : []), `zd_sesion=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DURACION_MS / 1000}${SEGURO ? '; Secure' : ''}`]);
    return pool.query('INSERT INTO desk_sesiones (token, usuario_id, expira) VALUES ($1, $2, $3)', [token, usuarioId, new Date(Date.now() + DURACION_MS)]);
  }
  async function auditar(u, accion, detalle = '') {
    await pool.query('INSERT INTO desk_auditoria (cuenta_id, usuario_id, accion, detalle) VALUES ($1, $2, $3, $4)', [u.cuenta_id, u.id, texto(accion, 60), texto(detalle, 300)]).catch(() => {});
  }

  // El dueño de la cuenta tiene su usuario de Desk (gerente, no se borra). Se crea solo.
  async function duenoDe(c) {
    let u = (await pool.query('SELECT * FROM desk_usuarios WHERE cuenta_id = $1 AND es_dueno', [c.id])).rows[0];
    if (!u) {
      u = (await pool.query(`INSERT INTO desk_usuarios (cuenta_id, usuario, nombre, cargo, rol, mods, es_dueno, color)
        VALUES ($1, $2, $3, 'Gerente', 'gerente', $4, TRUE, '#f08a1c') ON CONFLICT (usuario) DO NOTHING RETURNING *`, [c.id, c.usuario, c.nombre_empresa || c.usuario, JSON.stringify(MODULOS)])).rows[0];
      if (!u) u = (await pool.query('SELECT * FROM desk_usuarios WHERE usuario = $1', [c.usuario])).rows[0];
    }
    return u;
  }
  // Llamado desde /api/login: si la cuenta usa Desk, abre también la sesión del Desk (dueño). Si el usuario es de un trabajador, entra solo al Desk.
  async function alEntrarCuenta(c, res) {
    if (!c.desk) return false;
    const u = await duenoDe(c);
    await crearSesion(res, u.id);
    await pool.query('UPDATE desk_usuarios SET visto = now() WHERE id = $1', [u.id]);
    return true;
  }
  async function entrarTrabajador(usuario, clave, res) {
    const u = (await pool.query(`SELECT u.*, c.activa AS cuenta_activa, c.desk, c.suspendida, c.motivo_suspension FROM desk_usuarios u JOIN cuentas c ON c.id = u.cuenta_id
      WHERE u.usuario = $1 AND NOT u.es_dueno`, [usuario])).rows[0];
    if (!u || !u.clave_hash || !claveCorrecta(clave, u.clave_hash)) return { ok: false };
    if (!u.activo) return { ok: false, error: 'Tu usuario está desactivado. Pídele ayuda a tu gerente.' };
    if (!u.cuenta_activa || !u.desk) return { ok: false, error: 'Zentralia Desk no está activo para esta empresa.' };
    if (u.suspendida) return { ok: false, error: u.motivo_suspension || 'El servicio está suspendido.', suspendida: true };
    await crearSesion(res, u.id);
    await pool.query('UPDATE desk_usuarios SET visto = now() WHERE id = $1', [u.id]);
    await auditar(u, 'entró', '');
    return { ok: true };
  }
  async function salir(req) {
    const token = cookies(req).zd_sesion;
    if (token) await pool.query('DELETE FROM desk_sesiones WHERE token = $1', [token]);
  }
  const borrarCookie = `zd_sesion=; Path=/; HttpOnly; Max-Age=0${SEGURO ? '; Secure' : ''}`;

  // ---------- Datos públicos de un usuario ----------
  const ini = n => String(n || '?').trim().split(/\s+/).map(x => x[0]).slice(0, 2).join('').toUpperCase() || '?';
  function publico(x, completo) {
    const base = { id: x.id, n: x.nombre, ini: ini(x.nombre), cargo: x.cargo, color: x.color, foto: x.foto, rol: x.rol, es_dueno: x.es_dueno, en_linea: !!x.visto && Date.now() - new Date(x.visto).getTime() < 3 * 60 * 1000 };
    if (!completo) return base;
    return { ...base, usuario: x.usuario, mods: x.mods, ia: x.ia, activo: x.activo, chatwoot_agente: x.chatwoot_agente, visto: x.visto };
  }
  async function modeloDe(cfg) { const M = await modelos(), k = (cfg && cfg.modelo) || 'otro'; return { clave: M[k] ? k : 'otro', ...(M[k] || M.otro) }; }

  // ---------- Rutas: sesión y perfil ----------
  ruta('GET', '/api/desk/yo', async (req, res) => {
    const u = await quien(req, res); if (!u) return;
    await pool.query('UPDATE desk_usuarios SET visto = now() WHERE id = $1', [u.id]);
    const cfg = u.desk_config || {}, m = await modeloDe(cfg), a = await ajustesDe(u.cuenta_id);
    const cw = cfg.chatwoot || {};
    const recibos = esGerente(u) ? (await pool.query(`SELECT id, periodo, monto_centavos, to_char(vence, 'YYYY-MM-DD') AS vence, mensaje, enlace_pago, documento_url FROM recibos
      WHERE cuenta_id = $1 AND estado <> 'Pagado' ORDER BY id DESC LIMIT 3`, [u.cuenta_id])).rows : [];
    const anuncios = (await pool.query('SELECT id, titulo, texto, creado FROM anuncios WHERE cuenta_id = $1 AND cerrado IS NULL ORDER BY id DESC LIMIT 3', [u.cuenta_id])).rows;
    json(res, 200, {
      yo: { ...publico(u, true), prefs: u.prefs || {} },
      empresa: { nombre: u.nombre_empresa, usuario: u.cuenta_usuario, estado: u.cuenta_estado, motivo: u.cuenta_estado === 'pausada' ? u.motivo_suspension : '', logo: a.logo || '',
        modelo: { clave: m.clave, n: m.n, d: m.d, mods: m.mods } },
      modulos: MODULOS, roles: Object.keys(ROLES).reduce((o, k) => (o[k] = ROLES[k], o), {}),
      chatwoot: !!(cw.cuenta && cw.token_enc), ia_conectada: !!descifrar(a.ia_clave),
      fiscal: { proveedor: (cfg.fiscal || {}).proveedor || '', serie: (cfg.fiscal || {}).serie || '', guardado: !!(cfg.fiscal || {}).clave_enc },
      recibos_pendientes: recibos, anuncios, programas: programasDe(cfg),
      // Entrenamiento (chat de prueba, documentos y memoria): lo ve el gerente de cada empresa si el programa está encendido.
      clasico: !!(puedeEntrenar(u) && programasDe(cfg).entrenamiento), programador: u.origen === 'kaizen', ajustes: puedeAjustes(u)
    });
  });
  ruta('POST', '/api/desk/salir', async (req, res) => { await salir(req); res.setHeader('Set-Cookie', borrarCookie); json(res, 200, { ok: true }); });
  // Pagar la mensualidad de Zentralia (4 dic): igual que en el panel de correo. Solo el principal y los gerentes.
  // ---------- Tipo de cambio del día (4 dic) ----------
  // Una vez al día se leen las tasas desde el dólar (gratis, sin clave). Si internet falla, se queda la última y se dice de qué día es.
  const URL_TASAS = process.env.PANEL_CLIENTE_TASAS_URL || 'https://open.er-api.com/v6/latest/USD';
  async function actualizarTasas(forzar) {
    const ya = (await pool.query("SELECT leido FROM desk_tasas WHERE base = 'USD'")).rows[0];
    if (!forzar && ya && Date.now() - new Date(ya.leido).getTime() < 20 * 3600 * 1000) return false;
    const r = await fetch(URL_TASAS, { signal: AbortSignal.timeout(20000) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d.result !== 'success' || !d.rates || typeof d.rates !== 'object') throw new Error('El servicio de tasas no respondió bien (' + r.status + ').');
    const tasas = Object.fromEntries(Object.entries(d.rates).filter(([k, v]) => /^[A-Z]{3}$/.test(k) && Number(v) > 0).map(([k, v]) => [k, Number(v)]));
    const fecha = d.time_last_update_unix ? new Date(d.time_last_update_unix * 1000) : new Date();
    await pool.query(`INSERT INTO desk_tasas (base, tasas, fuente_fecha, leido) VALUES ('USD', $1, $2, now())
      ON CONFLICT (base) DO UPDATE SET tasas = EXCLUDED.tasas, fuente_fecha = EXCLUDED.fuente_fecha, leido = now()`, [tasas, fecha]);
    return true;
  }
  setTimeout(() => actualizarTasas().catch(e => console.log('Tipo de cambio:', e.message)), 20000).unref();
  setInterval(() => actualizarTasas().catch(e => console.log('Tipo de cambio:', e.message)), 3 * 3600 * 1000).unref();
  ruta('GET', '/api/desk/tasa', async (req, res, _p, url) => {
    const u = await quien(req, res); if (!u) return;
    const a = String(url.searchParams.get('a') || '').toUpperCase();
    if (!/^[A-Z]{3}$/.test(a)) return json(res, 400, { error: 'Moneda no válida (código de 3 letras, ej. PEN).' });
    let fila = (await pool.query("SELECT tasas, fuente_fecha, leido FROM desk_tasas WHERE base = 'USD'")).rows[0];
    if (!fila) { try { await actualizarTasas(true); } catch (e) { return json(res, 503, { error: 'Todavía no se pudo leer el tipo de cambio de internet. Intenta en un rato.' }); } fila = (await pool.query("SELECT tasas, fuente_fecha, leido FROM desk_tasas WHERE base = 'USD'")).rows[0]; }
    const tasa = Number((fila.tasas || {})[a]);
    if (!(tasa > 0)) return json(res, 404, { error: 'No hay tipo de cambio para ' + a + '.' });
    json(res, 200, { base: 'USD', a, tasa, fecha: fila.fuente_fecha, leido: fila.leido, fuente: 'ExchangeRate-API (open.er-api.com)' });
  });
  // Sello de verificación (4 dic): cada documento que imprime el Desk pide su código y su QR.
  // El emisor sale de los datos de la empresa (no del navegador); el resto describe el documento (tipo, número, fecha y total).
  const empresaDe = async cuentaId => ((await pool.query("SELECT datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'config' AND id = 'empresa'", [cuentaId])).rows[0] || { datos: {} }).datos.valor || {};
  ruta('POST', '/api/desk/sello', async (req, res) => {
    const u = await quien(req, res); if (!u) return;
    const f = await leerCuerpo(req);
    if (!texto(f.tipo, 40)) return json(res, 400, { error: 'Falta el tipo de documento.' });
    const emp = await empresaDe(u.cuenta_id);
    try {
      const s = await ctx.sello.emitir({ ambito: 'desk:' + u.cuenta_id, tipo: f.tipo, ref: f.ref, numero: f.numero, fecha: f.fecha, total: f.total,
        emisor: [emp.nombre || u.nombre_empresa || '', emp.ruc ? (emp.docNombre || 'N.º fiscal') + ' ' + emp.ruc : ''].filter(Boolean).join(' · '), usuario: u.usuario || u.nombre || '' }, ctx.baseDe(req));
      json(res, 200, { codigo: s.codigo, url: s.url, qr: s.qr, aviso: s.aviso });
    } catch (e) { json(res, 500, { error: e.message }); }
  });
  // PDF del cierre de caja (expediente diario): se arma con lo que quedó guardado al cerrar.
  ruta('GET', '/api/desk/cierres/:id/pdf', async (req, res, [id]) => {
    const u = await quien(req, res); if (!u) return;
    if (!puedeColeccion(u, 'cierres', false)) return json(res, 403, { error: 'No tienes permiso para ver la caja.' });
    const fila = (await pool.query("SELECT datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'cierres' AND id = $2", [u.cuenta_id, decodeURIComponent(id)])).rows[0];
    if (!fila) return json(res, 404, { error: 'Ese cierre no existe.' });
    const c = fila.datos, emp = ((await pool.query("SELECT datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'config' AND id = 'empresa'", [u.cuenta_id])).rows[0] || { datos: {} }).datos.valor || {};
    const mon = emp.moneda || 'US$', zona = emp.zona || undefined;
    const d = n => mon + ' ' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const hora = t => { if (!t) return '—'; try { return new Date(t).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: emp.hora12 === true, timeZone: zona }); } catch (e) { return new Date(t).toISOString().slice(0, 16).replace('T', ' '); } };
    const r = c.resumen || {}, dif = Number(c.diferencia || 0);
    const B = [];
    const t = (tipo, texto) => B.push({ tipo, texto });
    t('titulo', 'Cierre de caja · ' + (c.cajaN || 'Caja'));
    t('texto', `${emp.nombre || u.nombre_empresa || ''}${emp.ruc ? ' · ' + (emp.docNombre || 'N.º fiscal') + ' ' + emp.ruc : ''}${emp.direccion ? ' · ' + emp.direccion : ''}`);
    t('texto', `Fecha: ${c.f || ''}   ·   Abrió: ${c.abierta_por || '—'} (${hora(c.abierta_en)})   ·   Cerró: ${c.cerrada_por || '—'} (${hora(c.cerrada_en)})`);
    t('subtitulo', 'Resumen del día');
    t('vineta', `Fondo inicial (para vuelto): ${d(c.fondo)}`);
    t('vineta', `Ventas cobradas: ${d(r.total)} en ${r.nVentas || 0} venta(s)`);
    for (const [forma, monto] of Object.entries(r.porForma || {})) t('vineta', `${forma}: ${d(monto)}`);
    if (r.ingresos) t('vineta', `Ingresos de efectivo: ${d(r.ingresos)}`);
    if (r.retiros) t('vineta', `Retiros y gastos de caja: ${d(r.retiros)}`);
    t('subtitulo', 'Efectivo');
    t('vineta', `Esperado en caja (fondo + efectivo + ingresos − retiros): ${d(c.esperado)}`);
    t('vineta', `Contado al cerrar: ${d(c.contado)}`);
    t('vineta', `Diferencia: ${dif === 0 ? 'cuadra exacto' : (dif > 0 ? 'sobrante ' : 'faltante ') + d(Math.abs(dif))}`);
    if ((c.movs || []).length) { t('subtitulo', 'Movimientos de caja'); for (const m of c.movs) t('vineta', `${hora(m.hora)} · ${m.tipo === 'retiro' ? 'Retiro' : 'Ingreso'} ${d(m.monto)} · ${m.nota || ''} (${m.por || ''})`); }
    if ((r.ventas || []).length) { t('subtitulo', 'Ventas del día'); for (const v of r.ventas) t('vineta', `${v.n} · ${v.cli || 'Cliente varios'} · ${v.comp || 'Boleta'} · ${d(v.monto)} · ${v.forma || ''}`); }
    if (c.nota) { t('subtitulo', 'Nota'); t('texto', c.nota); }
    t('nota', 'Documento interno de control de caja. Las tasas e impuestos son de referencia; los comprobantes electrónicos se emiten con la entidad fiscal cuando esté conectada.');
    const s = await ctx.sello.emitir({ ambito: 'desk:' + u.cuenta_id, tipo: 'Cierre de caja', ref: String(id), numero: c.cajaN || '', fecha: c.f || '', total: 'Contado ' + d(c.contado),
      emisor: [emp.nombre || u.nombre_empresa || '', emp.ruc ? (emp.docNombre || 'N.º fiscal') + ' ' + emp.ruc : ''].filter(Boolean).join(' · '), usuario: u.usuario || '' }, ctx.baseDe(req)).catch(() => null);
    const pdf = crearPdf({ titulo: 'Cierre de caja ' + (c.f || ''), pie: `${emp.nombre || ''} · Cierre ${c.f || ''} · ${c.cajaN || ''}`, bloques: B, sello: s, autor: emp.nombre || u.nombre_empresa || '' });
    res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="cierre-${String(c.f || 'caja').replace(/[^\w-]/g, '')}-${String(c.caja || '').replace(/[^\w-]/g, '')}.pdf"`, 'X-Content-Type-Options': 'nosniff' });
    res.end(pdf);
  });
  ruta('GET', '/api/desk/pago', async (req, res) => {
    const u = await quien(req, res); if (!u) return;
    if (!esGerente(u)) return json(res, 403, { error: 'Solo el principal y los gerentes ven los pagos a Kaizen.' });
    const c = (await pool.query('SELECT datos_pago FROM cuentas WHERE id = $1', [u.cuenta_id])).rows[0] || {};
    const recibos = (await pool.query(`SELECT id, periodo, monto_centavos, to_char(vence, 'YYYY-MM-DD') AS vence, estado, mensaje, enlace_pago, documento_url, recibo_url
      FROM recibos WHERE cuenta_id = $1 ORDER BY (estado <> 'Pagado') DESC, id DESC LIMIT 12`, [u.cuenta_id])).rows;
    const vouchers = (await pool.query(`SELECT id, recibo_id, comprobante_nombre, monto::float AS monto, referencia, estado, motivo, nombre_usuario, to_char(creado, 'YYYY-MM-DD HH24:MI') AS fecha
      FROM desk_vouchers WHERE cuenta_id = $1 ORDER BY id DESC LIMIT 10`, [u.cuenta_id])).rows;
    json(res, 200, { datos_pago: c.datos_pago || '', recibos, vouchers });
  });
  ruta('POST', '/api/desk/voucher', async (req, res) => {
    const u = await quien(req, res); if (!u) return;
    if (!esGerente(u)) return json(res, 403, { error: 'Solo el principal y los gerentes pueden subir el voucher.' });
    const f = await leerCuerpo(req);
    const archivo = String(f.comprobante || '');
    if (!/^data:(application\/pdf|image\/(png|jpe?g|webp));base64,/.test(archivo)) return json(res, 400, { error: 'Sube el voucher en PDF, PNG, JPG o WEBP.' });
    if (archivo.length > 2.8 * 1024 * 1024) return json(res, 400, { error: 'El archivo pesa más de 2 MB. Toma una captura más liviana.' });
    const recibo = (await pool.query('SELECT id, monto_centavos FROM recibos WHERE id = $1 AND cuenta_id = $2', [Number(f.recibo_id) || 0, u.cuenta_id])).rows[0];
    const monto = Number(String(f.monto || '').replace(/[^0-9.]/g, '')) || (recibo ? recibo.monto_centavos / 100 : null);
    const reciente = await pool.query("SELECT 1 FROM desk_vouchers WHERE cuenta_id = $1 AND usuario = $2 AND creado > now() - interval '1 minute'", [u.cuenta_id, u.usuario]);
    if (reciente.rowCount) return json(res, 429, { error: 'Ya enviaste un voucher hace un momento. Espera un minuto.' });
    const r = await pool.query(`INSERT INTO desk_vouchers (cuenta_id, recibo_id, usuario, nombre_usuario, comprobante, comprobante_nombre, monto, referencia, metodo, nota)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`, [u.cuenta_id, recibo ? recibo.id : null, u.usuario, u.nombre || u.usuario, archivo,
      String(f.comprobante_nombre || 'voucher').slice(0, 120), monto, String(f.referencia || '').slice(0, 80), String(f.metodo || 'Transferencia').slice(0, 40), String(f.nota || '').slice(0, 300)]);
    await auditar(u, 'subió un voucher de pago a Kaizen', monto ? 'US$ ' + monto : '');
    json(res, 200, { ok: true, id: r.rows[0].id });
  });
  ruta('POST', '/api/desk/prefs', async (req, res) => {
    const u = await quien(req, res); if (!u) return;
    const f = await leerCuerpo(req), p = { ...(u.prefs || {}) };
    for (const k of ['orden', 'fijas', 'repCat', 'tema', 'avisoDias', 'indicadores']) if (f[k] !== undefined) p[k] = f[k];
    if (JSON.stringify(p).length > 20000) return json(res, 400, { error: 'Preferencias muy grandes.' });
    await pool.query('UPDATE desk_usuarios SET prefs = $2 WHERE id = $1', [u.id, p]);
    json(res, 200, { ok: true });
  });
  ruta('POST', '/api/desk/perfil', async (req, res) => {
    const u = await quien(req, res); if (!u) return;
    const f = await leerCuerpo(req);
    const nombre = texto(f.n, 80) || u.nombre, cargo = texto(f.cargo, 60), foto = texto(f.foto, 40);
    await pool.query('UPDATE desk_usuarios SET nombre = $2, cargo = $3, foto = $4 WHERE id = $1', [u.id, nombre, cargo, foto]);
    json(res, 200, { ok: true });
  });
  ruta('POST', '/api/desk/clave', async (req, res) => {
    const u = await quien(req, res); if (!u) return;
    const f = await leerCuerpo(req), actual = String(f.actual || ''), nueva = String(f.nueva || '');
    if (nueva.length < 8) return json(res, 400, { error: 'La contraseña nueva debe tener al menos 8 caracteres.' });
    if (u.es_dueno) {
      const c = (await pool.query('SELECT clave_hash FROM cuentas WHERE id = $1', [u.cuenta_id])).rows[0];
      if (!claveCorrecta(actual, c.clave_hash)) return json(res, 400, { error: 'La contraseña actual no es correcta.' });
      await pool.query('UPDATE cuentas SET clave_hash = $2 WHERE id = $1', [u.cuenta_id, hashClave(nueva)]);
    } else {
      if (!claveCorrecta(actual, u.clave_hash)) return json(res, 400, { error: 'La contraseña actual no es correcta.' });
      await pool.query('UPDATE desk_usuarios SET clave_hash = $2 WHERE id = $1', [u.id, hashClave(nueva)]);
    }
    await auditar(u, 'cambió su contraseña');
    json(res, 200, { ok: true });
  });

  // ---------- Datos del negocio ----------
  function limpiarNomina(doc, guardando) {
    if (guardando) {
      const cuentas = Array.isArray(doc.cuentas) ? doc.cuentas.slice(0, 12).map(c => ({ tipo: texto(c.tipo, 40), dato: texto(c.dato, 120), titular: texto(c.titular, 80), pri: !!c.pri })) : [];
      const { cuentas: _x, ...resto } = doc;
      return { ...resto, cuentas_enc: cifrar(JSON.stringify(cuentas)) };
    }
    const { cuentas_enc, ...resto } = doc;
    let cuentas = [];
    try { cuentas = JSON.parse(descifrar(cuentas_enc) || '[]'); } catch (e) {}
    return { ...resto, cuentas };
  }
  ruta('GET', '/api/desk/datos', async (req, res) => {
    const u = await quien(req, res); if (!u) return;
    const cols = Object.keys(COLECCIONES).filter(k => puedeColeccion(u, k, false));
    const filas = (await pool.query('SELECT coleccion, id, datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion = ANY($2::text[]) ORDER BY actualizado', [u.cuenta_id, cols])).rows;
    const salida = Object.fromEntries(cols.map(k => [k, k === 'config' ? {} : []]));
    for (const f of filas) {
      const d = { ...f.datos, id: f.id };
      if (f.coleccion === 'config') salida.config[f.id] = f.datos.valor;
      else salida[f.coleccion].push(f.coleccion === 'nomina' ? limpiarNomina(d, false) : d);
    }
    json(res, 200, { colecciones: salida });
  });
  ruta('PUT', '/api/desk/datos/:col/:id', async (req, res, [col, id]) => {
    const u = await quien(req, res); if (!u) return;
    id = decodeURIComponent(id);
    if (!/^[\w.-]{1,60}$/.test(id)) return json(res, 400, { error: 'Identificador no válido.' });
    if (col === 'config') {
      const permiso = CONFIG_PERMISO[id];
      if (!permiso) return json(res, 400, { error: 'Ajuste desconocido.' });
      // «empresa» (logo, datos fiscales, entrada, redes, hora) solo con el permiso «⚙️ Ajustes»; el país también se cambia desde Ajustes.
      if (id === 'empresa') { if (!puedeAjustes(u)) return json(res, 403, { error: 'No tienes permiso para cambiar los Ajustes de la empresa.' }); }
      else if (!esGerente(u) && !algunMod(u, permiso) && !(id === 'pais' && puedeAjustes(u))) return json(res, 403, { error: 'No tienes permiso para cambiar este ajuste.' });
    } else if (!puedeColeccion(u, col, true)) return json(res, 403, { error: 'No tienes permiso para guardar aquí.' });
    // Expediente de caja: un cierre ya cerrado solo lo cambia el gerente.
    if (col === 'cierres' && !esGerente(u)) {
      const ya = (await pool.query("SELECT datos->>'estado' AS estado FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'cierres' AND id = $2", [u.cuenta_id, id])).rows[0];
      if (ya && ya.estado === 'cerrada') return json(res, 403, { error: 'Esa caja ya está cerrada. Solo el gerente puede cambiar un cierre.' });
    }
    const f = await leerCuerpo(req);
    let doc = col === 'config' ? { valor: f.valor } : { ...f, id };
    if (JSON.stringify(doc).length > MAX_DOC) return json(res, 413, { error: 'Es demasiado grande para guardarlo. Las fotos y documentos súbelos como archivo.' });
    if (col === 'nomina') doc = limpiarNomina(doc, true);
    await pool.query(`INSERT INTO desk_datos (cuenta_id, coleccion, id, datos, actualizado, actualizado_por) VALUES ($1, $2, $3, $4, now(), $5)
      ON CONFLICT (cuenta_id, coleccion, id) DO UPDATE SET datos = EXCLUDED.datos, actualizado = now(), actualizado_por = EXCLUDED.actualizado_por`, [u.cuenta_id, col, id, doc, u.id]);
    if (['ventas', 'compras', 'nomina', 'gastos'].includes(col)) await auditar(u, 'guardó ' + col, id);
    json(res, 200, { ok: true });
  });
  ruta('DELETE', '/api/desk/datos/:col/:id', async (req, res, [col, id]) => {
    const u = await quien(req, res); if (!u) return;
    if (col === 'config' || !puedeColeccion(u, col, true)) return json(res, 403, { error: 'No tienes permiso para borrar aquí.' });
    if ((col === 'cierres' || col === 'cajas') && !esGerente(u)) return json(res, 403, { error: 'Solo el gerente borra cajas o cierres.' });
    await pool.query('DELETE FROM desk_datos WHERE cuenta_id = $1 AND coleccion = $2 AND id = $3', [u.cuenta_id, col, decodeURIComponent(id)]);
    await auditar(u, 'borró de ' + col, decodeURIComponent(id));
    json(res, 200, { ok: true });
  });

  // ---------- Archivos ----------
  function puedeAmbito(u, ambito) {
    if (/^ficha:/.test(ambito)) return esGerente(u);
    if (/^nomina/.test(ambito)) return puedeColeccion(u, 'nomina', false);
    if (/^chat:/.test(ambito)) { const sala = ambito.slice(5); return sala === 'grupo' || sala.split(':').slice(1).map(Number).includes(u.id); }
    return true;
  }
  ruta('POST', '/api/desk/archivos', async (req, res) => {
    const u = await quien(req, res); if (!u) return;
    const f = await leerCuerpo(req);
    const m = String(f.datos || '').match(/^data:([^;,]*)(;[^,]*)?;base64,(.*)$/);
    if (!m) return json(res, 400, { error: 'Archivo no válido.' });
    const buf = Buffer.from(m[3], 'base64');
    if (!buf.length) return json(res, 400, { error: 'El archivo está vacío.' });
    if (buf.length > MAX_ARCHIVO) return json(res, 413, { error: 'El archivo pesa más de 16 MB.' });
    const ambito = texto(f.ambito, 60) || 'general';
    if (!puedeAmbito(u, ambito)) return json(res, 403, { error: 'No puedes subir archivos aquí.' });
    const id = nuevoId();
    await pool.query('INSERT INTO desk_archivos (id, cuenta_id, ambito, nombre, tipo, tamano, datos, subido_por) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
      [id, u.cuenta_id, ambito, texto(f.nombre, 160) || 'archivo', texto(m[1], 100) || 'application/octet-stream', buf.length, buf, u.id]);
    json(res, 200, { ok: true, id, url: '/api/desk/archivos/' + id });
  });
  ruta('GET', '/api/desk/archivos/:id', async (req, res, [id]) => {
    const u = await quien(req, res); if (!u) return;
    const a = (await pool.query('SELECT * FROM desk_archivos WHERE id = $1 AND cuenta_id = $2', [id, u.cuenta_id])).rows[0];
    if (!a || !puedeAmbito(u, a.ambito)) return json(res, 404, { error: 'No encontrado.' });
    const enLinea = /^(image|audio|video)\/|^application\/pdf$/.test(a.tipo);
    res.writeHead(200, { 'Content-Type': a.tipo, 'Content-Length': a.datos.length, 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'",
      'Content-Disposition': `${enLinea ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(a.nombre)}` });
    res.end(a.datos);
  });

  // ---------- Equipo (usuarios) ----------
  ruta('GET', '/api/desk/usuarios', async (req, res) => {
    const u = await quien(req, res); if (!u) return;
    const filas = (await pool.query('SELECT * FROM desk_usuarios WHERE cuenta_id = $1 AND NOT oculto ORDER BY es_dueno DESC, nombre', [u.cuenta_id])).rows;
    json(res, 200, { usuarios: filas.map(x => publico(x, esGerente(u) || tiene(u, 'equipo'))) });
  });
  const puedeEquipo = u => esGerente(u) || tiene(u, 'equipo');
  function permisosDe(f, actual) {
    const rol = ROLES[f.rol] ? f.rol : (actual ? actual.rol : 'personal');
    let mods = Array.isArray(f.mods) ? f.mods.filter(m => MODULOS.includes(m)) : (actual ? actual.mods : ROLES[rol]);
    if (!mods.includes('inicio')) mods = ['inicio', ...mods];
    return { rol, mods };
  }
  ruta('POST', '/api/desk/usuarios', async (req, res) => {
    const u = await quien(req, res); if (!u) return;
    if (!puedeEquipo(u)) return json(res, 403, { error: 'Solo el gerente agrega trabajadores.' });
    const f = await leerCuerpo(req);
    const usuario = texto(f.usuario, 60).toLowerCase(), clave = String(f.clave || ''), nombre = texto(f.n, 80);
    if (!nombre) return json(res, 400, { error: 'Escribe el nombre del trabajador.' });
    if (!/^[a-z0-9._-]{3,60}$/.test(usuario)) return json(res, 400, { error: 'El usuario lleva solo minúsculas, números, punto, guion o _ (mínimo 3).' });
    if (clave.length < 8) return json(res, 400, { error: 'La contraseña debe tener al menos 8 caracteres.' });
    const choca = (await pool.query('SELECT 1 FROM desk_usuarios WHERE usuario = $1 UNION SELECT 1 FROM cuentas WHERE usuario = $1', [usuario])).rows.length;
    if (choca) return json(res, 400, { error: 'Ese usuario ya existe. Prueba con otro, por ejemplo nombre.empresa.' });
    const { rol, mods } = permisosDe(f);
    if (rol === 'gerente' && !esGerente(u)) return json(res, 403, { error: 'Solo un gerente puede crear otro gerente.' });
    const r = await pool.query(`INSERT INTO desk_usuarios (cuenta_id, usuario, nombre, cargo, color, rol, mods, ia, clave_hash) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [u.cuenta_id, usuario, nombre, texto(f.cargo, 60), /^#[0-9a-f]{6}$/i.test(f.color || '') ? f.color : '#64748b', rol, JSON.stringify(mods), f.ia !== false, hashClave(clave)]);
    await auditar(u, 'creó al trabajador', usuario);
    json(res, 200, { ok: true, usuario: publico(r.rows[0], true) });
  });
  ruta('PUT', '/api/desk/usuarios/:id', async (req, res, [id]) => {
    const u = await quien(req, res); if (!u) return;
    if (!puedeEquipo(u)) return json(res, 403, { error: 'Solo el gerente cambia los permisos.' });
    const x = (await pool.query('SELECT * FROM desk_usuarios WHERE id = $1 AND cuenta_id = $2 AND NOT oculto', [Number(id), u.cuenta_id])).rows[0];
    if (!x) return json(res, 404, { error: 'No existe ese trabajador.' });
    const f = await leerCuerpo(req);
    let { rol, mods } = permisosDe(f, x);
    if (x.es_dueno) { rol = 'gerente'; mods = MODULOS; }
    if (rol === 'gerente' && x.rol !== 'gerente' && !esGerente(u)) return json(res, 403, { error: 'Solo un gerente puede nombrar a otro gerente.' });
    const agente = f.chatwoot_agente === null || f.chatwoot_agente === '' ? null : (f.chatwoot_agente !== undefined ? Number(f.chatwoot_agente) || null : x.chatwoot_agente);
    await pool.query(`UPDATE desk_usuarios SET nombre = $2, cargo = $3, color = $4, rol = $5, mods = $6, ia = $7, chatwoot_agente = $8, activo = $9 WHERE id = $1`,
      [x.id, texto(f.n, 80) || x.nombre, f.cargo !== undefined ? texto(f.cargo, 60) : x.cargo, /^#[0-9a-f]{6}$/i.test(f.color || '') ? f.color : x.color, rol, JSON.stringify(mods),
        f.ia !== undefined ? !!f.ia : x.ia, agente, x.es_dueno ? true : (f.activo !== undefined ? !!f.activo : x.activo)]);
    if (f.activo === false && !x.es_dueno) await pool.query('DELETE FROM desk_sesiones WHERE usuario_id = $1', [x.id]);
    await auditar(u, 'cambió permisos de', x.usuario);
    json(res, 200, { ok: true });
  });
  ruta('POST', '/api/desk/usuarios/:id/clave', async (req, res, [id]) => {
    const u = await quien(req, res); if (!u) return;
    if (!puedeEquipo(u)) return json(res, 403, { error: 'Solo el gerente cambia contraseñas de otros.' });
    const f = await leerCuerpo(req), clave = String(f.clave || '');
    if (clave.length < 8) return json(res, 400, { error: 'La contraseña debe tener al menos 8 caracteres.' });
    const x = (await pool.query('SELECT * FROM desk_usuarios WHERE id = $1 AND cuenta_id = $2 AND NOT oculto AND NOT es_dueno', [Number(id), u.cuenta_id])).rows[0];
    if (!x) return json(res, 404, { error: 'No existe ese trabajador (la clave del dueño la cambia Kaizen o el dueño en Ajustes).' });
    await pool.query('UPDATE desk_usuarios SET clave_hash = $2 WHERE id = $1', [x.id, hashClave(clave)]);
    await pool.query('DELETE FROM desk_sesiones WHERE usuario_id = $1', [x.id]);
    await auditar(u, 'cambió la contraseña de', x.usuario);
    json(res, 200, { ok: true });
  });
  // Cuando la persona deja de trabajar: se borra su usuario, su ficha y sus documentos (protección de datos personales).
  ruta('DELETE', '/api/desk/usuarios/:id', async (req, res, [id]) => {
    const u = await quien(req, res); if (!u) return;
    if (!esGerente(u)) return json(res, 403, { error: 'Solo el gerente quita trabajadores.' });
    const x = (await pool.query('SELECT * FROM desk_usuarios WHERE id = $1 AND cuenta_id = $2 AND NOT oculto', [Number(id), u.cuenta_id])).rows[0];
    if (!x) return json(res, 404, { error: 'No existe ese trabajador.' });
    if (x.es_dueno || x.id === u.id) return json(res, 400, { error: 'No puedes quitar al dueño ni a ti mismo.' });
    await pool.query("DELETE FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'fichas' AND id = $2", [u.cuenta_id, 'u' + x.id]);
    await pool.query('DELETE FROM desk_archivos WHERE cuenta_id = $1 AND ambito = $2', [u.cuenta_id, 'ficha:u' + x.id]);
    await pool.query('DELETE FROM desk_usuarios WHERE id = $1', [x.id]);
    await auditar(u, 'quitó al trabajador y borró su ficha', x.usuario);
    json(res, 200, { ok: true });
  });

  // ---------- Chat del equipo ----------
  const salaValida = (u, sala) => sala === 'grupo' || (/^dm:\d+:\d+$/.test(sala) && sala.split(':').slice(1).map(Number).includes(u.id));
  ruta('GET', '/api/desk/chat', async (req, res) => {
    const u = await quien(req, res); if (!u) return;
    const r = await pool.query(`SELECT m.sala, max(m.id) AS ultimo_id,
        (SELECT row_to_json(x) FROM (SELECT tipo, texto, creado, de FROM desk_chat WHERE id = max(m.id)) x) AS ultimo,
        count(*) FILTER (WHERE m.id > COALESCE(l.ultimo, 0) AND m.de <> $2)::int AS sin_leer
      FROM desk_chat m LEFT JOIN desk_chat_leido l ON l.usuario_id = $2 AND l.sala = m.sala
      WHERE m.cuenta_id = $1 AND (m.sala = 'grupo' OR m.sala LIKE 'dm:%') GROUP BY m.sala, l.ultimo`, [u.cuenta_id, u.id]);
    json(res, 200, { salas: r.rows.filter(s => salaValida(u, s.sala)) });
  });
  ruta('GET', '/api/desk/chat/:sala', async (req, res, [sala], url) => {
    const u = await quien(req, res); if (!u) return;
    sala = decodeURIComponent(sala);
    if (!salaValida(u, sala)) return json(res, 403, { error: 'No es tu conversación.' });
    const desde = Number(url.searchParams.get('desde')) || 0;
    const r = await pool.query(`SELECT id, de, tipo, texto, archivo_id, archivo_nombre, creado FROM desk_chat WHERE cuenta_id = $1 AND sala = $2 AND id > $3 ORDER BY id DESC LIMIT 200`, [u.cuenta_id, sala, desde]);
    const mensajes = r.rows.reverse();
    if (mensajes.length) await pool.query(`INSERT INTO desk_chat_leido (usuario_id, sala, ultimo) VALUES ($1, $2, $3) ON CONFLICT (usuario_id, sala) DO UPDATE SET ultimo = GREATEST(desk_chat_leido.ultimo, EXCLUDED.ultimo)`,
      [u.id, sala, mensajes[mensajes.length - 1].id]);
    json(res, 200, { mensajes });
  });
  ruta('POST', '/api/desk/chat/:sala', async (req, res, [sala]) => {
    const u = await quien(req, res); if (!u) return;
    sala = decodeURIComponent(sala);
    if (!salaValida(u, sala)) return json(res, 403, { error: 'No es tu conversación.' });
    const f = await leerCuerpo(req);
    const tipo = ['texto', 'voz', 'foto', 'doc'].includes(f.tipo) ? f.tipo : 'texto';
    const t = texto(f.texto, 4000), archivo = texto(f.archivo_id, 30);
    if (!t && !archivo) return json(res, 400, { error: 'El mensaje está vacío.' });
    if (archivo) {
      const a = (await pool.query('SELECT ambito FROM desk_archivos WHERE id = $1 AND cuenta_id = $2', [archivo, u.cuenta_id])).rows[0];
      if (!a || a.ambito !== 'chat:' + sala) return json(res, 400, { error: 'El adjunto no es de esta conversación.' });
    }
    const r = await pool.query('INSERT INTO desk_chat (cuenta_id, sala, de, tipo, texto, archivo_id, archivo_nombre) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id, creado',
      [u.cuenta_id, sala, u.id, tipo, t, archivo, texto(f.archivo_nombre, 160)]);
    await pool.query(`INSERT INTO desk_chat_leido (usuario_id, sala, ultimo) VALUES ($1, $2, $3) ON CONFLICT (usuario_id, sala) DO UPDATE SET ultimo = EXCLUDED.ultimo`, [u.id, sala, r.rows[0].id]);
    json(res, 200, { ok: true, id: r.rows[0].id });
  });

  // ---------- Bandeja: Chatwoot escondido como motor ----------
  const cache = new Map();
  function chatwootDe(u) {
    const c = (u.desk_config || {}).chatwoot || {};
    const token = descifrar(c.token_enc);
    if (!c.cuenta || !token) return null;
    return { url: String(c.url || 'http://localhost:3000').replace(/\/$/, ''), cuenta: Number(c.cuenta), token };
  }
  async function cw(u, metodo, ruta, cuerpo, { v2 = false, form = null } = {}) {
    const k = chatwootDe(u);
    if (!k) throw error('La Bandeja todavía no está conectada. Kaizen la conecta desde Oficina.', 409);
    const control = new AbortController(), reloj = setTimeout(() => control.abort(), 20000);
    try {
      const r = await fetch(`${k.url}/api/${v2 ? 'v2' : 'v1'}/accounts/${k.cuenta}${ruta}`, {
        method: metodo, signal: control.signal,
        headers: form ? { api_access_token: k.token } : { api_access_token: k.token, 'Content-Type': 'application/json' },
        body: form || (cuerpo ? JSON.stringify(cuerpo) : undefined)
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        const msg = (d && (d.message || d.error || (Array.isArray(d.errors) ? d.errors.join(', ') : ''))) || '';
        throw error(r.status === 401 ? 'La conexión con la Bandeja venció. Avísale a Kaizen.' : `No se pudo (${r.status})${msg ? ': ' + String(msg).slice(0, 200) : ''}.`, 502);
      }
      return d;
    } catch (e) {
      if (e.codigo) throw e;
      throw error(e.name === 'AbortError' ? 'La Bandeja tardó demasiado en responder.' : 'No hay conexión con la Bandeja en este momento.', 502);
    } finally { clearTimeout(reloj); }
  }
  async function enCache(u, clave, fn, ms = 300000) {
    const k = u.cuenta_id + ':' + clave, x = cache.get(k);
    if (x && Date.now() - x.t < ms) return x.v;
    const v = await fn(); cache.set(k, { t: Date.now(), v }); return v;
  }
  const lista = d => Array.isArray(d) ? d : Array.isArray(d.payload) ? d.payload : (d.data && Array.isArray(d.data.payload)) ? d.data.payload : Array.isArray(d.data) ? d.data : [];
  function canalDe(ib) {
    const t = String(ib.channel_type || ''), n = String(ib.name || '').toLowerCase();
    if (/instagram/i.test(t) || /instagram/.test(n) || ib.instagram_id) return 'ig';
    if (/whatsapp/i.test(t) || /whatsapp/.test(n)) return 'wa';
    if (/facebook/i.test(t) || /messenger|facebook/.test(n)) return 'fb';
    if (/webwidget/i.test(t) || /web/.test(n)) return 'web';
    if (/email/i.test(t)) return 'mail';
    return 'web';
  }
  async function bandejas(u) { return enCache(u, 'inboxes', async () => Object.fromEntries(lista(await cw(u, 'GET', '/inboxes')).map(b => [b.id, { n: b.name, canal: canalDe(b) }]))); }
  async function agentes(u) { return enCache(u, 'agentes', async () => lista(await cw(u, 'GET', '/agents')).map(a => ({ id: a.id, n: a.available_name || a.name, correo: a.email }))); }
  function conv(x, ibs) {
    const s = (x.meta && x.meta.sender) || {}, ib = ibs[x.inbox_id] || { n: '', canal: 'web' };
    const msgs = Array.isArray(x.messages) ? x.messages : [];
    const ult = msgs[msgs.length - 1] || x.last_non_activity_message || {};
    const etiquetas = x.labels || [];
    return { id: x.id, nombre: s.name || s.phone_number || s.email || 'Sin nombre', tel: s.phone_number || '', correo: s.email || '', foto: s.thumbnail || '', contacto: s.id || null,
      canal: ib.canal, bandeja: ib.n, estado: x.status, sin_leer: x.unread_count || 0, ultimo: ult.content || ((ult.attachments || []).length ? '📎 Adjunto' : ''),
      hora: x.last_activity_at || x.timestamp || 0, asignado: (x.meta && x.meta.assignee && x.meta.assignee.id) || null, etiquetas, ia: !etiquetas.includes('humano'),
      ultimo_cliente: x.contact_last_seen_at || 0 };
  }
  ruta('GET', '/api/desk/bandeja', async (req, res, _p, url) => {
    const u = await quien(req, res); if (!u) return;
    if (!tiene(u, 'bandeja')) return json(res, 403, { error: 'No tienes la Bandeja.' });
    if (!chatwootDe(u)) return json(res, 200, { conectado: false, conversaciones: [], agentes: [] });
    const estado = ['open', 'resolved', 'pending'].includes(url.searchParams.get('estado')) ? url.searchParams.get('estado') : 'open';
    const [ibs, ag] = await Promise.all([bandejas(u), agentes(u).catch(() => [])]);
    const todas = [];
    for (let p = 1; p <= 4; p++) {
      const d = await cw(u, 'GET', `/conversations?status=${estado}&assignee_type=all&page=${p}`);
      const l = lista(d); todas.push(...l);
      if (l.length < 25) break;
    }
    json(res, 200, { conectado: true, conversaciones: todas.map(x => conv(x, ibs)), agentes: ag, mi_agente: u.chatwoot_agente || null });
  });
  ruta('GET', '/api/desk/bandeja/:id', async (req, res, [id]) => {
    const u = await quien(req, res); if (!u) return;
    if (!tiene(u, 'bandeja')) return json(res, 403, { error: 'No tienes la Bandeja.' });
    const n = Number(id);
    const [d, c] = await Promise.all([cw(u, 'GET', `/conversations/${n}/messages`), cw(u, 'GET', `/conversations/${n}`)]);
    const ibs = await bandejas(u);
    const mensajes = lista(d).filter(m => m.message_type !== 2 || m.content).map(m => ({
      id: m.id, quien: m.private ? 'n' : m.message_type === 0 ? 'c' : m.message_type === 2 ? 'a' : (m.sender && /bot/i.test(m.sender.type || m.sender_type || '')) || /bot/i.test(m.sender_type || '') ? 'i' : 'y',
      texto: m.content || '', hora: m.created_at, autor: (m.sender && (m.sender.available_name || m.sender.name)) || '',
      adjuntos: (m.attachments || []).map(a => ({ url: a.data_url, tipo: a.file_type, nombre: a.file_name || (a.data_url || '').split('/').pop() }))
    }));
    cw(u, 'POST', `/conversations/${n}/update_last_seen`).catch(() => {});
    json(res, 200, { conversacion: conv(c, ibs), mensajes });
  });
  ruta('POST', '/api/desk/bandeja/:id/enviar', async (req, res, [id]) => {
    const u = await quien(req, res); if (!u) return;
    if (!tiene(u, 'bandeja')) return json(res, 403, { error: 'No tienes la Bandeja.' });
    const f = await leerCuerpo(req), t = texto(f.texto, 4000), privado = !!f.privado;
    if (!t && !f.archivo) return json(res, 400, { error: 'Escribe el mensaje.' });
    const firma = t;
    if (f.archivo) {
      const m = String(f.archivo.datos || '').match(/^data:([^;,]*)(;[^,]*)?;base64,(.*)$/);
      if (!m) return json(res, 400, { error: 'Adjunto no válido.' });
      const buf = Buffer.from(m[3], 'base64');
      if (buf.length > MAX_ARCHIVO) return json(res, 413, { error: 'El adjunto pesa más de 16 MB.' });
      const form = new FormData();
      form.append('content', firma); form.append('message_type', 'outgoing'); form.append('private', String(privado));
      form.append('attachments[]', new Blob([buf], { type: m[1] || 'application/octet-stream' }), texto(f.archivo.nombre, 120) || 'archivo');
      await cw(u, 'POST', `/conversations/${Number(id)}/messages`, null, { form });
    } else await cw(u, 'POST', `/conversations/${Number(id)}/messages`, { content: firma, message_type: 'outgoing', private: privado });
    await auditar(u, privado ? 'nota interna' : 'respondió en la bandeja', String(id));
    json(res, 200, { ok: true });
  });
  ruta('POST', '/api/desk/bandeja/:id/estado', async (req, res, [id]) => {
    const u = await quien(req, res); if (!u) return;
    if (!tiene(u, 'bandeja')) return json(res, 403, { error: 'No tienes la Bandeja.' });
    const f = await leerCuerpo(req), estado = f.estado === 'resolved' ? 'resolved' : 'open';
    await cw(u, 'POST', `/conversations/${Number(id)}/toggle_status`, { status: estado });
    json(res, 200, { ok: true });
  });
  ruta('POST', '/api/desk/bandeja/:id/asignar', async (req, res, [id]) => {
    const u = await quien(req, res); if (!u) return;
    if (!tiene(u, 'bandeja')) return json(res, 403, { error: 'No tienes la Bandeja.' });
    const f = await leerCuerpo(req);
    await cw(u, 'POST', `/conversations/${Number(id)}/assignments`, { assignee_id: f.agente ? Number(f.agente) : null });
    json(res, 200, { ok: true });
  });
  // IA encendida o apagada en una conversación: se marca con la etiqueta «humano» (el flujo de n8n no responde si la tiene).
  ruta('POST', '/api/desk/bandeja/:id/ia', async (req, res, [id]) => {
    const u = await quien(req, res); if (!u) return;
    if (!tiene(u, 'bandeja')) return json(res, 403, { error: 'No tienes la Bandeja.' });
    const f = await leerCuerpo(req), n = Number(id);
    const actual = lista(await cw(u, 'GET', `/conversations/${n}/labels`)).map(String);
    const etiquetas = f.encendida ? actual.filter(x => x !== 'humano') : [...new Set([...actual, 'humano'])];
    await cw(u, 'POST', `/conversations/${n}/labels`, { labels: etiquetas });
    json(res, 200, { ok: true, ia: !etiquetas.includes('humano') });
  });
  ruta('POST', '/api/desk/bandeja-contacto/:id', async (req, res, [id]) => {
    const u = await quien(req, res); if (!u) return;
    if (!tiene(u, 'bandeja') && !tiene(u, 'clientes')) return json(res, 403, { error: 'No tienes permiso.' });
    const f = await leerCuerpo(req), cuerpo = {};
    if (f.nombre) cuerpo.name = texto(f.nombre, 120);
    if (f.correo !== undefined) cuerpo.email = texto(f.correo, 160) || undefined;
    if (f.tel !== undefined && /^\+\d{6,16}$/.test(String(f.tel).replace(/\s/g, ''))) cuerpo.phone_number = String(f.tel).replace(/\s/g, '');
    await cw(u, 'PUT', `/contacts/${Number(id)}`, cuerpo);
    json(res, 200, { ok: true });
  });

  // Métricas del gerente (de Chatwoot). Si Chatwoot no las da, se devuelve vacío y la pantalla lo dice.
  ruta('GET', '/api/desk/metricas', async (req, res, _p, url) => {
    const u = await quien(req, res); if (!u) return;
    if (!tiene(u, 'gerente') && !tiene(u, 'reportes')) return json(res, 403, { error: 'No tienes permiso.' });
    if (!chatwootDe(u)) return json(res, 200, { conectado: false });
    const hasta = Math.floor(Date.now() / 1000), dias = Math.min(366, Math.max(1, Number(url.searchParams.get('dias')) || 30)), desde = hasta - dias * 86400;
    const resumen = async (tipo, id) => cw(u, 'GET', `/reports/summary?type=${tipo}${id ? '&id=' + id : ''}&since=${desde}&until=${hasta}`, null, { v2: true }).catch(() => null);
    const cuenta = await resumen('account');
    const filas = (await pool.query('SELECT id, nombre, rol, chatwoot_agente FROM desk_usuarios WHERE cuenta_id = $1 AND chatwoot_agente IS NOT NULL AND activo', [u.cuenta_id])).rows;
    const porAgente = [];
    for (const x of filas) { const r = await resumen('agent', x.chatwoot_agente); porAgente.push({ id: x.id, n: x.nombre, rol: x.rol, r }); }
    json(res, 200, { conectado: true, dias, cuenta, agentes: porAgente });
  });

  // ---------- IA del negocio ----------
  ruta('POST', '/api/desk/ia', async (req, res) => {
    const u = await quien(req, res); if (!u) return;
    if (!u.ia) return json(res, 403, { error: 'Tu gerente no te activó la IA.' });
    if (u.cuenta_estado === 'pausada') return json(res, 403, { error: 'El servicio está en pausa: la IA no responde mientras tanto.' });
    const f = await leerCuerpo(req), a = await ajustesDe(u.cuenta_id);
    const parte = texto(f.parte, 30) || 'general', pregunta = texto(f.pregunta, 4000), contexto = texto(f.contexto, 30000);
    if (!pregunta) return json(res, 400, { error: 'Escribe la pregunta.' });
    const cfgIa = (await pool.query("SELECT datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'config' AND id = 'ia'", [u.cuenta_id])).rows[0];
    const ia = (cfgIa && cfgIa.datos.valor) || {};
    if (ia.general === false) return json(res, 403, { error: 'La IA está apagada para esta empresa (IA del negocio).' });
    if (parte !== 'general' && ia.mods && ia.mods[parte] === false) return json(res, 403, { error: 'La IA está apagada en esta parte.' });
    const entrenamiento = texto((ia.notas || {})[parte], 8000), documentos = await textoEntrenamiento(u.cuenta_id, parte);
    // Lo que la empresa ya le enseñó a su IA en el panel clásico (prompt, memoria 👍/👎 y archivos) también vale en el Desk (PEX, 3 dic).
    const aprendido = ctx.contextoAprendido ? await ctx.contextoAprendido(u.cuenta_id, a, (Array.isArray(f.historial) ? f.historial.slice(-2).map(m => texto(m.t, 500)).join(' ') + ' ' : '') + pregunta).catch(() => '') : '';
    const sistema = [ctx.bloqueMaestro ? ctx.bloqueMaestro(a) : '',
      `Eres la IA de la parte «${parte}» de Zentralia Desk, el panel de la empresa ${u.nombre_empresa}. Respondes en español sencillo, breve y práctico, a ${u.nombre} (${u.cargo || u.rol}).`,
      'Usa SOLO los datos que te pasan; si algo no está, dilo. No inventes cifras. Si es un tema de impuestos o legal, aclara que es orientativo y que lo confirme el contador.',
      a.prompt_base ? 'Sobre el negocio:\n' + texto(a.prompt_base, 12000) : '',
      aprendido ? 'Lo que la empresa le enseñó a su IA (entrenamiento):\n' + aprendido : '',
      entrenamiento ? 'Instrucciones del gerente para esta parte:\n' + entrenamiento : '',
      documentos ? 'Documentos del negocio para esta parte (úsalos para responder):' + documentos : '',
      contexto ? 'Datos actuales del panel:\n' + contexto : ''].filter(Boolean).join('\n\n');
    const historial = Array.isArray(f.historial) ? f.historial.slice(-20).map(m => ({ role: m.r === 'ia' ? 'assistant' : 'user', content: texto(m.t, 3000) })) : [];
    const r = await llamarIA(a, sistema, [...historial, { role: 'user', content: pregunta }], false);
    await pool.query('INSERT INTO desk_ia_uso (cuenta_id, usuario_id, parte) VALUES ($1, $2, $3)', [u.cuenta_id, u.id, parte]);
    json(res, 200, { ok: true, texto: r.texto });
  });
  ruta('POST', '/api/desk/ia/imagen', async (req, res) => {
    const u = await quien(req, res); if (!u) return;
    if (!u.ia) return json(res, 403, { error: 'Tu gerente no te activó la IA.' });
    const f = await leerCuerpo(req), a = await ajustesDe(u.cuenta_id), clave = descifrar(a.ia_clave);
    const descripcion = texto(f.descripcion, 600);
    if (!descripcion) return json(res, 400, { error: 'Describe la foto que quieres.' });
    if (!clave) return json(res, 409, { error: 'La IA todavía no está conectada. Kaizen la conecta desde Oficina.' });
    const control = new AbortController(), reloj = setTimeout(() => control.abort(), 120000);
    try {
      const r = await fetch(OPENROUTER, { method: 'POST', signal: control.signal, headers: { Authorization: 'Bearer ' + clave, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: MODELO_IMAGEN, modalities: ['image', 'text'], messages: [{ role: 'user', content: 'Foto de producto para catálogo, cuadrada, fondo limpio, luz natural, sin texto ni marcas de agua: ' + descripcion }] }) });
      const d = await r.json().catch(() => ({}));
      const msg = d.choices && d.choices[0] && d.choices[0].message;
      const img = msg && Array.isArray(msg.images) && msg.images[0] && msg.images[0].image_url && msg.images[0].image_url.url;
      if (!r.ok || !img) return json(res, 502, { error: 'La IA no pudo crear la imagen' + (d.error && d.error.message ? ': ' + String(d.error.message).slice(0, 160) : '.') });
      await pool.query('INSERT INTO desk_ia_uso (cuenta_id, usuario_id, parte) VALUES ($1, $2, $3)', [u.cuenta_id, u.id, 'imagen']);
      json(res, 200, { ok: true, imagen: img });
    } catch (e) { json(res, 502, { error: 'La IA tardó demasiado. Intenta de nuevo.' }); } finally { clearTimeout(reloj); }
  });

  // ---------- Fiscal: credenciales del proveedor autorizado (cifradas). La conexión la activa Kaizen. ----------
  ruta('POST', '/api/desk/fiscal', async (req, res) => {
    const u = await quien(req, res); if (!u) return;
    if (!esGerente(u) && !tiene(u, 'impuestos')) return json(res, 403, { error: 'No tienes permiso.' });
    const f = await leerCuerpo(req), cfg = { ...(u.desk_config || {}) };
    const antes = cfg.fiscal || {};
    cfg.fiscal = { proveedor: texto(f.proveedor, 80), usuario_enc: f.usuario ? cifrar(texto(f.usuario, 120)) : antes.usuario_enc || '',
      clave_enc: f.clave ? cifrar(String(f.clave).slice(0, 200)) : antes.clave_enc || '', serie: texto(f.serie, 10), guardado: new Date().toISOString() };
    await pool.query('UPDATE cuentas SET desk_config = $2 WHERE id = $1', [u.cuenta_id, cfg]);
    await auditar(u, 'guardó datos de facturación electrónica', cfg.fiscal.proveedor);
    json(res, 200, { ok: true });
  });

  // ---------- Kaizen (Oficina) ----------
  // Encender o apagar el Desk, elegir el modelo de negocio y conectar la Bandeja (Chatwoot). La primera vez carga el catálogo base del modelo.
  async function configurar(c, d) {
    const cfg = { ...(c.desk_config || {}) };
    const M = await modelos();
    if (d.modelo !== undefined) cfg.modelo = M[d.modelo] ? d.modelo : 'otro';
    if (d.programas && typeof d.programas === 'object') cfg.programas = Object.fromEntries(Object.keys(PROGRAMAS).map(k => [k, typeof d.programas[k] === 'boolean' ? d.programas[k] : programasDe(cfg)[k]]));
    if (d.chatwoot && typeof d.chatwoot === 'object') {
      const antes = cfg.chatwoot || {};
      cfg.chatwoot = { url: texto(d.chatwoot.url, 200) || antes.url || 'http://localhost:3000', cuenta: Number(d.chatwoot.cuenta) || antes.cuenta || 0,
        token_enc: d.chatwoot.token ? cifrar(String(d.chatwoot.token).trim()) : (d.chatwoot.token === '' ? '' : antes.token_enc || '') };
    }
    await pool.query('UPDATE cuentas SET desk = $2, desk_config = $3 WHERE id = $1', [c.id, d.activo === undefined ? c.desk : !!d.activo, cfg]);
    for (const k of cache.keys()) if (k.startsWith(c.id + ':')) cache.delete(k);
    if (d.activo) { await duenoDe(c); await sembrar(c.id, cfg.modelo || 'otro', !!d.cargarBase); }
    if (d.activo === false) await pool.query('DELETE FROM desk_sesiones WHERE usuario_id IN (SELECT id FROM desk_usuarios WHERE cuenta_id = $1)', [c.id]);
  }
  // Carga el catálogo base del modelo. La primera vez, todo; con «faltantes», solo las categorías y productos que no estén (por nombre).
  async function sembrar(cuentaId, modelo, faltantes) {
    const M = await modelos(), m = M[modelo] || M.otro;
    const hay = (await pool.query("SELECT count(*)::int AS n FROM desk_datos WHERE cuenta_id = $1 AND coleccion IN ('productos', 'categorias')", [cuentaId])).rows[0].n;
    if (hay && !faltantes) return 0;
    const ya = (await pool.query("SELECT coleccion, id, datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion IN ('productos', 'categorias')", [cuentaId])).rows;
    const catYa = new Set(ya.filter(x => x.coleccion === 'categorias').map(x => String(x.datos.n || '').toLowerCase()));
    const prodYa = new Set(ya.filter(x => x.coleccion === 'productos').map(x => String(x.datos.n || '').toLowerCase()));
    const codYa = new Set(ya.filter(x => x.coleccion === 'productos').map(x => x.id));
    let nuevos = 0;
    const poner = (col, id, datos) => pool.query('INSERT INTO desk_datos (cuenta_id, coleccion, id, datos) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING', [cuentaId, col, id, datos]);
    for (const c of m.categorias || []) if (!catYa.has(String(c.n).toLowerCase())) { await poner('categorias', 'cat-' + c.p + '-' + crypto.randomBytes(2).toString('hex'), c); nuevos++; }
    const n = {};
    for (const p of m.productos || []) {
      if (prodYa.has(String(p.n).toLowerCase())) continue;
      const cat = (m.categorias || []).find(c => c.n === p.cat) || (m.categorias || [])[0] || { n: 'Productos', p: 'P', ico: '📦' };
      let cod;
      do { n[cat.p] = (n[cat.p] || 0) + 1; cod = `${cat.p}-${String(n[cat.p]).padStart(3, '0')}`; } while (codYa.has(cod));
      codYa.add(cod); nuevos++;
      await poner('productos', cod, { cod, n: p.n, cat: cat.n, tipoVenta: p.tipoVenta, stock: p.tipoVenta === 'Servicio' ? null : 0, min: p.tipoVenta === 'Servicio' ? null : 0, costo: 0, precio: 0, ingreso: new Date().toISOString().slice(0, 10), vence: '', foto: cat.ico, base: true });
    }
    return nuevos;
  }
  async function estadoInterno(c) {
    const cfg = c.desk_config || {}, cw = cfg.chatwoot || {};
    const n = (await pool.query('SELECT count(*)::int AS n FROM desk_usuarios WHERE cuenta_id = $1 AND NOT oculto AND activo', [c.id])).rows[0].n;
    const ia = (await pool.query("SELECT count(*)::int AS n FROM desk_ia_uso WHERE cuenta_id = $1 AND creado > date_trunc('month', now())", [c.id])).rows[0].n;
    return { activo: !!c.desk, modelo: cfg.modelo || 'otro', modelos: Object.fromEntries(Object.entries(await modelos()).map(([k, v]) => [k, v.n])),
      chatwoot: { url: cw.url || '', cuenta: cw.cuenta || 0, conectado: !!(cw.cuenta && cw.token_enc) }, usuarios: n, ia_usos_mes: ia,
      programas: programasDe(cfg), programas_nombres: Object.fromEntries(Object.entries(PROGRAMAS).map(([k, v]) => [k, v.n])),
      video_ia: { conectado: !!(cfg.video_ia && cfg.video_ia.clave_enc), modelo: (cfg.video_ia && cfg.video_ia.modelo) || '' } };
  }
  // ---------- Entrar sin contraseña (enlace de un solo uso, 2 minutos) ----------
  // como = { tipo: 'kaizen' } → el Programador de Kaizen (oculto, ve todo, también la pantalla de entrenamiento).
  // como = { tipo: 'correo', usuario, nombre, gerente } → una persona del panel de correo de esa empresa (botón «Zentralia Desk»).
  const hashT = t => crypto.createHash('sha256').update(String(t)).digest('hex');
  async function crearEntrada(c, como = {}) {
    if (!c.desk) throw error('Zentralia Desk no está encendido para esta empresa.');
    let u;
    if (como.tipo === 'correo') {
      const quien = String(como.usuario || '').toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 40);
      if (!quien) throw error('Falta el usuario.');
      const usuario = (c.usuario + '.' + quien).slice(0, 60);
      u = (await pool.query('SELECT * FROM desk_usuarios WHERE usuario = $1', [usuario])).rows[0];
      if (u && u.cuenta_id !== c.id) throw error('Ese usuario ya existe en otra empresa.');
      if (!u) {
        const rol = como.gerente ? 'gerente' : 'crm';
        u = (await pool.query(`INSERT INTO desk_usuarios (cuenta_id, usuario, nombre, cargo, rol, mods, color, origen) VALUES ($1, $2, $3, $4, $5, $6, '#0e7490', 'correo') RETURNING *`,
          [c.id, usuario, texto(como.nombre, 80) || quien, como.gerente ? 'Gerente' : 'Equipo', rol, JSON.stringify(ROLES[rol])])).rows[0];
      }
      if (!u.activo) throw error('Tu usuario del Desk está desactivado. Pídele ayuda a tu gerente.');
    } else {
      const usuario = ('kaizen.' + c.usuario).slice(0, 60);
      u = (await pool.query('SELECT * FROM desk_usuarios WHERE usuario = $1', [usuario])).rows[0];
      if (!u) u = (await pool.query(`INSERT INTO desk_usuarios (cuenta_id, usuario, nombre, cargo, rol, mods, oculto, color, origen) VALUES ($1, $2, 'Kaizen IA (Programador)', 'Soporte', 'gerente', $3, TRUE, '#0f172a', 'kaizen') RETURNING *`,
        [c.id, usuario, JSON.stringify(MODULOS)])).rows[0];
      else await pool.query('UPDATE desk_usuarios SET activo = TRUE, oculto = TRUE WHERE id = $1', [u.id]);
    }
    const token = crypto.randomBytes(32).toString('base64url');
    await pool.query('DELETE FROM desk_entradas WHERE expira < now()');
    await pool.query('INSERT INTO desk_entradas (token_hash, usuario_id, con_clasico, expira) VALUES ($1, $2, $3, now() + interval \'2 minutes\')', [hashT(token), u.id, como.tipo !== 'correo']);
    await auditar(u, 'entrada_sin_clave', como.tipo === 'correo' ? 'desde el panel de correo' : 'Kaizen desde Oficina');
    return token;
  }
  // Usa el enlace (una sola vez). Devuelve el usuario o null. Pone la sesión del Desk y, para Kaizen, también la del panel de siempre.
  async function usarEntrada(token, res, crearSesionClasica) {
    const fila = (await pool.query('DELETE FROM desk_entradas WHERE token_hash = $1 AND expira > now() RETURNING usuario_id, con_clasico', [hashT(token || '')])).rows[0];
    if (!fila) return null;
    const u = (await pool.query('SELECT u.*, c.desk, c.activa AS cuenta_activa FROM desk_usuarios u JOIN cuentas c ON c.id = u.cuenta_id WHERE u.id = $1', [fila.usuario_id])).rows[0];
    if (!u || !u.activo || !u.desk || !u.cuenta_activa) return null;
    await crearSesion(res, u.id);
    if (fila.con_clasico && crearSesionClasica) await crearSesionClasica(res, u.cuenta_id);
    await pool.query('UPDATE desk_usuarios SET visto = now() WHERE id = $1', [u.id]);
    return u;
  }
  // Descargar todo lo que se le enseñó a la IA (instrucciones, documentos con su archivo, memoria y chats de prueba).
  ruta('GET', '/api/desk/ia/respaldo', async (req, res) => {
    const u = await quien(req, res); if (!u) return;
    if (!u.es_dueno && !u.oculto) return json(res, 403, { error: 'Solo el dueño de la cuenta (o Kaizen) descarga el entrenamiento.' });
    const datos = await ctx.respaldoIA(u.cuenta_id);
    await auditar(u, 'descargar_entrenamiento', datos.archivos.length + ' documento(s)');
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="entrenamiento-${u.cuenta_usuario || 'empresa'}-${new Date().toISOString().slice(0, 10)}.json"`, 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(datos, null, 1));
  });
  // Usuario de mantenimiento de Kaizen (oculto en Equipo, ve todo).
  async function mantenimiento(c, usuario, clave) {
    if (!/^[a-z0-9._-]{3,60}$/.test(usuario)) throw error('Usuario no válido.');
    if (String(clave).length < 10) throw error('La contraseña de mantenimiento debe tener al menos 10 caracteres.');
    const existe = (await pool.query('SELECT * FROM desk_usuarios WHERE usuario = $1', [usuario])).rows[0];
    if (existe && (existe.cuenta_id !== c.id || !existe.oculto)) throw error('Ese usuario ya existe.');
    if (existe) await pool.query('UPDATE desk_usuarios SET clave_hash = $2, activo = TRUE WHERE id = $1', [existe.id, hashClave(clave)]);
    else await pool.query(`INSERT INTO desk_usuarios (cuenta_id, usuario, nombre, cargo, rol, mods, oculto, clave_hash, color) VALUES ($1, $2, 'Kaizen · mantenimiento', 'Soporte', 'gerente', $3, TRUE, $4, '#0f172a')`,
      [c.id, usuario, JSON.stringify(MODULOS), hashClave(clave)]);
  }

  // Modelos de negocio desde Oficina: ver todos, crear o ampliar, borrar (los de fábrica vuelven a su versión original).
  async function guardarModelo(d) {
    const nombre = texto(d.n, 60);
    if (!nombre) throw error('Escribe el nombre del modelo.');
    let clave = texto(d.clave, 40).toLowerCase();
    if (!clave) clave = nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'modelo';
    if (!/^[a-z0-9-]{2,40}$/.test(clave)) throw error('Clave no válida.');
    const OPC = ['catalogo', 'ventas', 'inventario', 'compras', 'gastos', 'impuestos'];
    const categorias = (Array.isArray(d.categorias) ? d.categorias : []).slice(0, 60).map(c => ({ n: texto(c.n, 40), p: texto(c.p, 3).toUpperCase(), ico: texto(c.ico, 8) || '📦', c1: /^#[0-9a-f]{6}$/i.test(c.c1 || '') ? c.c1 : '#38bdf8', c2: /^#[0-9a-f]{6}$/i.test(c.c2 || '') ? c.c2 : '#0e7490', subs: texto(c.subs, 300) })).filter(c => c.n && c.p);
    if (!categorias.length) throw error('Agrega al menos una categoría con su letra.');
    const productos = (Array.isArray(d.productos) ? d.productos : []).slice(0, 2000).map(p => ({ n: texto(p.n, 80), cat: texto(p.cat, 40), tipoVenta: ['Por unidad', 'Por kilo', 'Por mayor', 'Por menor', 'Servicio'].includes(p.tipoVenta) ? p.tipoVenta : 'Por unidad' })).filter(p => p.n);
    const datos = { n: nombre, d: texto(d.d, 120), mods: (Array.isArray(d.mods) ? d.mods : OPC).filter(m => OPC.includes(m)), categorias, productos };
    await pool.query('INSERT INTO desk_modelos (clave, datos, actualizado) VALUES ($1, $2, now()) ON CONFLICT (clave) DO UPDATE SET datos = EXCLUDED.datos, actualizado = now()', [clave, datos]);
    propios = null;
    return clave;
  }
  async function borrarModelo(clave) {
    if (clave === 'otro' && !BASE.otro) throw error('No se puede borrar.');
    const usado = (await pool.query("SELECT count(*)::int AS n FROM cuentas WHERE desk_config->>'modelo' = $1", [clave])).rows[0].n;
    if (usado && !BASE[clave]) throw error('Ese modelo lo usa ' + usado + ' empresa(s). Cámbiales el modelo antes de borrarlo.');
    await pool.query('DELETE FROM desk_modelos WHERE clave = $1', [clave]);
    propios = null;
  }

  // ---------- Documentos para entrenar la IA de cada parte ----------
  const PARTES_IA = ['general', 'bandeja', 'clientes', 'agenda', 'ventas', 'inventario', 'compras', 'gastos', 'impuestos', 'reportes'];
  ruta('GET', '/api/desk/ia/docs', async (req, res) => {
    const u = await quien(req, res); if (!u) return;
    const r = await pool.query('SELECT id, parte, nombre, archivo_id, estado, length(texto) AS largo, creado FROM desk_ia_docs WHERE cuenta_id = $1 ORDER BY id', [u.cuenta_id]);
    json(res, 200, { docs: r.rows });
  });
  ruta('POST', '/api/desk/ia/docs', async (req, res) => {
    const u = await quien(req, res); if (!u) return;
    if (!esGerente(u)) return json(res, 403, { error: 'Solo el gerente entrena la IA.' });
    const f = await leerCuerpo(req), parte = texto(f.parte, 20);
    if (!PARTES_IA.includes(parte)) return json(res, 400, { error: 'Parte no válida.' });
    const m = String(f.datos || '').match(/^data:([^;,]*)(;[^,]*)?;base64,(.*)$/);
    if (!m) return json(res, 400, { error: 'Archivo no válido.' });
    const buf = Buffer.from(m[3], 'base64');
    if (buf.length > MAX_ARCHIVO) return json(res, 413, { error: 'El archivo pesa más de 16 MB.' });
    const nombre = texto(f.nombre, 160) || 'documento';
    const leido = await leerArchivo(nombre, m[1], m[3]).catch(() => ({ texto: '', motivo: 'No se pudo leer.' }));
    const t = String(leido.texto || '').replace(/\u0000/g, '').slice(0, 400000);
    const estado = t.trim().length > 20 ? 'Leído' : (leido.necesitaIA ? 'Sin texto: es foto o escaneado (súbelo como PDF con texto, Word o Excel)' : (leido.motivo || 'Sin texto'));
    const id = nuevoId();
    await pool.query('INSERT INTO desk_archivos (id, cuenta_id, ambito, nombre, tipo, tamano, datos, subido_por) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)', [id, u.cuenta_id, 'ia:' + parte, nombre, m[1] || 'application/octet-stream', buf.length, buf, u.id]);
    const r = await pool.query('INSERT INTO desk_ia_docs (cuenta_id, parte, nombre, archivo_id, texto, estado) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id', [u.cuenta_id, parte, nombre, id, t, estado]);
    await auditar(u, 'entrenó la IA de ' + parte, nombre);
    json(res, 200, { ok: true, id: r.rows[0].id, estado, largo: t.length });
  });
  ruta('DELETE', '/api/desk/ia/docs/:id', async (req, res, [id]) => {
    const u = await quien(req, res); if (!u) return;
    if (!esGerente(u)) return json(res, 403, { error: 'Solo el gerente entrena la IA.' });
    const d = (await pool.query('DELETE FROM desk_ia_docs WHERE id = $1 AND cuenta_id = $2 RETURNING archivo_id', [Number(id), u.cuenta_id])).rows[0];
    if (d && d.archivo_id) await pool.query('DELETE FROM desk_archivos WHERE id = $1 AND cuenta_id = $2', [d.archivo_id, u.cuenta_id]);
    json(res, 200, { ok: true });
  });
  async function textoEntrenamiento(cuentaId, parte, max = 40000) {
    const r = await pool.query("SELECT parte, nombre, texto FROM desk_ia_docs WHERE cuenta_id = $1 AND parte = ANY($2) AND texto <> '' ORDER BY (parte = $3) DESC, id DESC", [cuentaId, [parte, 'general'], parte]);
    let sal = '';
    for (const d of r.rows) { const t = `\n--- ${d.nombre} (${d.parte}) ---\n${d.texto}`; if (sal.length + t.length > max) { sal += t.slice(0, Math.max(0, max - sal.length)); break; } sal += t; }
    return sal;
  }

  // ---------- Avisos de la mañana (la IA trabaja sola) ----------
  const zonaDe = cfgEmp => (cfgEmp && cfgEmp.zona) || process.env.PANEL_CLIENTE_ZONA || 'America/Lima';
  function ahoraEn(zona) {
    let p;
    try { p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value])); }
    catch (e) { return ahoraEn('America/Lima'); }
    return { fecha: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` };
  }
  const masDias = (f, n) => { const d = new Date(f + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const din = n => 'US$ ' + num(n).toFixed(2);
  // Lo que ve cada parte, calculado en el servidor con los datos de la empresa.
  async function datosPara(cuentaId, parte, hoy) {
    const filas = (await pool.query("SELECT coleccion, datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion IN ('productos', 'citas', 'gastos', 'compras', 'nomina', 'ventas', 'cotizaciones', 'clientes', 'config')", [cuentaId])).rows;
    const D = {}; for (const f of filas) (D[f.coleccion] = D[f.coleccion] || []).push(f.datos);
    const lin = [];
    const mes = hoy.slice(0, 7);
    if (parte === 'inventario' || parte === 'general') {
      const p = (D.productos || []).filter(x => x.stock !== null && x.stock !== undefined);
      const bajo = p.filter(x => num(x.stock) < num(x.min)), vence = p.filter(x => x.vence && num(x.stock) > 0 && x.vence <= masDias(hoy, 7));
      lin.push(`Inventario: ${bajo.length} por reponer${bajo.length ? ' (' + bajo.slice(0, 15).map(x => `${x.n}: quedan ${num(x.stock)}, mínimo ${num(x.min)}`).join('; ') + ')' : ''}. ${vence.length} vencen en 7 días${vence.length ? ' (' + vence.slice(0, 15).map(x => `${x.n} ${x.vence}`).join('; ') + ')' : ''}.`);
    }
    if (parte === 'agenda' || parte === 'general') {
      const c = (D.citas || []).filter(x => x.f === hoy).sort((a, b) => String(a.t).localeCompare(b.t));
      lin.push(`Citas de hoy: ${c.length}${c.length ? ' — ' + c.map(x => `${x.t} ${x.txt}`).join('; ') : ''}.`);
    }
    if (parte === 'gastos' || parte === 'general') {
      const dia = Number(hoy.slice(8, 10));
      const g = (D.gastos || []).filter(x => (x.recurrente ? (x.desde || '0000-00') <= mes && (!x.hasta || x.hasta >= mes) : x.mes === mes) && !(x.pagados || {})[mes] && num(x.dia) >= dia && num(x.dia) <= dia + 7);
      const c = (D.compras || []).filter(x => !x.pagada && x.pagoF && x.pagoF <= masDias(hoy, 7));
      const n = (D.nomina || []).filter(w => { const dias = (String(w.dia || '').match(/\d+/g) || []).map(Number); return dias.some(d => d >= dia && d <= dia + 7 && !(w.pagos || []).some(p => p.periodo === `${mes}-${String(d).padStart(2, '0')}`)); });
      lin.push(`Pagos de los próximos 7 días: gastos ${g.map(x => `${x.n} ${din(x.m)} (día ${x.dia})`).join('; ') || 'ninguno'}; proveedores ${c.map(x => `${x.prov} ${din(x.total)} (${x.pagoF})`).join('; ') || 'ninguno'}; nómina ${n.map(w => `${w.n} (día ${w.dia})`).join('; ') || 'ninguno'}.`);
    }
    if (parte === 'ventas' || parte === 'general') {
      const ayer = masDias(hoy, -1);
      const cob = d => (D.ventas || []).reduce((t, v) => t + (v.pagos || []).filter(p => String(p.f || '').startsWith(d)).reduce((s, p) => s + num(p.monto), 0), 0);
      const saldo = (D.ventas || []).reduce((t, v) => t + Math.max(0, num(v.total) - (v.pagos || []).reduce((s, p) => s + num(p.monto), 0)), 0);
      const abiertas = (D.cotizaciones || []).filter(x => !['Aceptada', 'Rechazada'].includes(x.estado));
      lin.push(`Ventas: cobrado ayer ${din(cob(ayer))}, en el mes ${din(cob(mes))}; por cobrar ${din(saldo)}; ${abiertas.length} cotizaciones abiertas${abiertas.length ? ' (' + abiertas.slice(0, 10).map(x => `${x.n} ${x.cli} ${din(x.total)}`).join('; ') + ')' : ''}.`);
    }
    if (parte === 'clientes' || parte === 'general') {
      const cl = D.clientes || [], ayer = masDias(hoy, -1);
      lin.push(`Clientes: ${cl.length} en total; nuevos ayer ${cl.filter(x => String(x.creado || '').startsWith(ayer)).length}; en etapa 1 o 2 (interesados/cotización): ${cl.filter(x => [1, 2].includes(Number(x.etapa))).slice(0, 15).map(x => x.n).join(', ') || 'ninguno'}.`);
    }
    return lin.join('\n');
  }
  const TITULO_TAREA = { inventario: '📦 Inventario de hoy', agenda: '🗓️ Tus citas de hoy', gastos: '💵 Pagos de la semana', ventas: '🧾 Ventas y cobros', clientes: '👥 Seguimiento de clientes', general: '🧠 Resumen de la mañana' };
  async function hacerAviso(c, parte, fecha) {
    const datos = await datosPara(c.id, parte, fecha);
    const a = await ajustesDe(c.id), iaCfg = ((await pool.query("SELECT datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'config' AND id = 'ia'", [c.id])).rows[0] || { datos: {} }).datos.valor || {};
    let t = datos;
    if (descifrar(a.ia_clave) && iaCfg.general !== false) {
      const instr = texto((iaCfg.notas || {})[parte], 4000);
      const r = await llamarIA(a, `Eres la IA de ${c.nombre_empresa}. Escribe un aviso de la mañana en español sencillo, en 3 a 6 viñetas cortas, con lo más importante primero y qué hacer hoy. Usa solo estos datos; no inventes.${instr ? '\nInstrucciones del gerente: ' + instr : ''}`, [{ role: 'user', content: datos }], false);
      if (r.texto && !/^(Todavía no hay IA|La clave de IA|La IA no respondió|La IA tardó)/.test(r.texto)) { t = r.texto; await pool.query('INSERT INTO desk_ia_uso (cuenta_id, parte) VALUES ($1, $2)', [c.id, 'tarea:' + parte]); }
    }
    await pool.query(`INSERT INTO desk_avisos (cuenta_id, parte, fecha, titulo, texto) VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (cuenta_id, parte, fecha) DO UPDATE SET texto = EXCLUDED.texto, titulo = EXCLUDED.titulo, leido_por = '[]'::jsonb, creado = now()`, [c.id, parte, fecha, TITULO_TAREA[parte], texto(t, 6000)]);
  }
  let revisandoTareas = false;
  async function revisarTareas() {
    if (revisandoTareas) return; revisandoTareas = true;
    try {
      const filas = (await pool.query(`SELECT c.id, c.nombre_empresa, d.datos->'valor' AS ia, (SELECT datos->'valor' FROM desk_datos WHERE cuenta_id = c.id AND coleccion = 'config' AND id = 'empresa') AS emp
        FROM cuentas c JOIN desk_datos d ON d.cuenta_id = c.id AND d.coleccion = 'config' AND d.id = 'ia' WHERE c.desk AND c.activa AND NOT c.suspendida AND COALESCE(c.estado, 'activa') <> 'pausada'`)).rows;
      for (const c of filas) {
        const tareas = (c.ia && c.ia.tareas) || {}, ahora = ahoraEn(zonaDe(c.emp));
        for (const parte of PARTES_TAREA) {
          const t = tareas[parte]; if (!t || !t.activa) continue;
          if (ahora.hora < (t.hora || '08:00')) continue;
          const ya = (await pool.query('SELECT 1 FROM desk_avisos WHERE cuenta_id = $1 AND parte = $2 AND fecha = $3', [c.id, parte, ahora.fecha])).rows.length;
          if (!ya) await hacerAviso(c, parte, ahora.fecha).catch(e => console.error('[desk] aviso', c.id, parte, e.message));
        }
      }
    } catch (e) { if (!/does not exist/.test(e.message)) console.error('[desk] tareas:', e.message); }
    finally { revisandoTareas = false; }
  }
  if (process.env.PANEL_CLIENTE_SIN_TAREAS !== '1') { setTimeout(revisarTareas, 20000); setInterval(revisarTareas, 5 * 60 * 1000).unref(); }
  const MODS_TAREA = { inventario: ['inventario'], agenda: ['agenda'], gastos: ['gastos'], ventas: ['ventas'], clientes: ['clientes'], general: ['gerente'] };
  ruta('GET', '/api/desk/avisos-ia', async (req, res) => {
    const u = await quien(req, res); if (!u) return;
    const r = await pool.query("SELECT id, parte, fecha, titulo, texto, leido_por, creado FROM desk_avisos WHERE cuenta_id = $1 AND creado > now() - interval '7 days' ORDER BY id DESC LIMIT 30", [u.cuenta_id]);
    json(res, 200, { avisos: r.rows.filter(a => algunMod(u, MODS_TAREA[a.parte] || ['gerente'])).map(a => ({ ...a, leido: (a.leido_por || []).includes(u.id), leido_por: undefined })) });
  });
  ruta('POST', '/api/desk/avisos-ia/:id/leido', async (req, res, [id]) => {
    const u = await quien(req, res); if (!u) return;
    await pool.query("UPDATE desk_avisos SET leido_por = leido_por || to_jsonb($3::int) WHERE id = $1 AND cuenta_id = $2 AND NOT leido_por @> to_jsonb($3::int)", [Number(id), u.cuenta_id, u.id]);
    json(res, 200, { ok: true });
  });
  ruta('POST', '/api/desk/ia/tarea-ahora', async (req, res) => {
    const u = await quien(req, res); if (!u) return;
    if (!esGerente(u)) return json(res, 403, { error: 'Solo el gerente.' });
    const f = await leerCuerpo(req), parte = texto(f.parte, 20);
    if (!PARTES_TAREA.includes(parte)) return json(res, 400, { error: 'Parte no válida.' });
    const emp = ((await pool.query("SELECT datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'config' AND id = 'empresa'", [u.cuenta_id])).rows[0] || { datos: {} }).datos.valor;
    await hacerAviso({ id: u.cuenta_id, nombre_empresa: u.nombre_empresa }, parte, ahoraEn(zonaDe(emp)).fecha);
    json(res, 200, { ok: true });
  });

  // ---------- Encuestas de satisfacción (página pública, sin sesión) ----------
  const envios = new Map();
  ruta('GET', '/api/encuesta/:usuario', async (req, res, [usuario]) => {
    const c = (await pool.query('SELECT id, nombre_empresa, desk FROM cuentas WHERE usuario = $1 AND activa AND NOT suspendida', [texto(decodeURIComponent(usuario), 60).toLowerCase()])).rows[0];
    if (!c || !c.desk) return json(res, 404, { error: 'Encuesta no disponible.' });
    const emp = ((await pool.query("SELECT datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'config' AND id = 'empresa'", [c.id])).rows[0] || { datos: {} }).datos.valor || {};
    const a = await ajustesDe(c.id);
    json(res, 200, { empresa: emp.nombre || c.nombre_empresa, logo: a.logo || '' });
  });
  ruta('POST', '/api/encuesta/:usuario', async (req, res, [usuario]) => {
    const ip = String(req.headers['cf-connecting-ip'] || req.socket.remoteAddress || ''), ahora = Date.now();
    const l = (envios.get(ip) || []).filter(t => ahora - t < 3600000);
    if (l.length >= 10) return json(res, 429, { error: 'Demasiados envíos. Intenta más tarde.' });
    const c = (await pool.query('SELECT id, desk FROM cuentas WHERE usuario = $1 AND activa AND NOT suspendida', [texto(decodeURIComponent(usuario), 60).toLowerCase()])).rows[0];
    if (!c || !c.desk) return json(res, 404, { error: 'Encuesta no disponible.' });
    const f = await leerCuerpo(req), nota = Math.round(Number(f.nota));
    if (!(nota >= 1 && nota <= 5)) return json(res, 400, { error: 'Elige de 1 a 5 estrellas.' });
    l.push(ahora); envios.set(ip, l);
    const id = 'e' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
    await pool.query('INSERT INTO desk_datos (cuenta_id, coleccion, id, datos) VALUES ($1, $2, $3, $4)', [c.id, 'encuestas', id,
      { nota, comentario: texto(f.comentario, 1000), nombre: texto(f.nombre, 80), ref: texto(f.ref, 40), quien: Number(f.quien) || null, f: new Date().toISOString() }]);
    json(res, 200, { ok: true });
  });
  const PAGINA_ENCUESTA = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>¿Cómo te atendimos?</title><meta name="robots" content="noindex">
<style>:root{--bg:#f3f5f9;--panel:#fff;--ink:#0f1b2d;--muted:#5d6b80;--line:#dfe5ee;--accent:#f08a1c}@media (prefers-color-scheme:dark){:root{--bg:#0b1220;--panel:#111a2b;--ink:#e6edf7;--muted:#94a3b8;--line:#22314a}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,'Segoe UI',sans-serif;padding:16px}
.c{background:var(--panel);border:1px solid var(--line);border-radius:18px;padding:24px;width:min(420px,100%);text-align:center;box-shadow:0 18px 40px -24px rgba(15,27,45,.5)}
img{max-width:120px;max-height:60px}h1{font-size:20px;margin:10px 0 4px}p{color:var(--muted);margin:0 0 14px}.e{display:flex;justify-content:center;gap:6px;margin:8px 0 14px}
.e button{font-size:38px;background:none;border:0;cursor:pointer;filter:grayscale(1);opacity:.45;transition:.15s}.e button.on{filter:none;opacity:1;transform:scale(1.1)}
textarea{width:100%;border:1px solid var(--line);border-radius:12px;padding:10px;font:inherit;background:var(--bg);color:var(--ink);min-height:80px}
.b{margin-top:12px;width:100%;border:0;border-radius:12px;padding:12px;background:var(--accent);color:#fff;font:700 16px inherit;cursor:pointer}.b:disabled{opacity:.5}.m{margin-top:10px;font-size:14px}</style></head>
<body><div class="c" id="c"><div id="logo"></div><h1 id="t">¿Cómo te atendimos?</h1><p>Toca las estrellas. Nos ayuda mucho.</p><div class="e" id="e">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-n="${n}" aria-label="${n} estrellas">⭐</button>`).join('')}</div>
<textarea id="com" placeholder="¿Algo que quieras contarnos? (opcional)" maxlength="1000"></textarea><button class="b" id="env" disabled>Enviar</button><div class="m" id="m"></div></div>
<script>(()=>{const u=location.pathname.split('/').pop(),q=new URLSearchParams(location.search);let nota=0;const $=s=>document.querySelector(s);
fetch('/api/encuesta/'+u).then(r=>r.json()).then(d=>{if(d.error){$('#c').innerHTML='<p>'+d.error+'</p>';return;}$('#t').textContent='¿Cómo te atendió '+d.empresa+'?';if(d.logo){const i=document.createElement('img');i.src=d.logo;i.alt='';$('#logo').appendChild(i);}});
$('#e').onclick=e=>{const b=e.target.closest('[data-n]');if(!b)return;nota=+b.dataset.n;document.querySelectorAll('#e button').forEach(x=>x.classList.toggle('on',+x.dataset.n<=nota));$('#env').disabled=false;};
$('#env').onclick=async()=>{$('#env').disabled=true;const r=await fetch('/api/encuesta/'+u,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nota,comentario:$('#com').value,nombre:q.get('n')||'',ref:q.get('r')||'',quien:q.get('q')||''})});const d=await r.json().catch(()=>({}));
if(r.ok)$('#c').innerHTML='<div style="font-size:46px">🙏</div><h1>¡Gracias!</h1><p>Tu opinión ya nos llegó.</p>';else{$('#m').textContent=d.error||'No se pudo enviar.';$('#env').disabled=false;}};})();<\/script></body></html>`;

  return { ROLES, PROGRAMAS, programasDe, puedeEntrenar, puedeAjustes, actualizarTasas, crearEntrada, usarEntrada, alEntrarCuenta, entrarTrabajador, salir, borrarCookie, configurar, estadoInterno, mantenimiento, sesion, modelos, guardarModelo, borrarModelo, sembrar, PAGINA_ENCUESTA, textoEntrenamiento, revisarTareas };
};
