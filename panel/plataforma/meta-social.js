// © 2026 Kaizen Consulting IA · Zentralia App. Software propietario con licencia de uso: ver LICENCIA.md (no se copia ni se distribuye sin permiso).
// Facebook e Instagram de cada empresa (pedido del dueño, 30 nov):
//   - Conectar las páginas de Facebook (y su Instagram vinculado) con el inicio de sesión de Facebook de la app Zentralia WB.
//   - Comentarios automáticos: a cada comentario nuevo, la IA de la empresa responde en público (corto) y, si la persona
//     pregunta o muestra interés, le escribe por privado (respuesta privada de Meta: una sola vez por comentario, 7 días).
//   - Reporte de «me gusta» y comentarios por publicación (Meta no deja escribirle a quien solo da me gusta).
// Los comentarios se consultan a Meta cada 2 minutos (no por webhook): así el webhook de mensajes queda para Chatwoot.
'use strict';
const crypto = require('crypto');

const VERSION = 'v27.0';
const REVISAR_MS = 2 * 60 * 1000;
const PERMISOS = ['pages_show_list', 'pages_read_engagement', 'pages_read_user_content', 'pages_manage_engagement', 'pages_manage_metadata',
  'pages_messaging', 'instagram_basic', 'instagram_manage_comments', 'instagram_manage_messages', 'business_management',
  // Publicar desde el Desk (3 dic): Meta tiene que aprobar estos dos en la revisión de la app; luego cada empresa vuelve a conectar su página.
  'instagram_content_publish', 'pages_manage_posts'];
const RESPUESTA_GRACIAS = '¡Gracias por tu comentario! 🙌';

// ¿El comentario pide algo o muestra interés? (entonces va también por privado). Un «😍» o «excelente» solo recibe las gracias.
function pideAlgo(t) {
  const s = String(t || '').toLowerCase();
  if (/[?¿]/.test(s)) return true;
  if (/\b(precio|precios|cu[aá]nto|costo|cuesta|valor|info|informaci[oó]n|interesa|interesado|interesada|quiero|reserv|disponib|cotiz|whatsapp|dm|privado|inbox|detalles|horario|d[oó]nde|env[ií]o|price|how much|info|book)/.test(s)) return true;
  return (s.match(/[\p{L}]{3,}/gu) || []).length >= 5;
}
const primerNombre = n => String(n || '').trim().split(/\s+/)[0].replace(/[^\p{L}'-]/gu, '').slice(0, 30);

module.exports = function crearMetaSocial({ client, config, registrar, A, conocimiento }) {
  const activo = Boolean(A);
  const GRAPH = () => (process.env.META_GRAPH || 'https://graph.facebook.com').replace(/\/$/, '');
  const DIALOGO = () => (process.env.META_DIALOGO || 'https://www.facebook.com').replace(/\/$/, '');
  const secretoFirma = () => crypto.createHash('sha256').update('meta-social|' + String((config.sesion && config.sesion.secreto) || 'zentralia')).digest();

  async function preparar() {
    if (!activo) return;
    await client.query('CREATE TABLE IF NOT EXISTS meta_ajustes (clave TEXT PRIMARY KEY, valor TEXT NOT NULL DEFAULT \'\')');
    await client.query(`CREATE TABLE IF NOT EXISTS meta_disponibles (empresa_id INTEGER PRIMARY KEY, usuario TEXT NOT NULL DEFAULT '',
      datos TEXT NOT NULL DEFAULT '', creado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await client.query(`CREATE TABLE IF NOT EXISTS meta_cuentas (
      id SERIAL PRIMARY KEY, empresa_id INTEGER NOT NULL, red TEXT NOT NULL, cuenta_id TEXT NOT NULL, nombre TEXT NOT NULL DEFAULT '',
      page_id TEXT NOT NULL DEFAULT '', token_enc TEXT NOT NULL DEFAULT '', sede TEXT NOT NULL DEFAULT '',
      automatico BOOLEAN NOT NULL DEFAULT TRUE, privado BOOLEAN NOT NULL DEFAULT TRUE,
      desde TIMESTAMPTZ NOT NULL DEFAULT NOW(), ultimo TIMESTAMPTZ, error TEXT NOT NULL DEFAULT '', creado TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (empresa_id, red, cuenta_id))`);
    await client.query(`CREATE TABLE IF NOT EXISTS meta_comentarios (
      id SERIAL PRIMARY KEY, cuenta INTEGER NOT NULL REFERENCES meta_cuentas(id) ON DELETE CASCADE, comentario_id TEXT NOT NULL UNIQUE,
      publicacion_id TEXT NOT NULL DEFAULT '', autor TEXT NOT NULL DEFAULT '', texto TEXT NOT NULL DEFAULT '', creado_en TIMESTAMPTZ,
      publica TEXT NOT NULL DEFAULT '', privada TEXT NOT NULL DEFAULT '', estado TEXT NOT NULL DEFAULT '', detalle TEXT NOT NULL DEFAULT '',
      procesado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await client.query(`CREATE TABLE IF NOT EXISTS meta_publicaciones (
      cuenta INTEGER NOT NULL REFERENCES meta_cuentas(id) ON DELETE CASCADE, publicacion_id TEXT NOT NULL, texto TEXT NOT NULL DEFAULT '',
      fecha TIMESTAMPTZ, enlace TEXT NOT NULL DEFAULT '', me_gusta INTEGER NOT NULL DEFAULT 0, comentarios INTEGER NOT NULL DEFAULT 0,
      actualizado TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY (cuenta, publicacion_id))`);
    setInterval(() => revisarTodo().catch(e => console.log('Comentarios de Meta:', e.message)), REVISAR_MS).unref();
  }

  async function ajuste(clave) { return ((await client.query('SELECT valor FROM meta_ajustes WHERE clave = $1', [clave])).rows[0] || {}).valor || ''; }
  async function ponerAjuste(clave, valor) {
    await client.query('INSERT INTO meta_ajustes (clave, valor) VALUES ($1, $2) ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor', [clave, String(valor || '')]);
  }

  // Llamada a la API de Meta. GET con parámetros en la dirección; POST con formulario. Lanza el error de Meta en español sencillo.
  async function graph(metodo, ruta, params = {}, token = '') {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) p.set(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
    if (token) p.set('access_token', token);
    const base = `${GRAPH()}/${VERSION}/${ruta.replace(/^\//, '')}`;
    const control = new AbortController(); const reloj = setTimeout(() => control.abort(), 20000);
    try {
      const r = metodo === 'GET'
        ? await fetch(base + (base.includes('?') ? '&' : '?') + p.toString(), { signal: control.signal })
        : await fetch(base, { method: metodo, body: p, signal: control.signal, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d.error) {
        const e = d.error || {};
        throw Object.assign(new Error((e.error_user_msg || e.message || ('Meta respondió ' + r.status)).slice(0, 300)), { meta: e, codigo: 502 });
      }
      return d;
    } catch (e) {
      if (e.name === 'AbortError') throw Object.assign(new Error('Meta tardó demasiado en responder.'), { codigo: 502 });
      throw e;
    } finally { clearTimeout(reloj); }
  }

  // ---------- Conectar (inicio de sesión de Facebook) ----------
  function firmar(datos) {
    const cuerpo = Buffer.from(JSON.stringify(datos)).toString('base64url');
    return cuerpo + '.' + crypto.createHmac('sha256', secretoFirma()).update(cuerpo).digest('base64url');
  }
  function leerFirma(estado) {
    const [cuerpo, firma] = String(estado || '').split('.');
    if (!cuerpo || !firma) return null;
    const esperada = crypto.createHmac('sha256', secretoFirma()).update(cuerpo).digest('base64url');
    if (firma.length !== esperada.length || !crypto.timingSafeEqual(Buffer.from(firma), Buffer.from(esperada))) return null;
    try { const d = JSON.parse(Buffer.from(cuerpo, 'base64url').toString('utf8')); return Date.now() - d.t < 30 * 60 * 1000 ? d : null; } catch (e) { return null; }
  }
  const origenDe = req => {
    const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0] || (req.socket && req.socket.encrypted ? 'https' : 'http');
    return `${proto}://${String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0]}`;
  };
  async function direccionVuelta(req) { return (await ajuste('vuelta')) || origenDe(req) + '/api/oficina/meta/volver'; }

  async function datosPantalla(empresaId, req) {
    const cuentas = (await client.query(`SELECT id, red, cuenta_id, nombre, page_id, sede, automatico, privado, desde, ultimo, error FROM meta_cuentas
      WHERE empresa_id = $1 ORDER BY red, nombre`, [empresaId])).rows;
    const ids = cuentas.map(c => c.id);
    const comentarios = ids.length ? (await client.query(`SELECT c.id, c.cuenta, m.red, m.nombre AS cuenta_nombre, c.autor, c.texto, c.publica, c.privada, c.estado, c.detalle, c.procesado
      FROM meta_comentarios c JOIN meta_cuentas m ON m.id = c.cuenta WHERE c.cuenta = ANY($1::int[]) ORDER BY c.procesado DESC LIMIT 40`, [ids])).rows : [];
    const publicaciones = ids.length ? (await client.query(`SELECT p.cuenta, m.red, m.nombre AS cuenta_nombre, p.publicacion_id, p.texto, p.fecha, p.enlace, p.me_gusta, p.comentarios
      FROM meta_publicaciones p JOIN meta_cuentas m ON m.id = p.cuenta WHERE p.cuenta = ANY($1::int[]) ORDER BY p.fecha DESC NULLS LAST LIMIT 60`, [ids])).rows : [];
    const desde = d => publicaciones.filter(p => p.fecha && Date.now() - new Date(p.fecha).getTime() <= d * 86400000);
    const suma = (l, k) => l.reduce((t, x) => t + Number(x[k] || 0), 0);
    const pendiente = (await client.query('SELECT datos, creado FROM meta_disponibles WHERE empresa_id = $1', [empresaId])).rows[0];
    return {
      ajustes: { app_id: await ajuste('app_id'), config_id: await ajuste('config_id'), secreto: Boolean(await A.secretoAppMeta()), vuelta: req ? await direccionVuelta(req) : '' },
      cuentas, comentarios, publicaciones,
      reporte: { semana: { publicaciones: desde(7).length, me_gusta: suma(desde(7), 'me_gusta'), comentarios: suma(desde(7), 'comentarios') },
        mes: { publicaciones: desde(30).length, me_gusta: suma(desde(30), 'me_gusta'), comentarios: suma(desde(30), 'comentarios') } },
      por_elegir: pendiente ? disponiblesSinToken(pendiente) : null,
      respondidos_hoy: Number((await client.query(`SELECT COUNT(*) AS n FROM meta_comentarios WHERE cuenta = ANY($1::int[]) AND estado = 'respondido' AND procesado >= date_trunc('day', NOW())`, [ids])).rows[0].n)
    };
  }
  function disponiblesSinToken(fila) {
    let lista = [];
    try { lista = JSON.parse(A.descifrarAuto(fila.datos) || '[]'); } catch (e) { lista = []; }
    return lista.map(p => ({ id: p.id, nombre: p.nombre, instagram: p.instagram ? { id: p.instagram.id, usuario: p.instagram.usuario } : null }));
  }

  // ---------- Revisar comentarios y responder ----------
  async function respuestaIA(cuenta, comentario, publicacion) {
    const pregunta = `Comentario en una publicación de ${cuenta.red === 'instagram' ? 'Instagram' : 'Facebook'} de la empresa.\n` +
      (publicacion ? `Publicación: «${String(publicacion).slice(0, 600)}»\n` : '') + `Comentario de ${comentario.autor || 'un cliente'}: «${comentario.texto}»`;
    const auto = A.iaAutomatizacion ? await A.iaAutomatizacion(cuenta.empresa_id, comentario.texto) : null;
    if (auto && auto.clave) {
      const instruccion = 'Vas a contestar un comentario público de una red social. Responde SOLO con un JSON: {"publica":"...","privada":"..."}. ' +
        '"publica": una frase corta y amable (máximo 20 palabras), sin precios ni datos personales; si vas a escribirle por privado, dilo («te escribimos por privado 📩»). ' +
        '"privada": la respuesta completa a lo que pidió, con los datos del negocio; vacía si solo felicita o agradece. No inventes datos.';
      const control = new AbortController(); const reloj = setTimeout(() => control.abort(), 45000);
      try {
        const r = await fetch(A.OPENROUTER + '/chat/completions', { method: 'POST', signal: control.signal,
          headers: { Authorization: 'Bearer ' + auto.clave, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: auto.modelo, max_tokens: 700, messages: [{ role: 'system', content: auto.prompt + '\n\n' + instruccion }, { role: 'user', content: pregunta }] }) });
        const d = await r.json().catch(() => ({}));
        const t = String((d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || '');
        const m = t.match(/\{[\s\S]*\}/);
        if (m) { const j = JSON.parse(m[0]); return { publica: String(j.publica || '').trim(), privada: String(j.privada || '').trim() }; }
        if (t.trim()) return { publica: '', privada: t.trim() };
      } finally { clearTimeout(reloj); }
      throw new Error('La IA no respondió.');
    }
    // Empresa con Base del asistente (ej. Somos Viajes): la respuesta completa va por privado; la pública es corta y fija.
    const fila = (await client.query('SELECT conocimiento_sedes FROM empresas WHERE id = $1', [cuenta.empresa_id])).rows[0] || {};
    const sedes = String(fila.conocimiento_sedes || '').split(',').map(s => s.trim()).filter(Boolean);
    const r = await conocimiento.responder(cuenta.empresa_id, { sede: cuenta.sede || sedes[0] || '', mensajes: [{ rol: 'cliente', texto: pregunta }] });
    return { publica: '', privada: String((r && r.respuesta) || '').trim() };
  }

  async function atenderComentario(cuenta, token, c, publicacion) {
    // Primero se anota (así no se responde dos veces aunque el servidor se reinicie a mitad).
    const nuevo = await client.query(`INSERT INTO meta_comentarios (cuenta, comentario_id, publicacion_id, autor, texto, creado_en, estado)
      VALUES ($1, $2, $3, $4, $5, $6, 'atendiendo') ON CONFLICT (comentario_id) DO NOTHING`, [cuenta.id, c.id, c.publicacion_id, c.autor || '', c.texto || '', c.creado || null]);
    if (!nuevo.rowCount) return false;   // ya atendido antes
    const conPrivado = cuenta.privado && pideAlgo(c.texto);
    let publica = '', privada = '', detalle = '';
    if (conPrivado) {
      try { const r = await respuestaIA(cuenta, c, publicacion); publica = r.publica; privada = r.privada; }
      catch (e) { detalle = 'IA: ' + e.message; }
    }
    const nombre = primerNombre(c.autor);
    if (!publica) publica = conPrivado && privada ? `¡Gracias por comentar${nombre ? ', ' + nombre : ''}! Te escribimos por privado 📩` : RESPUESTA_GRACIAS;
    let estado = 'respondido';
    try {
      await graph('POST', cuenta.red === 'instagram' ? `${c.id}/replies` : `${c.id}/comments`, { message: publica.slice(0, 1000) }, token);
    } catch (e) { estado = 'error'; detalle = (detalle ? detalle + ' · ' : '') + 'Respuesta pública: ' + e.message; }
    if (conPrivado && privada) {
      try { await graph('POST', `${cuenta.page_id}/messages`, { recipient: { comment_id: c.id }, message: { text: privada.slice(0, 1900) } }, token); }
      catch (e) { estado = 'error'; detalle = (detalle ? detalle + ' · ' : '') + 'Mensaje privado: ' + e.message; privada = ''; }
    } else privada = '';
    await client.query('UPDATE meta_comentarios SET publica = $2, privada = $3, estado = $4, detalle = $5, procesado = NOW() WHERE comentario_id = $1',
      [c.id, publica, privada, estado, detalle.slice(0, 600)]);
    // Si se le escribió por privado, la persona entra al CRM de la empresa (origen «Comentario»).
    if (privada && ganchos.comentario) {
      try { await ganchos.comentario({ empresa_id: cuenta.empresa_id, red: cuenta.red, autor: c.autor || '', autor_id: c.autor_id || '', texto: c.texto || '' }); }
      catch (e) { console.log('Comentario → CRM:', e.message); }
    }
    return true;
  }

  async function guardarPublicacion(cuenta, p) {
    await client.query(`INSERT INTO meta_publicaciones (cuenta, publicacion_id, texto, fecha, enlace, me_gusta, comentarios, actualizado)
      VALUES ($1, $2, $3, $4, $5, $6, $7, NOW()) ON CONFLICT (cuenta, publicacion_id) DO UPDATE SET texto = EXCLUDED.texto, enlace = EXCLUDED.enlace,
      me_gusta = EXCLUDED.me_gusta, comentarios = EXCLUDED.comentarios, actualizado = NOW()`,
      [cuenta.id, p.id, String(p.texto || '').slice(0, 500), p.fecha || null, p.enlace || '', Number(p.me_gusta) || 0, Number(p.comentarios) || 0]);
  }

  async function revisarCuenta(cuenta) {
    const token = A.descifrarAuto(cuenta.token_enc);
    if (!token) throw new Error('Falta volver a conectar esta cuenta.');
    const desde = new Date(cuenta.desde).getTime();
    let atendidos = 0;
    if (cuenta.red === 'facebook') {
      const d = await graph('GET', `${cuenta.cuenta_id}/posts`, {
        fields: 'id,message,created_time,permalink_url,reactions.summary(total_count).limit(0),comments.summary(total_count).order(reverse_chronological).limit(25){id,message,from,created_time,parent}',
        limit: 15 }, token);
      for (const p of d.data || []) {
        await guardarPublicacion(cuenta, { id: p.id, texto: p.message, fecha: p.created_time, enlace: p.permalink_url,
          me_gusta: p.reactions && p.reactions.summary && p.reactions.summary.total_count, comentarios: p.comments && p.comments.summary && p.comments.summary.total_count });
        if (!cuenta.automatico) continue;
        for (const c of (p.comments && p.comments.data) || []) {
          if (c.parent || (c.from && c.from.id === cuenta.cuenta_id) || new Date(c.created_time).getTime() < desde || atendidos >= 20) continue;
          if (await atenderComentario(cuenta, token, { id: c.id, publicacion_id: p.id, autor: c.from && c.from.name, autor_id: c.from && c.from.id, texto: c.message, creado: c.created_time }, p.message)) atendidos++;
        }
      }
    } else {
      const d = await graph('GET', `${cuenta.cuenta_id}/media`, {
        fields: 'id,caption,timestamp,permalink,like_count,comments_count,comments.limit(25){id,text,username,timestamp,from}', limit: 15 }, token);
      for (const p of d.data || []) {
        await guardarPublicacion(cuenta, { id: p.id, texto: p.caption, fecha: p.timestamp, enlace: p.permalink, me_gusta: p.like_count, comentarios: p.comments_count });
        if (!cuenta.automatico) continue;
        for (const c of (p.comments && p.comments.data) || []) {
          const propio = (c.username && c.username === cuenta.nombre) || (c.from && c.from.id === cuenta.cuenta_id);
          if (propio || new Date(c.timestamp).getTime() < desde || atendidos >= 20) continue;
          if (await atenderComentario(cuenta, token, { id: c.id, publicacion_id: p.id, autor: c.username || (c.from && c.from.username), autor_id: c.from && c.from.id, texto: c.text, creado: c.timestamp }, p.caption)) atendidos++;
        }
      }
    }
    return atendidos;
  }

  const ganchos = {};
  let revisando = false;
  async function revisarTodo(empresaId) {
    if (revisando) return { ocupado: true };
    revisando = true;
    try {
      const cuentas = (await client.query(`SELECT * FROM meta_cuentas WHERE ${empresaId ? 'empresa_id = $1' : 'TRUE'} ORDER BY id`, empresaId ? [empresaId] : [])).rows;
      let total = 0;
      for (const c of cuentas) {
        try { total += await revisarCuenta(c); await client.query("UPDATE meta_cuentas SET ultimo = NOW(), error = '' WHERE id = $1", [c.id]); }
        catch (e) { await client.query('UPDATE meta_cuentas SET ultimo = NOW(), error = $2 WHERE id = $1', [c.id, String(e.message).slice(0, 300)]); }
      }
      return { revisadas: cuentas.length, respondidos: total };
    } finally { revisando = false; }
  }

  // ---------- Vuelta de Facebook (/api/oficina/meta/volver) ----------
  // Se atiende SIN la sesión: la cookie de Oficina es SameSite=Strict y el navegador no la manda cuando se llega desde
  // facebook.com. Se valida con el «state» firmado (empresa + usuario + hora, vence en 30 min) y se responde con una
  // página que vuelve a Oficina desde aquí mismo (así la cookie sí viaja y la sesión sigue abierta).
  async function vuelta(req, res) {
    const q = new URL(req.url, 'http://x').searchParams;
    const d = leerFirma(q.get('state'));
    const volverA = msg => {
      const destino = '/oficina?ir=redes&' + (d && d.k === 'anuncios' ? 'anuncios' : 'meta') + '=' + encodeURIComponent(msg) + (d ? '&empresa=' + Number(d.e) : '');
      const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${destino.replace(/"/g, '&quot;')}"><title>Volviendo a Oficina…</title></head>` +
        `<body style="font-family:system-ui,sans-serif;padding:40px;color:#334155">Volviendo a Oficina… <a href="${destino.replace(/"/g, '&quot;')}">Si no pasa nada, haz clic aquí</a>.</body></html>`;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
      res.end(html);
    };
    if (!d) return volverA('error:El enlace venció o no es válido. Vuelve a presionar «Conectar Facebook e Instagram».');
    if (q.get('error')) return volverA('error:' + (q.get('error_description') || 'Se canceló la conexión con Facebook.'));
    try {
      const appId = await ajuste('app_id'), secreto = await A.secretoAppMeta();
      const corto = await graph('GET', 'oauth/access_token', { client_id: appId, client_secret: secreto, redirect_uri: await direccionVuelta(req), code: q.get('code') });
      const largo = await graph('GET', 'oauth/access_token', { grant_type: 'fb_exchange_token', client_id: appId, client_secret: secreto, fb_exchange_token: corto.access_token });
      // «Conectar anuncios» (meta-anuncios.js) usa esta misma vuelta: guarda el token de usuario y sus cuentas publicitarias.
      if (d.k === 'anuncios') {
        if (!ganchos.anuncios) return volverA('error:El módulo de anuncios no está disponible.');
        const n = await ganchos.anuncios({ empresa: Number(d.e), usuario: String(d.u), token: largo.access_token || corto.access_token, vence_seg: Number(largo.expires_in) || 0 });
        return volverA(n ? 'anuncios' : 'error:Facebook no devolvió ninguna cuenta publicitaria. Revisa que tengas acceso a la cuenta y que la hayas marcado al conectar.');
      }
      const paginas = await graph('GET', 'me/accounts', { fields: 'id,name,access_token,instagram_business_account{id,username}', limit: 100 }, largo.access_token || corto.access_token);
      const lista = (paginas.data || []).map(p => ({ id: p.id, nombre: p.name, token: p.access_token,
        instagram: p.instagram_business_account ? { id: p.instagram_business_account.id, usuario: p.instagram_business_account.username || '' } : null }));
      if (!lista.length) return volverA('error:Facebook no devolvió ninguna página. Revisa que seas administrador de la página y que la hayas marcado al conectar.');
      await client.query(`INSERT INTO meta_disponibles (empresa_id, usuario, datos, creado) VALUES ($1, $2, $3, NOW())
        ON CONFLICT (empresa_id) DO UPDATE SET usuario = EXCLUDED.usuario, datos = EXCLUDED.datos, creado = NOW()`, [Number(d.e), String(d.u), A.cifrarAuto(JSON.stringify(lista))]);
      await registrar({ usuario: String(d.u), nombre: String(d.u) }, 'meta_vuelta', 'meta', Number(d.e), '', '', lista.length + ' página(s) devueltas por Facebook').catch(() => {});
      return volverA('elegir');
    } catch (e) { return volverA('error:' + e.message); }
  }

  // ---------- Rutas de Oficina (/api/oficina/meta/...) ----------
  async function manejarOficina(req, res, url, u, { json, leerCuerpo }) {
    const q = new URL(req.url, 'http://x').searchParams;
    const esProg = u.grupo === 'Programador';
    const f = req.method === 'POST' ? (await leerCuerpo(req)) || {} : {};
    const empresaId = Number(q.get('empresa') || f.empresa_id) || 0;
    try {
      if (req.method === 'GET' && url === '/api/oficina/meta') {
        if (!empresaId) return json(res, 400, { error: 'Elige la empresa.' });
        return json(res, 200, await datosPantalla(empresaId, req));
      }
      if (req.method === 'POST' && url === '/api/oficina/meta/ajustes') {
        if (!esProg) return json(res, 403, { error: 'Solo el programador cambia la conexión con Meta.' });
        const appId = String(f.app_id || '').trim(), configId = String(f.config_id || '').trim(), vuelta = String(f.vuelta || '').trim();
        if (appId && !/^\d{6,20}$/.test(appId)) return json(res, 400, { error: 'El identificador de la app son solo números (ej. 3276465299213121).' });
        if (configId && !/^\d{6,25}$/.test(configId)) return json(res, 400, { error: 'El identificador de la configuración son solo números.' });
        if (vuelta && !/^https:\/\/[^\s]+\/api\/oficina\/meta\/volver$/.test(vuelta)) return json(res, 400, { error: 'La dirección de vuelta debe ser https://…/api/oficina/meta/volver' });
        await ponerAjuste('app_id', appId); await ponerAjuste('config_id', configId); await ponerAjuste('vuelta', vuelta);
        await registrar(u, 'meta_ajustes', 'meta', 'app', '', '', `app ${appId || '—'} · configuración ${configId || '—'}`);
        return json(res, 200, { ok: true });
      }
      if (req.method === 'GET' && url === '/api/oficina/meta/conectar') {
        if (!empresaId) return json(res, 400, { error: 'Elige la empresa.' });
        const appId = await ajuste('app_id');
        if (!appId) return json(res, 400, { error: 'Falta el identificador de la app de Meta (Oficina → Redes → Facebook e Instagram → Ajustes).' });
        if (!(await A.secretoAppMeta())) return json(res, 400, { error: 'Falta la clave secreta de la app de Meta (Conexión con WhatsApp → clave secreta de la app).' });
        const configId = await ajuste('config_id');
        const p = new URLSearchParams({ client_id: appId, redirect_uri: await direccionVuelta(req), state: firmar({ e: empresaId, u: u.usuario, t: Date.now() }), response_type: 'code' });
        if (configId) p.set('config_id', configId); else p.set('scope', PERMISOS.join(','));
        return json(res, 200, { url: `${DIALOGO()}/${VERSION}/dialog/oauth?${p.toString()}` });
      }
      if (req.method === 'POST' && url === '/api/oficina/meta/elegir') {
        const fila = (await client.query('SELECT * FROM meta_disponibles WHERE empresa_id = $1', [empresaId])).rows[0];
        if (!fila) return json(res, 400, { error: 'Primero presiona «Conectar Facebook e Instagram».' });
        let lista = []; try { lista = JSON.parse(A.descifrarAuto(fila.datos) || '[]'); } catch (e) { lista = []; }
        const ids = (Array.isArray(f.ids) ? f.ids : []).map(String);
        const elegidas = lista.filter(p => ids.includes(String(p.id)));
        if (!elegidas.length) return json(res, 400, { error: 'Marca al menos una página.' });
        for (const p of elegidas) {
          const tok = A.cifrarAuto(p.token);
          await client.query(`INSERT INTO meta_cuentas (empresa_id, red, cuenta_id, nombre, page_id, token_enc, desde) VALUES ($1, 'facebook', $2, $3, $2, $4, NOW())
            ON CONFLICT (empresa_id, red, cuenta_id) DO UPDATE SET nombre = EXCLUDED.nombre, token_enc = EXCLUDED.token_enc, error = ''`, [empresaId, p.id, p.nombre, tok]);
          if (p.instagram) await client.query(`INSERT INTO meta_cuentas (empresa_id, red, cuenta_id, nombre, page_id, token_enc, desde) VALUES ($1, 'instagram', $2, $3, $4, $5, NOW())
            ON CONFLICT (empresa_id, red, cuenta_id) DO UPDATE SET nombre = EXCLUDED.nombre, page_id = EXCLUDED.page_id, token_enc = EXCLUDED.token_enc, error = ''`, [empresaId, p.instagram.id, p.instagram.usuario, p.id, tok]);
        }
        await client.query('DELETE FROM meta_disponibles WHERE empresa_id = $1', [empresaId]);
        await registrar(u, 'meta_conectar', 'meta', empresaId, '', '', elegidas.map(p => p.nombre + (p.instagram ? ' + @' + p.instagram.usuario : '')).join(', '));
        revisarTodo(empresaId).catch(() => {});
        return json(res, 200, { ok: true, conectadas: elegidas.length });
      }
      if (req.method === 'POST' && url === '/api/oficina/meta/cuenta') {
        const c = (await client.query('SELECT * FROM meta_cuentas WHERE id = $1', [Number(f.id) || 0])).rows[0];
        if (!c || c.empresa_id !== empresaId) return json(res, 404, { error: 'Cuenta no encontrada.' });
        if (f.quitar) {
          await client.query('DELETE FROM meta_cuentas WHERE id = $1', [c.id]);
          await registrar(u, 'meta_quitar', 'meta', c.id, c.nombre, '', c.red);
          return json(res, 200, { ok: true });
        }
        await client.query('UPDATE meta_cuentas SET automatico = COALESCE($2, automatico), privado = COALESCE($3, privado), sede = COALESCE($4, sede) WHERE id = $1',
          [c.id, typeof f.automatico === 'boolean' ? f.automatico : null, typeof f.privado === 'boolean' ? f.privado : null, typeof f.sede === 'string' ? f.sede.slice(0, 60) : null]);
        await registrar(u, 'meta_cuenta', 'meta', c.id, '', '', `${c.red} ${c.nombre}: automático ${f.automatico}, privado ${f.privado}`);
        return json(res, 200, { ok: true });
      }
      if (req.method === 'POST' && url === '/api/oficina/meta/revisar') {
        return json(res, 200, await revisarTodo(empresaId || undefined));
      }
      return json(res, 404, { error: 'No existe esa ruta.' });
    } catch (e) {
      return json(res, e.codigo || 500, { error: e.codigo ? e.message : 'No se pudo completar: ' + e.message });
    }
  }

  // Para meta-anuncios.js: mismas llamadas a Meta, misma firma y misma dirección de vuelta (ya registrada en Meta).
  const interno = { graph, firmar, ajuste, direccionVuelta, VERSION, DIALOGO, alVolverAnuncios: f => { ganchos.anuncios = f; }, alComentario: f => { ganchos.comentario = f; } };
  return { activo, preparar, manejarOficina, vuelta, revisarTodo, interno, _probar: { pideAlgo, firmar, leerFirma } };
};
