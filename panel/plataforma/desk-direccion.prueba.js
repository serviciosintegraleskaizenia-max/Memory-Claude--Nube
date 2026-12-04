// Botón «🖥️ Zentralia Desk» del panel de correo (3 dic): si la empresa tiene su dirección propia (ej. somosviajes-desk.kaizenia.app),
// aunque el enlace llegue por desk.kaizenia.app, el Desk lo pasa a la dirección de la empresa y ahí entra.
// Correr con la Oficina de prueba (3301, base oficina_prueba) y el panel del cliente (3120) con «kaizen» y su Desk encendido.
const { Client } = require('pg');
const O = 'http://127.0.0.1:3301', P = 'http://127.0.0.1:3120';
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (!c ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
function sesion(base, host) {
  const cookies = {};
  return async (metodo, ruta, cuerpo) => {
    const r = await fetch(base + ruta, { method: metodo, redirect: 'manual', headers: { ...(host ? { 'x-forwarded-host': host } : {}), cookie: Object.entries(cookies).map(([k, v]) => k + '=' + v).join('; '), ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined });
    for (const sc of r.headers.getSetCookie()) { const [kv] = sc.split(';'); const i = kv.indexOf('='); cookies[kv.slice(0, i)] = kv.slice(i + 1); }
    let d = {}; try { d = await r.json(); } catch (e) {}
    return { code: r.status, d, location: r.headers.get('location'), cookies };
  };
}
(async () => {
  const of = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/oficina_prueba' }); await of.connect();
  const pc = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/desk_prueba' }); await pc.connect();
  const base = (await of.query('SELECT current_database() AS b')).rows[0].b;
  const antes = (await of.query("SELECT base_datos, sin_panel, puerto FROM empresas WHERE slug = 'kaizen'")).rows[0];
  await of.query("UPDATE empresas SET base_datos = $1, sin_panel = FALSE, puerto = 3301 WHERE slug = 'kaizen'", [base]);
  const O1 = sesion(O);
  await O1('POST', '/api/login', { usuario: 'prog', password: 'ClaveDePrueba123' });
  // Conectado ANTES de tener dirección propia: el enlace del panel de correo apunta a la dirección general.
  await pc.query("UPDATE cuentas SET desk_dominio = '' WHERE usuario = 'kaizen'");
  await O1('POST', '/api/central/panel-cliente/desk-correo', { slug: 'kaizen' });
  await pc.query("UPDATE cuentas SET desk_dominio = 'kaizen-desk.prueba.app' WHERE usuario = 'kaizen'");
  let r = await O1('POST', '/api/desk-entrar', {});
  ok('el botón da un enlace (todavía por la dirección general)', r.code === 200 && /\/desk\/correo\?/.test(r.d.url), r.d);
  const ruta = r.d.url.replace(/^https:\/\/[^/]+/, '');
  r = await sesion(P, 'desk.prueba.app')('GET', ruta);
  ok('por la dirección general: lo pasa a la de la empresa', r.code === 302 && r.location === 'https://kaizen-desk.prueba.app' + ruta && !r.cookies.zd_sesion, { code: r.code, loc: r.location });
  r = await sesion(P, 'kaizen-desk.prueba.app')('GET', ruta);
  ok('en la dirección de la empresa entra', r.code === 302 && r.location === '/desk' && r.cookies.zd_sesion, { code: r.code, loc: r.location });
  await of.query("DELETE FROM zentralia_ajustes WHERE clave = 'desk_vinculo'");
  await of.query("UPDATE empresas SET base_datos = $1, sin_panel = $2, puerto = $3 WHERE slug = 'kaizen'", [antes.base_datos, antes.sin_panel, antes.puerto]);
  await pc.query("UPDATE cuentas SET desk_dominio = '', desk_correo_url = '' WHERE usuario = 'kaizen'");
  await of.end(); await pc.end();
  console.log(pasos.join('\n'));
  console.log(pasos.every(p => p.startsWith('OK')) ? 'TODO OK ' + pasos.length : 'HAY FALLAS');
})().catch(e => { console.log(pasos.join('\n')); console.error('ERROR', e.message); });
