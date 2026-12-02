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
const MODULOS = ['inicio', 'bandeja', 'clientes', 'agenda', 'negocio', 'catalogo', 'ventas', 'inventario', 'compras', 'gastos', 'impuestos', 'gerente', 'reportes', 'equipo', 'ia'];
const ROLES = {
  gerente: MODULOS,
  redes: ['inicio', 'bandeja', 'clientes', 'agenda'],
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
  nomina: { especial: 'nomina' },
  fichas: { especial: 'gerente' },
  tareas: { lee: MODULOS, escribe: MODULOS },
  config: { lee: MODULOS, escribe: [] }   // cada clave de config tiene su propio permiso (abajo)
};
const CONFIG_PERMISO = { etapas: ['clientes'], motivos: ['agenda'], citasCats: ['agenda'], gastoCats: ['gastos'], ticket: ['impuestos'], pais: ['impuestos'],
  avisos: ['inventario'], capital: ['gastos', 'negocio'], rapidas: ['bandeja'], recordatorios: ['agenda'], empresa: [], ia: [], indicadores: [] };

module.exports = function instalarDesk(ctx) {
  const { ruta, pool, json, leerCuerpo, texto, cookies, hashClave, claveCorrecta, cifrar, descifrar, SEGURO, llamarIA, ajustesDe } = ctx;
  const OPENROUTER = ctx.OPENROUTER;
  const MODELO_IMAGEN = process.env.PANEL_CLIENTE_MODELO_IMAGEN || 'google/gemini-2.5-flash-image';
  const MODELOS = JSON.parse(fs.readFileSync(path.join(__dirname, 'modelos-negocio.json'), 'utf8'));
  delete MODELOS._nota;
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
  function modeloDe(cfg) { const k = (cfg && cfg.modelo) || 'otro'; return { clave: MODELOS[k] ? k : 'otro', ...(MODELOS[k] || MODELOS.otro) }; }

  // ---------- Rutas: sesión y perfil ----------
  ruta('GET', '/api/desk/yo', async (req, res) => {
    const u = await quien(req, res); if (!u) return;
    await pool.query('UPDATE desk_usuarios SET visto = now() WHERE id = $1', [u.id]);
    const cfg = u.desk_config || {}, m = modeloDe(cfg), a = await ajustesDe(u.cuenta_id);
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
      recibos_pendientes: recibos, anuncios, clasico: u.es_dueno
    });
  });
  ruta('POST', '/api/desk/salir', async (req, res) => { await salir(req); res.setHeader('Set-Cookie', borrarCookie); json(res, 200, { ok: true }); });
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
      if (!esGerente(u) && !algunMod(u, permiso)) return json(res, 403, { error: 'No tienes permiso para cambiar este ajuste.' });
    } else if (!puedeColeccion(u, col, true)) return json(res, 403, { error: 'No tienes permiso para guardar aquí.' });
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
    const entrenamiento = texto((ia.notas || {})[parte], 8000);
    const sistema = [`Eres la IA de la parte «${parte}» de Zentralia Desk, el panel de la empresa ${u.nombre_empresa}. Respondes en español sencillo, breve y práctico, a ${u.nombre} (${u.cargo || u.rol}).`,
      'Usa SOLO los datos que te pasan; si algo no está, dilo. No inventes cifras. Si es un tema de impuestos o legal, aclara que es orientativo y que lo confirme el contador.',
      a.prompt_base ? 'Sobre el negocio:\n' + texto(a.prompt_base, 6000) : '',
      entrenamiento ? 'Instrucciones del gerente para esta parte:\n' + entrenamiento : '',
      contexto ? 'Datos actuales del panel:\n' + contexto : ''].filter(Boolean).join('\n\n');
    const historial = Array.isArray(f.historial) ? f.historial.slice(-10).map(m => ({ role: m.r === 'ia' ? 'assistant' : 'user', content: texto(m.t, 3000) })) : [];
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
    if (d.modelo !== undefined) cfg.modelo = MODELOS[d.modelo] ? d.modelo : 'otro';
    if (d.chatwoot && typeof d.chatwoot === 'object') {
      const antes = cfg.chatwoot || {};
      cfg.chatwoot = { url: texto(d.chatwoot.url, 200) || antes.url || 'http://localhost:3000', cuenta: Number(d.chatwoot.cuenta) || antes.cuenta || 0,
        token_enc: d.chatwoot.token ? cifrar(String(d.chatwoot.token).trim()) : (d.chatwoot.token === '' ? '' : antes.token_enc || '') };
    }
    await pool.query('UPDATE cuentas SET desk = $2, desk_config = $3 WHERE id = $1', [c.id, d.activo === undefined ? c.desk : !!d.activo, cfg]);
    for (const k of cache.keys()) if (k.startsWith(c.id + ':')) cache.delete(k);
    if (d.activo) { await duenoDe(c); await sembrar(c.id, cfg.modelo || 'otro'); }
    if (d.activo === false) await pool.query('DELETE FROM desk_sesiones WHERE usuario_id IN (SELECT id FROM desk_usuarios WHERE cuenta_id = $1)', [c.id]);
  }
  async function sembrar(cuentaId, modelo) {
    const m = MODELOS[modelo] || MODELOS.otro;
    const hay = (await pool.query("SELECT count(*)::int AS n FROM desk_datos WHERE cuenta_id = $1 AND coleccion IN ('productos', 'categorias')", [cuentaId])).rows[0].n;
    if (hay) return;
    const poner = (col, id, datos) => pool.query('INSERT INTO desk_datos (cuenta_id, coleccion, id, datos) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING', [cuentaId, col, id, datos]);
    for (const c of m.categorias) await poner('categorias', 'cat-' + c.p, c);
    const n = {};
    for (const p of m.productos) {
      const cat = m.categorias.find(c => c.n === p.cat) || m.categorias[0];
      n[cat.p] = (n[cat.p] || 0) + 1;
      const cod = `${cat.p}-${String(n[cat.p]).padStart(3, '0')}`;
      await poner('productos', cod, { cod, n: p.n, cat: cat.n, tipoVenta: p.tipoVenta, stock: p.tipoVenta === 'Servicio' ? null : 0, min: p.tipoVenta === 'Servicio' ? null : 0, costo: 0, precio: 0, ingreso: new Date().toISOString().slice(0, 10), vence: '', foto: cat.ico, base: true });
    }
  }
  async function estadoInterno(c) {
    const cfg = c.desk_config || {}, cw = cfg.chatwoot || {};
    const n = (await pool.query('SELECT count(*)::int AS n FROM desk_usuarios WHERE cuenta_id = $1 AND NOT oculto AND activo', [c.id])).rows[0].n;
    const ia = (await pool.query("SELECT count(*)::int AS n FROM desk_ia_uso WHERE cuenta_id = $1 AND creado > date_trunc('month', now())", [c.id])).rows[0].n;
    return { activo: !!c.desk, modelo: cfg.modelo || 'otro', modelos: Object.fromEntries(Object.entries(MODELOS).map(([k, v]) => [k, v.n])),
      chatwoot: { url: cw.url || '', cuenta: cw.cuenta || 0, conectado: !!(cw.cuenta && cw.token_enc) }, usuarios: n, ia_usos_mes: ia };
  }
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

  return { alEntrarCuenta, entrarTrabajador, salir, borrarCookie, configurar, estadoInterno, mantenimiento, sesion, MODELOS };
};
