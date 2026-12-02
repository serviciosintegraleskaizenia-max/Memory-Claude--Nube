// Uso: con el servidor central de PRUEBA en http://127.0.0.1:3301 (usuario prog / ClaveDePrueba123) y la empresa demo ya creada y encendida
// (POST /api/central/demo/crear), PGPASSWORD=... node panel/plataforma/demo-accesos.prueba.js
// Prueba de los accesos de la demo que crea el socio (2 dic): elige qué ve el cliente (correo, operaciones, CRM, redes) y cuántos días;
// ve, alarga y borra solo los suyos; el programador ve todos. Redes sociales entra por la Oficina y solo ve la demo.
const { Client } = require('pg');
const B = 'http://127.0.0.1:3301';
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
function sesion(base = B) {
  let cookie = '';
  return async (ruta, cuerpo) => {
    const r = await fetch(base + ruta, cuerpo === undefined ? { headers: { cookie } } : { method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    return { code: r.status, d: await r.json().catch(() => ({})) };
  };
}
const dias = v => Math.round((new Date(v).getTime() - Date.now()) / 86400000);
(async () => {
  const db = new Client({ host: '127.0.0.1', user: 'postgres', password: process.env.PGPASSWORD || 'prueba123', database: 'oficina_prueba' });
  await db.connect();
  await db.query("DELETE FROM usuarios WHERE usuario = 'socio.demo'");
  const prog = sesion();
  await prog('/api/login', { usuario: 'prog', password: 'ClaveDePrueba123' });
  let r = await prog('/api/central/demo');
  ok('la demo existe y está en línea', r.d.existe && r.d.vivo, { existe: r.d.existe, vivo: r.d.vivo });
  const demoUrl = r.d.url.replace(/\/\/[^:/]+/, '//127.0.0.1');
  const empDemo = (await db.query('SELECT id FROM empresas WHERE es_demo LIMIT 1')).rows[0].id;
  const otra = (await db.query('SELECT id FROM empresas WHERE NOT es_demo LIMIT 1')).rows[0];
  r = await prog('/api/usuarios', { usuario: 'socio.demo', nombre: 'José Bentancur', grupo: 'Operaciones', empresa: 'todas', clave: 'SocioDemo12345',
    permisos: { ver_oficina: true, oficina_demo: true, oficina_admin_centralia: true }, oficinaEmpresas: [empDemo] });
  ok('crear socio con permiso de demo', r.code === 200, r.d);
  await db.query("UPDATE usuarios SET debe_cambiar = FALSE WHERE usuario = 'socio.demo'");

  const socio = sesion();
  r = await socio('/api/login', { usuario: 'socio.demo', password: 'SocioDemo12345' }); ok('entra el socio', r.code === 200);
  r = await socio('/api/central/demo');
  ok('socio: ve la demo, qué puede elegir (4) y los días (1, 2, 7, 14)', r.code === 200 && r.d.modulos.length === 4 && r.d.dias.join() === '1,2,7,14', r.d.modulos);
  const antesProg = (await prog('/api/central/demo/acceso', { nombre: 'Cliente del programador', dias: 2, modulos: ['correo'] })).d;
  r = await socio('/api/central/demo');
  ok('socio: NO ve los accesos que creó otro', !r.d.accesos.some(a => a.usuario === antesProg.usuario), r.d.accesos.map(a => a.usuario));

  // Acceso con Operaciones + CRM + Redes (sin correo), 7 días
  r = await socio('/api/central/demo/acceso', { nombre: 'Viajes del Mar - Pedro', dias: 7, modulos: ['operaciones', 'crm', 'redes'], nota: 'feria' });
  const a1 = r.d;
  ok('socio: crea acceso de 7 días con Operaciones, CRM y Redes; la clave la hace el sistema', r.code === 200 && /^demo\d{4}$/.test(a1.usuario) && a1.clave.length >= 10 && dias(a1.vence) === 7 && a1.oficina && a1.url, { usuario: a1.usuario, dias: dias(a1.vence), url: a1.url, oficina: a1.oficina });

  // Entrar a la demo con ese acceso
  const cli = sesion(demoUrl);
  r = await cli('/api/login', { usuario: a1.usuario, password: a1.clave });
  ok('cliente: entra al panel demo', r.code === 200, r.d);
  r = await cli('/api/sesion');
  const pm = r.d.permisos || {};
  ok('cliente: tiene Operaciones y CRM, NO el correo', !pm.ver_reservas && !pm.responder_correo && pm.ver_operaciones && pm.ver_crm && !pm.administrar_usuarios, { ver_reservas: pm.ver_reservas, ver_operaciones: pm.ver_operaciones, ver_crm: pm.ver_crm });
  ok('cliente: Operaciones y CRM quedan visibles en la demo', r.d.operaciones && r.d.operaciones.puedeVer && r.d.crm && r.d.crm.puedeVer, { op: r.d.operaciones && r.d.operaciones.puedeVer, crm: r.d.crm });
  r = await cli('/api/reservas');
  ok('cliente: si pide las reservas del correo, no lo deja', r.code === 403 || r.code === 401, r.code);

  // Entrar a la Oficina (Redes sociales) con el mismo usuario y clave
  const ofi = sesion();
  r = await ofi('/api/login', { usuario: a1.usuario, password: a1.clave });
  ok('cliente: entra a la Oficina con la misma clave', r.code === 200, r.d);
  r = await ofi('/api/sesion');
  const po = r.d.permisos || {};
  ok('cliente en Oficina: solo Redes sociales y solo la demo', po.ver_oficina && po.oficina_redes && !po.oficina_inicio && !po.oficina_admin_centralia && !po.oficina_admin_kaizen && JSON.stringify(r.d.oficina_empresas) === JSON.stringify([empDemo]), { permisos: Object.keys(po).filter(k => po[k]), empresas: r.d.oficina_empresas });
  if (otra) { r = await ofi('/api/oficina/redes?empresa=' + otra.id); ok('cliente en Oficina: si pide otra empresa, no lo deja', r.code === 403 || r.code === 401, r.code); }
  r = await ofi('/api/central/demo');
  ok('cliente en Oficina: no puede crear accesos', r.code === 403, r.code);

  // Lista, alargar y borrar
  r = await socio('/api/central/demo');
  const fila = r.d.accesos.find(a => a.usuario === a1.usuario);
  ok('socio: ve su acceso con lo que ve el cliente', fila && fila.modulos.join() === 'operaciones,crm,redes' && fila.creado_por === 'socio.demo', fila);
  r = await prog('/api/central/demo');
  ok('programador: ve todos, con quién lo creó', r.d.accesos.some(a => a.usuario === a1.usuario && a.creado_por === 'socio.demo') && r.d.accesos.some(a => a.usuario === antesProg.usuario));
  const idProg = r.d.accesos.find(a => a.usuario === antesProg.usuario).id;
  r = await socio('/api/central/demo/acceso', { borrar: idProg });
  ok('socio: no puede borrar el acceso del programador', r.code === 403, r.d);
  r = await socio('/api/central/demo/acceso', { alargar: fila.id, dias: 14 });
  const tras = (await socio('/api/central/demo')).d.accesos.find(a => a.id === fila.id);
  const vOfi = (await db.query('SELECT vence FROM usuarios WHERE usuario = $1', [a1.usuario])).rows[0];
  ok('socio: alarga su acceso 14 días (panel y Oficina)', r.code === 200 && dias(tras.vence) === 14 && vOfi && dias(vOfi.vence) === 14, { panel: dias(tras.vence), oficina: vOfi && dias(vOfi.vence) });
  r = await socio('/api/central/demo/acceso', { borrar: fila.id });
  const quedaOfi = (await db.query('SELECT 1 FROM usuarios WHERE usuario = $1', [a1.usuario])).rowCount;
  ok('socio: borra su acceso y también su entrada a la Oficina', r.code === 200 && !quedaOfi && !(await socio('/api/central/demo')).d.accesos.some(a => a.id === fila.id));
  r = await cli('/api/login', { usuario: a1.usuario, password: a1.clave });
  ok('cliente: ya no puede entrar', r.code !== 200, r.code);

  // Solo correo (como antes) y uno de 1 día
  r = await socio('/api/central/demo/acceso', { nombre: 'Solo correo', dias: 1, modulos: ['correo'] });
  const a2 = r.d;
  const cli2 = sesion(demoUrl); await cli2('/api/login', { usuario: a2.usuario, password: a2.clave });
  const p2 = ((await cli2('/api/sesion')).d.permisos) || {};
  ok('solo correo, 1 día: ve el correo y no Operaciones; sin entrada a la Oficina', p2.ver_reservas && !p2.ver_operaciones && !a2.oficina && dias(a2.vence) === 1 && !(await db.query('SELECT 1 FROM usuarios WHERE usuario = $1', [a2.usuario])).rowCount, { ver_reservas: p2.ver_reservas, oficina: a2.oficina });
  r = await socio('/api/central/demo/acceso', { nombre: 'Sin nada', dias: 2, modulos: ['otra-cosa'] });
  ok('si manda algo que no existe, queda solo el correo', r.code === 200 && r.d.modulos.join() === 'correo', r.d.modulos);

  // Limpieza
  for (const a of (await prog('/api/central/demo')).d.accesos) await prog('/api/central/demo/acceso', { borrar: a.id });
  await db.query("DELETE FROM usuarios WHERE usuario = 'socio.demo'");
  await db.end();
  console.log(pasos.join('\n'));
  const fallas = pasos.filter(p => p.startsWith('FALLA')).length;
  console.log(`\n${pasos.length - fallas} de ${pasos.length} pasos bien`);
  process.exit(fallas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
