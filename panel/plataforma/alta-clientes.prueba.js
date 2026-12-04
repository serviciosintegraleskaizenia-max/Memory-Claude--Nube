// Alta de clientes desde Oficina (4 dic): conexiones (Cloudflare y Chatwoot), alta de punta a punta, repetir sin duplicar, «Probar todo» y manuales PDF.
// Usa Cloudflare, Chatwoot y OpenRouter FALSOS (aquí mismo). Correr con:
//  · Oficina de prueba en 3301 arrancada con CLOUDFLARE_API=http://127.0.0.1:3391 y ALTA_DIRECCION_PRUEBA=http://127.0.0.1:3120
//  · panel del cliente en 3120 con PANEL_CLIENTE_OPENROUTER=http://127.0.0.1:3399/chat
const http = require('http');
const { Client } = require('pg');
const O = 'http://127.0.0.1:3301', D = 'http://127.0.0.1:3120';
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (!c ? ' → ' + JSON.stringify(x).slice(0, 400) : ''));
const cliente = base => {
  const cookies = {};
  return async (m, ruta, cuerpo, crudo) => {
    const r = await fetch(base + ruta, { method: m, headers: { cookie: Object.entries(cookies).map(([k, v]) => k + '=' + v).join('; '), ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    for (const sc of r.headers.getSetCookie()) { const [kv] = sc.split(';'); const i = kv.indexOf('='); cookies[kv.slice(0, i)] = kv.slice(i + 1); }
    if (crudo) return { code: r.status, tipo: r.headers.get('content-type'), buf: Buffer.from(await r.arrayBuffer()) };
    return { code: r.status, d: await r.json().catch(() => ({})) };
  };
};
const servidor = (puerto, fn) => new Promise((ok2, mal) => {
  const s = http.createServer((req, res) => { const t = []; req.on('data', c => t.push(c)); req.on('end', () => { let b = {}; try { b = JSON.parse(Buffer.concat(t).toString() || '{}'); } catch (e) {} const j = (c, d) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(d)); }; fn(req, b, j); }); });
  s.on('error', mal); s.listen(puerto, '127.0.0.1', () => ok2(s));
});

// ---------- Cloudflare falso ----------
const CF = { token: 'cf-token-prueba', cuenta: 'acc1', zona: 'zon1', tunel: 'tun-desk', puts: 0, dns: [], ingress: [
  { hostname: 'oficina.kaizenia.app', service: 'http://localhost:3090' }, { hostname: 'desk.kaizenia.app', service: 'http://localhost:3110' }, { service: 'http_status:404' }] };
const cfFalso = (req, b, j) => {
  if (req.headers.authorization !== 'Bearer ' + CF.token) return j(403, { success: false, errors: [{ message: 'Invalid API Token' }] });
  const u = req.url;
  if (u === '/accounts') return j(200, { success: true, result: [{ id: CF.cuenta, name: 'Kaizen' }] });
  if (u.startsWith('/zones?name=kaizenia.app')) return j(200, { success: true, result: [{ id: CF.zona, name: 'kaizenia.app', account: { id: CF.cuenta } }] });
  if (u.startsWith(`/accounts/${CF.cuenta}/cfd_tunnel?`)) return j(200, { success: true, result: [{ id: 'tun-otro', name: 'otro' }, { id: CF.tunel, name: 'pc-kaizen' }] });
  if (u === `/accounts/${CF.cuenta}/cfd_tunnel/tun-otro/configurations`) return j(200, { success: true, result: { config: { ingress: [{ service: 'http_status:404' }] } } });
  if (u === `/accounts/${CF.cuenta}/cfd_tunnel/${CF.tunel}/configurations`) {
    if (req.method === 'PUT') { CF.puts++; CF.ingress = b.config.ingress; CF.warp = b.config['warp-routing']; return j(200, { success: true, result: {} }); }
    return j(200, { success: true, result: { config: { ingress: CF.ingress, 'warp-routing': { enabled: false } } } });
  }
  if (u.startsWith(`/zones/${CF.zona}/dns_records`)) {
    if (req.method === 'POST') { CF.dns.push(b); return j(200, { success: true, result: { id: 'r' + CF.dns.length } }); }
    const nombre = decodeURIComponent((u.split('name=')[1] || '').split('&')[0]);
    return j(200, { success: true, result: CF.dns.filter(x => x.name === nombre) });
  }
  j(404, { success: false, errors: [{ message: 'no ' + u }] });
};
// ---------- Chatwoot falso (API de plataforma + bandejas) ----------
const CW = { token: 'cw-plat-prueba', cuentas: [], usuarios: [], miembros: [] };
const cwFalso = (req, b, j) => {
  const u = req.url;
  if (u === '/api/v1/accounts/77/inboxes') return req.headers.api_access_token === 'tok-gerente-77' ? j(200, { payload: [] }) : j(401, { error: 'no' });
  if (req.headers.api_access_token !== CW.token) return j(401, { error: 'Non permissible resource' });
  if (u === '/platform/api/v1/accounts/0') return j(404, { error: 'not found' });
  if (u === '/platform/api/v1/accounts' && req.method === 'POST') { CW.cuentas.push(b); return j(200, { id: 77, name: b.name }); }
  if (u === '/platform/api/v1/users' && req.method === 'POST') { CW.usuarios.push(b); return j(200, { id: 88, name: b.name, email: b.email, access_token: 'tok-gerente-77' }); }
  if (u === '/platform/api/v1/accounts/77/account_users' && req.method === 'POST') { CW.miembros.push(b); return j(200, { account_id: 77, user_id: b.user_id, role: b.role }); }
  j(404, { error: 'no ' + u });
};
const iaFalsa = (req, b, j) => j(200, { choices: [{ message: { content: 'Sí, estoy listo.' }, finish_reason: 'stop' }] });

(async () => {
  const of = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/oficina_prueba' }); await of.connect();
  const pc = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/desk_prueba' }); await pc.connect();
  const servidores = [await servidor(3391, cfFalso), await servidor(3392, cwFalso)];
  try { servidores.push(await servidor(3399, iaFalsa)); } catch (e) { /* ya hay una IA falsa corriendo (desk-falsos): responde «Respuesta de prueba a: …» */ }
  const habiaIA = (await of.query("SELECT 1 FROM automatizacion_config WHERE clave = 'openrouter_enc'")).rowCount;
  const limpiar = async () => {
    await of.query("DELETE FROM oficina_altas WHERE slug IN ('alta-prueba')");
    await of.query("DELETE FROM automatizacion_clientes WHERE slug IN ('alta-prueba')");
    await of.query("DELETE FROM empresas WHERE slug IN ('alta-prueba')");
    await of.query("DELETE FROM automatizacion_config WHERE clave IN ('cloudflare_token_enc', 'alta_cloudflare', 'chatwoot_plataforma_enc', 'alta_chatwoot')");
    await pc.query("DELETE FROM desk_sesiones WHERE usuario_id IN (SELECT u.id FROM desk_usuarios u JOIN cuentas c ON c.id = u.cuenta_id WHERE c.usuario = 'alta-prueba')").catch(() => {});
    await pc.query("DELETE FROM cuentas WHERE usuario = 'alta-prueba'");
  };
  await limpiar();
  try {
    const O1 = cliente(O);
    await O1('POST', '/api/login', { usuario: 'prog', password: 'ClaveDePrueba123' });
    if (!habiaIA) await O1('POST', '/api/central/automatizacion/clave-ia/guardar', { clave: 'sk-or-prueba-falsa' });
    // Conexiones
    let r = await O1('POST', '/api/central/alta/cloudflare', { token: 'clave-mala', dominio: 'kaizenia.app' });
    ok('Cloudflare con una clave mala: lo dice y no guarda', r.code === 400 && /Cloudflare dijo/.test(r.d.error), [r.code, r.d]);
    r = await O1('POST', '/api/central/alta/cloudflare', { token: CF.token, dominio: 'kaizenia.app' });
    ok('Cloudflare: con la clave encuentra solo la cuenta, el dominio y el túnel de los Desk', r.code === 200 && r.d.cloudflare.guardada && r.d.cloudflare.tunel === CF.tunel && r.d.cloudflare.zona === CF.zona, r.d);
    r = await O1('POST', '/api/central/alta/chatwoot', { url: 'http://127.0.0.1:3392', token: 'mala' });
    ok('Chatwoot con una clave mala: no', r.code === 400 && /no aceptó/.test(r.d.error), r.d);
    r = await O1('POST', '/api/central/alta/chatwoot', { url: 'http://127.0.0.1:3392', token: CW.token });
    ok('Chatwoot: clave de plataforma guardada', r.code === 200 && r.d.chatwoot.guardada, r.d);
    r = await O1('GET', '/api/central/alta');
    const plano = JSON.stringify(r.d);
    ok('las claves nunca vuelven a la pantalla', r.code === 200 && !plano.includes(CF.token) && !plano.includes(CW.token), plano.slice(0, 200));
    const enc = (await of.query("SELECT valor FROM automatizacion_config WHERE clave = 'cloudflare_token_enc'")).rows[0].valor;
    ok('… y en la base quedan cifradas', enc && !enc.includes(CF.token), enc && enc.slice(0, 20));
    // Validaciones
    r = await O1('POST', '/api/central/alta/crear', { nombre: 'X', slug: 'Mal Slug', gerente: { nombre: 'A', correo: 'a@b.co', usuario: 'aaa' } });
    ok('dirección inválida: no', r.code === 400, r.d);
    r = await O1('POST', '/api/central/alta/crear', { nombre: 'X', slug: 'kaizen', gerente: { nombre: 'A', correo: 'a@b.co', usuario: 'aaa' } });
    ok('dirección que ya usa otra empresa: no', r.code === 400 && /ya la usa/.test(r.d.error), r.d);
    // Alta completa
    r = await O1('POST', '/api/central/alta/crear', { nombre: 'Cliente Alta Prueba', slug: 'alta-prueba', modelo: 'otro', gerente: { nombre: 'Ana Gerente', correo: 'ana@alta.test', usuario: 'ana.alta' } });
    const alta = r.d;
    ok('alta completa: los 5 pasos en verde', r.code === 200 && alta.listo && alta.pasos.every(p => p.estado === 'ok'), alta.pasos || alta);
    ok('… entrega las contraseñas una sola vez (cuenta principal y gerente)', alta.claves && alta.claves.principal && alta.claves.gerente && alta.claves.gerente.usuario === 'ana.alta' && alta.claves.gerente.clave.length >= 12, alta.claves);
    const host = 'alta-prueba.kaizenia.app';
    const i = CF.ingress.findIndex(x => x.hostname === host);
    ok('Cloudflare: la ruta nueva va al Desk y queda antes del «404» final', i >= 0 && CF.ingress[i].service === 'http://127.0.0.1:3110' && !CF.ingress[CF.ingress.length - 1].hostname && CF.ingress.some(x => x.hostname === 'desk.kaizenia.app'), CF.ingress);
    ok('… no borra las otras opciones del túnel', CF.warp && CF.warp.enabled === false, CF.warp);
    ok('Cloudflare: registro DNS CNAME al túnel, con proxy', CF.dns.length === 1 && CF.dns[0].type === 'CNAME' && CF.dns[0].content === CF.tunel + '.cfargotunnel.com' && CF.dns[0].proxied === true, CF.dns);
    ok('Chatwoot: cuenta, usuario con el correo del gerente y como administrador', CW.cuentas.length === 1 && CW.usuarios[0].email === 'ana@alta.test' && CW.miembros[0].role === 'administrator' && /[A-Z]/.test(CW.usuarios[0].password) && /[!@#%*]/.test(CW.usuarios[0].password), { c: CW.cuentas, u: CW.usuarios.map(x => x.email), m: CW.miembros });
    const cta = (await pc.query("SELECT desk, desk_dominio, desk_config FROM cuentas WHERE usuario = 'alta-prueba'")).rows[0];
    ok('Desk: encendido, con su dirección, Entrenamiento y la Bandeja conectada', cta && cta.desk && cta.desk_dominio === host && cta.desk_config.programas.entrenamiento && cta.desk_config.chatwoot.cuenta === 77 && cta.desk_config.chatwoot.token_enc, cta);
    const G = cliente(D);
    r = await G('POST', '/api/login', { usuario: 'ana.alta', clave: alta.claves.gerente.clave });
    const yo = await G('GET', '/api/desk/yo');
    ok('el gerente entra con su clave y ve Entrenamiento', r.code === 200 && yo.d.yo && yo.d.yo.rol === 'gerente' && yo.d.clasico === true, [r.d, yo.d.yo && yo.d.yo.rol, yo.d.clasico]);
    // Repetir no duplica
    const antes = { puts: CF.puts, dns: CF.dns.length, cw: CW.cuentas.length };
    r = await O1('POST', '/api/central/alta/continuar', { slug: 'alta-prueba' });
    ok('repetir no crea nada dos veces ni da claves nuevas', r.code === 200 && r.d.listo && !r.d.claves && CF.puts === antes.puts && CF.dns.length === antes.dns && CW.cuentas.length === antes.cw, { d: r.d.claves, antes, CF: CF.puts });
    // Probar todo
    r = await O1('POST', '/api/central/alta/probar', { slug: 'alta-prueba' });
    const P = n => (r.d.puntos || []).find(x => x.nombre === n) || {};
    ok('Probar todo: la dirección abre el Desk de la empresa', P('Dirección en internet').estado === 'verde', P('Dirección en internet'));
    ok('… Desk, Entrenamiento y gerente en verde', P('Zentralia Desk').estado === 'verde' && P('Entrenamiento de la IA').estado === 'verde' && P('Usuario del gerente').estado === 'verde', r.d.puntos);
    ok('… la IA responde de verdad', P('La IA responde').estado === 'verde' && /listo|Respuesta de prueba/.test(P('La IA responde').detalle), P('La IA responde'));
    ok('… Bandeja: cuenta lista sin canales todavía (amarillo)', P('Bandeja (Chatwoot)').estado === 'amarillo', P('Bandeja (Chatwoot)'));
    ok('… mensualidad sin cargar (amarillo) y nada en rojo: lista para entregar', P('Mensualidad').estado === 'amarillo' && r.d.listo === true, r.d);
    // Un fallo se ve en rojo
    await pc.query("UPDATE desk_usuarios SET activo = FALSE WHERE usuario = 'ana.alta'");
    r = await O1('POST', '/api/central/alta/probar', { slug: 'alta-prueba' });
    ok('si el gerente está desactivado: rojo y no está lista', P('Usuario del gerente').estado === 'rojo' && r.d.listo === false, r.d.puntos);
    await pc.query("UPDATE desk_usuarios SET activo = TRUE WHERE usuario = 'ana.alta'");
    // Manuales
    let m = await O1('GET', '/api/central/alta/manual?slug=alta-prueba&rol=gerente', null, true);
    const txt = m.buf.toString('latin1');
    ok('manual del gerente en PDF con el nombre, la dirección y el usuario', m.code === 200 && /application\/pdf/.test(m.tipo) && txt.startsWith('%PDF-1.4') && txt.includes('Manual del gerente') && txt.includes(host) && txt.includes('ana.alta') && /%%EOF\s*$/.test(txt), [m.code, m.tipo, txt.slice(0, 20)]);
    ok('… con acentos bien (WinAnsi) y sin emojis', txt.includes(Buffer.from('Bienvenido', 'latin1').toString('latin1')) && txt.includes('contrase\xF1a'), '');
    m = await O1('GET', '/api/central/alta/manual?slug=alta-prueba&rol=equipo', null, true);
    ok('manual del equipo en PDF', m.code === 200 && m.buf.toString('latin1').includes('Manual del equipo'), m.code);
    const xref = Number(/startxref\n(\d+)/.exec(m.buf.toString('latin1'))[1]);
    ok('… el PDF está bien armado (la tabla xref está donde dice)', m.buf.toString('latin1', xref, xref + 4) === 'xref', xref);
    r = await O1('GET', '/api/central/alta');
    ok('la lista de altas la muestra lista y probada', (r.d.altas || []).some(a => a.slug === 'alta-prueba' && a.listo), r.d.altas);
  } finally {
    await limpiar();
    if (!habiaIA) await of.query("DELETE FROM automatizacion_config WHERE clave = 'openrouter_enc'");
    await of.end(); await pc.end();
    servidores.forEach(s => s.close());
  }
  console.log(pasos.join('\n'));
  console.log(pasos.every(p => p.startsWith('OK')) ? 'TODO OK ' + pasos.length : 'HAY FALLAS');
  process.exit(0);
})().catch(e => { console.log(pasos.join('\n')); console.error('ERROR', e.stack); process.exit(1); });
