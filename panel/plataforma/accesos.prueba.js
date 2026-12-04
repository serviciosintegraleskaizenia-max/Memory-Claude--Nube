// Usuarios y accesos (3 dic, noche): Programador único para el Desk de todas las empresas, dirección propia del Desk de cada empresa,
// entrar al Desk con el mismo usuario y clave del panel de correo (solo con permiso) y administrar usuarios del Desk desde Oficina.
// Correr con la Oficina de prueba (3301, base oficina_prueba, usuario prog / ClaveDePrueba123) y el panel del cliente (3120) con «kaizen» y su Desk encendido.
const { Client } = require('pg');
const bcrypt = require('bcryptjs');
const O = 'http://127.0.0.1:3301', P = 'http://127.0.0.1:3120';
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (!c ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
function sesion(base, host) {
  const cookies = {};
  return async (metodo, ruta, cuerpo) => {
    const r = await fetch(base + ruta, { method: metodo, redirect: 'manual', headers: { ...(host ? { 'x-forwarded-host': host } : {}), cookie: Object.entries(cookies).map(([k, v]) => k + '=' + v).join('; '), ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined });
    for (const sc of r.headers.getSetCookie()) { const [kv] = sc.split(';'); const i = kv.indexOf('='); cookies[kv.slice(0, i)] = kv.slice(i + 1); }
    const texto = await r.text(); let d = {}; try { d = JSON.parse(texto); } catch (e) {}
    return { code: r.status, d, texto, location: r.headers.get('location') };
  };
}
(async () => {
  const of = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/oficina_prueba' }); await of.connect();
  const pc = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/desk_prueba' }); await pc.connect();
  const base = (await of.query('SELECT current_database() AS b')).rows[0].b;
  const antes = (await of.query("SELECT base_datos, sin_panel, puerto FROM empresas WHERE slug = 'kaizen'")).rows[0];
  await of.query("UPDATE empresas SET base_datos = $1, sin_panel = FALSE, puerto = 3301 WHERE slug = 'kaizen'", [base]);
  await of.query("DELETE FROM usuarios WHERE usuario = 'asesora1'");
  await of.query("INSERT INTO usuarios (usuario, nombre, grupo, password_hash, activo) VALUES ('asesora1', 'Asesora Uno', 'Asesor', $1, TRUE)", [bcrypt.hashSync('ClaveAsesora1', 10)]);
  await pc.query("DELETE FROM desk_programador"); await pc.query("UPDATE cuentas SET desk_dominio = '' WHERE usuario = 'kaizen'");
  await pc.query("DELETE FROM desk_usuarios WHERE usuario IN ('kaizen.asesora1')");
  const O1 = sesion(O);
  await O1('POST', '/api/login', { usuario: 'prog', password: 'ClaveDePrueba123' });
  // 1) Programador único
  let r = await O1('POST', '/api/central/panel-cliente/desk-programador', { usuario: 'kaizen', clave: 'ClaveProgramador1' });
  ok('el Programador no puede llamarse como una empresa', r.code === 400, r.d);
  r = await O1('POST', '/api/central/panel-cliente/desk-programador', { usuario: 'kaizen.programador', clave: 'corta' });
  ok('clave corta: no', r.code === 400, r.d);
  r = await O1('POST', '/api/central/panel-cliente/desk-programador', { usuario: 'kaizen.programador', clave: 'ClaveProgramador1' });
  ok('crear el Programador único', r.code === 200 && r.d.usuario === 'kaizen.programador', r.d);
  r = await O1('GET', '/api/central/panel-cliente/desk-programador');
  ok('Oficina lo ve configurado (sin la clave)', r.d.configurado && !JSON.stringify(r.d).includes('ClaveProgramador1'), r.d);
  // 2) Dirección propia del Desk
  r = await O1('POST', '/api/central/panel-cliente/desk-dominio', { slug: 'kaizen', dominio: 'https://Kaizen-Desk.prueba.app/' });
  ok('guardar la dirección del Desk (limpia https y mayúsculas)', r.code === 200 && r.d.estado.desk_dominio === 'kaizen-desk.prueba.app', r.d);
  // 3) Programador por la dirección de la empresa → entra directo
  const D1 = sesion(P, 'kaizen-desk.prueba.app');
  r = await D1('POST', '/api/login', { usuario: 'kaizen.programador', clave: 'ClaveProgramador1' });
  ok('Programador por la dirección de la empresa: entra directo', r.code === 200 && r.d.desk && !r.d.ir, r.d);
  r = await D1('GET', '/api/desk/yo');
  ok('… como Kaizen, en esa empresa, con «Cambiar de empresa»', r.code === 200 && r.d.empresa.usuario === 'kaizen' && r.d.programador === true, r.d.yo);
  // 4) Programador por una dirección general → elige la empresa
  const D2 = sesion(P, 'desk.prueba.app');
  r = await D2('POST', '/api/login', { usuario: 'kaizen.programador', clave: 'ClaveProgramador1' });
  ok('por la dirección general: va a elegir la empresa', r.code === 200 && r.d.ir === '/desk/elegir', r.d);
  r = await D2('GET', '/desk/elegir');
  ok('la lista de empresas muestra las que tienen Desk', r.code === 200 && r.texto.includes('/desk/programador?c=kaizen'), r.code);
  r = await D2('GET', '/desk/programador?c=kaizen');
  ok('elige la empresa y entra', r.code === 302 && r.location === '/desk', r.code);
  r = await sesion(P)('GET', '/desk/elegir');
  ok('sin ser Programador no se ve la lista', r.code === 401, r.code);
  r = await sesion(P, 'desk.prueba.app')('POST', '/api/login', { usuario: 'kaizen.programador', clave: 'mala-clave-123' });
  ok('clave mala del Programador: no', r.code === 401, r.code);
  // 5) Panel de correo → entrar al Desk con la misma clave (solo con permiso)
  r = await O1('POST', '/api/central/panel-cliente/desk-correo', { slug: 'kaizen' });
  ok('conectar el panel de correo con el Desk', r.code === 200, r.d);
  const est = (await O1('GET', '/api/central/panel-cliente/estado?slug=kaizen')).d.estado;
  ok('el Desk sabe dónde está el panel de correo', est.desk_correo === true, est.desk_correo);
  r = await sesion(P, 'kaizen-desk.prueba.app')('POST', '/api/login', { usuario: 'asesora1', clave: 'ClaveAsesora1' });
  ok('sin permiso «Entrar a Zentralia Desk»: no entra', r.code === 401 && /permiso/.test(r.d.error), r.d);
  const lista = (await O1('GET', '/api/oficina/usuarios?empresa=42')).d.usuarios;
  const ase = lista.find(x => x.usuario === 'asesora1');
  ok('Oficina lista sus usuarios del correo con «Entra al Desk»', ase && ase.desk === false, ase);
  r = await O1('POST', '/api/oficina/usuarios/desk', { empresa_id: 42, usuario_id: ase.id, permitir: true });
  ok('darle el permiso desde Oficina', r.code === 200, r.d);
  r = await sesion(P, 'kaizen-desk.prueba.app')('POST', '/api/login', { usuario: 'asesora1', clave: 'ClaveMala999' });
  ok('con permiso pero clave mala: no', r.code === 401, r.d);
  const D3 = sesion(P, 'kaizen-desk.prueba.app');
  r = await D3('POST', '/api/login', { usuario: 'asesora1', clave: 'ClaveAsesora1' });
  ok('con permiso: entra con su misma clave del correo', r.code === 200 && r.d.desk, r.d);
  r = await D3('GET', '/api/desk/yo');
  ok('… en su empresa, como trabajadora (no gerente)', r.code === 200 && r.d.empresa.usuario === 'kaizen' && r.d.yo.rol !== 'gerente', r.d.yo);
  r = await sesion(P, 'otra-cosa.prueba.app')('POST', '/api/login', { usuario: 'asesora1', clave: 'ClaveAsesora1' });
  ok('por otra dirección no sirve (el Desk no sabe de qué empresa es)', r.code === 401, r.code);
  // 6) Usuarios del Desk desde Oficina
  r = await O1('GET', '/api/central/panel-cliente/desk-usuarios?slug=kaizen');
  const asd = r.d.usuarios.find(x => x.usuario === 'kaizen.asesora1'), dueno = r.d.usuarios.find(x => x.es_dueno);
  ok('Oficina ve los usuarios del Desk (principal, los del correo, Kaizen)', asd && asd.origen === 'correo' && dueno && r.d.usuarios.some(x => x.origen === 'kaizen'), r.d.usuarios && r.d.usuarios.map(x => x.usuario));
  r = await O1('POST', '/api/central/panel-cliente/desk-usuario', { slug: 'kaizen', id: asd.id, accion: 'editar', nombre: 'Asesora Uno', cargo: 'Ventas', rol: 'vendedor', nuevo_usuario: asd.usuario });
  ok('cambiar su cargo y lo que ve', r.code === 200, r.d);
  r = await O1('POST', '/api/central/panel-cliente/desk-usuario', { slug: 'kaizen', id: asd.id, accion: 'editar', nombre: 'X', nuevo_usuario: 'otro.nombre' });
  ok('un usuario del correo no se renombra', r.code === 400, r.d);
  r = await O1('POST', '/api/central/panel-cliente/desk-usuario', { slug: 'kaizen', id: asd.id, accion: 'activo', activo: false });
  r = await sesion(P, 'kaizen-desk.prueba.app')('POST', '/api/login', { usuario: 'asesora1', clave: 'ClaveAsesora1' });
  ok('desactivada en el Desk: no entra aunque la clave del correo sirva', r.code !== 200, r.code);
  await O1('POST', '/api/central/panel-cliente/desk-usuario', { slug: 'kaizen', id: asd.id, accion: 'activo', activo: true });
  r = await O1('POST', '/api/central/panel-cliente/desk-usuario', { slug: 'kaizen', id: dueno.id, accion: 'activo', activo: false });
  ok('el usuario principal no se desactiva', r.code === 400, r.d);
  r = await O1('POST', '/api/central/panel-cliente/desk-usuario', { slug: 'kaizen', id: dueno.id, accion: 'clave', clave: 'ClaveKaizen123' });
  ok('cambiar la clave del usuario principal', r.code === 200, r.d);
  r = await sesion(P)('POST', '/api/login', { usuario: 'kaizen', clave: 'ClaveKaizen123' });
  ok('el principal entra con su clave', r.code === 200, r.d);
  // limpiar
  await of.query("DELETE FROM usuarios WHERE usuario = 'asesora1'");
  await of.query("DELETE FROM zentralia_ajustes WHERE clave = 'desk_vinculo'");
  await of.query("UPDATE empresas SET base_datos = $1, sin_panel = $2, puerto = $3 WHERE slug = 'kaizen'", [antes.base_datos, antes.sin_panel, antes.puerto]);
  await pc.query("UPDATE cuentas SET desk_dominio = '', desk_correo_url = '' WHERE usuario = 'kaizen'");
  await of.end(); await pc.end();
  console.log(pasos.join('\n'));
  console.log(pasos.every(p => p.startsWith('OK')) ? 'TODO OK ' + pasos.length : 'HAY FALLAS');
})().catch(e => { console.log(pasos.join('\n')); console.error('ERROR', e.message); process.exit(1); });
