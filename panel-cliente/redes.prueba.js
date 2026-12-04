// Redes sociales con IA + programas por empresa + Catálogo con IA (3 dic).
// Levanta OpenRouter, fal.ai y Meta falsos (3394, 3393, 3392). El panel del cliente (3120) tiene que estar encendido con:
//   PANEL_CLIENTE_OPENROUTER=http://127.0.0.1:3394/chat PANEL_CLIENTE_FAL=http://127.0.0.1:3393
// y la Oficina de prueba (3301) para la tabla de programas. El publicador de Oficina se prueba aquí mismo con Meta falso.
const http = require('http');
const path = require('path');
const { Client } = require('pg');
const P = 'http://127.0.0.1:3120', O = 'http://127.0.0.1:3301', CLAVE = process.env.PANEL_CLIENTE_INTERNO || 'clave-interna-de-prueba-123';
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (!c ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const servir = (puerto, fn) => new Promise(ok => { const s = http.createServer((req, res) => { const t = []; req.on('data', c => t.push(c)); req.on('end', () => fn(req, res, Buffer.concat(t).toString())); }).listen(puerto, '127.0.0.1', () => ok(s)); });
const j = (res, c, d) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(d)); };
function sesion(base) {
  const cookies = {};
  return async (metodo, ruta, cuerpo, extra = {}) => {
    const r = await fetch(base + ruta, { method: metodo, redirect: 'manual', headers: { cookie: Object.entries(cookies).map(([k, v]) => k + '=' + v).join('; '), ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}), ...extra }, body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined });
    for (const sc of r.headers.getSetCookie()) { const [kv] = sc.split(';'); const i = kv.indexOf('='); cookies[kv.slice(0, i)] = kv.slice(i + 1); }
    const tipo = r.headers.get('content-type') || ''; let d = {};
    if (/json/.test(tipo)) { try { d = await r.json(); } catch (e) {} } else d = { bytes: (await r.arrayBuffer()).byteLength, tipo };
    return { code: r.status, d };
  };
}
const interno = (metodo, ruta, cuerpo) => fetch(P + ruta, { method: metodo, headers: { 'x-clave-interna': CLAVE, ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined }).then(async r => ({ code: r.status, d: await r.json().catch(() => ({})) }));

(async () => {
  // ---- Servicios falsos ----
  const llamadasIA = [], llamadasMeta = [];
  const sIA = await servir(3394, (req, res, cuerpo) => {
    const b = JSON.parse(cuerpo || '{}'); llamadasIA.push(b);
    if ((b.modalities || []).includes('image')) return j(res, 200, { choices: [{ message: { content: '', images: [{ type: 'image_url', image_url: { url: 'data:image/png;base64,' + PNG } }] } }] });
    const pide = JSON.stringify(b.messages);
    if (/catálogo de|Ordenas el catálogo/.test(pide)) return j(res, 200, { choices: [{ message: { content: '```json\n{"productos":[{"n":"Tubería PEX 16 mm","cat":"Tuberías","precio":"2.50","desc":"Flexible, no se oxida","tipoVenta":"Por unidad"},{"n":"Instalación","cat":"Servicios","precio":40,"servicio":true}]}\n```' }, finish_reason: 'stop' }] });
    const n = (pide.match(/láminas \d+|lámina (\d+)/g) || []).length;
    return j(res, 200, { choices: [{ message: { content: JSON.stringify({ texto: '💧 ¿Construyes casa nueva? La tubería PEX se instala en la mitad del tiempo.', hashtags: ['#PEX', '#Plomería'],
      laminas: Array.from({ length: Math.max(1, Math.min(5, n)) }, (_, i) => ({ titulo: 'Lámina ' + (i + 1), texto: 'Texto ' + (i + 1), prompt_imagen: 'pipes on a construction site' })), guion: 'Escena 1: tubería; Escena 2: instalación' }) }, finish_reason: 'stop' }] });
  });
  let videoListo = false;
  const sFal = await servir(3393, (req, res) => {
    if (req.url === '/video.mp4') { res.writeHead(200, { 'Content-Type': 'video/mp4' }); return res.end(Buffer.from('00000018667479706d703432', 'hex')); }
    if (req.headers.authorization !== 'Key clave-fal-prueba') return j(res, 401, { detail: 'no' });
    if (req.method === 'POST') return j(res, 200, { request_id: 'r1', status_url: 'http://127.0.0.1:3393/estado/r1', response_url: 'http://127.0.0.1:3393/resultado/r1' });
    if (req.url === '/estado/r1') { const st = videoListo ? 'COMPLETED' : 'IN_PROGRESS'; videoListo = true; return j(res, 200, { status: st }); }
    if (req.url === '/resultado/r1') return j(res, 200, { video: { url: 'http://127.0.0.1:3393/video.mp4' } });
    if (req.url === '/video.mp4') { res.writeHead(200, { 'Content-Type': 'video/mp4' }); return res.end(Buffer.from('00000018667479706d703432', 'hex')); }
    j(res, 404, {});
  });
  let nContenedor = 0;
  const sMeta = await servir(3392, async (req, res, cuerpo) => {
    const u = new URL(req.url, 'http://x'), datos = Object.fromEntries(new URLSearchParams(req.method === 'GET' ? u.search : cuerpo));
    llamadasMeta.push({ metodo: req.method, ruta: u.pathname, datos });
    if (datos.access_token !== 'tok-pagina') return j(res, 400, { error: { message: 'token malo' } });
    // Meta descarga la imagen desde el enlace público del Desk: así se comprueba que el enlace sirve.
    for (const k of ['image_url', 'video_url', 'url', 'file_url']) if (datos[k]) { const r = await fetch(datos[k]); if (!r.ok) return j(res, 400, { error: { message: 'No pude descargar ' + k } }); }
    if (/\/media$/.test(u.pathname) && req.method === 'POST') return j(res, 200, { id: 'cont' + (++nContenedor) });
    if (/\/media_publish$/.test(u.pathname)) return j(res, 200, { id: 'igmedia' + nContenedor });
    if (/\/(photos|videos|feed)$/.test(u.pathname)) return j(res, 200, { id: 'fb' + (++nContenedor), post_id: 'pagina_fb' + nContenedor });
    if (req.method === 'GET' && datos.fields === 'status_code') return j(res, 200, { status_code: 'FINISHED' });
    if (req.method === 'GET' && datos.fields === 'permalink') return j(res, 200, { permalink: 'https://instagram.test/p/' + u.pathname.split('/').pop() });
    if (req.method === 'GET' && datos.fields === 'permalink_url') return j(res, 200, { permalink_url: 'https://facebook.test/' + u.pathname.split('/').pop() });
    if (req.method === 'GET' && /like_count/.test(datos.fields)) return j(res, 200, { like_count: 7, comments_count: 2 });
    if (req.method === 'GET' && /likes/.test(datos.fields)) return j(res, 200, { likes: { summary: { total_count: 3 } }, comments: { summary: { total_count: 1 } } });
    j(res, 404, { error: { message: 'ruta falsa: ' + u.pathname } });
  });
  const db = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/desk_prueba' }); await db.connect();
  const of = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/oficina_prueba' }); await of.connect();
  const cfgAntes = (await db.query("SELECT desk_config FROM cuentas WHERE usuario = 'kaizen'")).rows[0].desk_config;
  const domAntes = (await db.query("SELECT desk_dominio FROM cuentas WHERE usuario = 'kaizen'")).rows[0].desk_dominio;
  await db.query("UPDATE cuentas SET desk_dominio = '' WHERE usuario = 'kaizen'");   // los enlaces públicos salen con la dirección de prueba
  const iaAntes = (await db.query("SELECT ia_clave FROM ajustes WHERE cuenta_id = (SELECT id FROM cuentas WHERE usuario = 'kaizen')")).rows[0];
  const limpiar = async () => {
    await db.query("DELETE FROM desk_redes_posts WHERE cuenta_id = (SELECT id FROM cuentas WHERE usuario = 'kaizen')").catch(() => {});
    await db.query("DELETE FROM desk_redes_cfg WHERE cuenta_id = (SELECT id FROM cuentas WHERE usuario = 'kaizen')").catch(() => {});
    await db.query("DELETE FROM desk_redes_videos WHERE cuenta_id = (SELECT id FROM cuentas WHERE usuario = 'kaizen')").catch(() => {});
    await db.query("DELETE FROM desk_usuarios WHERE usuario IN ('redes.prueba', 'gerente.prueba')");
    await db.query("DELETE FROM desk_datos WHERE cuenta_id = (SELECT id FROM cuentas WHERE usuario = 'kaizen') AND coleccion IN ('productos', 'categorias') AND (datos->>'n' IN ('Tubería PEX 16 mm', 'Tuberías prueba'))");
    await of.query("DELETE FROM meta_cuentas WHERE empresa_id = 42 AND cuenta_id IN ('ig-prueba', 'fb-prueba')");
  };
  await limpiar();
  try {
    // ---- Programas por empresa (lo que pone Oficina) ----
    let r = await interno('POST', '/api/interno/configurar', { usuario: 'kaizen', ia: { clave: 'clave-openrouter-falsa' }, desk: { programas: { redes: false, redes_publicar: false, video_ia: false, catalogo_ia: false, entrenamiento: true, ia_panel: true } } });
    ok('Oficina apaga y enciende programas', r.code === 200 && r.d.estado, r.d);
    const D = sesion(P);
    await D('POST', '/api/login', { usuario: 'kaizen', clave: 'ClaveKaizen123' });
    r = await D('GET', '/api/desk/yo');
    ok('el Desk sabe qué programas tiene', r.code === 200 && r.d.programas && r.d.programas.redes === false && r.d.programas.entrenamiento === true, r.d.programas);
    r = await D('GET', '/api/desk/redes');
    ok('sin el programa «Redes»: no entra', r.code === 403, r.d);
    // Gerente que no es el dueño: ve el Entrenamiento (antes solo lo veía el dueño)
    r = await interno('POST', '/api/interno/desk-usuarios', { usuario: 'kaizen', accion: 'crear', nombre: 'Gerente Prueba', nuevo_usuario: 'gerente.prueba', cargo: 'Gerente general', rol: 'gerente', clave: 'ClaveGerente123' });
    ok('crear un gerente (como el de PEX)', r.code === 200, r.d);
    const G = sesion(P);
    await G('POST', '/api/login', { usuario: 'gerente.prueba', clave: 'ClaveGerente123' });
    r = await G('GET', '/api/desk/yo');
    ok('el gerente ve la pestaña Entrenamiento', r.code === 200 && r.d.clasico === true, r.d.clasico);
    r = await G('GET', '/api/prueba/conversaciones');
    ok('… y puede usar el chat de prueba con su sesión del Desk', r.code === 200 && Array.isArray(r.d.conversaciones), r.code);
    await interno('POST', '/api/interno/configurar', { usuario: 'kaizen', desk: { programas: { entrenamiento: false } } });
    r = await G('GET', '/api/prueba/conversaciones');
    const yo2 = (await G('GET', '/api/desk/yo')).d;
    ok('con «Entrenamiento» apagado: no lo ve', r.code === 401 && yo2.clasico === false, { code: r.code, clasico: yo2.clasico });
    r = await interno('POST', '/api/interno/configurar', { usuario: 'kaizen', desk: { programas: { entrenamiento: true, redes: true, redes_publicar: true, video_ia: true, catalogo_ia: true }, video_ia: { clave: 'clave-fal-prueba' } } });
    ok('encender Redes, Publicar, Video y Catálogo con IA + clave de video', r.code === 200 && r.d.estado.desk.programas.redes && r.d.estado.desk.video_ia.conectado, r.d.estado && r.d.estado.desk);
    // ---- Oficina: tabla de programas ----
    const Of = sesion(O);
    await Of('POST', '/api/login', { usuario: 'prog', password: 'ClaveDePrueba123' });
    r = await Of('GET', '/api/central/panel-cliente/desk-programas');
    const filaK = (r.d.empresas || []).find(e => e.slug === 'kaizen');
    ok('Oficina: tabla de programas por empresa', r.code === 200 && filaK && filaK.programas.redes === true && r.d.nombres.redes, r.d);
    r = await Of('POST', '/api/central/panel-cliente/desk-programas', { slug: 'kaizen', programas: { catalogo_ia: false } });
    ok('Oficina: apagar un programa desde la tabla', r.code === 200 && r.d.programas && r.d.programas.catalogo_ia === false, r.d);
    await Of('POST', '/api/central/panel-cliente/desk-programas', { slug: 'kaizen', programas: { catalogo_ia: true } });
    // ---- Voz de la marca y crear con IA ----
    r = await D('PUT', '/api/desk/redes/config', { voz: 'Cercana y técnica', hashtags: '#PEXSolutions', colores: { fondo: '#0f766e', acento: '#f59e0b', texto: '#ffffff' }, aprobacion: 'gerente', horas: ['12:30', '18:30'] });
    ok('guardar la voz de la marca', r.code === 200 && r.d.config.voz === 'Cercana y técnica', r.d);
    r = await D('POST', '/api/desk/redes/generar', { idea: 'Promo de tubería PEX', formato: 'carrusel', slides: 3, redes: ['instagram', 'facebook'], objetivo: 'vender' });
    const sist = (llamadasIA[llamadasIA.length - 1] || {}).messages[0].content;
    ok('crear carrusel con IA (texto + láminas)', r.code === 200 && r.d.texto && r.d.laminas.length >= 1 && r.d.hashtags.length, r.d);
    ok('… la IA usa la voz de la marca', /Cercana y técnica/.test(sist) && /#PEXSolutions/.test(sist), sist.slice(0, 200));
    r = await D('POST', '/api/desk/redes/imagen', { prompt: 'pipes', formato: '4:5', estilo: 'foto' });
    ok('imagen con IA (OpenRouter)', r.code === 200 && r.d.id, r.d);
    const img1 = r.d.id;
    const sube = async (nombre, tipo, b64) => (await D('POST', '/api/desk/archivos', { nombre, datos: `data:${tipo};base64,${b64}`, ambito: 'redes' })).d.id;
    const img2 = await sube('lamina-2.png', 'image/png', PNG), vid = await sube('reel.mp4', 'video/mp4', Buffer.from('00000018667479706d703432', 'hex').toString('base64'));
    // ---- Video con IA (fal) ----
    r = await D('POST', '/api/desk/redes/video', { prompt: 'Reel de tubería', formato: '9:16' });
    ok('video con IA: pedido en cola', r.code === 200 && r.d.id, r.d);
    let v = (await D('GET', '/api/desk/redes/video/' + r.d.id)).d;
    ok('… primero sigue creándose', v.estado === 'creando' || v.estado === 'en_cola', v);
    v = (await D('GET', '/api/desk/redes/video/' + r.d.id)).d;
    ok('… luego queda listo en los archivos del Desk', v.estado === 'listo' && v.archivo_id, v);
    // ---- Publicaciones ----
    r = await D('POST', '/api/desk/redes/posts', { formato: 'carrusel', redes: ['instagram', 'facebook'], texto: 'Carrusel de prueba', media: [img1], estado: 'programado' });
    ok('carrusel con 1 sola lámina: no', r.code === 400, r.d);
    const ayer = new Date(Date.now() - 60000).toISOString();
    r = await D('POST', '/api/desk/redes/posts', { formato: 'carrusel', redes: ['instagram', 'facebook'], texto: 'Carrusel de prueba #PEX', media: [img1, img2], estado: 'programado', programado_para: ayer, con_ia: true });
    ok('el gerente programa un carrusel', r.code === 200 && r.d.estado === 'programado', r.d);
    const idCarrusel = r.d.id;
    r = await D('POST', '/api/desk/redes/posts', { formato: 'reel', redes: ['instagram', 'facebook'], texto: 'Reel de prueba', media: [vid], estado: 'programado', programado_para: ayer });
    const idReel = r.d.id;
    ok('programar un reel', r.code === 200, r.d);
    // Trabajador con permiso de Redes: lo suyo pasa por aprobación
    await interno('POST', '/api/interno/desk-usuarios', { usuario: 'kaizen', accion: 'crear', nombre: 'Redes Prueba', nuevo_usuario: 'redes.prueba', cargo: 'Community manager', rol: 'redes', clave: 'ClaveRedes123' });
    const T = sesion(P);
    await T('POST', '/api/login', { usuario: 'redes.prueba', clave: 'ClaveRedes123' });
    r = await T('POST', '/api/desk/redes/posts', { formato: 'post', redes: ['instagram'], texto: 'Post del trabajador', media: [img2], estado: 'programado', programado_para: ayer });
    ok('lo del trabajador queda «por aprobar»', r.code === 200 && r.d.estado === 'por_aprobar', r.d);
    const idPost = r.d.id;
    r = await T('POST', `/api/desk/redes/posts/${idPost}/aprobar`);
    ok('el trabajador no se aprueba solo', r.code === 403, r.d);
    let pend = await interno('GET', '/api/interno/redes/pendientes?usuario=kaizen');
    ok('Oficina todavía no ve lo que falta aprobar', !pend.d.posts.some(p => p.id === idPost), pend.d.posts.map(p => p.id));
    // devolver lo tomado para que lo publique el publicador
    await db.query("UPDATE desk_redes_posts SET estado = 'programado' WHERE id = ANY($1)", [pend.d.posts.map(p => p.id)]);
    ok('… pero sí lo programado, con enlaces públicos', pend.d.posts.length === 2 && pend.d.posts.every(p => p.media.every(m => /\/api\/redes\/media\//.test(m.url))), pend.d.posts);
    const pub = await fetch(pend.d.posts[0].media[0].url.replace(/^https?:\/\/[^/]+/, P));
    ok('el enlace público entrega la imagen (sin sesión)', pub.status === 200 && /image|video/.test(pub.headers.get('content-type')), pub.status);
    r = await D('POST', `/api/desk/redes/posts/${idPost}/aprobar`);
    ok('el gerente aprueba', r.code === 200, r.d);
    // ---- Publicador de Oficina con Meta falso ----
    await of.query("INSERT INTO meta_cuentas (empresa_id, red, cuenta_id, nombre, page_id, token_enc) VALUES (42, 'instagram', 'ig-prueba', '@pexprueba', 'fb-prueba', 'enc:tok-pagina'), (42, 'facebook', 'fb-prueba', 'PEX Prueba', 'fb-prueba', 'enc:tok-pagina')");
    process.env.META_GRAPH = 'http://127.0.0.1:3392';
    process.env.PANEL_CLIENTE_INTERNO = CLAVE;
    const { crearPuente } = require(path.join(__dirname, '../panel/plataforma/puente-cliente'));
    const puente = crearPuente({ panelCliente: { url: P } });
    const publicador = require(path.join(__dirname, '../panel/plataforma/redes-publicar'))({ client: of, puente, A: { descifrarAuto: s => String(s).replace(/^enc:/, '') }, registrar: null });
    const vuelta = await publicador.vuelta();
    ok('el publicador publica lo que toca', vuelta.publicadas === 3, vuelta);
    const filas = (await db.query('SELECT id, estado, resultado, error FROM desk_redes_posts WHERE id = ANY($1) ORDER BY id', [[idCarrusel, idReel, idPost]])).rows;
    ok('… quedan «publicado» con su enlace', filas.every(f => f.estado === 'publicado'), filas);
    const car = filas.find(f => f.id === idCarrusel);
    ok('… el carrusel salió en Instagram y Facebook', car.resultado.instagram && /instagram\.test/.test(car.resultado.instagram.permalink) && car.resultado.facebook && car.resultado.facebook.id, car.resultado);
    ok('… Instagram recibió un CAROUSEL con 2 láminas', llamadasMeta.some(x => x.datos.media_type === 'CAROUSEL' && x.datos.children.split(',').length === 2), llamadasMeta.filter(x => x.datos.media_type).map(x => x.datos));
    ok('… y el reel como REELS', llamadasMeta.some(x => x.datos.media_type === 'REELS' && x.datos.video_url), llamadasMeta.filter(x => x.datos.media_type).map(x => x.datos.media_type));
    pend = await interno('GET', '/api/interno/redes/pendientes?usuario=kaizen');
    ok('no se publica dos veces', pend.d.posts.length === 0, pend.d.posts);
    // Métricas
    r = await D('GET', '/api/desk/redes');
    const conMetricas = r.d.posts.find(p => p.id === idCarrusel);
    ok('métricas: me gusta y comentarios (IG + FB)', conMetricas.metricas && conMetricas.metricas.me_gusta === 10 && conMetricas.metricas.comentarios === 3, conMetricas.metricas);
    ok('el Desk sabe qué cuentas de Meta hay', (r.d.meta.cuentas || []).length === 2, r.d.meta);
    // Programa «publicar» apagado: no se toma nada
    await interno('POST', '/api/interno/configurar', { usuario: 'kaizen', desk: { programas: { redes_publicar: false } } });
    r = await D('POST', '/api/desk/redes/posts', { formato: 'post', redes: ['instagram'], texto: 'x', media: [img2], estado: 'programado' });
    ok('sin «Publicar»: no deja programar', r.code === 403, r.d);
    r = await D('POST', '/api/desk/redes/posts', { formato: 'post', redes: ['instagram'], texto: 'borrador', media: [img2], estado: 'borrador' });
    ok('… pero sí guardar el borrador', r.code === 200 && r.d.estado === 'borrador', r.d);
    // ---- Catálogo con IA ----
    r = await D('POST', '/api/desk/catalogo/ia', { texto: 'Tubería PEX 16 mm - $2.50 el metro\nInstalación $40' });
    ok('Catálogo con IA: saca los productos', r.code === 200 && r.d.productos.length === 2 && r.d.productos[0].precio === 2.5 && r.d.productos[1].servicio === true, r.d);
    await interno('POST', '/api/interno/configurar', { usuario: 'kaizen', desk: { programas: { catalogo_ia: false } } });
    r = await D('POST', '/api/desk/catalogo/ia', { texto: 'x' });
    ok('… apagado: no', r.code === 403, r.d);
  } finally {
    await limpiar();
    await db.query("UPDATE cuentas SET desk_config = $1, desk_dominio = $2 WHERE usuario = 'kaizen'", [cfgAntes, domAntes]);
    if (iaAntes) await db.query("UPDATE ajustes SET ia_clave = $1 WHERE cuenta_id = (SELECT id FROM cuentas WHERE usuario = 'kaizen')", [iaAntes.ia_clave]);
    await db.end(); await of.end(); sIA.close(); sFal.close(); sMeta.close();
  }
  console.log(pasos.join('\n'));
  console.log(pasos.every(p => p.startsWith('OK')) ? 'TODO OK ' + pasos.length : 'HAY FALLAS');
  process.exit(0);
})().catch(e => { console.log(pasos.join('\n')); console.error('ERROR', e.stack); process.exit(1); });
