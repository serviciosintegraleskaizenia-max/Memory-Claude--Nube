// Uso: PGPASSWORD=... node panel/plataforma/meta-anuncios.prueba.js (base de prueba «meta_prueba»; necesita el módulo pg).
// Prueba del módulo de anuncios (meta-anuncios.js) con un Meta simulado:
// conectar (misma vuelta de Facebook) → elegir cuenta → lectura cada hora → reporte de 7 días → contador de llamadas → token vencido → quitar.
// Parte 2: clientes potenciales de los formularios → CRM del central (empresa sin panel) y CRM del panel de la empresa.
// Parte 3: crear anuncios (campaña + conjunto + imagen + creatividad + anuncio) SIEMPRE en pausa; si falla a mitad, se borra la campaña.
// Parte 4: reglas automáticas (solo avisar / hacerlo sola), una vez cada 24 h por campaña.
// Envío del reporte semanal por correo (con un correo simulado: nunca sale un correo de verdad).
process.env.META_GRAPH = 'http://127.0.0.1:3996';
const http = require('http');
const { Client } = require('pg');
const crearMetaSocial = require('./meta-social.js');
const crearMetaAnuncios = require('./meta-anuncios.js');
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
const dia = n => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

// ---------- Meta simulado ----------
const llamadas = [];
const estado = { tokenMalo: false, conSegundaPagina: true, leads: [], leadsSV: [], borradas: [], fallaEn: '', cambios: [] };
function enviar(res, code, d) { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(d)); }
http.createServer((req, res) => {
  let cuerpo = ''; req.on('data', d => cuerpo += d); req.on('end', () => {
    const u = new URL(req.url, 'http://x'); const ruta = u.pathname.replace(/^\/v27\.0\//, '');
    const params = Object.fromEntries(u.searchParams);
    llamadas.push({ metodo: req.method, ruta, params });
    if (ruta === 'oauth/access_token') return enviar(res, 200, params.fb_exchange_token ? { access_token: 'USUARIO-LARGO', expires_in: 5184000 } : { access_token: 'usuario-corto' });
    if (estado.tokenMalo) return enviar(res, 400, { error: { message: 'Error validating access token: Session has expired', code: 190 } });
    if (ruta === 'me/adaccounts') return enviar(res, 200, { data: [
      { id: 'act_1131629452789823', account_id: '1131629452789823', name: 'Marketing Kaizen Consulting', account_status: 1, currency: 'USD' },
      { id: 'act_1385248343683667', account_id: '1385248343683667', name: 'Somos viaje punta cana', account_status: 1, currency: 'USD' }] });
    if (ruta === 'me/accounts') return enviar(res, 200, { data: [{ id: '1263788503473729', name: 'Kaizen Consulting', access_token: 'PAGINA-KAIZEN' }, { id: '555', name: 'Somos Viajes PC', access_token: 'PAGINA-SV' }] });
    if (ruta === '1263788503473729/leadgen_forms' && req.method === 'GET') return params.access_token === 'PAGINA-KAIZEN' ? enviar(res, 200, { data: [{ id: '1128751126733751', name: 'Diagnóstico gratis', status: 'ACTIVE' }] }) : enviar(res, 400, { error: { message: 'token de página equivocado' } });
    if (ruta === '1128751126733751/leads') return enviar(res, 200, { data: estado.leads });
    if (ruta === '555/leadgen_forms') return enviar(res, 200, { data: [{ id: 'f-sv', name: 'Traslados PUJ', status: 'ACTIVE' }] });
    if (ruta === 'f-sv/leads') return enviar(res, 200, { data: estado.leadsSV });
    if (req.method === 'POST' || req.method === 'DELETE') {
      const cuerpoP = Object.fromEntries(new URLSearchParams(cuerpo));
      llamadas[llamadas.length - 1].params = cuerpoP;
      if (req.method === 'DELETE') { estado.borradas.push(ruta); return enviar(res, 200, { success: true }); }
      if (estado.fallaEn && ruta.endsWith('/' + estado.fallaEn)) return enviar(res, 400, { error: { message: 'Invalid parameter', error_user_msg: 'El público es demasiado pequeño.', code: 100 } });
      if (ruta === 'act_1131629452789823/campaigns') return enviar(res, 200, { id: 'camp-nueva' });
      if (ruta === 'act_1131629452789823/adsets') return enviar(res, 200, { id: 'conj-nuevo' });
      if (ruta === 'act_1131629452789823/adimages') return enviar(res, 200, { images: { bytes: { hash: 'HASH-IMG' } } });
      if (ruta === 'act_1131629452789823/adcreatives') return enviar(res, 200, { id: 'crea-nueva' });
      if (ruta === 'act_1131629452789823/ads') return enviar(res, 200, { id: 'ad-nuevo' });
      if (/^c\d$/.test(ruta) || /^as\d$/.test(ruta) || /^ad\d$/.test(ruta) || ['camp-nueva', 'conj-nuevo', 'ad-nuevo'].includes(ruta)) { estado.cambios.push({ ruta, ...cuerpoP }); return enviar(res, 200, { success: true }); }
      if (ruta === '1263788503473729/leadgen_forms') { estado.formulario = cuerpoP; return enviar(res, 200, { id: '777000111' }); }
    }
    if (ruta === 'act_1131629452789823/adsets' && req.method === 'GET') return enviar(res, 200, { data: [{ id: 'as1', name: 'Lima · 25-55', campaign_id: 'c1', effective_status: 'ACTIVE', daily_budget: '500' }] });
    if (ruta === 'act_1131629452789823/ads' && req.method === 'GET') return enviar(res, 200, { data: [{ id: 'ad1', name: 'Automatiza · imagen', adset_id: 'as1', campaign_id: 'c1', effective_status: 'ACTIVE' }] });
    if (ruta === 'search' && params.type === 'adgeolocation') return enviar(res, 200, { data: [{ key: '2534881', name: 'Miraflores', type: 'neighborhood', region: 'Lima', country_name: 'Perú', country_code: 'PE' }, { key: 'PE', name: 'Perú', type: 'country', country_code: 'PE' }] });
    if (ruta === 'search' && params.type === 'adinterest') return enviar(res, 200, { data: [{ id: '6003107902433', name: 'Emprendimiento', audience_size_upper_bound: 900000000, path: ['Negocios', 'Emprendimiento'] }] });
    if (ruta === 'act_1131629452789823/delivery_estimate') { estado.estimado = params; return enviar(res, 200, { data: [{ estimate_mau_lower_bound: 180000, estimate_mau_upper_bound: 210000, estimate_ready: true }] }); }
    if (ruta === 'act_1131629452789823') return enviar(res, 200, { name: 'Marketing Kaizen Consulting', account_status: 1, currency: 'USD', amount_spent: '12345', timezone_name: 'America/Lima' });
    if (ruta === 'act_1131629452789823/campaigns') return enviar(res, 200, { data: [
      { id: 'c1', name: 'Mensajes WhatsApp · Automatiza', status: 'ACTIVE', effective_status: 'ACTIVE', objective: 'OUTCOME_ENGAGEMENT', daily_budget: '500' },
      { id: 'c2', name: 'Formulario · Diagnóstico gratis', status: 'PAUSED', effective_status: 'PAUSED', objective: 'OUTCOME_LEADS', lifetime_budget: '3000' }] });
    if (ruta === 'act_1131629452789823/insights') {
      if (params.after === 'pag2') return enviar(res, 200, { data: [
        { campaign_id: 'c2', date_start: dia(10), spend: '4.00', impressions: '400', reach: '300', clicks: '8', actions: [{ action_type: 'lead', value: '2' }] }] });
      return enviar(res, 200, { data: [
        { campaign_id: 'c1', date_start: dia(1), spend: '5.00', impressions: '1000', reach: '800', clicks: '20',
          actions: [{ action_type: 'onsite_conversion.messaging_conversation_started_7d', value: '4' }, { action_type: 'link_click', value: '20' }] },
        { campaign_id: 'c1', date_start: dia(2), spend: '5.00', impressions: '900', reach: '700', clicks: '15',
          actions: [{ action_type: 'onsite_conversion.messaging_conversation_started_7d', value: '1' }] },
        { campaign_id: 'c2', date_start: dia(3), spend: '2.50', impressions: '300', reach: '250', clicks: '5',
          actions: [{ action_type: 'lead', value: '2' }, { action_type: 'onsite_conversion.lead_grouped', value: '2' }] }],
        paging: estado.conSegundaPagina ? { cursors: { after: 'pag2' }, next: 'https://graph.facebook.com/siguiente' } : {} });
    }
    enviar(res, 404, { error: { message: 'ruta simulada no existe: ' + ruta } });
  });
}).listen(3996, '127.0.0.1');

(async () => {
  const client = new Client({ host: '127.0.0.1', user: 'postgres', password: process.env.PGPASSWORD || 'prueba123', database: process.env.PGDATABASE || 'meta_prueba' }); await client.connect();
  const sv = new Client({ host: '127.0.0.1', user: 'postgres', password: process.env.PGPASSWORD || 'prueba123', database: 'sv_prueba' }); await sv.connect();
  await client.query('DROP TABLE IF EXISTS meta_ads_leads, crm_historial, crm_mensajes, crm_seguimientos, crm_citas, crm_contactos, crm_etapas, crm_config, empresas CASCADE');
  await sv.query('DROP TABLE IF EXISTS crm_historial, crm_mensajes, crm_seguimientos, crm_citas, crm_contactos, crm_etapas, crm_config CASCADE');
  await client.query('CREATE TABLE empresas (id INT PRIMARY KEY, nombre TEXT, base_datos TEXT)');
  await client.query("INSERT INTO empresas VALUES (8, 'Kaizen Consulting IA', NULL), (28, 'Somos Viajes', 'sv_prueba')");
  const crmDe = db => require('./crm.js')({ client: db, cuenta: { tiene: async () => true }, registrar: async () => {}, chatwoot: () => null, claveIA: () => null, enviarPlantilla: async () => {} });
  await crmDe(client).preparar(); await crmDe(sv).preparar();
  await client.query('DROP TABLE IF EXISTS meta_ads_impulso, meta_ads_propuestas, meta_ads_conjuntos, meta_ads_lista_anuncios, meta_ads_reglas, meta_ads_avisos, meta_ads_creados, meta_ads_envio, meta_ads_diario, meta_ads_campanas, meta_ads_cuentas, meta_ads_conexion, meta_ads_llamadas, meta_comentarios, meta_publicaciones, meta_cuentas, meta_disponibles, meta_ajustes CASCADE');
  const cifrar = s => s ? 'enc:' + Buffer.from(String(s)).toString('base64') : '';
  const pedidosIA = [];
  http.createServer((rq, rs) => { let b = ''; rq.on('data', x => b += x); rq.on('end', () => { pedidosIA.push(JSON.parse(b));
    enviar(rs, 200, { choices: [{ message: { content: '{"titulo":"Automatiza tu WhatsApp","texto":"Responde a tus clientes 24/7 con IA 🤖 Escríbenos y te contamos cómo."}' } }] }); }); }).listen(3995, '127.0.0.1');
  const enPanel = [];
  const A = { puente: { reporteAnuncios: async (slug, datos) => { enPanel.push({ slug, datos }); return { ok: true }; } }, OPENROUTER: 'http://127.0.0.1:3995/v1', iaAutomatizacion: async id => id === 8 ? { prompt: 'Eres la IA de Kaizen.', clave: 'sk-prueba', modelo: 'modelo-x' } : null, conEmpresa: async (e, fn) => { if (e.base_datos !== 'sv_prueba') throw new Error('base desconocida'); if (estado.svCaida) throw new Error('La base de la empresa no respondió.'); return fn(sv); }, cifrarAuto: cifrar, descifrarAuto: s => String(s || '').startsWith('enc:') ? Buffer.from(s.slice(4), 'base64').toString() : '', secretoAppMeta: async () => 'SECRETO-APP' };
  const auditoria = [];
  const registrar = async (...a) => auditoria.push(a);
  const social = crearMetaSocial({ client, config: { sesion: { secreto: 'secreto-sesion' } }, registrar, A, conocimiento: {} });
  const correos = [];
  const ads = crearMetaAnuncios({ client, registrar, A, social: social.interno, correo: async (para, asunto, texto) => { if (estado.correoFalla) throw new Error('SMTP rechazó'); correos.push({ para, asunto, texto }); } });
  await social.preparar(); await ads.preparar();
  // Espera a que termine una lectura que ya esté en marcha (crear un anuncio lanza una en segundo plano).
  const revisar = async () => { for (;;) { const x = await ads.revisarTodo(); if (!x.ocupado) return x; await new Promise(z => setTimeout(z, 150)); } };
  const prog = { usuario: 'kaizen', grupo: 'Programador' }, socio = { usuario: 'jose', grupo: 'Socio' };
  const req = (metodo, ruta) => ({ method: metodo, url: ruta, headers: { host: 'oficina.prueba', 'x-forwarded-proto': 'https' } });
  const llamar = async (u, metodo, ruta, cuerpo) => {
    const out = {}; const res = { writeHead: () => {}, end: () => {} };
    await ads.manejarOficina(req(metodo, ruta), res, ruta.split('?')[0], u, { json: (r, c, d) => { out.code = c; out.d = d; }, leerCuerpo: async () => cuerpo || {} });
    return out;
  };
  const vuelta = async ruta => { const out = {}; await social.vuelta(req('GET', ruta), { writeHead: (c, h) => { out.code = c; out.headers = h; }, end: h => { out.html = h; } }); return out; };

  // 1. Conectar
  let r = await llamar(prog, 'GET', '/api/oficina/meta/anuncios/conectar?empresa=8');
  ok('sin el identificador de la app: no deja conectar y explica qué falta', r.code === 400 && /identificador de la app/.test(r.d.error), r.d);
  await social.manejarOficina(req('POST', '/api/oficina/meta/ajustes'), {}, '/api/oficina/meta/ajustes', prog, { json: () => {}, leerCuerpo: async () => ({ app_id: '3276465299213121', config_id: '2210314946263534' }) });
  r = await llamar(socio, 'GET', '/api/oficina/meta/anuncios/conectar?empresa=8');
  ok('el socio no puede conectar anuncios', r.code === 403);
  r = await llamar(prog, 'GET', '/api/oficina/meta/anuncios/conectar?empresa=8');
  const enlace = new URL(r.d.url);
  ok('el botón lleva a Facebook con la app, la misma dirección de vuelta y los permisos de anuncios (sin la configuración de páginas)',
    enlace.searchParams.get('client_id') === '3276465299213121' && enlace.searchParams.get('redirect_uri') === 'https://oficina.prueba/api/oficina/meta/volver'
    && /ads_read/.test(enlace.searchParams.get('scope')) && /ads_management/.test(enlace.searchParams.get('scope')) && !enlace.searchParams.get('config_id'), enlace.search);
  const est = enlace.searchParams.get('state');
  r = await vuelta('/api/oficina/meta/volver?error=access_denied&error_description=Cancelado&state=' + encodeURIComponent(est));
  ok('si cancela en Facebook: vuelve a Oficina con el aviso de anuncios', /anuncios=error%3ACancelado&empresa=8/.test(r.html), r.html.slice(0, 200));
  r = await vuelta('/api/oficina/meta/volver?code=abc&state=' + encodeURIComponent(est));
  ok('vuelta correcta SIN sesión: vuelve a Oficina para elegir la cuenta publicitaria', /url=\/oficina\?ir=redes&anuncios=anuncios&empresa=8/.test(r.html), r.html.slice(0, 200));
  const con = (await client.query('SELECT * FROM meta_ads_conexion WHERE empresa_id = 8')).rows[0];
  ok('el token de usuario se guarda cifrado y con su vencimiento (~60 días)', con && !con.token_enc.includes('USUARIO-LARGO') && A.descifrarAuto(con.token_enc) === 'USUARIO-LARGO'
    && Math.abs(new Date(con.vence).getTime() - Date.now() - 5184000000) < 60000);
  ok('las páginas NO se tocan al conectar anuncios', (await client.query('SELECT COUNT(*) AS n FROM meta_disponibles')).rows[0].n === '0');
  r = await llamar(prog, 'GET', '/api/oficina/meta/anuncios?empresa=8');
  ok('pantalla: muestra las 2 cuentas para elegir', r.code === 200 && r.d.por_elegir && r.d.por_elegir.length === 2 && r.d.conexion.dias_restantes >= 59, r.d.por_elegir);

  // 2. Elegir y leer
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/elegir', { empresa_id: 8, ids: [] });
  ok('sin marcar nada: pide marcar una', r.code === 400);
  llamadas.length = 0;
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/elegir', { empresa_id: 8, ids: ['1131629452789823'] });
  ok('elige solo la cuenta de Kaizen', r.code === 200 && r.d.conectadas === 1);
  await new Promise(z => setTimeout(z, 300));
  await revisar();
  ok('solo LEE (todas las llamadas a Meta son GET)', llamadas.length > 0 && llamadas.every(l => l.metodo === 'GET'), llamadas.map(l => l.metodo + ' ' + l.ruta));
  ok('no lee la cuenta de Somos Viajes que no se eligió', !llamadas.some(l => l.ruta.includes('1385248343683667')));
  ok('sigue la segunda página de números', llamadas.some(l => l.params.after === 'pag2'));
  r = await llamar(prog, 'GET', '/api/oficina/meta/anuncios?empresa=8');
  const d = r.d;
  ok('cuenta: nombre, estado activo y gastado total (centavos → dólares)', d.cuentas.length === 1 && d.cuentas[0].estado_texto === 'Activa' && d.cuentas[0].gastado_total === 123.45 && !d.cuentas[0].error, d.cuentas);
  ok('ya no quedan cuentas por elegir', d.por_elegir === null);
  ok('7 días: gasto 12.50, mensajes 5, clientes 2 (no se suman repetidos), alcance 1750, clics 40', d.semana.gasto === 12.5 && d.semana.mensajes === 5 && d.semana.clientes === 2 && d.semana.alcance === 1750 && d.semana.clics === 40, d.semana);
  ok('costo por mensaje 2.50 y por cliente 6.25', d.semana.costo_mensaje === 2.5 && d.semana.costo_cliente === 6.25, d.semana);
  ok('7 días anteriores: el día de hace 10 días (4.00 y 2 clientes)', d.anterior.gasto === 4 && d.anterior.clientes === 2, d.anterior);
  const c1 = d.campanas.find(c => c.campana_id === 'c1'), c2 = d.campanas.find(c => c.campana_id === 'c2');
  ok('campañas: estado, presupuesto diario 5.00 y total 30.00, números de la semana', c1.estado === 'ACTIVE' && c1.presupuesto_diario === 5 && c1.gasto === 10 && c1.mensajes === 5
    && c2.estado === 'PAUSED' && c2.presupuesto_total === 30 && c2.clientes === 2, d.campanas);
  ok('texto del reporte semanal con gasto, mensajes, costo y campañas', /Gasto: USD 12\.50/.test(d.texto_semanal) && /Mensajes recibidos: 5/.test(d.texto_semanal) && /Costo por mensaje: USD 2\.50/.test(d.texto_semanal) && /Mensajes WhatsApp/.test(d.texto_semanal), d.texto_semanal);
  const llam1 = d.llamadas.ok;
  ok('contador de llamadas: cuenta las de anuncios, 100 % de éxito', llam1 >= 5 && d.llamadas.error === 0 && d.llamadas.exito === 100 && d.llamadas.meta === 500, d.llamadas);

  // 3. Lectura repetida (cada hora): no duplica números
  await revisar();
  r = await llamar(prog, 'GET', '/api/oficina/meta/anuncios?empresa=8');
  ok('leer otra vez no duplica los números (Meta los reescribe)', r.d.semana.gasto === 12.5 && r.d.semana.mensajes === 5, r.d.semana);
  ok('cada lectura suma llamadas', r.d.llamadas.ok > llam1, r.d.llamadas);

  // 4. Permiso vencido
  estado.tokenMalo = true;
  r = await llamar(socio, 'POST', '/api/oficina/meta/anuncios/revisar', { empresa_id: 8 });
  ok('el socio puede pedir «Leer ahora»', r.code === 200 && r.d.revisadas === 0, r.d);
  r = await llamar(prog, 'GET', '/api/oficina/meta/anuncios?empresa=8');
  ok('token vencido: avisa «Volver a conectar» y la cuenta muestra el error', /Volver a conectar/.test(r.d.conexion.error) && /expired/.test(r.d.cuentas[0].error), r.d.conexion);
  ok('los errores cuentan en el contador (para vigilar el 85 %)', r.d.llamadas.error >= 1 && r.d.llamadas.exito < 100, r.d.llamadas);
  ok('los números guardados se siguen viendo', r.d.semana.gasto === 12.5);
  estado.tokenMalo = false;
  await revisar();
  r = await llamar(prog, 'GET', '/api/oficina/meta/anuncios?empresa=8');
  ok('cuando vuelve a funcionar, se limpia el aviso', r.d.conexion.error === '' && r.d.cuentas[0].error === '', r.d.conexion);

  // 5. Quitar
  r = await llamar(socio, 'POST', '/api/oficina/meta/anuncios/cuenta', { empresa_id: 8, id: r.d.cuentas[0].id, quitar: true });
  ok('el socio no puede quitar la cuenta', r.code === 403);
  const idc = (await client.query('SELECT id FROM meta_ads_cuentas')).rows[0].id;
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/cuenta', { empresa_id: 99, id: idc, quitar: true });
  ok('no deja quitar la cuenta desde otra empresa', r.code === 404);
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/cuenta', { empresa_id: 8, id: idc, quitar: true });
  const quedan = (await client.query('SELECT (SELECT COUNT(*) FROM meta_ads_cuentas) AS c, (SELECT COUNT(*) FROM meta_ads_diario) AS d, (SELECT COUNT(*) FROM meta_ads_campanas) AS k')).rows[0];
  ok('quitar: se borran la cuenta, sus campañas y sus números', r.code === 200 && quedan.c === '0' && quedan.d === '0' && quedan.k === '0', quedan);
  r = await llamar(prog, 'GET', '/api/oficina/meta/anuncios?empresa=8');
  ok('pantalla sin cuentas: reporte en cero y sin texto semanal', r.d.semana.gasto === 0 && r.d.texto_semanal === '' && r.d.campanas.length === 0);
  ok('otra empresa no ve nada de Kaizen', (await llamar(prog, 'GET', '/api/oficina/meta/anuncios?empresa=28')).d.conexion === null);
  ok('todo queda en la auditoría', ['meta_ads_vuelta', 'meta_ads_elegir', 'meta_ads_quitar'].every(t => auditoria.some(a => a[1] === t)), auditoria.map(a => a[1]));
  ok('función de acciones: toma la primera que existe', ads._probar.accion([{ action_type: 'lead', value: '3' }, { action_type: 'onsite_conversion.lead_grouped', value: '3' }], ['lead', 'onsite_conversion.lead_grouped']) === 3);

  // 6. Parte 2: clientes potenciales → CRM
  const lead = (id, nombre, correo, tel, extra = []) => ({ id, created_time: new Date().toISOString(), ad_name: 'Anuncio A', campaign_name: 'Formulario · Diagnóstico gratis',
    field_data: [{ name: 'full_name', values: [nombre] }, { name: 'email', values: [correo] }, { name: 'phone_number', values: [tel] }, ...extra] });
  estado.leads = [lead('L1', 'Ana Pérez', 'Ana@Correo.com', '+18095551234', [{ name: '¿qué_quieres_automatizar?', values: ['WhatsApp'] }])];
  r = await llamar(prog, 'GET', '/api/oficina/meta/anuncios?empresa=8');
  ok('sin página de Facebook conectada: avisa que hay que conectarla', r.d.paginas_facebook === 0);
  await client.query("INSERT INTO meta_cuentas (empresa_id, red, cuenta_id, nombre, page_id) VALUES (8, 'facebook', '1263788503473729', 'Kaizen Consulting', '1263788503473729')");
  llamadas.length = 0;
  await revisar();
  ok('lee los formularios con el token de la página (no el de usuario)', llamadas.some(l => l.ruta === '1263788503473729/leadgen_forms' && l.params.access_token === 'PAGINA-KAIZEN'));
  ok('no lee páginas que no son de la empresa', !llamadas.some(l => l.ruta.startsWith('555/')));
  let crmK = (await client.query("SELECT * FROM crm_contactos WHERE canal = 'anuncio'")).rows;
  ok('Kaizen (sin panel): la persona entra al CRM del central con nombre, correo, teléfono, etapa Nuevo y etiqueta', crmK.length === 1 && crmK[0].nombre === 'Ana Pérez'
    && crmK[0].correo === 'ana@correo.com' && crmK[0].telefono === '+18095551234' && crmK[0].etapa === 'nuevo' && crmK[0].etiquetas.includes('cliente potencial'), crmK[0]);
  ok('las otras respuestas del formulario quedan en las notas', /qué quieres automatizar\?: WhatsApp/.test(crmK[0].notas) && /Anuncio A/.test(crmK[0].notas), crmK[0].notas);
  ok('el historial del CRM dice de dónde vino', (await client.query('SELECT detalle FROM crm_historial WHERE contacto_id = $1', [crmK[0].id])).rows.some(h => /Anuncio de Meta/.test(h.detalle)));
  await revisar();
  ok('leer otra vez no la duplica', (await client.query("SELECT COUNT(*) AS n FROM crm_contactos WHERE canal = 'anuncio'")).rows[0].n === '1');
  estado.leads.push(lead('L2', 'Ana Pérez', 'ana@correo.com', '+18095551234'));
  await revisar();
  crmK = (await client.query("SELECT * FROM crm_contactos WHERE canal = 'anuncio'")).rows;
  ok('si la misma persona llena otra vez el formulario: una sola ficha, con nota e historial', crmK.length === 1 && (crmK[0].notas.match(/Cliente potencial/g) || []).length === 2
    && (await client.query('SELECT detalle FROM crm_historial WHERE contacto_id = $1', [crmK[0].id])).rows.some(h => /Volvió a llenar/.test(h.detalle)));
  r = await llamar(prog, 'GET', '/api/oficina/meta/anuncios?empresa=8');
  ok('pantalla: lista de clientes potenciales con su estado en el CRM y total de 7 días', r.d.leads.length === 2 && r.d.leads.every(l => l.crm_estado === 'en_crm') && r.d.leads_semana === 2 && r.d.paginas_facebook === 1, r.d.leads);
  // Empresa con panel propio (Somos Viajes): va al CRM de SU base.
  await client.query("INSERT INTO meta_ads_conexion (empresa_id, usuario, token_enc) VALUES (28, 'kaizen', $1)", [cifrar('USUARIO-LARGO')]);
  await client.query("INSERT INTO meta_cuentas (empresa_id, red, cuenta_id, nombre, page_id) VALUES (28, 'facebook', '555', 'Somos Viajes PC', '555')");
  estado.leadsSV = [lead('S1', 'Carlos Ruiz', '', '+18295550000')];
  estado.svCaida = true;
  await revisar();
  let fila = (await client.query("SELECT crm_estado FROM meta_ads_leads WHERE lead_id = 'S1'")).rows[0];
  ok('si la base de la empresa no responde: se guarda con el error para reintentar', /no respondió/.test(fila.crm_estado), fila);
  estado.svCaida = false;
  await revisar();
  fila = (await client.query("SELECT crm_estado, crm_id FROM meta_ads_leads WHERE lead_id = 'S1'")).rows[0];
  const crmSV = (await sv.query("SELECT * FROM crm_contactos WHERE canal = 'anuncio'")).rows;
  ok('al volver la base: se reintenta y entra al CRM del panel de Somos Viajes (identificado por teléfono)', fila.crm_estado === 'en_crm' && crmSV.length === 1 && crmSV[0].identificador === '+18295550000' && crmSV[0].id === fila.crm_id, { fila, crmSV });
  ok('lo de Somos Viajes NO entra al CRM de Kaizen', (await client.query("SELECT COUNT(*) AS n FROM crm_contactos WHERE nombre = 'Carlos Ruiz'")).rows[0].n === '0');
  r = await llamar(prog, 'GET', '/api/oficina/meta/anuncios?empresa=8');
  ok('Kaizen no ve los clientes de Somos Viajes', r.d.leads.every(l => l.nombre !== 'Carlos Ruiz'));
  ok('las llamadas de formularios también suman al contador', r.d.llamadas.ok > 20, r.d.llamadas);
  const dl = ads._probar.datosDeLead([{ name: 'first_name', values: ['Luis'] }, { name: 'last_name', values: ['Gómez'] }]);
  ok('nombre armado con nombre y apellido cuando no viene completo', dl.nombre === 'Luis Gómez');

  // 7. Parte 3: crear anuncios en pausa
  await client.query("INSERT INTO meta_ads_cuentas (empresa_id, cuenta_id, nombre, moneda, estado) VALUES (8, '1131629452789823', 'Marketing Kaizen Consulting', 'USD', 1)");
  const cuentaK = (await client.query("SELECT id FROM meta_ads_cuentas WHERE empresa_id = 8")).rows[0].id;
  const img = 'data:image/png;base64,' + Buffer.from('PNG-FALSO').toString('base64');
  const base = { empresa_id: 8, cuenta: cuentaK, pagina_id: '1263788503473729', objetivo: 'mensajes', destino: 'WHATSAPP', nombre: 'Mensajes · Automatiza', presupuesto_diario: 1,
    paises: ['DO', 'PE'], edad_min: 25, edad_max: 55, titulo: 'Automatiza tu WhatsApp', texto: 'Escríbenos', imagen: img };
  r = await llamar(socio, 'POST', '/api/oficina/meta/anuncios/crear', base);
  ok('el socio no puede crear anuncios', r.code === 403);
  const val = ads._probar.validarAnuncio;
  ok('valida: presupuesto de 1 a 1000', /1 a 1000/.test(val({ ...base, presupuesto_diario: 0.5 }).error) && /1 a 1000/.test(val({ ...base, presupuesto_diario: 5000 }).error));
  ok('valida: país, objetivo y texto o publicación', /país/.test(val({ ...base, paises: ['XX'] }).error) && /objetivo/.test(val({ ...base, objetivo: 'x' }).error) && /texto/.test(val({ ...base, texto: '', publicacion_id: '' }).error));
  ok('valida: visitas pide la web https y clientes pide el formulario', /https/.test(val({ ...base, objetivo: 'visitas', enlace: 'http://x' }).error) && /formulario/.test(val({ ...base, objetivo: 'clientes' }).error));
  ok('valida: imagen solo JPG/PNG y fecha de fin después del inicio', /JPG o PNG/.test(val({ ...base, imagen: 'data:image/gif;base64,AAAA' }).error) && /después del inicio/.test(val({ ...base, inicio: '2099-01-10', fin: '2099-01-05' }).error));
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/crear', { ...base, pagina_id: '555' });
  ok('no deja anunciar con una página de otra empresa', r.code === 400 && /página/.test(r.d.error), r.d);
  llamadas.length = 0;
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/crear', base);
  ok('crea el anuncio y responde con sus números', r.code === 200 && r.d.campana_id === 'camp-nueva' && r.d.anuncio_id === 'ad-nuevo', r.d);
  const post = ruta => (llamadas.find(l => l.metodo === 'POST' && l.ruta === ruta) || {}).params || {};
  const camp = post('act_1131629452789823/campaigns'), conj = post('act_1131629452789823/adsets'), crea = post('act_1131629452789823/adcreatives'), ad = post('act_1131629452789823/ads');
  ok('TODO en pausa: campaña, conjunto y anuncio con status PAUSED', camp.status === 'PAUSED' && conj.status === 'PAUSED' && ad.status === 'PAUSED', { camp: camp.status, conj: conj.status, ad: ad.status });
  ok('campaña: objetivo de mensajes y sin categoría especial', camp.objective === 'OUTCOME_ENGAGEMENT' && camp.special_ad_categories === '[]' && camp.is_adset_budget_sharing_enabled === 'false', camp);
  const tg = JSON.parse(conj.targeting || '{}');
  ok('conjunto: 1.00 al día (100 centavos), conversaciones por WhatsApp, países y edades', conj.daily_budget === '100' && conj.optimization_goal === 'CONVERSATIONS' && conj.destination_type === 'WHATSAPP'
    && tg.geo_locations.countries.join() === 'DO,PE' && tg.age_min === 25 && tg.age_max === 55 && JSON.parse(conj.promoted_object).page_id === '1263788503473729', conj);
  const spec = JSON.parse(crea.object_story_spec || '{}');
  ok('creatividad: página, texto, título, imagen subida y botón de WhatsApp', spec.page_id === '1263788503473729' && spec.link_data.message === 'Escríbenos' && spec.link_data.name === 'Automatiza tu WhatsApp'
    && spec.link_data.image_hash === 'HASH-IMG' && spec.link_data.call_to_action.type === 'WHATSAPP_MESSAGE', spec);
  ok('empieza hoy: no manda hora de inicio (sale cuando alguien lo active)', conj.start_time === undefined, conj.start_time);
  const hoyRD = ads._probar.ahoraRD().fecha;
  ok('«hoy» es el de Rep. Dominicana (de noche el servidor en UTC ya está en mañana)', !val({ ...base, inicio: hoyRD }).error && /anterior a hoy/.test(val({ ...base, inicio: '2020-01-01' }).error));
  const enLima = ads._probar.ahoraEn('America/Lima').fecha, hace2 = new Date(Date.parse(enLima + 'T12:00:00Z') - 2 * 86400000).toISOString().slice(0, 10), ayerL = new Date(Date.parse(enLima + 'T12:00:00Z') - 86400000).toISOString().slice(0, 10);
  ok('con la hora de la cuenta (Lima): hoy y ayer valen (empieza ya), antes de ayer no', !val({ ...base, inicio: enLima }, 'America/Lima').error && val({ ...base, inicio: ayerL }, 'America/Lima').plan.empiezaHoy === true
    && /anterior a hoy/.test(val({ ...base, inicio: hace2 }, 'America/Lima').error));
  await new Promise(z => setTimeout(z, 300)); await revisar();
  ok('la zona de la cuenta se guarda al leerla (Lima)', (await client.query('SELECT zona FROM meta_ads_cuentas WHERE id = $1', [cuentaK])).rows[0].zona === 'America/Lima');
  ok('fecha futura: manda la hora de inicio', val({ ...base, inicio: '2099-01-10' }).plan.empiezaHoy === false);
  ok('la imagen se sube en base64 (sin el encabezado data:)', post('act_1131629452789823/adimages').bytes === Buffer.from('PNG-FALSO').toString('base64'));
  ok('el anuncio usa el conjunto y la creatividad creados', ad.adset_id === 'conj-nuevo' && JSON.parse(ad.creative).creative_id === 'crea-nueva', ad);
  r = await llamar(prog, 'GET', '/api/oficina/meta/anuncios?empresa=8');
  ok('pantalla: el anuncio aparece «en pausa»', r.d.creados[0].estado === 'en_pausa' && r.d.creados[0].campana_id === 'camp-nueva', r.d.creados[0]);
  // Publicación existente con Clientes potenciales o Mensajes: Meta lo rechaza (probado con Meta real el 2 dic) → se avisa antes, sin llamar a Meta.
  llamadas.length = 0;
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/crear', { ...base, objetivo: 'clientes', formulario_id: '1128751126733751', publicacion_id: '122134277217393586', imagen: '', texto: '' });
  ok('publicación existente + clientes potenciales: avisa que use imagen y no llama a Meta', r.code === 400 && /usa «🖼 Imagen»/.test(r.d.error) && !llamadas.some(l => l.metodo === 'POST'), r.d);
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/crear', { ...base, publicacion_id: '122134277217393586', imagen: '', texto: '' });
  ok('publicación existente + mensajes: también avisa', r.code === 400 && /usa «🖼 Imagen»/.test(r.d.error), r.d);
  // Clientes potenciales con imagen: optimiza para formularios dentro de Meta
  llamadas.length = 0;
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/crear', { ...base, objetivo: 'clientes', formulario_id: '1128751126733751' });
  const conj2 = post('act_1131629452789823/adsets');
  ok('clientes potenciales: optimiza para formularios dentro de Meta', r.code === 200 && conj2.optimization_goal === 'LEAD_GENERATION' && conj2.destination_type === 'ON_AD', conj2);
  // Publicación existente con Interacción: no sube imagen y usa la publicación de la página
  llamadas.length = 0;
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/crear', { ...base, objetivo: 'interaccion', publicacion_id: '122134277217393586', imagen: '', texto: '' });
  const crea2 = post('act_1131629452789823/adcreatives');
  ok('con publicación existente: no sube imagen y usa la publicación de la página', r.code === 200 && !llamadas.some(l => l.ruta.endsWith('adimages')) && crea2.object_story_id === '1263788503473729_122134277217393586', crea2);
  // Falla a mitad: se borra la campaña
  estado.fallaEn = 'adsets'; estado.borradas.length = 0;
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/crear', base);
  ok('si Meta rechaza el conjunto: explica en sencillo en qué paso falló', r.code === 502 && /conjunto de anuncios/.test(r.d.error) && /demasiado pequeño/.test(r.d.error), r.d);
  ok('y borra la campaña que alcanzó a crearse', estado.borradas.includes('camp-nueva') && /se borró/.test(r.d.error));
  estado.fallaEn = '';
  r = await llamar(prog, 'GET', '/api/oficina/meta/anuncios?empresa=8');
  ok('pantalla: el intento fallido queda con su error', r.d.creados[0].estado === 'error' && /conjunto/.test(r.d.creados[0].error));
  // IA propone texto
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/proponer', { empresa_id: 8, idea: 'automatizar WhatsApp', objetivo: 'mensajes' });
  ok('la IA de la empresa propone título y texto', r.code === 200 && r.d.titulo === 'Automatiza tu WhatsApp' && /24\/7/.test(r.d.texto) && /Eres la IA de Kaizen/.test(pedidosIA[0].messages[0].content), r.d);
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/proponer', { empresa_id: 28, idea: 'x' });
  ok('empresa sin IA configurada: lo dice', r.code === 400 && /IA configurada/.test(r.d.error));
  r = await llamar(prog, 'GET', '/api/oficina/meta/anuncios/opciones?empresa=8');
  ok('opciones del formulario: cuenta, página y formulario (pedido a Meta), con el «hoy» de la cuenta', r.d.cuentas[0].hoy === ads._probar.ahoraEn('America/Lima').fecha && r.d.cuentas.length === 1 && r.d.paginas.length === 1 && r.d.formularios.some(x => x.id === '1128751126733751'), r.d);
  ok('todo queda en la auditoría (creado y con error)', ['meta_ads_crear', 'meta_ads_crear_error'].every(t => auditoria.some(a => a[1] === t)));

  // 8. Parte 4: reglas automáticas
  await revisar();
  r = await llamar(socio, 'POST', '/api/oficina/meta/anuncios/regla', { empresa_id: 8, tipo: 'pausar_caro', umbral: 1 });
  ok('el socio no puede crear reglas', r.code === 403);
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/regla', { empresa_id: 8, tipo: 'pausar_caro', umbral: 0 });
  ok('regla sin costo límite: la rechaza', r.code === 400 && /costo límite/.test(r.d.error));
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/regla', { empresa_id: 8, tipo: 'subir_bueno', umbral: 3, porcentaje: 20 });
  ok('subir presupuesto sin tope: la rechaza', r.code === 400 && /tope/.test(r.d.error));
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/regla', { empresa_id: 8, tipo: 'pausar_caro', metrica: 'mensaje', umbral: 1.5, minimo_gasto: 5, modo: 'avisar' });
  ok('guarda la regla «pausar si cada mensaje pasa de 1.50» en modo solo avisar', r.code === 200);
  estado.cambios.length = 0;
  await revisar();
  r = await llamar(prog, 'GET', '/api/oficina/meta/anuncios?empresa=8');
  ok('solo avisar: deja el aviso con el motivo y NO toca Meta', r.d.avisos.length === 1 && /Pausar «Mensajes WhatsApp · Automatiza»: cada mensaje sale a 2\.00/.test(r.d.avisos[0].texto)
    && /Solo aviso/.test(r.d.avisos[0].hecho) && estado.cambios.length === 0, r.d.avisos);
  ok('la campaña pausada (c2) no se juzga', !r.d.avisos.some(x => /Diagnóstico/.test(x.texto)));
  await revisar();
  ok('no repite el aviso de la misma campaña en 24 h', (await llamar(prog, 'GET', '/api/oficina/meta/anuncios?empresa=8')).d.avisos.length === 1);
  const regla1 = r.d.reglas[0].id;
  await client.query('DELETE FROM meta_ads_avisos');
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/regla', { empresa_id: 8, id: regla1, tipo: 'pausar_caro', metrica: 'mensaje', umbral: 1.5, minimo_gasto: 5, modo: 'aplicar' });
  await revisar();
  ok('lo hace sola: pausa la campaña en Meta y lo dice', estado.cambios.some(c => c.ruta === 'c1' && c.status === 'PAUSED')
    && /Pausada/.test((await llamar(prog, 'GET', '/api/oficina/meta/anuncios?empresa=8')).d.avisos[0].hecho), estado.cambios);
  await llamar(prog, 'POST', '/api/oficina/meta/anuncios/regla', { empresa_id: 8, id: regla1, activa: false });
  await client.query('DELETE FROM meta_ads_avisos'); estado.cambios.length = 0;
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/regla', { empresa_id: 8, tipo: 'subir_bueno', metrica: 'mensaje', umbral: 3, minimo_gasto: 5, porcentaje: 20, tope: 5.5, modo: 'aplicar' });
  await revisar();
  r = await llamar(prog, 'GET', '/api/oficina/meta/anuncios?empresa=8');
  ok('regla apagada: no actúa', !estado.cambios.some(c => c.status === 'PAUSED'));
  ok('subir si rinde: 5.00 → 5.50 (20 % topado en 5.50), en centavos en Meta', estado.cambios.some(c => c.ruta === 'c1' && c.daily_budget === '550') && /5\.00 → 5\.50/.test(r.d.avisos[0].hecho), { cambios: estado.cambios, avisos: r.d.avisos });
  ok('pantalla: muestra las reglas con su modo', r.d.reglas.length === 2 && r.d.reglas.some(x => x.modo === 'aplicar' && x.tope === 5.5), r.d.reglas);
  const dec = ads._probar.decidir;
  ok('decidir: gastó y no trajo ninguno → pausar', dec({ tipo: 'pausar_caro', metrica: 'cliente', umbral: 5, minimo_gasto: 5 }, { estado: 'ACTIVE', gasto: 8, mensajes: 3, clientes: 0 }).accion === 'pausar');
  ok('decidir: gastó menos del mínimo → no juzga todavía', dec({ tipo: 'pausar_caro', metrica: 'mensaje', umbral: 1, minimo_gasto: 5 }, { estado: 'ACTIVE', gasto: 4, mensajes: 0, clientes: 0 }) === null);
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/regla', { empresa_id: 8, id: regla1, borrar: true });
  ok('borrar regla', r.code === 200 && (await client.query('SELECT COUNT(*) AS n FROM meta_ads_reglas')).rows[0].n === '1');

  // 9. Reporte semanal por correo
  await client.query("INSERT INTO empresas VALUES (8, 'Kaizen Consulting IA', NULL) ON CONFLICT DO NOTHING");
  r = await llamar(socio, 'POST', '/api/oficina/meta/anuncios/envio', { empresa_id: 8, correos: 'a@b.com', dia: 1, activo: true });
  ok('el socio no puede programar el envío', r.code === 403);
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/envio', { empresa_id: 8, correos: 'no-es-correo', dia: 1, activo: true });
  ok('correo mal escrito: lo rechaza', r.code === 400 && /correos/.test(r.d.error));
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/envio', { empresa_id: 8, correos: 'Dueno@Prueba.test, socio@prueba.test', dia: 1, activo: true, probar: true });
  ok('«Enviar uno ahora»: manda el reporte con asunto, gasto y clientes potenciales', r.code === 200 && correos.length === 1 && correos[0].para === 'dueno@prueba.test, socio@prueba.test'
    && /Reporte semanal de anuncios · Kaizen Consulting IA/.test(correos[0].asunto) && /Gasto:/.test(correos[0].texto) && /Clientes potenciales en 7 días: \d/.test(correos[0].texto), correos[0]);
  correos.length = 0;
  let n = await ads._probar.enviosPendientes({ fecha: '2026-12-07', hora: 7, dia: 1 });
  ok('el lunes antes de las 8:00: todavía no envía', n === 0 && correos.length === 0);
  n = await ads._probar.enviosPendientes({ fecha: '2026-12-07', hora: 9, dia: 1 });
  ok('el lunes desde las 8:00: envía una vez', n === 1 && correos.length === 1);
  n = await ads._probar.enviosPendientes({ fecha: '2026-12-07', hora: 15, dia: 1 });
  ok('el mismo lunes no lo repite', n === 0 && correos.length === 1);
  n = await ads._probar.enviosPendientes({ fecha: '2026-12-08', hora: 9, dia: 2 });
  ok('el martes no envía (eligió lunes)', n === 0);
  estado.correoFalla = true;
  await ads._probar.enviosPendientes({ fecha: '2026-12-14', hora: 9, dia: 1 });
  r = await llamar(prog, 'GET', '/api/oficina/meta/anuncios?empresa=8');
  ok('si el correo falla: queda el error a la vista y no reintenta ese día', /SMTP rechazó/.test(r.d.envio.error) && r.d.envio.activo === true, r.d.envio);
  estado.correoFalla = false;
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/envio', { empresa_id: 8, correos: '', dia: 1, activo: true });
  ok('sin correos queda apagado', r.code === 200 && (await client.query('SELECT activo FROM meta_ads_envio WHERE empresa_id = 8')).rows[0].activo === false);
  const t = ads._probar.ahoraRD();
  ok('hora de Rep. Dominicana bien leída', /^\d{4}-\d{2}-\d{2}$/.test(t.fecha) && t.hora >= 0 && t.hora < 24 && t.dia >= 0 && t.dia < 7, t);

  // 10. Asistente de campañas: lugares, pin, intereses, ubicaciones, nombres por nivel, alcance, formulario, árbol y estado
  await client.query('DELETE FROM meta_ads_reglas');
  r = await llamar(prog, 'GET', '/api/oficina/meta/anuncios/buscar-lugar?empresa=8&q=Miraflores');
  ok('buscar lugar: devuelve distrito y país de la lista de Meta', r.code === 200 && r.d.lugares[0].tipo === 'neighborhood' && r.d.lugares[0].key === '2534881' && /Lima/.test(r.d.lugares[0].detalle), r.d);
  r = await llamar(prog, 'GET', '/api/oficina/meta/anuncios/buscar-interes?empresa=8&q=empren');
  ok('buscar interés', r.code === 200 && r.d.intereses[0].id === '6003107902433', r.d);
  const asist = { ...base, nombre: '', nombre_campana: 'Dic · Mensajes', nombre_conjunto: 'Lima · 25-55', nombre_anuncio: 'Automatiza · imagen 1', paises: [],
    lugares: [{ tipo: 'neighborhood', key: '2534881', nombre: 'Miraflores' }, { tipo: 'pin', lat: -12.12, lng: -77.03, radio: 3 }],
    genero: 'mujeres', intereses: [{ id: '6003107902433', name: 'Emprendimiento' }], ubicaciones: ['fb_feed', 'ig_feed', 'ig_story'] };
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/alcance', { ...asist, empresa_id: 8 });
  const tsp = JSON.parse(estado.estimado.targeting_spec || '{}');
  ok('tamaño del público: lo pide a Meta con el público armado', r.code === 200 && r.d.minimo === 180000 && r.d.maximo === 210000 && tsp.geo_locations.neighborhoods[0].key === '2534881', r.d);
  ok('pin con radio: va como custom_locations en km', tsp.geo_locations.custom_locations[0].radius === 3 && tsp.geo_locations.custom_locations[0].distance_unit === 'kilometer' && tsp.geo_locations.custom_locations[0].latitude === -12.12, tsp.geo_locations);
  ok('género, intereses y ubicaciones elegidas', JSON.stringify(tsp.genders) === '[2]' && tsp.flexible_spec[0].interests[0].id === '6003107902433'
    && tsp.publisher_platforms.join() === 'facebook,instagram' && tsp.instagram_positions.join() === 'stream,story' && tsp.facebook_positions.join() === 'feed', tsp);
  ok('valida: pin sin radio y ninguna ubicación', /radio de 1 a 80/.test(val({ ...asist, lugares: [{ tipo: 'pin', lat: 1, lng: 1, radio: 0 }] }).error) && /dónde se muestra/.test(val({ ...asist, ubicaciones: [] }).error));
  ok('valida: presupuesto total pide fecha de fin', /fecha de fin/.test(val({ ...asist, presupuesto_tipo: 'total', presupuesto_total: 100 }).error));
  llamadas.length = 0;
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/crear', { ...asist, presupuesto_tipo: 'total', presupuesto_total: 120, fin: '2099-12-31' });
  const camp3 = post('act_1131629452789823/campaigns'), conj3 = post('act_1131629452789823/adsets'), ad3 = post('act_1131629452789823/ads');
  ok('crear: nombres propios de campaña, conjunto y anuncio', r.code === 200 && camp3.name === 'Dic · Mensajes' && conj3.name === 'Lima · 25-55' && ad3.name === 'Automatiza · imagen 1', { camp3: camp3.name, conj3: conj3.name, ad3: ad3.name });
  ok('crear: presupuesto total (12000 centavos) con fecha de fin, y el público armado', conj3.lifetime_budget === '12000' && !conj3.daily_budget && /2099-12-31/.test(conj3.end_time)
    && JSON.parse(conj3.targeting).geo_locations.custom_locations.length === 1, conj3);
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/formulario', { empresa_id: 8, pagina_id: '1263788503473729', nombre: 'Cotiza tu traslado', privacidad: 'http://sin-https', fijas: ['nombre'] });
  ok('formulario: exige privacidad https', r.code === 400 && /https/.test(r.d.error));
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/formulario', { empresa_id: 8, pagina_id: '1263788503473729', nombre: 'Cotiza tu traslado', privacidad: 'https://kaizenia.app/privacidad',
    fijas: ['nombre', 'telefono', 'correo'], propias: [{ texto: '¿Cuántas personas?', opciones: ['1-2', '3-6', '7 o más'] }, { texto: '¿A qué hotel vas?' }], saludo: 'Te enviamos el precio', gracias: '¡Listo!' });
  const qs = JSON.parse(estado.formulario.questions || '[]');
  ok('formulario: se crea en la página con el token de la página, preguntas fijas y propias (con opciones)', r.code === 200 && r.d.id === '777000111' && estado.formulario.access_token === 'PAGINA-KAIZEN'
    && qs.map(x => x.type).join() === 'FULL_NAME,PHONE,EMAIL,CUSTOM,CUSTOM' && qs[3].options.length === 3 && JSON.parse(estado.formulario.privacy_policy).url === 'https://kaizenia.app/privacidad', { r: r.d, qs });
  await revisar();
  r = await llamar(prog, 'GET', '/api/oficina/meta/anuncios?empresa=8');
  ok('árbol: conjuntos y anuncios de cada campaña', r.d.conjuntos.some(x => x.conjunto_id === 'as1' && x.campana_id === 'c1' && x.presupuesto_diario === 5) && r.d.anuncios.some(x => x.anuncio_id === 'ad1' && x.conjunto_id === 'as1'), { c: r.d.conjuntos, a: r.d.anuncios });
  estado.cambios.length = 0;
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/estado', { empresa_id: 8, nivel: 'anuncio', id: 'ad1', estado: 'PAUSED' });
  ok('pausar un anuncio en Meta', r.code === 200 && estado.cambios.some(c => c.ruta === 'ad1' && c.status === 'PAUSED'), estado.cambios);
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/estado', { empresa_id: 28, nivel: 'campana', id: 'c1', estado: 'ACTIVE' });
  ok('no deja cambiar campañas de otra empresa', r.code === 404);
  r = await llamar(socio, 'POST', '/api/oficina/meta/anuncios/estado', { empresa_id: 8, nivel: 'campana', id: 'c1', estado: 'ACTIVE' });
  ok('el socio no puede activar ni pausar', r.code === 403);

  // Objetivos nuevos (1 dic): Reconocimiento e Interacción.
  const ultimoPost = ruta => [...llamadas].reverse().find(l => l.metodo === 'POST' && l.ruta === ruta).params;
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/crear', { ...asist, objetivo: 'reconocimiento', nombre_campana: 'Dic · Que nos vean' });
  let cR = ultimoPost('act_1131629452789823/campaigns'), jR = ultimoPost('act_1131629452789823/adsets'), krR = ultimoPost('act_1131629452789823/adcreatives');
  ok('reconocimiento: OUTCOME_AWARENESS con alcance, sin destino ni objeto promocionado, botón a la página', r.code === 200 && cR.objective === 'OUTCOME_AWARENESS' && jR.optimization_goal === 'REACH'
    && !jR.destination_type && !jR.promoted_object && /facebook\.com\/1263788503473729/.test(krR.object_story_spec), { c: cR.objective, j: jR, k: krR.object_story_spec });
  await revisar();
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/crear', { ...asist, objetivo: 'interaccion', nombre_campana: 'Dic · Interacción', imagen: '', texto: '', publicacion_id: '122134277217393586' });
  cR = ultimoPost('act_1131629452789823/campaigns'); jR = ultimoPost('act_1131629452789823/adsets'); krR = ultimoPost('act_1131629452789823/adcreatives');
  ok('interacción: OUTCOME_ENGAGEMENT con POST_ENGAGEMENT, destino ON_POST y la publicación de la página', r.code === 200 && cR.objective === 'OUTCOME_ENGAGEMENT' && jR.optimization_goal === 'POST_ENGAGEMENT'
    && jR.destination_type === 'ON_POST' && krR.object_story_id === '1263788503473729_122134277217393586', { c: cR.objective, j: jR.optimization_goal, d: jR.destination_type, k: krR });
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/crear', { ...asist, objetivo: 'reconocimiento', enlace: 'http://sin-https.com' });
  ok('enlace opcional: si se escribe, debe ser https', r.code === 400 && /https/.test(r.d.error), r.d);
  await revisar();

  // Impulsar publicaciones: avisa y espera el OK (1 dic).
  ok('regla de «rinde mucho»: 2× el promedio y con mínimo', ads._probar.rindeMucho(20, 5, { minimo: 10, factor: 2 }) && !ads._probar.rindeMucho(9, 2, { minimo: 10, factor: 2 }) && !ads._probar.rindeMucho(15, 10, { minimo: 10, factor: 2 }));
  const pag = (await client.query("SELECT id FROM meta_cuentas WHERE empresa_id = 8 AND red = 'facebook' LIMIT 1")).rows[0];
  await client.query('DELETE FROM meta_publicaciones WHERE cuenta = $1', [pag.id]);
  for (let i = 1; i <= 10; i++) await client.query("INSERT INTO meta_publicaciones (cuenta, publicacion_id, texto, fecha, me_gusta, comentarios) VALUES ($1, $2, 'Publicación vieja', NOW() - ($3 || ' days')::interval, 4, 1)", [pag.id, '1263788503473729_old' + i, String(3 + i)]);
  await client.query("INSERT INTO meta_publicaciones (cuenta, publicacion_id, texto, fecha, me_gusta, comentarios) VALUES ($1, '1263788503473729_viral', '¡Tour a Isla Saona con 20 % de descuento!', NOW() - interval '5 hours', 40, 8)", [pag.id]);
  await client.query("INSERT INTO meta_publicaciones (cuenta, publicacion_id, texto, fecha, me_gusta, comentarios) VALUES ($1, '1263788503473729_normal', 'Buenos días', NOW() - interval '3 hours', 5, 1)", [pag.id]);
  ok('apagado: no propone nada', (await ads._probar.revisarImpulso(8)) === 0);
  r = await llamar(socio, 'POST', '/api/oficina/meta/anuncios/impulso', { empresa_id: 8, activo: true, presupuesto: 5, dias: 3, factor: 2, minimo: 10 });
  ok('el socio no puede encender «impulsar»', r.code === 403);
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/impulso', { empresa_id: 8, activo: true, presupuesto: 0, dias: 3, factor: 2, minimo: 10 });
  ok('ajustes: presupuesto mínimo 1', r.code === 400);
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/impulso', { empresa_id: 8, activo: true, presupuesto: 5, dias: 3, factor: 2, minimo: 10, pais: 'pe' });
  r = await llamar(prog, 'GET', '/api/oficina/meta/anuncios?empresa=8');
  const prop = (r.d.propuestas || []).find(x => x.publicacion_id === '1263788503473729_viral');
  ok('encendido: propone SOLO la publicación que rinde (56 vs. promedio 6), no la normal', r.d.impulso.activo && r.d.impulso.pais === 'PE' && prop && prop.estado === 'propuesta' && prop.interacciones === 56
    && !(r.d.propuestas || []).some(x => x.publicacion_id === '1263788503473729_normal'), r.d.propuestas);
  await ads._probar.revisarImpulso(8);
  ok('no la repite en la siguiente revisión', (await client.query("SELECT COUNT(*) AS n FROM meta_ads_propuestas WHERE empresa_id = 8")).rows[0].n === '1');
  const antesCampanas = llamadas.filter(l => l.metodo === 'POST' && l.ruta === 'act_1131629452789823/campaigns').length;
  ok('proponer no crea ni gasta nada en Meta', llamadas.filter(l => l.metodo === 'POST' && l.ruta === 'act_1131629452789823/campaigns').length === antesCampanas);
  r = await llamar(socio, 'POST', '/api/oficina/meta/anuncios/impulso/aceptar', { empresa_id: 8, id: prop.id, encender: true });
  ok('el socio no puede aceptar el impulso', r.code === 403);
  estado.cambios.length = 0;
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/impulso/aceptar', { empresa_id: 8, id: prop.id, presupuesto: 5, dias: 3, encender: true });
  cR = ultimoPost('act_1131629452789823/campaigns'); jR = ultimoPost('act_1131629452789823/adsets'); krR = ultimoPost('act_1131629452789823/adcreatives');
  ok('aceptar: campaña de Interacción con esa publicación, total 15 (1500 centavos) en 3 días, en Perú', r.code === 200 && cR.objective === 'OUTCOME_ENGAGEMENT' && jR.lifetime_budget === '1500' && jR.end_time
    && JSON.parse(jR.targeting).geo_locations.countries.join() === 'PE' && krR.object_story_id === '1263788503473729_viral', { r: r.d, j: jR });
  ok('aceptar con «encender ya»: se encienden campaña, conjunto y anuncio', ['camp-nueva', 'conj-nuevo', 'ad-nuevo'].every(id => estado.cambios.some(c => c.ruta === id && c.status === 'ACTIVE')), estado.cambios);
  ok('la propuesta queda «impulsada» con su campaña', (await client.query('SELECT estado, campana_id FROM meta_ads_propuestas WHERE id = $1', [prop.id])).rows[0].estado === 'impulsada');
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/impulso/aceptar', { empresa_id: 8, id: prop.id, encender: true });
  ok('no se puede aceptar dos veces', r.code === 404);
  await client.query("INSERT INTO meta_ads_propuestas (empresa_id, pagina_id, publicacion_id) VALUES (8, '1263788503473729', 'otra')");
  const otra = (await client.query("SELECT id FROM meta_ads_propuestas WHERE publicacion_id = 'otra'")).rows[0];
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/impulso/descartar', { empresa_id: 8, id: otra.id });
  ok('descartar una propuesta', r.code === 200 && (await client.query('SELECT estado FROM meta_ads_propuestas WHERE id = $1', [otra.id])).rows[0].estado === 'descartada');
  r = await llamar(prog, 'POST', '/api/oficina/meta/anuncios/impulso/descartar', { empresa_id: 28, id: otra.id });
  ok('no deja tocar propuestas de otra empresa', r.code === 404);
  await revisar();

  // Reporte en el panel de la empresa (panel del cliente por el puente; panel de empresa en su base).
  await client.query('CREATE TABLE IF NOT EXISTS automatizacion_clientes (slug TEXT, empresa_id INT)'); await client.query("DELETE FROM automatizacion_clientes WHERE slug = 'pex-prueba'");
  await client.query("INSERT INTO automatizacion_clientes (slug, empresa_id) VALUES ('pex-prueba', 8)");
  await ads._probar.publicarEnPaneles(8);
  const ep = enPanel.find(x => x.slug === 'pex-prueba');
  ok('reporte al panel del cliente: KPIs de 7 días, campañas y texto, sin tokens ni ids internos', ep && ep.datos.semana && Array.isArray(ep.datos.campanas) && ep.datos.texto && ep.datos.moneda
    && !JSON.stringify(ep.datos).includes('USUARIO-LARGO') && !('cuenta' in (ep.datos.campanas[0] || {})), ep && Object.keys(ep.datos));
  await client.query("UPDATE empresas SET base_datos = 'sv_prueba' WHERE id = 8");
  await sv.query('DROP TABLE IF EXISTS reporte_anuncios');
  await ads._probar.publicarEnPaneles(8);
  const rp = (await sv.query('SELECT datos FROM reporte_anuncios WHERE id = 1')).rows[0];
  ok('reporte al panel de empresa: queda en su propia base (CRM → 📢 Anuncios)', rp && rp.datos.semana && rp.datos.campanas.length > 0, rp && Object.keys(rp.datos));
  await client.query('UPDATE empresas SET base_datos = NULL WHERE id = 8'); await client.query('DROP TABLE IF EXISTS automatizacion_clientes'); await sv.query('DROP TABLE IF EXISTS reporte_anuncios');

  console.log(pasos.join('\n'));
  const fallas = pasos.filter(p => p.startsWith('FALLA')).length;
  console.log(`\n${pasos.length - fallas} de ${pasos.length} pasos bien`);
  await client.query('DROP TABLE IF EXISTS empresas CASCADE');   // la prueba de comentarios crea la suya con otras columnas
  await client.end(); await sv.end(); process.exit(fallas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
