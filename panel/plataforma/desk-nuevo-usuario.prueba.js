// Nuevo usuario del Desk desde Oficina (3 dic): para alguien que solo revisa el Desk de una empresa, con su usuario y clave.
// Correr con la Oficina de prueba (3301, usuario prog) y el panel del cliente (3120) con «kaizen» y «constructora-prueba» con Desk.
const { Client } = require('pg');
const O = 'http://127.0.0.1:3301', P = 'http://127.0.0.1:3120';
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (!c ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
function sesion(base, host) {
  const cookies = {};
  return async (metodo, ruta, cuerpo) => {
    const r = await fetch(base + ruta, { method: metodo, redirect: 'manual', headers: { ...(host ? { 'x-forwarded-host': host } : {}), cookie: Object.entries(cookies).map(([k, v]) => k + '=' + v).join('; '), ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined });
    for (const sc of r.headers.getSetCookie()) { const [kv] = sc.split(';'); const i = kv.indexOf('='); cookies[kv.slice(0, i)] = kv.slice(i + 1); }
    let d = {}; try { d = await r.json(); } catch (e) {}
    return { code: r.status, d };
  };
}
(async () => {
  const pc = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/desk_prueba' }); await pc.connect();
  await pc.query("DELETE FROM desk_usuarios WHERE usuario = 'amigo.revisor'");
  const O1 = sesion(O);
  await O1('POST', '/api/login', { usuario: 'prog', password: 'ClaveDePrueba123' });
  let r = await O1('POST', '/api/central/panel-cliente/desk-usuario', { slug: 'kaizen', accion: 'crear', nombre: 'Amigo Revisor', nuevo_usuario: 'amigo.revisor', cargo: 'Revisor', rol: 'gerente', clave: 'corta' });
  ok('clave corta: no', r.code === 400, r.d);
  r = await O1('POST', '/api/central/panel-cliente/desk-usuario', { slug: 'kaizen', accion: 'crear', nombre: 'Amigo Revisor', nuevo_usuario: 'kaizen', clave: 'ClaveAmigo123' });
  ok('usuario repetido (el de la empresa): no', r.code === 400, r.d);
  r = await O1('POST', '/api/central/panel-cliente/desk-usuario', { slug: 'kaizen', accion: 'crear', nombre: 'Amigo Revisor', nuevo_usuario: 'amigo.revisor', cargo: 'Revisor', rol: 'gerente', clave: 'ClaveAmigo123' });
  ok('crear el usuario desde Oficina', r.code === 200 && r.d.id, r.d);
  const lista = (await O1('GET', '/api/central/panel-cliente/desk-usuarios?slug=kaizen')).d.usuarios;
  ok('aparece en la lista como «Creado en Oficina»', lista.some(x => x.usuario === 'amigo.revisor' && x.origen === 'oficina' && x.tiene_clave), lista.map(x => x.usuario));
  const A = sesion(P);
  r = await A('POST', '/api/login', { usuario: 'amigo.revisor', clave: 'ClaveAmigo123' });
  ok('entra al Desk con su usuario y clave', r.code === 200 && r.d.desk, r.d);
  r = await A('GET', '/api/desk/yo');
  ok('… y ve solo esa empresa', r.code === 200 && r.d.empresa.usuario === 'kaizen' && r.d.yo.n === 'Amigo Revisor', r.d.empresa);
  const id = lista.find(x => x.usuario === 'amigo.revisor').id;
  await O1('POST', '/api/central/panel-cliente/desk-usuario', { slug: 'kaizen', id, accion: 'activo', activo: false });
  r = await sesion(P)('POST', '/api/login', { usuario: 'amigo.revisor', clave: 'ClaveAmigo123' });
  ok('desactivado: ya no entra', r.code !== 200, r.code);
  await pc.query("DELETE FROM desk_usuarios WHERE usuario = 'amigo.revisor'");
  await pc.end();
  console.log(pasos.join('\n'));
  console.log(pasos.every(p => p.startsWith('OK')) ? 'TODO OK ' + pasos.length : 'HAY FALLAS');
})().catch(e => { console.log(pasos.join('\n')); console.error('ERROR', e.message); });
