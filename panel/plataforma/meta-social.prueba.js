// Uso: PGPASSWORD=... node panel/plataforma/meta-social.prueba.js (base de prueba «meta_prueba»; necesita el módulo pg).
// Prueba del módulo Facebook e Instagram (meta-social.js) con un Meta simulado y una IA simulada.
// Conectar → elegir páginas → comentarios (público + privado) → reporte de me gusta → apagar → quitar.
process.env.META_GRAPH = 'http://127.0.0.1:3998';
const http = require('http');
const { Client } = require('pg');
const crearMetaSocial = require('./meta-social.js');
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 260) : ''));
const ahora = () => new Date().toISOString();
const hace = min => new Date(Date.now() - min * 60000).toISOString();

// ---------- Meta simulado ----------
const llamadas = [];
const estado = {
  fbComentarios: [], igComentarios: [], fb222: [], fallaPublica: new Set()
};
function enviar(res, code, d) { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(d)); }
http.createServer((req, res) => {
  let cuerpo = ''; req.on('data', d => cuerpo += d); req.on('end', () => {
    const u = new URL(req.url, 'http://x'); const ruta = u.pathname.replace(/^\/v27\.0\//, '');
    const params = req.method === 'GET' ? Object.fromEntries(u.searchParams) : Object.fromEntries(new URLSearchParams(cuerpo));
    llamadas.push({ metodo: req.method, ruta, params });
    if (ruta === 'oauth/access_token') return enviar(res, 200, { access_token: params.fb_exchange_token ? 'usuario-largo' : 'usuario-corto' });
    if (ruta === 'me/accounts') return enviar(res, 200, { data: [
      { id: '111', name: 'Kaizen Consulting', access_token: 'TOKEN-PAGINA-111', instagram_business_account: { id: '999', username: 'kaizenconsultor.ia' } },
      { id: '222', name: 'Somos Viajes Punta Cana', access_token: 'TOKEN-PAGINA-222' } ] });
    if (ruta === '111/posts') return enviar(res, 200, { data: [{ id: '111_p1', message: 'Automatiza tu negocio con IA', created_time: hace(60), permalink_url: 'https://fb.com/p1',
      reactions: { summary: { total_count: 7 } }, comments: { summary: { total_count: estado.fbComentarios.length }, data: estado.fbComentarios } }] });
    if (ruta === '222/posts') return enviar(res, 200, { data: [{ id: '222_p1', message: 'Traslados en Punta Cana', created_time: hace(30), permalink_url: 'https://fb.com/sv1',
      reactions: { summary: { total_count: 3 } }, comments: { summary: { total_count: estado.fb222.length }, data: estado.fb222 } }] });
    if (ruta === '999/media') return enviar(res, 200, { data: [{ id: 'm1', caption: 'Hola, soy tu consultor IA', timestamp: hace(120), permalink: 'https://ig.com/m1',
      like_count: 12, comments_count: estado.igComentarios.length, comments: { data: estado.igComentarios } }] });
    const pub = ruta.match(/^(.+)\/(comments|replies)$/);
    if (pub && req.method === 'POST') {
      if (estado.fallaPublica.has(pub[1])) return enviar(res, 400, { error: { message: 'Permisos insuficientes', code: 10 } });
      return enviar(res, 200, { id: 'resp_' + pub[1] });
    }
    if (/^\d+\/messages$/.test(ruta) && req.method === 'POST') return enviar(res, 200, { recipient_id: 'psid', message_id: 'm_' + Date.now() });
    enviar(res, 404, { error: { message: 'ruta simulada no existe: ' + ruta } });
  });
}).listen(3998, '127.0.0.1');
// ---------- IA simulada (OpenRouter) ----------
const pedidosIA = [];
http.createServer((req, res) => { let b = ''; req.on('data', d => b += d); req.on('end', () => {
  const j = JSON.parse(b); pedidosIA.push(j);
  enviar(res, 200, { choices: [{ message: { content: '{"publica":"¡Gracias! Te escribimos por privado 📩","privada":"La automatización cuesta desde US$ 100 al mes. ¿Te cuento más?"}' } }] });
}); }).listen(3997, '127.0.0.1');

(async () => {
  const client = new Client({ host: '127.0.0.1', user: 'postgres', password: process.env.PGPASSWORD || 'prueba123', database: process.env.PGDATABASE || 'meta_prueba' }); await client.connect();
  await client.query('DROP TABLE IF EXISTS meta_comentarios, meta_publicaciones, meta_cuentas, meta_disponibles, meta_ajustes CASCADE');
  await client.query('CREATE TABLE IF NOT EXISTS empresas (id INT PRIMARY KEY, nombre TEXT, conocimiento_sedes TEXT NOT NULL DEFAULT \'\')');
  await client.query("INSERT INTO empresas VALUES (8, 'Kaizen', ''), (28, 'Somos Viajes', 'Punta Cana, Orlando') ON CONFLICT DO NOTHING");
  const cifrar = s => s ? 'enc:' + Buffer.from(String(s)).toString('base64') : '';
  const A = {
    OPENROUTER: 'http://127.0.0.1:3997/v1', cifrarAuto: cifrar, descifrarAuto: s => String(s || '').startsWith('enc:') ? Buffer.from(s.slice(4), 'base64').toString() : '',
    secretoAppMeta: async () => 'SECRETO-APP', iaAutomatizacion: async (id) => id === 8 ? { prompt: 'Eres la IA de Kaizen.', clave: 'sk-prueba', modelo: 'modelo-x' } : null
  };
  const pedidosBase = [];
  const conocimiento = { responder: async (id, o) => { pedidosBase.push({ id, o }); return { respuesta: 'Sí, hacemos traslados al aeropuerto PUJ. Te paso las tarifas por aquí.' }; } };
  const auditoria = [];
  const m = crearMetaSocial({ client, config: { sesion: { secreto: 'secreto-sesion' } }, registrar: async (...a) => auditoria.push(a), A, conocimiento });
  await m.preparar();
  const prog = { usuario: 'kaizen', grupo: 'Programador' }, socio = { usuario: 'jose', grupo: 'Socio' };
  const llamar = async (u, metodo, ruta, cuerpo) => {
    const req = { method: metodo, url: ruta, headers: { host: 'oficina.prueba', 'x-forwarded-proto': 'https' } };
    const out = {}; const res = { writeHead: (c, h) => { out.code = c; out.headers = h; }, end: () => {} };
    await m.manejarOficina(req, res, ruta.split('?')[0], u, { json: (r, c, d) => { out.code = c; out.d = d; }, leerCuerpo: async () => cuerpo || {} });
    return out;
  };

  // 1. Sin ajustes no deja conectar.
  let r = await llamar(prog, 'GET', '/api/oficina/meta/conectar?empresa=8');
  ok('sin el identificador de la app: no deja conectar y explica qué falta', r.code === 400 && /identificador de la app/.test(r.d.error), r.d);
  r = await llamar(socio, 'POST', '/api/oficina/meta/ajustes', { app_id: '3276465299213121' });
  ok('el socio no puede cambiar los ajustes de Meta', r.code === 403);
  r = await llamar(prog, 'POST', '/api/oficina/meta/ajustes', { app_id: 'abc' });
  ok('identificador inválido: lo rechaza', r.code === 400);
  r = await llamar(prog, 'POST', '/api/oficina/meta/ajustes', { app_id: '3276465299213121' });
  ok('el programador guarda el identificador de la app', r.code === 200);
  r = await llamar(prog, 'GET', '/api/oficina/meta?empresa=8');
  ok('pantalla: muestra la dirección de vuelta para Meta y que la clave secreta está', r.d.ajustes.vuelta === 'https://oficina.prueba/api/oficina/meta/volver' && r.d.ajustes.secreto === true, r.d.ajustes);

  // 2. Conectar → Facebook → volver.
  r = await llamar(prog, 'GET', '/api/oficina/meta/conectar?empresa=8');
  const enlace = new URL(r.d.url);
  ok('el botón lleva al inicio de sesión de Facebook con la app, la vuelta y los permisos', enlace.pathname === '/v27.0/dialog/oauth' && enlace.searchParams.get('client_id') === '3276465299213121'
    && enlace.searchParams.get('redirect_uri') === 'https://oficina.prueba/api/oficina/meta/volver' && /pages_manage_engagement/.test(enlace.searchParams.get('scope')) && /instagram_manage_comments/.test(enlace.searchParams.get('scope')), r.d.url);
  const estadoFirmado = enlace.searchParams.get('state');
  // La vuelta de Facebook llega SIN sesión (cookie SameSite=Strict): se valida con el enlace firmado.
  const vueltaSinSesion = async ruta => { const out = {}; await m.vuelta({ method: 'GET', url: ruta, headers: { host: 'oficina.prueba', 'x-forwarded-proto': 'https' } },
    { writeHead: (c, h) => { out.code = c; out.headers = h; }, end: x => { out.html = String(x || ''); } }); return out; };
  r = await vueltaSinSesion('/api/oficina/meta/volver?code=abc&state=' + encodeURIComponent(estadoFirmado.slice(0, -2) + 'xx'));
  ok('enlace alterado: no conecta (vuelve a Oficina con el error)', r.code === 200 && /meta=error/.test(r.html) && !llamadas.some(x => x.ruta === 'oauth/access_token'));
  r = await vueltaSinSesion('/api/oficina/meta/volver?error=access_denied&error_description=Cancelado&state=' + encodeURIComponent(estadoFirmado));
  ok('si la persona cancela en Facebook: vuelve con el aviso', /meta=error%3ACancelado/.test(r.html), r.html.slice(0, 160));
  r = await vueltaSinSesion('/api/oficina/meta/volver?code=abc&state=' + encodeURIComponent(estadoFirmado));
  ok('vuelta correcta SIN sesión: página que regresa a Oficina → Redes para elegir', r.code === 200 && /http-equiv="refresh" content="0;url=\/oficina\?ir=redes&meta=elegir&empresa=8"/.test(r.html) && r.headers['Cache-Control'] === 'no-store', r.html.slice(0, 200));
  ok('queda anotado quién conectó (el usuario del enlace firmado)', (await client.query('SELECT usuario FROM meta_disponibles WHERE empresa_id = 8')).rows[0].usuario === 'kaizen');
  const canje = llamadas.filter(x => x.ruta === 'oauth/access_token');
  ok('cambia el código por un token largo, usando la clave secreta guardada', canje.length === 2 && canje[0].params.client_secret === 'SECRETO-APP' && canje[1].params.grant_type === 'fb_exchange_token');
  const guardado = (await client.query('SELECT datos FROM meta_disponibles WHERE empresa_id = 8')).rows[0].datos;
  ok('las páginas devueltas se guardan cifradas (el token no queda a la vista)', !guardado.includes('TOKEN-PAGINA-111'));
  r = await llamar(prog, 'GET', '/api/oficina/meta?empresa=8');
  ok('pantalla: lista las páginas para elegir, con su Instagram, sin tokens', r.d.por_elegir.length === 2 && r.d.por_elegir[0].instagram.usuario === 'kaizenconsultor.ia' && !JSON.stringify(r.d).includes('TOKEN-PAGINA'), r.d.por_elegir);

  // 3. Elegir la página de Kaizen (y su Instagram). Comentarios ANTES de conectar no se responden.
  estado.fbComentarios.push({ id: 'c_viejo', message: '¿precio?', from: { id: 'u0', name: 'Viejo Cliente' }, created_time: hace(500) });
  r = await llamar(prog, 'POST', '/api/oficina/meta/elegir', { empresa_id: 8, ids: [] });
  ok('sin marcar páginas: pide marcar al menos una', r.code === 400);
  r = await llamar(prog, 'POST', '/api/oficina/meta/elegir', { empresa_id: 8, ids: ['111'] });
  ok('elige la página: se conectan Facebook e Instagram', r.code === 200 && r.d.conectadas === 1);
  const cuentas = (await client.query('SELECT * FROM meta_cuentas WHERE empresa_id = 8 ORDER BY red')).rows;
  ok('quedan 2 cuentas (Facebook + Instagram) con el token cifrado', cuentas.length === 2 && cuentas.every(c => c.token_enc.startsWith('enc:')) && cuentas[1].red === 'instagram' && cuentas[1].page_id === '111', cuentas.map(c => c.red + ':' + c.cuenta_id));
  await new Promise(x => setTimeout(x, 400));   // la primera revisión corre sola al conectar

  // 4. Comentarios nuevos.
  await client.query("UPDATE meta_cuentas SET desde = NOW() - INTERVAL '10 minutes'");
  estado.fbComentarios.push({ id: 'c_pregunta', message: 'Hola, ¿cuánto cuesta automatizar mi WhatsApp?', from: { id: 'u1', name: 'Ana Pérez' }, created_time: ahora() });
  estado.fbComentarios.push({ id: 'c_emoji', message: '😍🔥', from: { id: 'u2', name: 'Luis' }, created_time: ahora() });
  estado.fbComentarios.push({ id: 'c_pagina', message: 'Gracias a todos', from: { id: '111', name: 'Kaizen Consulting' }, created_time: ahora() });
  estado.fbComentarios.push({ id: 'c_respuesta', message: 'respuesta a otro', from: { id: 'u3', name: 'Mia' }, created_time: ahora(), parent: { id: 'c_pregunta' } });
  estado.igComentarios.push({ id: 'ig_pregunta', text: 'precio? me interesa', username: 'cliente_ig', timestamp: ahora() });
  estado.igComentarios.push({ id: 'ig_propio', text: 'Gracias!', username: 'kaizenconsultor.ia', timestamp: ahora() });
  llamadas.length = 0;
  r = await llamar(prog, 'POST', '/api/oficina/meta/revisar', { empresa_id: 8 });
  ok('revisar ahora: responde 3 comentarios (FB pregunta, FB emoji, IG pregunta)', r.code === 200 && r.d.respondidos === 3, r.d);
  const posts = llamadas.filter(x => x.metodo === 'POST');
  const enviados = () => llamadas.filter(x => x.metodo === 'POST');
  const publica = id => enviados().find(x => x.ruta === id + '/comments' || x.ruta === id + '/replies');
  const privada = id => enviados().find(x => /\/messages$/.test(x.ruta) && JSON.parse(x.params.recipient).comment_id === id);
  ok('Facebook pregunta: respuesta pública corta de la IA', publica('c_pregunta') && publica('c_pregunta').params.message === '¡Gracias! Te escribimos por privado 📩');
  ok('Facebook pregunta: mensaje privado con la información (respuesta privada al comentario)', privada('c_pregunta') && /US\$ 100/.test(JSON.parse(privada('c_pregunta').params.message).text) && privada('c_pregunta').ruta === '111/messages');
  ok('emoji: solo las gracias en público, sin privado', publica('c_emoji') && publica('c_emoji').params.message === '¡Gracias por tu comentario! 🙌' && !privada('c_emoji'));
  ok('no responde a la propia página, a respuestas dentro de un hilo ni a comentarios de antes de conectar', !publica('c_pagina') && !publica('c_respuesta') && !publica('c_viejo'));
  ok('Instagram: responde con «replies» y manda privado por la página', publica('ig_pregunta') && publica('ig_pregunta').ruta === 'ig_pregunta/replies' && privada('ig_pregunta'));
  ok('Instagram: no se responde a sí mismo', !publica('ig_propio'));
  ok('la IA recibe la publicación y el comentario, con las instrucciones de JSON', pedidosIA.length >= 2 && /cuánto cuesta automatizar/.test(pedidosIA[0].messages[1].content) && /"publica"/.test(pedidosIA[0].messages[0].content));
  ok('usa el token de la página guardado', posts.every(x => x.params.access_token === 'TOKEN-PAGINA-111'));
  llamadas.length = 0;
  r = await llamar(prog, 'POST', '/api/oficina/meta/revisar', { empresa_id: 8 });
  ok('segunda vuelta: no repite ninguna respuesta', r.d.respondidos === 0 && !llamadas.some(x => x.metodo === 'POST'));

  // 5. Reporte de me gusta.
  r = await llamar(prog, 'GET', '/api/oficina/meta?empresa=8');
  const pf = r.d.publicaciones.find(p => p.publicacion_id === '111_p1'), pi = r.d.publicaciones.find(p => p.publicacion_id === 'm1');
  ok('reporte: me gusta y comentarios por publicación (Facebook 7, Instagram 12)', pf && pf.me_gusta === 7 && pi && pi.me_gusta === 12 && pf.enlace === 'https://fb.com/p1', [pf, pi]);
  ok('reporte: totales de 7 y 30 días', r.d.reporte.semana.me_gusta === 19 && r.d.reporte.mes.publicaciones === 2, r.d.reporte);
  ok('pantalla: últimos comentarios respondidos con lo público y lo privado', r.d.comentarios.length === 3 && r.d.comentarios.some(c => c.privada && c.estado === 'respondido') && r.d.respondidos_hoy === 3);

  // 6. Apagar: no responde, pero el reporte sigue.
  const fb = cuentas.find(c => c.red === 'facebook');
  r = await llamar(prog, 'POST', '/api/oficina/meta/cuenta', { empresa_id: 8, id: fb.id, automatico: false });
  estado.fbComentarios.push({ id: 'c_apagado', message: '¿tienen descuento?', from: { id: 'u5', name: 'Rosa' }, created_time: ahora() });
  llamadas.length = 0;
  await llamar(prog, 'POST', '/api/oficina/meta/revisar', { empresa_id: 8 });
  ok('apagado: no responde comentarios nuevos, pero sigue leyendo me gusta', !llamadas.some(x => x.metodo === 'POST' && /c_apagado/.test(x.ruta)) && llamadas.some(x => x.ruta === '111/posts'));
  r = await llamar(prog, 'POST', '/api/oficina/meta/cuenta', { empresa_id: 28, id: fb.id, automatico: true });
  ok('no se puede tocar una cuenta desde otra empresa', r.code === 404);
  r = await llamar(prog, 'POST', '/api/oficina/meta/cuenta', { empresa_id: 8, id: fb.id, automatico: true, privado: false });
  llamadas.length = 0;
  await llamar(prog, 'POST', '/api/oficina/meta/revisar', { empresa_id: 8 });
  ok('encendido «sin privado»: responde solo en público', publica('c_apagado') && !llamadas.some(x => /\/messages$/.test(x.ruta)));

  // 7. Empresa con Base del asistente (Somos Viajes): respuesta privada de la base, pública fija con el nombre.
  await client.query(`INSERT INTO meta_cuentas (empresa_id, red, cuenta_id, nombre, page_id, token_enc, desde) VALUES (28, 'facebook', '222', 'Somos Viajes Punta Cana', '222', $1, NOW() - INTERVAL '5 minutes')`, [cifrar('TOKEN-PAGINA-222')]);
  estado.fb222.push({ id: 'sv_1', message: '¿Tienen traslado al aeropuerto de Punta Cana?', from: { id: 'u9', name: 'Luis Gómez' }, created_time: ahora() });
  llamadas.length = 0;
  r = await llamar(prog, 'POST', '/api/oficina/meta/revisar', { empresa_id: 28 });
  ok('Somos Viajes: la respuesta privada sale de su Base del asistente (con su primera sede)', pedidosBase.length === 1 && pedidosBase[0].o.sede === 'Punta Cana' && privada('sv_1') && /traslados al aeropuerto/.test(JSON.parse(privada('sv_1').params.message).text));
  ok('Somos Viajes: pública con el nombre «¡Gracias por comentar, Luis! Te escribimos por privado 📩»', publica('sv_1') && publica('sv_1').params.message === '¡Gracias por comentar, Luis! Te escribimos por privado 📩');

  // 8. Si Meta rechaza la respuesta: queda el error a la vista.
  estado.fallaPublica.add('sv_2');
  estado.fb222.push({ id: 'sv_2', message: '¿Precio del tour a Saona?', from: { id: 'u10', name: 'Marta' }, created_time: ahora() });
  await llamar(prog, 'POST', '/api/oficina/meta/revisar', { empresa_id: 28 });
  const errC = (await client.query("SELECT estado, detalle FROM meta_comentarios WHERE comentario_id = 'sv_2'")).rows[0];
  ok('si Meta rechaza: queda «error» con el motivo', errC.estado === 'error' && /Permisos insuficientes/.test(errC.detalle), errC);

  // 9. Reglas de «¿pide algo?».
  const P = m._probar.pideAlgo;
  ok('detecta preguntas e interés', P('¿precio?') && P('me interesa') && P('info por favor') && P('cuánto sale') && !P('😍😍') && !P('Excelente') && !P('Qué lindo'));

  // 10. Quitar.
  r = await llamar(prog, 'POST', '/api/oficina/meta/cuenta', { empresa_id: 8, id: fb.id, quitar: true });
  ok('quitar: la cuenta y sus comentarios se borran', r.code === 200 && Number((await client.query('SELECT COUNT(*) FROM meta_cuentas WHERE id = $1', [fb.id])).rows[0].count) === 0);
  ok('todo queda en la auditoría', auditoria.some(a => a[1] === 'meta_conectar') && auditoria.some(a => a[1] === 'meta_quitar') && auditoria.some(a => a[1] === 'meta_ajustes'));

  await client.end();
  console.log(pasos.join('\n')); console.log(`\n${pasos.filter(p => p.startsWith('OK')).length} de ${pasos.length} pasos bien`);
  process.exit(0);
})().catch(e => { console.log(pasos.join('\n')); console.log('ERROR', e.stack); process.exit(1); });
