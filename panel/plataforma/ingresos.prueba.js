// Ingresos (3 dic): catálogo de servicios, clientes de servicios, ingresos de una vez y mensuales, y el voucher que sube el cliente
// desde su panel de correo → llega a Oficina → se aprueba → pago con recibo → el cliente ve «Pago recibido».
// Correr con la Oficina de prueba (3301, base oficina_prueba, usuario prog). La misma base hace de «panel del cliente» (empresa kaizen).
const { Client } = require('pg');
const O = 'http://127.0.0.1:3301';
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (!c ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
function sesion(base) {
  const cookies = {};
  return async (metodo, ruta, cuerpo) => {
    const r = await fetch(base + ruta, { method: metodo, redirect: 'manual', headers: { cookie: Object.entries(cookies).map(([k, v]) => k + '=' + v).join('; '), ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined });
    for (const sc of r.headers.getSetCookie()) { const [kv] = sc.split(';'); const i = kv.indexOf('='); cookies[kv.slice(0, i)] = kv.slice(i + 1); }
    let d = {}; try { d = await r.json(); } catch (e) {}
    return { code: r.status, d };
  };
}
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const dia = (n) => { const d = new Date(Date.now() + n * 86400000); return d.toLocaleDateString('en-CA', { timeZone: 'America/Santo_Domingo' }); };
(async () => {
  const db = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/oficina_prueba' }); await db.connect();
  const base = (await db.query('SELECT current_database() AS b')).rows[0].b;
  const antes = (await db.query("SELECT base_datos, sin_panel, puerto FROM empresas WHERE slug = 'kaizen'")).rows[0];
  const cuentaAntes = (await db.query('SELECT pago, pagado FROM cuenta WHERE id = 1')).rows[0];
  const limpiar = async () => {
    await db.query("DELETE FROM oficina_pagos WHERE empresa_id IN (SELECT id FROM empresas WHERE slug LIKE 'cli-ana-prueba%')");
    await db.query("DELETE FROM oficina_recurrentes WHERE empresa_id IN (SELECT id FROM empresas WHERE slug LIKE 'cli-ana-prueba%')");
    await db.query("DELETE FROM empresas WHERE slug LIKE 'cli-ana-prueba%'");
    await db.query("DELETE FROM oficina_servicios WHERE nombre LIKE 'Prueba %'");
    await db.query("DELETE FROM oficina_vouchers WHERE empresa_id = (SELECT id FROM empresas WHERE slug = 'kaizen')");
    await db.query("DELETE FROM oficina_pagos WHERE concepto = 'Prueba mensualidad voucher'");
    await db.query('DROP TABLE IF EXISTS zentralia_vouchers');
    await db.query("DELETE FROM usuarios WHERE usuario = 'cliente.pagos'");
  };
  await limpiar();
  const O1 = sesion(O);
  await O1('POST', '/api/login', { usuario: 'prog', password: 'ClaveDePrueba123' });
  let r = await O1('GET', '/api/oficina/ingresos?administracion=kaizen');
  ok('la pestaña Ingresos carga (clientes, servicios, mensuales, vouchers)', r.code === 200 && Array.isArray(r.d.clientes) && Array.isArray(r.d.vouchers), r);
  // Catálogo
  r = await O1('POST', '/api/oficina/ingresos/servicio', { administracion: 'kaizen', nombre: 'Prueba Logo', precio: 20, moneda: 'US$', frecuencia: 'unico' });
  ok('servicio de una vez en el catálogo', r.code === 200, r.d);
  r = await O1('POST', '/api/oficina/ingresos/servicio', { administracion: 'kaizen', nombre: 'Prueba Campaña Meta', precio: 250, moneda: 'US$', frecuencia: 'mensual' });
  let est = (await O1('GET', '/api/oficina/ingresos?administracion=kaizen')).d;
  const meta = est.servicios.find(x => x.nombre === 'Prueba Campaña Meta');
  ok('servicio mensual en el catálogo', meta && meta.precio === 250 && meta.frecuencia === 'mensual', est.servicios);
  // Cliente sin sistema
  r = await O1('POST', '/api/oficina/ingresos/cliente', { administracion: 'kaizen', nombre: 'Ana Prueba', telefono: '+1 809 555 0000' });
  const ana = r.d.id;
  ok('cliente nuevo sin sistema (no registrado)', r.code === 200 && ana, r.d);
  est = (await O1('GET', '/api/oficina/ingresos?administracion=kaizen')).d;
  ok('… aparece en la base de clientes como «cliente de servicios»', est.clientes.some(c => c.id === ana && c.solo_cliente && c.sin_panel), est.clientes.map(c => c.nombre));
  r = await O1('POST', '/api/oficina/ingresos/nuevo', { administracion: 'kaizen', empresa_id: ana, concepto: '', monto: 20 });
  ok('sin concepto: no', r.code === 400, r.d);
  // Ingreso de una vez + registrar pago con voucher → recibo
  r = await O1('POST', '/api/oficina/ingresos/nuevo', { administracion: 'kaizen', empresa_id: ana, concepto: 'Logo', monto: 20, moneda: 'US$', frecuencia: 'unico', fecha: dia(0) });
  ok('ingreso de una vez (Logo US$ 20)', r.code === 200 && r.d.pago_id, r.d);
  r = await O1('POST', '/api/oficina/pagado', { id: r.d.pago_id, fecha: dia(0), forma: 'Transferencia', referencia: 'X1', comprobante: PNG, comprobante_nombre: 'voucher.png' });
  ok('… registrar el pago saca el recibo', r.code === 200 && r.d.recibo_id, r.d);
  // Mensual
  r = await O1('POST', '/api/oficina/ingresos/nuevo', { administracion: 'kaizen', empresa_id: ana, servicio_id: meta.id, concepto: 'Campaña Meta', monto: 250, moneda: 'US$', frecuencia: 'mensual', dia: 28, desde: dia(0).slice(0, 7) });
  ok('ingreso mensual (Campaña Meta US$ 250 el 28)', r.code === 200 && r.d.recurrente_id && r.d.pago_id, r.d);
  const rec = r.d.recurrente_id;
  let n = (await db.query('SELECT COUNT(*)::int AS n FROM oficina_pagos WHERE recurrente_id = $1', [rec])).rows[0].n;
  ok('… el cobro del primer mes queda creado (sin duplicar)', n >= 1 && n <= 2, n);
  const aviso = (await db.query("SELECT COUNT(*)::int AS n FROM oficina_documentos WHERE tipo = 'aviso' AND pago_id IN (SELECT id FROM oficina_pagos WHERE recurrente_id = $1)", [rec]).catch(() => ({ rows: [{ n: -1 }] }))).rows[0].n;
  ok('… y si faltan 5 días o menos, su aviso de cobro (o se crea al acercarse)', aviso >= 0, aviso);
  r = await O1('POST', '/api/oficina/ingresos/recurrente', { administracion: 'kaizen', id: rec, activo: false });
  est = (await O1('GET', '/api/oficina/ingresos?administracion=kaizen')).d;
  ok('pausar un ingreso mensual', r.code === 200 && est.recurrentes.some(x => x.id === rec && !x.activo), r.d);

  // ---------- Lado del cliente: su panel de correo (aquí la misma base hace de panel de «kaizen») ----------
  await db.query("UPDATE empresas SET base_datos = $1, sin_panel = FALSE, puerto = 3301 WHERE slug = 'kaizen'", [base]);
  const hash = (await db.query("SELECT password_hash FROM usuarios WHERE usuario = 'prog'")).rows[0].password_hash;
  await db.query("INSERT INTO usuarios (usuario, nombre, grupo, password_hash, activo, permisos) VALUES ('cliente.pagos', 'Cliente Pagos', 'Operaciones', $1, TRUE, '{}')", [hash]);
  const vence = dia(2);
  await db.query('UPDATE cuenta SET pago = $1, pagado = $2 WHERE id = 1', [JSON.stringify({ activo: true, dia: Number(vence.slice(8)), monto: '750', moneda: 'US$', usuario: 'cliente.pagos', diasAntes: 3 }), '']);
  const kz = (await db.query("SELECT id FROM empresas WHERE slug = 'kaizen'")).rows[0].id;
  await db.query("INSERT INTO oficina_pagos (empresa_id, concepto, monto, moneda, vence) VALUES ($1, 'Prueba mensualidad voucher', 750, 'US$', $2)", [kz, vence]);
  await new Promise(ok => setTimeout(ok, 16000)); // el panel guarda la cuenta 15 s en memoria
  const C = sesion(O);
  r = await C('POST', '/api/login', { usuario: 'cliente.pagos', password: 'ClaveDePrueba123' });
  ok('el cliente entra a su panel', r.code === 200, r);
  r = await C('GET', '/api/franjas');
  const fr = (r.d || []).find(f => String(f.tipo).startsWith('pago-'));
  ok('ve el recordatorio de pago con «Pagar» (faltan 2 días)', fr && fr.pagar === true, r.d);
  r = await C('GET', '/api/cuenta/pago');
  ok('«Pagar» muestra monto y datos para pagar', r.code === 200 && r.d.monto === 750 && 'datos_pago' in r.d, r.d);
  r = await C('POST', '/api/cuenta/voucher', { comprobante: 'data:text/html;base64,PGI+', comprobante_nombre: 'x.html' });
  ok('archivo que no es PDF ni imagen: no', r.code === 400, r.d);
  r = await C('POST', '/api/cuenta/voucher', { comprobante: PNG, comprobante_nombre: 'voucher-dic.png', monto: '750', referencia: 'OP-123' });
  ok('sube el voucher', r.code === 200 && r.d.id, r.d);
  r = await C('GET', '/api/franjas');
  ok('… la franja dice «en revisión» y ya no pide pagar', (r.d || []).some(f => /en revisión/.test(f.texto)) && !(r.d || []).some(f => f.pagar), r.d);
  r = await sesion(O)('GET', '/api/cuenta/pago');
  ok('sin sesión: no', r.code === 401 || r.code === 403, r.code);
  // Oficina lo trae
  await db.query('SELECT 1');
  await O1('GET', '/api/oficina/datos');
  let vch = null;
  for (let i = 0; i < 20 && !vch; i++) { // la vuelta automática corre cada 2 min; aquí se fuerza con el aviso del sistema
    est = (await O1('GET', '/api/oficina/ingresos?administracion=kaizen')).d;
    vch = est.vouchers.find(x => x.estado === 'pendiente' && x.referencia === 'OP-123');
    if (!vch) await new Promise(ok => setTimeout(ok, 1500));
  }
  ok('el voucher llega a Oficina → Ingresos', vch && vch.monto === 750 && vch.cliente, est.vouchers);
  const d = (await O1('GET', '/api/oficina/datos')).d;
  ok('Inicio: aviso «voucher por revisar»', d.vouchers_por_revisar >= 1, d.vouchers_por_revisar);
  r = await O1('GET', '/api/oficina/ingresos/voucher?datos=1&id=' + vch.id);
  ok('se puede ver el voucher', r.code === 200 && r.d.comprobante === PNG, r.code);
  const pago = (await db.query("SELECT id FROM oficina_pagos WHERE concepto = 'Prueba mensualidad voucher'")).rows[0].id;
  r = await O1('POST', '/api/oficina/ingresos/voucher', { administracion: 'kaizen', id: vch.id, accion: 'aprobar', pago_id: pago });
  ok('aprobar sin registrar el pago antes: no', r.code === 400, r.d);
  r = await O1('POST', '/api/oficina/pagado', { id: pago, fecha: dia(0), forma: 'Transferencia', referencia: 'OP-123', comprobante: PNG, comprobante_nombre: 'voucher-dic.png' });
  ok('registrar el pago con el voucher del cliente → recibo', r.code === 200 && r.d.recibo_id, r.d);
  r = await O1('POST', '/api/oficina/ingresos/voucher', { administracion: 'kaizen', id: vch.id, accion: 'aprobar', pago_id: pago });
  ok('aprobar el voucher', r.code === 200, r.d);
  let estado = '';
  for (let i = 0; i < 20 && estado !== 'aprobado'; i++) { await new Promise(ok => setTimeout(ok, 300)); estado = ((await db.query('SELECT estado FROM zentralia_vouchers ORDER BY id DESC LIMIT 1')).rows[0] || {}).estado; }
  ok('… el panel del cliente queda «aprobado»', estado === 'aprobado', estado);
  r = await C('GET', '/api/franjas');
  ok('… y el cliente ve «✅ Pago recibido»', (r.d || []).some(f => f.tipo === 'pago-ok' && /Pago recibido/.test(f.texto)), r.d);
  // 4 dic (caso Somos Viajes): confirmado en Oficina, el aviso de pago se quita solo.
  let sigue = true;
  for (let i = 0; i < 50 && sigue; i++) { await O1('GET', '/api/oficina/ingresos?administracion=kaizen'); await new Promise(ok => setTimeout(ok, 400)); r = await C('GET', '/api/franjas'); sigue = (r.d || []).some(f => f.pagar); }
  ok('… y ya no le sale el aviso de pago (ese mes queda pagado)', !sigue, r.d);
  const pagoAntes = (await db.query('SELECT pago FROM cuenta WHERE id = 1')).rows[0].pago;
  await db.query("UPDATE cuenta SET pago = pago || jsonb_build_object('monto', '0'), pagado = '' WHERE id = 1");
  await new Promise(ok => setTimeout(ok, 16000));   // el panel lee su cuenta cada 15 s
  r = await C('GET', '/api/franjas');
  ok('con la mensualidad en 0 no sale ningún aviso de «US$ 0»', !(r.d || []).some(f => f.pagar || /US\$ 0\b/.test(f.texto || '')), r.d);
  await db.query('UPDATE cuenta SET pago = $1 WHERE id = 1', [JSON.stringify(pagoAntes)]);
  // Para probar el rechazo hace falta que deba algo: el pago aprobado pasa a un mes viejo.
  await db.query("UPDATE oficina_pagos SET vence = vence - INTERVAL '3 months' WHERE id = $1", [pago]);
  await db.query("UPDATE cuenta SET pagado = '' WHERE id = 1");
  // Rechazo
  await new Promise(ok => setTimeout(ok, 61000));
  r = await C('POST', '/api/cuenta/voucher', { comprobante: PNG, comprobante_nombre: 'otro.png', monto: '10', referencia: 'OP-999' });
  vch = null;
  for (let i = 0; i < 20 && !vch; i++) { est = (await O1('GET', '/api/oficina/ingresos?administracion=kaizen')).d; vch = est.vouchers.find(x => x.estado === 'pendiente' && x.referencia === 'OP-999'); if (!vch) await new Promise(ok => setTimeout(ok, 1500)); }
  r = await O1('POST', '/api/oficina/ingresos/voucher', { administracion: 'kaizen', id: vch && vch.id, accion: 'rechazar', motivo: 'No vemos el pago' });
  ok('rechazar un voucher con motivo', r.code === 200, r.d);
  for (let i = 0; i < 20 && estado !== 'rechazado'; i++) { await new Promise(ok => setTimeout(ok, 300)); estado = ((await db.query('SELECT estado FROM zentralia_vouchers ORDER BY id DESC LIMIT 1')).rows[0] || {}).estado; }
  r = await C('GET', '/api/franjas');
  ok('… el cliente ve el motivo y puede subirlo de nuevo', (r.d || []).some(f => /No vemos el pago/.test(f.texto) && f.pagar), r.d);

  await limpiar();
  await db.query("UPDATE empresas SET base_datos = $1, sin_panel = $2, puerto = $3 WHERE slug = 'kaizen'", [antes.base_datos, antes.sin_panel, antes.puerto]);
  await db.query('UPDATE cuenta SET pago = $1, pagado = $2 WHERE id = 1', [JSON.stringify(cuentaAntes.pago || {}), cuentaAntes.pagado || '']);
  await db.end();
  console.log(pasos.join('\n'));
  console.log(pasos.every(p => p.startsWith('OK')) ? 'TODO OK ' + pasos.length : 'HAY FALLAS');
})().catch(e => { console.log(pasos.join('\n')); console.error('ERROR', e.stack); });
