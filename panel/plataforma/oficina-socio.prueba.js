// Uso: con el servidor de Oficina corriendo en modo central contra una base de PRUEBA (http://127.0.0.1:3301, usuario prog / ClaveDePrueba123),
// PGPASSWORD=... node panel/plataforma/oficina-socio.prueba.js
// Prueba de lo que ve el socio en Inicio (2 dic): antes los totales y el gráfico le salían en 0. Ahora se calculan SOLO con
// lo suyo: cobros de sus empresas (lista cerrada) y gastos de su administración (Centralia). Nada de Kaizen.
const { Client } = require('pg');
const B = 'http://127.0.0.1:3301';
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
function sesion() {
  let cookie = '';
  return async (ruta, cuerpo) => {
    const r = await fetch(B + ruta, cuerpo === undefined ? { headers: { cookie } } : { method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    return { code: r.status, d: await r.json().catch(() => ({})) };
  };
}
(async () => {
  const db = new Client({ host: '127.0.0.1', user: 'postgres', password: process.env.PGPASSWORD || 'prueba123', database: 'oficina_prueba' });
  await db.connect();
  const mes = new Date().toISOString().slice(0, 7), dia = mes + '-02';
  // Datos de prueba: Somos (Centralia), Demo (Centralia, demo), Otra Centralia (no está en su lista) y PEX (Kaizen).
  await db.query("DELETE FROM usuarios WHERE usuario = 'socio.prueba'");
  await db.query("DELETE FROM oficina_pagos WHERE concepto LIKE 'PRUEBA SOCIO%'");
  await db.query("DELETE FROM oficina_gastos WHERE nombre LIKE 'PRUEBA SOCIO%'");
  await db.query("DELETE FROM empresas WHERE slug LIKE 'prueba-socio-%'");
  const emp = async (slug, nombre, adm, demo) => (await db.query('INSERT INTO empresas (slug, nombre, administracion, es_demo) VALUES ($1, $2, $3, $4) RETURNING id', [slug, nombre, adm, demo])).rows[0].id;
  const somos = await emp('prueba-socio-somos', 'Somos Prueba', 'centralia', false);
  const demo = await emp('prueba-socio-demo', 'Demo Prueba', 'centralia', true);
  const otra = await emp('prueba-socio-otra', 'Otra Centralia', 'centralia', false);
  const pex = await emp('prueba-socio-pex', 'PEX Prueba', 'kaizen', false);
  const pago = (e, monto, pagado) => db.query("INSERT INTO oficina_pagos (empresa_id, concepto, monto, moneda, vence, pagado_el) VALUES ($1, 'PRUEBA SOCIO cobro', $2, 'US$', $3, $4)", [e, monto, dia, pagado ? dia : null]);
  await pago(somos, 300, true); await pago(somos, 120, false); await pago(otra, 999, true); await pago(pex, 5000, true);
  const gasto = (adm, monto) => db.query("INSERT INTO oficina_gastos (nombre, monto, moneda, administracion, frecuencia, fecha, activo) VALUES ('PRUEBA SOCIO gasto', $1, 'US$', $2, 'mensual', $3, TRUE)", [monto, adm, mes + '-01']);
  await gasto('centralia', 40); await gasto('kaizen', 700);

  const prog = sesion();
  let r = await prog('/api/login', { usuario: 'prog', password: 'ClaveDePrueba123' }); ok('entra el programador', r.code === 200, r.d);
  r = await prog('/api/usuarios', { usuario: 'socio.prueba', nombre: 'José Bentancur', grupo: 'Operaciones', empresa: 'todas', clave: 'SocioPrueba123',
    permisos: { ver_oficina: true, oficina_inicio: true, oficina_admin_centralia: true, oficina_admin_kaizen: false }, oficinaEmpresas: [somos, demo] });
  ok('crear socio con lista cerrada (Somos + Demo) y solo Centralia', r.code === 200, r.d);
  await db.query("UPDATE usuarios SET debe_cambiar = FALSE WHERE usuario = 'socio.prueba'");
  r = await prog('/api/oficina/datos?mes=' + mes);
  ok('programador: sigue viendo los totales de todo', r.code === 200 && (r.d.totales.cobrado['US$'] || 0) >= 300 + 999 + 5000 && r.d.serie.length === 6, r.d.totales && r.d.totales.cobrado);

  const socio = sesion();
  r = await socio('/api/login', { usuario: 'socio.prueba', password: 'SocioPrueba123' }); ok('entra el socio', r.code === 200, r.d);
  r = await socio('/api/sesion'); ok('la sesión trae su nombre (para «Buenos días, José Bentancur»)', r.d.nombre === 'José Bentancur', r.d.nombre);
  r = await socio('/api/oficina/datos?mes=' + mes);
  const t = r.d.totales || {};
  ok('socio: Inicio ya no sale en cero (cobrado de Somos)', r.code === 200 && t.cobrado && t.cobrado['US$'] === 300, t);
  ok('socio: por cobrar solo de sus empresas', t.porCobrar && t.porCobrar['US$'] === 120, t.porCobrar);
  ok('socio: gastos solo de Centralia (no los 700 de Kaizen)', t.gastos && t.gastos['US$'] === 40, t.gastos);
  ok('socio: nada de PEX ni de la otra empresa de Centralia', !(r.d.empresas || []).some(e => [pex, otra].includes(e.id)) && !(r.d.pagos || []).some(p => [pex, otra].includes(p.empresa_id)), (r.d.empresas || []).map(e => e.nombre));
  ok('socio: gráfico de 6 meses con su cobrado', Array.isArray(r.d.serie) && r.d.serie.length === 6 && r.d.serie[5].cobrado === 300 && r.d.serie[5].gastos === 40, r.d.serie && r.d.serie[5]);
  r = await socio('/api/oficina/datos?mes=' + mes + '&empresa=' + pex);
  ok('socio: si pide PEX, no lo deja', r.code === 403 || /otra administraci/.test(JSON.stringify(r.d)), r.code);

  await db.query("DELETE FROM usuarios WHERE usuario = 'socio.prueba'");
  await db.query("DELETE FROM oficina_pagos WHERE concepto LIKE 'PRUEBA SOCIO%'");
  await db.query("DELETE FROM oficina_gastos WHERE nombre LIKE 'PRUEBA SOCIO%'");
  await db.query("DELETE FROM empresas WHERE slug LIKE 'prueba-socio-%'");
  await db.end();
  console.log(pasos.join('\n'));
  const fallas = pasos.filter(p => p.startsWith('FALLA')).length;
  console.log(`\n${pasos.length - fallas} de ${pasos.length} pasos bien`);
  process.exit(fallas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
