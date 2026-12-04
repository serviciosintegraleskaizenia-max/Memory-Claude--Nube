// © 2026 Kaizen Consulting IA · Zentralia App. Software propietario con licencia de uso: ver LICENCIA.md (no se copia ni se distribuye sin permiso).
// Alta de clientes desde Oficina (4 dic, decisión del dueño): un solo asistente que deja a la empresa lista para entregar.
//  1. Empresa en Oficina + su cliente de automatización (sin panel de correo).
//  2. Zentralia Desk: cuenta principal, Desk encendido (modelo y programas), IA conectada y su gerente con usuario y clave.
//  3. Dirección empresa.kaizenia.app: ruta en el túnel de Cloudflare hacia el Desk + registro DNS (con la clave de Cloudflare guardada en Oficina).
//  4. Chatwoot: cuenta nueva, usuario administrador y la Bandeja del Desk conectada (con la clave de plataforma de Chatwoot guardada en Oficina).
//  5. «Probar todo» (verde / amarillo / rojo por punto) y manuales PDF para el gerente y los trabajadores.
// Las claves de Cloudflare y Chatwoot se guardan cifradas y nunca vuelven a la pantalla. Las contraseñas nuevas se muestran UNA vez.
const crypto = require('crypto');
const http = require('http');
const https = require('https');
const { crearPdf } = require('./pdf-simple');

const CF_API = () => process.env.CLOUDFLARE_API || 'https://api.cloudflare.com/client/v4';   // solo las pruebas lo cambian
const SLUG = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;
const RESERVADOS = new Set(['www', 'oficina', 'desk', 'demo', 'redes', 'automatizacion', 'servidor', 'api', 'mail', 'admin', 'panel']);
const PASOS = [
  ['empresa', 'Empresa en Oficina'],
  ['desk', 'Zentralia Desk (cuenta, IA y programas)'],
  ['gerente', 'Usuario del gerente'],
  ['direccion', 'Dirección en internet (Cloudflare)'],
  ['chatwoot', 'Bandeja (Chatwoot)']
];

module.exports = function crearAlta({ client, puente, registrar, cifrar, descifrar, leerConfig, claveIA }) {
  const texto = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
  const error = (m, codigo = 400) => Object.assign(new Error(m), { codigo });
  const clave = (n = 14) => {
    // Con mayúscula, minúscula, número y signo (Chatwoot lo exige); sin letras que se confunden.
    const L = 'abcdefghjkmnpqrstuvwxyz', U = 'ABCDEFGHJKMNPQRSTUVWXYZ', N = '23456789', S = '!@#%*';
    const todo = L + U + N;
    const r = i => crypto.randomInt(i);
    const base = [U[r(U.length)], L[r(L.length)], N[r(N.length)], S[r(S.length)]];
    while (base.length < n) base.push(todo[r(todo.length)]);
    for (let i = base.length - 1; i > 0; i--) { const j = r(i + 1); [base[i], base[j]] = [base[j], base[i]]; }
    return base.join('');
  };

  async function preparar() {
    await client.query(`CREATE TABLE IF NOT EXISTS oficina_altas (
      slug VARCHAR(30) PRIMARY KEY, nombre TEXT NOT NULL, datos JSONB NOT NULL DEFAULT '{}'::jsonb, pasos JSONB NOT NULL DEFAULT '{}'::jsonb,
      pruebas JSONB NOT NULL DEFAULT '{}'::jsonb, creado TIMESTAMPTZ NOT NULL DEFAULT NOW(), actualizado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
  }
  async function guardarConfig(k, v) {
    await client.query('INSERT INTO automatizacion_config (clave, valor) VALUES ($1, $2) ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor', [k, v]);
  }
  async function leerJson(k) { try { return JSON.parse((await leerConfig(k)) || '{}') || {}; } catch (e) { return {}; } }

  // ---------- Cloudflare ----------
  async function cfAjustes() { return { dominio: 'kaizenia.app', destino: 'http://127.0.0.1:3110', ...(await leerJson('alta_cloudflare')) }; }
  async function cf(metodo, ruta, cuerpo, token) {
    const t = token || descifrar(await leerConfig('cloudflare_token_enc'));
    if (!t) throw error('Falta la clave de Cloudflare: Oficina → Empresas y programas → «🚀 Alta de clientes» → Conexiones.');
    let r;
    try {
      r = await fetch(CF_API() + ruta, { method: metodo, headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: cuerpo ? JSON.stringify(cuerpo) : undefined, signal: AbortSignal.timeout(30000) });
    } catch (e) { throw error('No hay conexión con Cloudflare: ' + e.message, 502); }
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d.success === false) throw error('Cloudflare dijo: ' + ((d.errors || []).map(x => x.message).join('; ') || 'error ' + r.status), r.status === 401 || r.status === 403 ? 400 : 502);
    return d.result;
  }
  // Con solo la clave, busca la cuenta, la zona del dominio y el túnel que ya lleva los Desk (puerto 3110).
  async function cfDetectar(token, dominio) {
    const cuentas = await cf('GET', '/accounts', null, token);
    if (!cuentas || !cuentas.length) throw error('La clave de Cloudflare no ve ninguna cuenta. Revisa sus permisos.');
    const zonas = await cf('GET', '/zones?name=' + encodeURIComponent(dominio), null, token);
    const zona = (zonas || [])[0];
    if (!zona) throw error(`La clave no ve el dominio ${dominio}. Dale permiso «Zona → DNS → Editar» sobre ese dominio.`);
    const cuenta = (zona.account && zona.account.id) || cuentas[0].id;
    const tuneles = (await cf('GET', `/accounts/${cuenta}/cfd_tunnel?is_deleted=false`, null, token)) || [];
    if (!tuneles.length) throw error('No encontré túneles en Cloudflare. Dale permiso «Cuenta → Cloudflare Tunnel → Editar».');
    let tunel = null;
    for (const t of tuneles) {
      const conf = await cf('GET', `/accounts/${cuenta}/cfd_tunnel/${t.id}/configurations`, null, token).catch(() => null);
      if (conf && ((conf.config || {}).ingress || []).some(x => /:3110\b/.test(String(x.service || '')))) { tunel = t; break; }
    }
    tunel = tunel || tuneles.find(t => t.name === 'pc-kaizen') || tuneles[0];
    return { cuenta, zona: zona.id, tunel: tunel.id, tunel_nombre: tunel.name, dominio };
  }
  async function cfCrearDireccion(host) {
    const a = await cfAjustes();
    if (!a.cuenta || !a.zona || !a.tunel) throw error('Cloudflare no está configurado en Oficina (falta guardar la clave).');
    const conf = await cf('GET', `/accounts/${a.cuenta}/cfd_tunnel/${a.tunel}/configurations`);
    const config = (conf && conf.config) || {};
    const ingress = Array.isArray(config.ingress) ? config.ingress : [];
    const ya = ingress.find(x => x.hostname === host);
    let ruta = 'ya estaba';
    if (ya && ya.service !== a.destino) throw error(`La dirección ${host} ya existe en el túnel y va a ${ya.service}. Revísala en Cloudflare.`);
    if (!ya) {
      const final = ingress.length && !ingress[ingress.length - 1].hostname ? [ingress[ingress.length - 1]] : [{ service: 'http_status:404' }];
      const nuevas = ingress.filter(x => x.hostname).concat([{ hostname: host, service: a.destino, originRequest: {} }]).concat(final);
      await cf('PUT', `/accounts/${a.cuenta}/cfd_tunnel/${a.tunel}/configurations`, { config: { ...config, ingress: nuevas } });
      ruta = 'creada';
    }
    const destino = `${a.tunel}.cfargotunnel.com`;
    const regs = (await cf('GET', `/zones/${a.zona}/dns_records?name=${encodeURIComponent(host)}`)) || [];
    let dns = 'ya estaba';
    if (regs.length) {
      if (!regs.some(x => x.type === 'CNAME' && x.content === destino)) throw error(`En el DNS ya hay un registro para ${host} que no va al túnel. Revísalo en Cloudflare.`);
    } else {
      await cf('POST', `/zones/${a.zona}/dns_records`, { type: 'CNAME', name: host, content: destino, proxied: true, comment: 'Zentralia Desk (alta desde Oficina)' });
      dns = 'creado';
    }
    return { ruta, dns };
  }

  // ---------- Chatwoot (API de plataforma) ----------
  async function cwAjustes() { return { url: 'http://localhost:3000', ...(await leerJson('alta_chatwoot')) }; }
  async function cw(metodo, ruta, cuerpo, opciones = {}) {
    const a = await cwAjustes();
    const t = opciones.token || descifrar(await leerConfig('chatwoot_plataforma_enc'));
    if (!t) throw error('Falta la clave de plataforma de Chatwoot: Oficina → Empresas y programas → «🚀 Alta de clientes» → Conexiones.');
    let r;
    try {
      r = await fetch(String(opciones.url || a.url).replace(/\/$/, '') + ruta, { method: metodo, headers: { api_access_token: t, 'Content-Type': 'application/json' }, body: cuerpo ? JSON.stringify(cuerpo) : undefined, signal: AbortSignal.timeout(30000) });
    } catch (e) { throw error('No hay conexión con Chatwoot (' + a.url + '): ' + e.message, 502); }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw error('Chatwoot dijo: ' + (d.message || d.error || (Array.isArray(d.errors) ? d.errors.join('; ') : '') || 'error ' + r.status), 502);
    return d;
  }
  // cuentaPrevia / alCrearCuenta (revisión 4 dic): si falla el usuario (ej. el correo ya existe), «Reintentar» usa la MISMA cuenta
  // en vez de crear otra cuenta vacía en Chatwoot cada vez.
  async function cwCrear({ nombre, gerente, cuentaPrevia, alCrearCuenta }) {
    let cuenta = cuentaPrevia ? { id: cuentaPrevia } : null;
    if (!cuenta) {
      cuenta = await cw('POST', '/platform/api/v1/accounts', { name: nombre, locale: 'es' });
      if (!cuenta || !cuenta.id) throw error('Chatwoot no devolvió la cuenta nueva.', 502);
      if (alCrearCuenta) await alCrearCuenta(Number(cuenta.id));
    }
    const usuario = await cw('POST', '/platform/api/v1/users', { name: gerente.nombre, email: gerente.correo, password: clave(16) });
    if (!usuario || !usuario.id) throw error('Chatwoot no devolvió el usuario nuevo (¿ese correo ya existe en Chatwoot?).', 502);
    await cw('POST', `/platform/api/v1/accounts/${cuenta.id}/account_users`, { user_id: usuario.id, role: 'administrator' });
    let token = usuario.access_token || '';
    if (!token) token = ((await cw('POST', `/platform/api/v1/users/${usuario.id}/token`, {})) || {}).access_token || '';
    if (!token) throw error('Chatwoot no dio la clave de acceso del usuario.', 502);
    return { cuenta: Number(cuenta.id), usuario_id: Number(usuario.id), token };
  }

  // ---------- El alta ----------
  async function leerAlta(slug) { return (await client.query('SELECT * FROM oficina_altas WHERE slug = $1', [slug])).rows[0] || null; }
  async function guardarPaso(slug, paso, estado, detalle) {
    await client.query(`UPDATE oficina_altas SET pasos = pasos || jsonb_build_object($2::text, jsonb_build_object('estado', $3::text, 'detalle', $4::text, 'fecha', NOW())), actualizado = NOW() WHERE slug = $1`,
      [slug, paso, estado, String(detalle || '').slice(0, 400)]);
  }

  async function crear(u, f) {
    const slug = texto(f.slug, 30).toLowerCase();
    const nombre = texto(f.nombre, 120);
    const g = f.gerente || {};
    const gerente = { nombre: texto(g.nombre, 80), correo: texto(g.correo, 120).toLowerCase(), usuario: texto(g.usuario, 60).toLowerCase() };
    if (!nombre) throw error('Falta el nombre de la empresa.');
    if (!SLUG.test(slug) || RESERVADOS.has(slug)) throw error(`La dirección «${slug}» no sirve: de 3 a 30 letras minúsculas, números o guiones (ej. pexsolutions).`);
    if (!gerente.nombre) throw error('Falta el nombre del gerente.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(gerente.correo)) throw error('Falta el correo del gerente (lo usa Chatwoot).');
    if (!/^[a-z0-9._-]{3,60}$/.test(gerente.usuario)) throw error('Usuario del gerente: de 3 a 60 letras, números, punto o guion (ej. andres.pex).');
    const previa = await leerAlta(slug);
    if (!previa) {
      if ((await client.query('SELECT 1 FROM empresas WHERE slug = $1 UNION ALL SELECT 1 FROM automatizacion_clientes WHERE slug = $1', [slug])).rowCount) {
        throw error('Esa dirección ya la usa otra empresa. Elige otra.');
      }
      await client.query('INSERT INTO oficina_altas (slug, nombre, datos) VALUES ($1, $2, $3)', [slug, nombre, JSON.stringify({
        administracion: f.administracion === 'centralia' ? 'centralia' : 'kaizen', modelo: texto(f.modelo, 30) || 'otro', gerente,
        programas: f.programas && typeof f.programas === 'object' ? f.programas : {}, con_chatwoot: f.con_chatwoot !== false, con_direccion: f.con_direccion !== false
      })]);
      await registrar(u, 'alta_cliente', 'empresa', slug, '', '', nombre);
    }
    return continuar(u, slug);
  }

  // Hace los pasos que falten (se puede repetir: lo que ya está hecho no se vuelve a hacer).
  async function continuar(u, slug) {
    const a = await leerAlta(slug);
    if (!a) throw error('No existe esa alta.', 404);
    const d = a.datos || {}, hecho = k => (a.pasos[k] || {}).estado === 'ok';
    const host = `${slug}.${(await cfAjustes()).dominio}`;
    const claves = {};
    // 1. Empresa + automatización
    if (!hecho('empresa')) {
      try {
        let e = (await client.query('SELECT id FROM empresas WHERE slug = $1', [slug])).rows[0];
        if (!e) e = (await client.query("INSERT INTO empresas (slug, nombre, estado, sin_panel, administracion) VALUES ($1, $2, 'activa', TRUE, $3) RETURNING id", [slug, a.nombre, d.administracion || 'kaizen'])).rows[0];
        const au = (await client.query('SELECT id FROM automatizacion_clientes WHERE slug = $1', [slug])).rows[0];
        if (!au) await client.query("INSERT INTO automatizacion_clientes (slug, nombre, perfil, empresa_id) VALUES ($1, $2, '{}'::jsonb, $3)", [slug, a.nombre, e.id]);
        await guardarPaso(slug, 'empresa', 'ok', 'Empresa y automatización creadas');
      } catch (err) { await guardarPaso(slug, 'empresa', 'error', err.message); return resumen(slug, claves); }
    }
    // 2. Desk: cuenta principal + encendido + IA + dirección
    if (!hecho('desk')) {
      try {
        let existe = true;
        try { await puente.estado(slug); } catch (err) { existe = false; }
        if (!existe) { claves.principal = clave(12); await puente.crearCuenta(slug, claves.principal, a.nombre); }
        const ia = await claveIA();
        const programas = { ia_panel: true, entrenamiento: true, ...(d.programas || {}) };
        await puente.configurar({ usuario: slug, nombre: a.nombre, desk: { activo: true, modelo: d.modelo || 'otro', programas }, ...(ia ? { ia: { clave: ia } } : {}), desk_dominio: host });
        await guardarPaso(slug, 'desk', 'ok', `Desk encendido · ${host}${ia ? '' : ' · OJO: falta la clave de IA general de Kaizen'}`);
      } catch (err) { await guardarPaso(slug, 'desk', 'error', err.message); return resumen(slug, claves); }
    }
    // 3. Gerente
    if (!hecho('gerente')) {
      try {
        const lista = ((await puente.deskUsuarios(slug)) || {}).usuarios || [];
        if (!lista.some(x => x.usuario === d.gerente.usuario)) {
          claves.gerente = clave(12);
          await puente.deskGuardarUsuario({ usuario: slug, accion: 'crear', nombre: d.gerente.nombre, nuevo_usuario: d.gerente.usuario, cargo: 'Gerente', rol: 'gerente', clave: claves.gerente });
        }
        await guardarPaso(slug, 'gerente', 'ok', `Usuario ${d.gerente.usuario} (Gerente)`);
      } catch (err) { await guardarPaso(slug, 'gerente', 'error', err.message); return resumen(slug, claves); }
    }
    // 4. Dirección en Cloudflare
    if (!hecho('direccion')) {
      if (d.con_direccion === false) await guardarPaso(slug, 'direccion', 'ok', 'No se pidió dirección propia');
      else {
        try { const r = await cfCrearDireccion(host); await guardarPaso(slug, 'direccion', 'ok', `${host} · ruta ${r.ruta} · DNS ${r.dns}`); }
        catch (err) { await guardarPaso(slug, 'direccion', 'error', err.message); }
      }
    }
    // 5. Chatwoot
    if (!hecho('chatwoot')) {
      if (d.con_chatwoot === false) await guardarPaso(slug, 'chatwoot', 'ok', 'Sin Bandeja por ahora');
      else {
        try {
          const ya = (await client.query('SELECT chatwoot FROM empresas WHERE slug = $1', [slug])).rows[0];
          let cwd = ya && ya.chatwoot && ya.chatwoot.cuenta && ya.chatwoot.token ? ya.chatwoot : null;
          const ajustes = await cwAjustes();
          if (!cwd) {
            const previa = ya && ya.chatwoot && ya.chatwoot.cuenta ? Number(ya.chatwoot.cuenta) : null;
            const r = await cwCrear({ nombre: a.nombre, gerente: d.gerente, cuentaPrevia: previa,
              alCrearCuenta: id => client.query('UPDATE empresas SET chatwoot = $2 WHERE slug = $1', [slug, JSON.stringify({ cuenta: id, incompleta: true })]) });
            cwd = { url: ajustes.url_desk || ajustes.url, cuenta: r.cuenta, token: r.token, usuario_id: r.usuario_id };
            await client.query('UPDATE empresas SET chatwoot = $2 WHERE slug = $1', [slug, JSON.stringify(cwd)]);
          }
          await puente.configurar({ usuario: slug, desk: { chatwoot: { url: cwd.url, cuenta: cwd.cuenta, token: cwd.token } } });
          await guardarPaso(slug, 'chatwoot', 'ok', `Cuenta de Chatwoot #${cwd.cuenta} con ${d.gerente.correo} (administrador)`);
        } catch (err) { await guardarPaso(slug, 'chatwoot', 'error', err.message); }
      }
    }
    if (u) await registrar(u, 'alta_cliente_pasos', 'empresa', slug, '', '', '');
    return resumen(slug, claves);
  }

  async function resumen(slug, claves) {
    const a = await leerAlta(slug);
    if (!a) throw error('No existe esa alta.', 404);
    const dominio = (await cfAjustes()).dominio;
    return {
      slug, nombre: a.nombre, direccion: `https://${slug}.${dominio}`, gerente: (a.datos || {}).gerente || {},
      pasos: PASOS.map(([k, n]) => ({ clave: k, nombre: n, ...(a.pasos[k] || { estado: 'pendiente', detalle: '' }) })),
      listo: PASOS.every(([k]) => (a.pasos[k] || {}).estado === 'ok'), pruebas: a.pruebas || {},
      // Solo cuando se acaban de crear: se muestran una vez y no se guardan.
      claves: claves && (claves.principal || claves.gerente) ? { principal: claves.principal ? { usuario: slug, clave: claves.principal } : null, gerente: claves.gerente ? { usuario: a.datos.gerente.usuario, clave: claves.gerente } : null } : null
    };
  }

  // ---------- Probar todo ----------
  function pedirDireccion(host) {
    // En pruebas: ALTA_DIRECCION_PRUEBA=http://127.0.0.1:3120 (se manda el nombre en Host). En el servidor: https://host directo.
    const base = process.env.ALTA_DIRECCION_PRUEBA;
    const url = new URL((base || `https://${host}`) + '/api/marca');
    const mod = url.protocol === 'https:' ? https : http;
    return new Promise(resolver => {
      const req = mod.request(url, { method: 'GET', headers: { host, 'x-forwarded-host': host }, timeout: 15000 }, r => {
        let t = ''; r.on('data', c => { t += c; if (t.length > 20000) r.destroy(); });
        r.on('end', () => { let d = {}; try { d = JSON.parse(t); } catch (e) {} resolver({ code: r.statusCode, d }); });
      });
      req.on('timeout', () => req.destroy(new Error('tardó demasiado')));
      req.on('error', e => resolver({ code: 0, error: e.message }));
      req.end();
    });
  }
  async function probar(u, slug) {
    const a = await leerAlta(slug);
    if (!a) throw error('No existe esa alta.', 404);
    const d = a.datos || {}, host = `${slug}.${(await cfAjustes()).dominio}`;
    const puntos = [];
    const punto = (nombre, estado, detalle) => puntos.push({ nombre, estado, detalle: String(detalle || '').slice(0, 300) });
    // 1. Dirección
    if (d.con_direccion === false) punto('Dirección en internet', 'amarillo', 'No se pidió dirección propia: entra por desk.kaizenia.app.');
    else {
      const r = await pedirDireccion(host);
      punto('Dirección en internet', r.code === 200 && r.d && r.d.existe ? 'verde' : 'rojo',
        r.code === 200 && r.d && r.d.existe ? `https://${host} abre el Desk de ${r.d.nombre || a.nombre}` : `https://${host} no abre el Desk (${r.error || 'código ' + r.code}). Si se acaba de crear, espera 1–2 minutos.`);
    }
    // 2. Desk encendido + programas
    let est = null;
    try { est = await puente.estado(slug); } catch (err) { punto('Zentralia Desk', 'rojo', err.message); }
    if (est) {
      const e = est.desk || {};
      punto('Zentralia Desk', e.activo ? 'verde' : 'rojo', e.activo ? 'Encendido' : 'Apagado');
      const prog = e.programas || {};
      punto('Entrenamiento de la IA', prog.entrenamiento ? 'verde' : 'amarillo', prog.entrenamiento ? 'El gerente entrena su propia IA (documentos, prompt, memoria)' : 'Programa apagado');
    }
    // 3. Gerente
    try {
      const lista = ((await puente.deskUsuarios(slug)) || {}).usuarios || [];
      const ge = lista.find(x => x.usuario === (d.gerente || {}).usuario);
      punto('Usuario del gerente', ge && ge.activo && ge.tiene_clave && ge.rol === 'gerente' ? 'verde' : 'rojo', ge ? `${ge.usuario} · ${ge.rol}${ge.activo ? '' : ' · desactivado'}` : 'No existe');
    } catch (err) { punto('Usuario del gerente', 'rojo', err.message); }
    // 4. IA responde
    try {
      const r = await puente.iaProbar(slug);
      punto('La IA responde', r.ok ? 'verde' : 'rojo', r.ok ? `Respondió: «${String(r.texto || '').slice(0, 80)}»` : r.texto || 'No respondió');
    } catch (err) { punto('La IA responde', 'rojo', err.message); }
    // 5. Bandeja (Chatwoot)
    if (d.con_chatwoot === false) punto('Bandeja (Chatwoot)', 'amarillo', 'Sin Bandeja por ahora');
    else {
      const e = (await client.query('SELECT chatwoot FROM empresas WHERE slug = $1', [slug])).rows[0];
      const c = (e && e.chatwoot) || {};
      if (!c.cuenta || !c.token) punto('Bandeja (Chatwoot)', 'rojo', 'Sin cuenta de Chatwoot');
      else {
        try {
          const ajustes = await cwAjustes();
          const r = await fetch(String(ajustes.url).replace(/\/$/, '') + `/api/v1/accounts/${c.cuenta}/inboxes`, { headers: { api_access_token: c.token }, signal: AbortSignal.timeout(15000) });
          const j = await r.json().catch(() => ({}));
          const n = ((j && j.payload) || []).length;
          punto('Bandeja (Chatwoot)', !r.ok ? 'rojo' : n ? 'verde' : 'amarillo', !r.ok ? 'Chatwoot no aceptó la clave (código ' + r.status + ')' : n ? `${n} canal(es) conectados` : 'Cuenta lista, todavía sin canales (WhatsApp, Instagram, Facebook): se conectan cuando Meta apruebe.');
        } catch (err) { punto('Bandeja (Chatwoot)', 'rojo', 'No hay conexión con Chatwoot: ' + err.message); }
      }
    }
    // 6. Cobro: datos para pagar + mensualidad en Ingresos
    const emp = (await client.query("SELECT e.id, COALESCE(e.administracion, 'kaizen') AS adm FROM empresas e WHERE e.slug = $1", [slug])).rows[0];
    if (emp) {
      const banco = (await client.query('SELECT recibo_banco FROM oficina_administraciones WHERE clave = $1', [emp.adm]).catch(() => ({ rows: [] }))).rows[0];
      let b = {};
      try { b = banco && banco.recibo_banco ? (typeof banco.recibo_banco === 'string' ? JSON.parse(banco.recibo_banco || '{}') : banco.recibo_banco) : {}; } catch (e) { b = {}; }
      b = b || {};
      punto('Datos para pagar', b.cuenta || b.banco ? 'verde' : 'amarillo', b.cuenta || b.banco ? 'Cargados (el cliente los ve al pagar)' : 'Faltan: Administración → Ingresos → «⚙️ Datos para pagar»');
      const rec = (await client.query('SELECT count(*)::int AS n FROM oficina_recurrentes WHERE empresa_id = $1 AND activo AND es_mensualidad IS NOT FALSE', [emp.id]).catch(() => ({ rows: [{ n: 0 }] }))).rows[0].n;
      punto('Mensualidad', rec ? 'verde' : 'amarillo', rec ? 'Ingreso mensual activo' : 'Falta: Administración → Ingresos → «+ Ingreso» mensual para esta empresa');
    }
    const resultado = { fecha: new Date().toISOString(), puntos, listo: puntos.every(p => p.estado !== 'rojo') };
    await client.query('UPDATE oficina_altas SET pruebas = $2, actualizado = NOW() WHERE slug = $1', [slug, JSON.stringify(resultado)]);
    if (u) await registrar(u, 'alta_cliente_probar', 'empresa', slug, '', resultado.listo ? 'listo' : 'con fallas', puntos.filter(p => p.estado === 'rojo').map(p => p.nombre).join(', '));
    return resultado;
  }

  // ---------- Manuales PDF ----------
  const { crearSello, baseDe } = require('./sello');
  const sello = crearSello((q, p) => client.query(q, p));
  async function manual(slug, rol, req) {
    const a = await leerAlta(slug);
    if (!a) throw error('No existe esa alta.', 404);
    const dir = `https://${slug}.${(await cfAjustes()).dominio}`;
    const ge = (a.datos || {}).gerente || {};
    const pie = `${a.nombre} · Zentralia Desk · ${dir} · Soporte: Kaizen IA`;
    const B = [];
    const t = (tipo, txt) => B.push({ tipo, texto: txt });
    let n = 0; const paso = txt => B.push({ tipo: 'paso', texto: txt, n: ++n });
    if (rol === 'gerente') {
      t('titulo', `Manual del gerente · ${a.nombre}`);
      t('texto', `Bienvenido a Zentralia Desk. Aquí está todo tu negocio: mensajes de clientes, ventas, citas, equipo y tu propia inteligencia artificial.`);
      t('subtitulo', '1. Entrar');
      n = 0; paso(`Abre ${dir} en tu computadora o celular.`); paso(`Escribe tu usuario${ge.usuario ? ` (${ge.usuario})` : ''} y la contraseña que te entregó Kaizen.`);
      paso('Arriba a la derecha, pulsa tu nombre → «Ajustes» y cambia tu contraseña la primera vez.');
      t('subtitulo', '2. Tu equipo y sus permisos');
      n = 0; paso('Menú «Equipo y permisos» → «+ Trabajador»: nombre, usuario, contraseña y cargo → «Crear trabajador».'); paso('Marca qué ve cada persona (Bandeja, Clientes, Ventas, Inventario, Redes...). Lo que no marques, no lo ve.');
      paso('Si alguien deja la empresa: «Abrir» en su fila → quita «Usuario activo». Ya no podrá entrar.');
      t('subtitulo', '3. Bandeja: mensajes de clientes');
      t('texto', 'WhatsApp, Instagram y Facebook llegan juntos a «Bandeja». Puedes responder tú, asignar la conversación a alguien de tu equipo o dejar que la IA responda.');
      t('subtitulo', '4. Entrena tu propia IA');
      t('texto', 'Tu IA aprende de tu negocio. Ve a «IA del negocio» → «Entrenamiento»:');
      t('vineta', 'Instrucciones (prompt): cómo debe hablar, qué vende, horarios, políticas.');
      t('vineta', 'Archivos de entrenamiento: sube tarifarios, catálogos, preguntas frecuentes (PDF, Word, Excel).');
      t('vineta', 'Chat de prueba: pregúntale como si fueras cliente. Si responde mal, corrígela y guarda la respuesta buena en «Memoria».');
      t('vineta', 'Si quieres que otra persona de tu equipo entrene la IA, pídeselo a Kaizen: lo habilita con el permiso «Entrenamiento».');
      t('subtitulo', '5. Tu negocio día a día');
      t('vineta', 'Inicio: tu tablero; ordena las tarjetas como quieras.');
      t('vineta', 'Clientes (CRM), Calendario y citas, Catálogo, Ventas y cotizaciones, Inventario, Compras, Gastos y Reportes.');
      t('vineta', 'Panel del gerente: cómo va el negocio y el trabajo de cada persona.');
      t('subtitulo', '6. Pagar tu mensualidad');
      n = 0; paso('Cuando llegue el aviso de la mensualidad, pulsa «Pagar y subir voucher».'); paso('Ahí están los datos para pagar. Paga, sube la foto o el PDF del voucher y envía.'); paso('Kaizen lo revisa y te llega el aviso «Pago aprobado».');
      t('subtitulo', '7. Ayuda');
      t('texto', 'Si algo no funciona o necesitas un programa nuevo, comunícate con Kaizen IA. Nunca compartas tu contraseña: Kaizen nunca te la va a pedir.');
    } else {
      t('titulo', `Manual del equipo · ${a.nombre}`);
      t('texto', 'Zentralia Desk es donde trabajas con los clientes de la empresa. Ves solo lo que tu gerente te habilitó.');
      t('subtitulo', '1. Entrar');
      n = 0; paso(`Abre ${dir}.`); paso('Escribe el usuario y la contraseña que te dio tu gerente.'); paso('Arriba a la derecha, pulsa tu nombre → «Ajustes» para cambiar tu contraseña.');
      t('subtitulo', '2. Responder a los clientes (Bandeja)');
      n = 0; paso('Entra a «Bandeja»: ahí llegan WhatsApp, Instagram y Facebook.'); paso('Abre la conversación, lee el historial y responde. Si no te toca, asígnala a quien corresponda.');
      paso('Usa las respuestas rápidas para no escribir lo mismo cada vez.');
      t('subtitulo', '3. Lo demás que puedes usar');
      t('vineta', 'Clientes (CRM): datos y etapa de cada cliente.');
      t('vineta', 'Calendario y citas: agenda y recordatorios.');
      t('vineta', 'Ventas y cotizaciones, Catálogo e Inventario, si tu gerente te los habilitó.');
      t('vineta', 'Chat interno (ícono de mensajes arriba): habla con tu equipo sin salir del Desk.');
      t('subtitulo', '4. Si no ves algo');
      t('texto', 'Pídele a tu gerente que te dé el permiso en «Equipo y permisos». Si algo no funciona, avísale a tu gerente o a Kaizen IA.');
      t('nota', 'No compartas tu usuario ni tu contraseña. Cada persona entra con el suyo.');
    }
    return { nombre: `Manual-${rol === 'gerente' ? 'gerente' : 'equipo'}-${slug}.pdf`, pdf: crearPdf({ titulo: `Manual ${rol} ${a.nombre}`, pie, bloques: B, autor: 'Kaizen Consulting IA',
      sello: await sello.emitir({ ambito: 'panel', tipo: rol === 'gerente' ? 'Manual del gerente' : 'Manual del equipo', ref: 'manual:' + slug + ':' + rol, numero: a.nombre, emisor: 'Kaizen Consulting IA' }, req ? baseDe(req) : '').catch(() => null) }) };
  }

  // ---------- Conexiones (claves en Oficina) ----------
  async function conexiones() {
    const c = await cfAjustes(), w = await cwAjustes();
    return {
      cloudflare: { guardada: Boolean(descifrar(await leerConfig('cloudflare_token_enc'))), dominio: c.dominio, destino: c.destino, cuenta: c.cuenta || '', zona: c.zona || '', tunel: c.tunel || '', tunel_nombre: c.tunel_nombre || '' },
      chatwoot: { guardada: Boolean(descifrar(await leerConfig('chatwoot_plataforma_enc'))), url: w.url, url_desk: w.url_desk || '' }
    };
  }
  async function guardarCloudflare(u, f) {
    const dominio = texto(f.dominio, 100).toLowerCase() || 'kaizenia.app';
    const destino = texto(f.destino, 100) || 'http://127.0.0.1:3110';
    const token = String(f.token || '').trim();
    const usar = token || descifrar(await leerConfig('cloudflare_token_enc'));
    if (!usar) throw error('Pega la clave (token) de Cloudflare.');
    const det = await cfDetectar(usar, dominio);
    if (token) await guardarConfig('cloudflare_token_enc', cifrar(token));
    await guardarConfig('alta_cloudflare', JSON.stringify({ ...det, destino }));
    await registrar(u, 'alta_conexion_cloudflare', 'config', 'cloudflare', '', det.tunel_nombre, dominio);
    return conexiones();
  }
  async function guardarChatwoot(u, f) {
    const url = texto(f.url, 200).replace(/\/$/, '') || 'http://localhost:3000';
    if (!/^https?:\/\/\S+$/.test(url)) throw error('La dirección de Chatwoot debe empezar con http:// o https://');
    const token = String(f.token || '').trim();
    const usar = token || descifrar(await leerConfig('chatwoot_plataforma_enc'));
    if (!usar) throw error('Pega la clave de la app de plataforma de Chatwoot.');
    // Comprobar que la clave sirve: una cuenta que no existe da 404 (clave buena) y no 401 (clave mala).
    const r = await fetch(url + '/platform/api/v1/accounts/0', { headers: { api_access_token: usar }, signal: AbortSignal.timeout(15000) }).catch(e => ({ status: 0, e }));
    if (r.status === 401 || r.status === 403) throw error('Chatwoot no aceptó esa clave de plataforma.');
    if (!r.status) throw error('No hay conexión con Chatwoot en ' + url + '.');
    if (token) await guardarConfig('chatwoot_plataforma_enc', cifrar(token));
    await guardarConfig('alta_chatwoot', JSON.stringify({ url, url_desk: texto(f.url_desk, 200).replace(/\/$/, '') }));
    await registrar(u, 'alta_conexion_chatwoot', 'config', 'chatwoot', '', url, '');
    return conexiones();
  }

  async function lista() {
    return (await client.query("SELECT slug, nombre, datos->'gerente' AS gerente, pasos, pruebas, TO_CHAR(creado, 'YYYY-MM-DD') AS creado FROM oficina_altas ORDER BY creado DESC LIMIT 50")).rows
      .map(a => ({ ...a, listo: PASOS.every(([k]) => (a.pasos[k] || {}).estado === 'ok'), probado: a.pruebas && a.pruebas.fecha ? a.pruebas.listo : null }));
  }

  async function manejar(req, res, url, u, { json, leerCuerpo }) {
    try {
      const q = new URL(req.url, 'http://x').searchParams;
      if (req.method === 'GET' && url === '/api/central/alta') return json(res, 200, { altas: await lista(), conexiones: await conexiones(), pasos: PASOS.map(([k, n]) => ({ clave: k, nombre: n })) });
      if (req.method === 'GET' && url === '/api/central/alta/ver') return json(res, 200, await resumen(texto(q.get('slug'), 30)));
      if (req.method === 'GET' && url === '/api/central/alta/manual') {
        const m = await manual(texto(q.get('slug'), 30), q.get('rol') === 'gerente' ? 'gerente' : 'equipo', req);
        res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${m.nombre}"`, 'X-Content-Type-Options': 'nosniff' });
        return res.end(m.pdf);
      }
      if (req.method !== 'POST') return json(res, 404, { error: 'No encontrado' });
      const f = await leerCuerpo(req);
      if (url === '/api/central/alta/crear') return json(res, 200, await crear(u, f));
      if (url === '/api/central/alta/continuar') return json(res, 200, await continuar(u, texto(f.slug, 30)));
      if (url === '/api/central/alta/probar') return json(res, 200, await probar(u, texto(f.slug, 30)));
      if (url === '/api/central/alta/cloudflare') return json(res, 200, await guardarCloudflare(u, f));
      if (url === '/api/central/alta/chatwoot') return json(res, 200, await guardarChatwoot(u, f));
      return json(res, 404, { error: 'No encontrado' });
    } catch (e) {
      if (!e.codigo) console.error('Alta de clientes:', e);
      return json(res, e.codigo || 500, { error: e.codigo ? e.message : 'No se pudo completar: ' + e.message });
    }
  }

  return { preparar, manejar, crear, continuar, probar, manual, conexiones, cfCrearDireccion, cwCrear, _clave: clave };
};
