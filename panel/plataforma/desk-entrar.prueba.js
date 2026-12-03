// Entrar al Desk sin contraseña (3 dic): «Entrar a su Desk» de Oficina, botón «🖥️ Zentralia Desk» del panel de correo,
// pantalla de entrenamiento dentro del Desk y «Descargar todo». Correr con la Oficina de prueba (3301, base oficina_prueba,
// usuario prog) y el panel del cliente (3120) con la cuenta «kaizen» y su Desk encendido.
const { Client } = require('pg');
const O = 'http://127.0.0.1:3301', P = 'http://127.0.0.1:3120';
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (!c ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
function sesion(base) {
  const cookies = {};
  return async (metodo, ruta, cuerpo) => {
    const r = await fetch(base + ruta, { method: metodo, redirect: 'manual', headers: { cookie: Object.entries(cookies).map(([k, v]) => k + '=' + v).join('; '), ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined });
    for (const sc of r.headers.getSetCookie()) { const [kv] = sc.split(';'); const i = kv.indexOf('='); cookies[kv.slice(0, i)] = kv.slice(i + 1); }
    const texto = await r.text(); let d = {}; try { d = JSON.parse(texto); } catch (e) {}
    return { code: r.status, d, texto, location: r.headers.get('location'), cookies };
  };
}
(async () => {
  const of = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/oficina_prueba' }); await of.connect();
  const pc = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/desk_prueba' }); await pc.connect();
  const O1 = sesion(O);
  await O1('POST', '/api/login', { usuario: 'prog', password: 'ClaveDePrueba123' });
  // 1) Oficina → «Entrar a su Desk»
  let r = await O1('POST', '/api/central/panel-cliente/desk-entrar', { slug: 'kaizen' });
  ok('Oficina da el enlace de entrada', r.code === 200 && /^https:\/\/desk\.[^/]+\/desk\/entrar\?t=/.test(r.d.url), r.d);
  const ruta = r.d.url.replace(/^https:\/\/[^/]+/, '');
  const D = sesion(P);
  r = await D('GET', ruta);
  ok('el enlace abre el Desk (sesión del Desk y del panel de siempre)', r.code === 302 && r.location === '/desk' && r.cookies.zd_sesion && r.cookies.pc_sesion, { code: r.code, loc: r.location, c: Object.keys(r.cookies) });
  r = await D('GET', '/api/desk/yo');
  ok('entra como Kaizen (oculto, gerente, ve el entrenamiento)', r.code === 200 && r.d.yo.n === 'Kaizen IA (Programador)' && r.d.clasico === true, r.d.yo);
  r = await sesion(P)('GET', ruta);
  ok('el enlace sirve una sola vez', r.code === 410, r.code);
  const usuarios = (await D('GET', '/api/desk/usuarios')).d;
  ok('Kaizen no aparece en Equipo', !JSON.stringify(usuarios).includes('Kaizen IA (Programador)'), usuarios);
  r = await D('GET', '/api/prueba/conversaciones');
  ok('la pantalla de entrenamiento de siempre responde dentro del Desk', r.code === 200, r);
  const ent = await D('GET', '/?clasico=1&solo=entreno');
  ok('la pantalla de entrenamiento se puede mostrar dentro del Desk', ent.code === 200 && ent.texto.includes("solo === 'entreno'"), ent.code);
  r = await D('GET', '/api/desk/ia/respaldo');
  ok('Descargar todo: instrucciones, memoria, chats y documentos', r.code === 200 && 'ajustes' in r.d && Array.isArray(r.d.memoria) && Array.isArray(r.d.chats_de_prueba) && Array.isArray(r.d.archivos), Object.keys(r.d));
  // Un trabajador común no descarga el entrenamiento
  const otro = (await pc.query("SELECT u.usuario FROM desk_usuarios u JOIN cuentas c ON c.id = u.cuenta_id WHERE c.usuario = 'kaizen' AND NOT u.es_dueno AND NOT u.oculto AND u.clave_hash IS NOT NULL LIMIT 1")).rows[0];
  if (otro) {
    // 2) Panel de correo → botón «Zentralia Desk»
  }
  // 2) Panel de correo de la empresa del central → botón «🖥️ Zentralia Desk»
  const base = (await of.query('SELECT current_database() AS b')).rows[0].b;
  const antes = (await of.query("SELECT base_datos FROM empresas WHERE slug = 'kaizen'")).rows[0].base_datos;
  await of.query("UPDATE empresas SET base_datos = $1 WHERE slug = 'kaizen'", [base]);
  await new Promise(x => setTimeout(x, 61000)); // la Oficina guarda 1 minuto si la empresa tiene Desk
  r = await O1('GET', '/api/sesion');
  ok('el panel de correo ve el botón del Desk', r.d.desk === true, r.d.desk);
  r = await O1('POST', '/api/desk-entrar', {});
  ok('el botón da el enlace', r.code === 200 && /\/desk\/entrar\?t=/.test(r.d.url), r.d);
  const D2 = sesion(P);
  r = await D2('GET', r.d.url.replace(/^https:\/\/[^/]+/, ''));
  ok('entra con su usuario del correo (sin el panel de siempre)', r.code === 302 && r.cookies.zd_sesion && !r.cookies.pc_sesion, Object.keys(r.cookies));
  r = await D2('GET', '/api/desk/yo');
  ok('es una persona del Desk de esa empresa (gerente si es Programador o Gerente)', r.code === 200 && r.d.yo.rol === 'gerente' && r.d.empresa.usuario === 'kaizen', r.d.yo);
  r = await D2('GET', '/api/desk/ia/respaldo');
  ok('solo el dueño o Kaizen descargan el entrenamiento', r.code === 403, r.code);
  const u2 = (await pc.query("SELECT usuario, origen FROM desk_usuarios WHERE usuario = 'kaizen.prog'")).rows[0];
  ok('su usuario queda en Equipo (el gerente le cambia las partes)', u2 && u2.origen === 'correo', u2);
  await of.query("UPDATE empresas SET base_datos = $1 WHERE slug = 'kaizen'", [antes]);
  await of.end(); await pc.end();
  console.log(pasos.join('\n'));
  console.log(pasos.every(p => p.startsWith('OK')) ? 'TODO OK ' + pasos.length : 'HAY FALLAS');
})().catch(e => { console.log(pasos.join('\n')); console.error('ERROR', e.message); process.exit(1); });
