// Uso: con el servidor de Oficina corriendo en modo central contra una base de PRUEBA (http://127.0.0.1:3301, usuario prog / ClaveDePrueba123),
// node panel/plataforma/oficina-abonos.prueba.js — prueba de punta a punta de los abonos (cobro abierto, recibos, caja, descuentos).
// Prueba de abonos contra el servidor real de Oficina (base oficina_prueba).
const { Client } = require('pg');
const B = 'http://127.0.0.1:3301';
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
let cookie = '';
async function api(ruta, cuerpo) {
  const r = await fetch(B + ruta, cuerpo === undefined ? { headers: { cookie } } : { method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
  const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
  return { code: r.status, d: await r.json().catch(() => ({})) };
}
(async () => {
  const db = new Client({ host: '127.0.0.1', user: 'postgres', password: 'prueba123', database: 'oficina_prueba' }); await db.connect();
  let r = await api('/api/login', { usuario: 'prog', password: 'ClaveDePrueba123' });
  ok('entra el programador', r.code === 200, r.d);
  await db.query("DELETE FROM oficina_abonos"); await db.query("DELETE FROM oficina_recibos"); await db.query("DELETE FROM caja_movimientos").catch(() => {}); await db.query("DELETE FROM oficina_pagos");
  await db.query("DELETE FROM empresas WHERE slug = 'cli-prueba'");
  const emp = (await db.query("INSERT INTO empresas (slug, nombre, base_datos, puerto, sin_panel, administracion) VALUES ('cli-prueba', 'Cliente Prueba', NULL, NULL, TRUE, 'kaizen') RETURNING id")).rows[0].id;
  const pago = (await db.query("INSERT INTO oficina_pagos (empresa_id, concepto, monto, moneda, vence) VALUES ($1, 'Mensualidad diciembre', 750, 'US$', CURRENT_DATE) RETURNING id", [emp])).rows[0].id;
  const pdf = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4 prueba').toString('base64');
  r = await api('/api/oficina/cobro/pagar', { pago_id: pago, abono: 800, comprobante: pdf, comprobante_nombre: 'v.pdf' });
  ok('no deja abonar más de lo que resta', r.code === 400 && /más de lo que falta/.test(r.d.error), r.d);
  r = await api('/api/oficina/cobro/pagar', { pago_id: pago, abono: 400, fecha: '2026-12-01', metodo: 'Transferencia', referencia: 'A1', vence_saldo: '2026-12-15', comprobante: pdf, comprobante_nombre: 'v1.pdf' });
  ok('abono de 400: recibo y resta 350', r.code === 200 && r.d.abono === true && r.d.resta === 350 && !r.d.completo, r.d);
  const rec1 = r.d.recibo_id;
  let p = (await db.query("SELECT pagado_el, TO_CHAR(vence, 'YYYY-MM-DD') AS vence FROM oficina_pagos WHERE id = $1", [pago])).rows[0];
  ok('el cobro sigue abierto y su fecha pasa a la del saldo (15 dic)', p.pagado_el === null && p.vence === '2026-12-15', p);
  let rc = (await db.query('SELECT monto::float, concepto, detalle FROM oficina_recibos WHERE id = $1', [rec1])).rows[0];
  ok('recibo del abono: 400, total 750, abonado 400, resta 350, fecha y fecha límite', rc.monto === 400 && /abono/.test(rc.concepto) && rc.detalle.abono.total === 750 && rc.detalle.abono.abonado === 400
    && rc.detalle.abono.resta === 350 && rc.detalle.abono.fecha === '2026-12-01' && rc.detalle.abono.vence_saldo === '2026-12-15', rc);
  r = await api('/api/oficina/datos?mes=2026-12');
  const pd = (r.d.pagos || []).find(x => x.id === pago);
  ok('Oficina: el cobro muestra abonado 400, resta 350, parcial', pd && pd.abonado === 400 && pd.resta === 350 && pd.parcial === true && pd.abonos.length === 1, pd);
  // Otras mensualidades automáticas del mes (de otras empresas de prueba) también suman: se descuentan para comparar solo este cobro.
  const otros = (r.d.pagos || []).filter(x => x.id !== pago && !x.pagado_el && x.moneda === 'US$').reduce((t, x) => t + Number(x.resta ?? x.monto), 0);
  ok('cobrado del mes cuenta el abono (400) y por cobrar solo lo que resta (350)', JSON.stringify(r.d.totales.cobrado).includes('400') && Number((r.d.totales.porCobrar || {})['US$']) - otros === 350, { totales: r.d.totales, otros });
  r = await api('/api/oficina/caja?administracion=kaizen');
  let entradas = (r.d.movimientos || []).filter(m => m.tipo === 'entrada');
  ok('caja: entra solo el abono (400) el 1 dic', r.code === 200 && entradas.length === 1 && entradas[0].monto === 400 && entradas[0].fecha === '2026-12-01', entradas);
  r = await api('/api/oficina/cobro/pagar', { pago_id: pago, abono: 400, comprobante: pdf, comprobante_nombre: 'v2.pdf' });
  ok('segundo abono mayor que lo que resta: lo rechaza', r.code === 400 && /resta 350/.test(r.d.error), r.d);
  r = await api('/api/oficina/cobro/pagar', { pago_id: pago, abono: 350, fecha: '2026-12-10', metodo: 'Yape', comprobante: pdf, comprobante_nombre: 'v2.pdf' });
  ok('último abono de 350: completa el cobro', r.code === 200 && r.d.completo === true && r.d.resta === 0, r.d);
  p = (await db.query("SELECT TO_CHAR(pagado_el, 'YYYY-MM-DD') AS pagado_el, recibo_id FROM oficina_pagos WHERE id = $1", [pago])).rows[0];
  ok('el cobro queda pagado el 10 dic con el recibo final', p.pagado_el === '2026-12-10' && p.recibo_id === r.d.recibo_id, p);
  rc = (await db.query('SELECT monto::float, concepto, detalle FROM oficina_recibos WHERE id = $1', [r.d.recibo_id])).rows[0];
  ok('recibo final: 350, abonado antes 400, total abonado 750, resta 0', rc.monto === 350 && /pago final/.test(rc.concepto) && rc.detalle.abono.antes === 400 && rc.detalle.abono.abonado === 750 && rc.detalle.abono.completo === true, rc.detalle.abono);
  r = await api('/api/oficina/caja?administracion=kaizen');
  entradas = (r.d.movimientos || []).filter(m => m.tipo === 'entrada');
  ok('caja: dos entradas (400 el 1 dic y 350 el 10 dic), sin duplicar los 750', entradas.length === 2 && entradas.reduce((t, m) => t + m.monto, 0) === 750, entradas.map(m => [m.fecha, m.monto]));
  r = await api('/api/oficina/cobro/pagar', { pago_id: pago, abono: 1, comprobante: pdf });
  ok('ya pagado: no deja más abonos', r.code === 400 && /ya está pagado/.test(r.d.error));
  // Pago completo de una sola vez: sigue igual que antes.
  const pago2 = (await db.query("INSERT INTO oficina_pagos (empresa_id, concepto, monto, moneda, vence) VALUES ($1, 'Mensualidad enero', 750, 'US$', CURRENT_DATE) RETURNING id", [emp])).rows[0].id;
  r = await api('/api/oficina/cobro/pagar', { pago_id: pago2, fecha: '2026-12-20', comprobante: pdf, comprobante_nombre: 'v3.pdf' });
  ok('pago completo sin abonos: igual que antes (sin «abono»)', r.code === 200 && !r.d.abono && (await db.query('SELECT pagado_el FROM oficina_pagos WHERE id = $1', [pago2])).rows[0].pagado_el, r.d);
  r = await api('/api/oficina/caja?administracion=kaizen');
  ok('caja: el pago completo entra una vez (total 1500)', (r.d.movimientos || []).filter(m => m.tipo === 'entrada').reduce((t, m) => t + m.monto, 0) === 1500);
  // Abono con descuentos que no cuadran
  const pago3 = (await db.query("INSERT INTO oficina_pagos (empresa_id, concepto, monto, moneda, vence) VALUES ($1, 'Setup', 1000, 'US$', CURRENT_DATE) RETURNING id", [emp])).rows[0].id;
  r = await api('/api/oficina/cobro/pagar', { pago_id: pago3, abono: 300, recibido: 250, descuentos: [{ nombre: 'Comisión', monto: 10 }], comprobante: pdf });
  ok('abono con descuentos que no cuadran: lo dice', r.code === 400 && /el abono es 300/.test(r.d.error), r.d);
  r = await api('/api/oficina/cobro/pagar', { pago_id: pago3, abono: 300, recibido: 290, descuentos: [{ nombre: 'Comisión', monto: 10 }], comprobante: pdf });
  ok('abono con comisión que cuadra: se registra', r.code === 200 && r.d.resta === 700, r.d);
  r = await api('/api/oficina/caja?administracion=kaizen');
  ok('caja: la comisión del abono sale como gasto', (r.d.movimientos || []).some(m => /Descuentos del abono/.test(m.concepto) && m.monto === 10));
  console.log(pasos.join('\n'));
  const f = pasos.filter(x => x.startsWith('FALLA')).length; console.log(`\n${pasos.length - f} de ${pasos.length} pasos bien`);
  await db.end(); process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
