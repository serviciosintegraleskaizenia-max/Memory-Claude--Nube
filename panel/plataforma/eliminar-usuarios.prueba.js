// Eliminar usuarios desde Oficina → Usuarios y accesos (4 dic): del panel de correo (también administradores) y del Desk.
// Correr con la Oficina de prueba (3301, base oficina_prueba) y el panel del cliente (3120).
const { Client } = require('pg');
const O = 'http://127.0.0.1:3301';
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (!c ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
(async () => {
  const of = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/oficina_prueba' }); await of.connect();
  const pc = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/desk_prueba' }); await pc.connect();
  const antes = (await of.query('SELECT base_datos, sin_panel FROM empresas WHERE id = 42')).rows[0];
  const cookies = {};
  const O1 = async (m, ruta, cuerpo) => { const r = await fetch(O + ruta, { method: m, headers: { cookie: Object.entries(cookies).map(([k, v]) => k + '=' + v).join('; '), ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    for (const sc of r.headers.getSetCookie()) { const [kv] = sc.split(';'); const i = kv.indexOf('='); cookies[kv.slice(0, i)] = kv.slice(i + 1); } return { code: r.status, d: await r.json().catch(() => ({})) }; };
  try {
    await of.query("UPDATE empresas SET base_datos = current_database(), sin_panel = FALSE WHERE id = 42");
    await of.query("DELETE FROM usuarios WHERE usuario IN ('admin.borrar', 'prog2.borrar')");
    const hash = (await of.query("SELECT password_hash FROM usuarios WHERE usuario = 'prog'")).rows[0].password_hash;
    const adm = (await of.query("INSERT INTO usuarios (usuario, nombre, grupo, password_hash, activo, permisos) VALUES ('admin.borrar', 'Admin Borrar', 'Gerente de operaciones', $1, TRUE, '{\"administrar_usuarios\": true}') RETURNING id", [hash])).rows[0].id;
    await O1('POST', '/api/login', { usuario: 'prog', password: 'ClaveDePrueba123' });
    let r = await O1('POST', '/api/oficina/usuarios/borrar', { empresa_id: 42, usuario_id: adm });
    ok('eliminar un administrador del panel de correo', r.code === 200 && !(await of.query('SELECT 1 FROM usuarios WHERE id = $1', [adm])).rowCount, r.d);
    const unicos = (await of.query("SELECT id FROM usuarios WHERE grupo = 'Programador' AND activo")).rows;
    if (unicos.length === 1) {
      r = await O1('POST', '/api/oficina/usuarios/borrar', { empresa_id: 42, usuario_id: unicos[0].id });
      ok('el único Programador no se puede eliminar (quedaría el panel sin entrada)', r.code === 400 && /único Programador/.test(r.d.error), r.d);
    }
    const p2 = (await of.query("INSERT INTO usuarios (usuario, nombre, grupo, password_hash, activo) VALUES ('prog2.borrar', 'Prog Dos', 'Programador', $1, TRUE) RETURNING id", [hash])).rows[0].id;
    r = await O1('POST', '/api/oficina/usuarios/borrar', { empresa_id: 42, usuario_id: p2 });
    ok('con otro Programador, sí se puede eliminar uno', r.code === 200, r.d);
    // Desk
    await pc.query("DELETE FROM desk_usuarios WHERE usuario = 'borrar.desk'");
    r = await O1('POST', '/api/central/panel-cliente/desk-usuario', { slug: 'kaizen', accion: 'crear', nombre: 'Borrar Desk', nuevo_usuario: 'borrar.desk', cargo: 'Gerente', rol: 'gerente', clave: 'ClaveBorrar123' });
    ok('crear un gerente del Desk', r.code === 200 && r.d.id, r.d);
    r = await O1('POST', '/api/central/panel-cliente/desk-usuario', { slug: 'kaizen', id: r.d.id, accion: 'borrar' });
    ok('eliminar un gerente del Desk', r.code === 200 && !(await pc.query("SELECT 1 FROM desk_usuarios WHERE usuario = 'borrar.desk'")).rowCount, r.d);
    const dueno = (await pc.query("SELECT id FROM desk_usuarios WHERE es_dueno AND cuenta_id = (SELECT id FROM cuentas WHERE usuario = 'kaizen')")).rows[0];
    r = await O1('POST', '/api/central/panel-cliente/desk-usuario', { slug: 'kaizen', id: dueno.id, accion: 'borrar' });
    ok('el principal (la cuenta de la empresa) no se elimina', r.code === 400 && /principal/.test(r.d.error), r.d);
  } finally {
    await of.query("DELETE FROM usuarios WHERE usuario IN ('admin.borrar', 'prog2.borrar')");
    await of.query('UPDATE empresas SET base_datos = $1, sin_panel = $2 WHERE id = 42', [antes.base_datos, antes.sin_panel]);
    await of.end(); await pc.end();
  }
  console.log(pasos.join('\n'));
  console.log(pasos.every(p => p.startsWith('OK')) ? 'TODO OK ' + pasos.length : 'HAY FALLAS');
  process.exit(0);
})().catch(e => { console.log(pasos.join('\n')); console.error('ERROR', e.stack); process.exit(1); });
