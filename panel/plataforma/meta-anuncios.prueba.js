// Uso: PGPASSWORD=... node panel/plataforma/meta-anuncios.prueba.js (base de prueba «meta_prueba»; necesita el módulo pg).
// Prueba del módulo de anuncios (meta-anuncios.js) con un Meta simulado:
// conectar (misma vuelta de Facebook) → elegir cuenta → lectura cada hora → reporte de 7 días → contador de llamadas → token vencido → quitar.
process.env.META_GRAPH = 'http://127.0.0.1:3996';
const http = require('http');
const { Client } = require('pg');
const crearMetaSocial = require('./meta-social.js');
const crearMetaAnuncios = require('./meta-anuncios.js');
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
const dia = n => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

// ---------- Meta simulado ----------
const llamadas = [];
const estado = { tokenMalo: false, conSegundaPagina: true };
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
    if (ruta === 'act_1131629452789823') return enviar(res, 200, { name: 'Marketing Kaizen Consulting', account_status: 1, currency: 'USD', amount_spent: '12345' });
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
  await client.query('DROP TABLE IF EXISTS meta_ads_diario, meta_ads_campanas, meta_ads_cuentas, meta_ads_conexion, meta_ads_llamadas, meta_comentarios, meta_publicaciones, meta_cuentas, meta_disponibles, meta_ajustes CASCADE');
  const cifrar = s => s ? 'enc:' + Buffer.from(String(s)).toString('base64') : '';
  const A = { cifrarAuto: cifrar, descifrarAuto: s => String(s || '').startsWith('enc:') ? Buffer.from(s.slice(4), 'base64').toString() : '', secretoAppMeta: async () => 'SECRETO-APP' };
  const auditoria = [];
  const registrar = async (...a) => auditoria.push(a);
  const social = crearMetaSocial({ client, config: { sesion: { secreto: 'secreto-sesion' } }, registrar, A, conocimiento: {} });
  const ads = crearMetaAnuncios({ client, registrar, A, social: social.interno });
  await social.preparar(); await ads.preparar();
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
  await ads.revisarTodo();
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
  await ads.revisarTodo();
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
  await ads.revisarTodo();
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

  console.log(pasos.join('\n'));
  const fallas = pasos.filter(p => p.startsWith('FALLA')).length;
  console.log(`\n${pasos.length - fallas} de ${pasos.length} pasos bien`);
  await client.end(); process.exit(fallas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
