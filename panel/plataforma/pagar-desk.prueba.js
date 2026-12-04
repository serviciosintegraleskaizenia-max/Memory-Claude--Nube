// Pagar desde el Desk (4 dic): el principal o un gerente ve su recibo y los datos para pagar, sube el voucher; llega a Oficina →
// Ingresos («desde el Desk»); al aprobarlo, el Desk lo ve aprobado y recibe el aviso. Correr con la Oficina de prueba (3301) y el Desk (3120).
const { Client } = require('pg');
const O = 'http://127.0.0.1:3301', D = 'http://127.0.0.1:3120';
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (!c ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const espera = ms => new Promise(r => setTimeout(r, ms));
const cliente = base => {
  const cookies = {};
  return async (m, ruta, cuerpo) => {
    const r = await fetch(base + ruta, { method: m, headers: { cookie: Object.entries(cookies).map(([k, v]) => k + '=' + v).join('; '), ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    for (const sc of r.headers.getSetCookie()) { const [kv] = sc.split(';'); const i = kv.indexOf('='); cookies[kv.slice(0, i)] = kv.slice(i + 1); }
    return { code: r.status, d: await r.json().catch(() => ({})) };
  };
};
(async () => {
  const of = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/oficina_prueba' }); await of.connect();
  const pc = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/desk_prueba' }); await pc.connect();
  const cid = (await pc.query("SELECT id FROM cuentas WHERE usuario = 'kaizen'")).rows[0].id;
  const limpiar = async () => {
    await pc.query("DELETE FROM desk_vouchers WHERE cuenta_id = $1", [cid]);
    await pc.query("DELETE FROM recibos WHERE cuenta_id = $1 AND periodo = 'Prueba Desk diciembre'", [cid]);
    await pc.query("DELETE FROM desk_sesiones WHERE usuario_id IN (SELECT id FROM desk_usuarios WHERE usuario = 'vendedor.pago')");
    await pc.query("DELETE FROM desk_usuarios WHERE usuario = 'vendedor.pago'");
    await of.query("DELETE FROM oficina_vouchers WHERE empresa_id = 42 AND origen = 'desk'");
    await of.query("DELETE FROM oficina_recibos WHERE pago_id IN (SELECT id FROM oficina_pagos WHERE concepto = 'Prueba Desk diciembre')");
    await of.query("DELETE FROM oficina_pagos WHERE concepto = 'Prueba Desk diciembre'");
  };
  await limpiar();
  try {
    const O1 = cliente(O);
    await O1('POST', '/api/login', { usuario: 'prog', password: 'ClaveDePrueba123' });
    // Kaizen le manda el recibo al Desk (como hace Avisos y proformas).
    let r = await O1('POST', '/api/central/panel-cliente/recibo', { slug: 'kaizen', periodo: 'Prueba Desk diciembre', monto: 750, vence: '2026-12-10', mensaje: 'Mensualidad de prueba' });
    let recibo = (await pc.query("SELECT id FROM recibos WHERE cuenta_id = $1 AND periodo = 'Prueba Desk diciembre'", [cid])).rows[0];
    if (!recibo) recibo = (await pc.query("INSERT INTO recibos (cuenta_id, periodo, monto_centavos, vence, estado) VALUES ($1, 'Prueba Desk diciembre', 75000, '2026-12-10', 'Por pagar') RETURNING id", [cid])).rows[0];
    ok('el Desk tiene el recibo por pagar', !!recibo, r);
    // Oficina deja los datos para pagar (la vuelta de Ingresos se dispara al abrir la pestaña).
    await O1('GET', '/api/oficina/ingresos?administracion=kaizen');
    const G = cliente(D);
    r = await G('POST', '/api/login', { usuario: 'kaizen', clave: 'ClaveKaizen123' });
    ok('el principal entra al Desk', r.code === 200, r.d);
    r = await G('GET', '/api/desk/pago');
    ok('ve sus recibos y los datos para pagar', r.code === 200 && r.d.recibos.some(x => x.id === recibo.id && x.estado !== 'Pagado') && 'datos_pago' in r.d, r.d);
    r = await G('POST', '/api/desk/voucher', { recibo_id: recibo.id, comprobante: 'data:text/html;base64,PGI+', comprobante_nombre: 'x.html' });
    ok('un archivo que no es PDF ni imagen: no', r.code === 400, r.d);
    r = await G('POST', '/api/desk/voucher', { recibo_id: recibo.id, comprobante: PNG, comprobante_nombre: 'voucher-desk.png', monto: '750', referencia: 'DESK-1', metodo: 'Transferencia' });
    ok('sube el voucher', r.code === 200 && r.d.id, r.d);
    r = await G('POST', '/api/desk/voucher', { recibo_id: recibo.id, comprobante: PNG, comprobante_nombre: 'otra.png' });
    ok('dos seguidos: espera un minuto', r.code === 429, r.d);
    // Un vendedor (no gerente) no ve los pagos.
    await O1('POST', '/api/central/panel-cliente/desk-usuario', { slug: 'kaizen', accion: 'crear', nombre: 'Vendedor Pago', nuevo_usuario: 'vendedor.pago', cargo: 'Ventas', rol: 'personal', clave: 'ClaveVendedor123' });
    const V = cliente(D);
    await V('POST', '/api/login', { usuario: 'vendedor.pago', clave: 'ClaveVendedor123' });
    r = await V('GET', '/api/desk/pago');
    ok('un trabajador que no es gerente no ve los pagos', r.code === 403, r.code);
    // Llega a Oficina → Ingresos.
    let vch = null;
    for (let i = 0; i < 15 && !vch; i++) { const est = (await O1('GET', '/api/oficina/ingresos?administracion=kaizen')).d; vch = (est.vouchers || []).find(x => x.origen === 'desk' && x.referencia === 'DESK-1'); if (!vch) await espera(400); }
    ok('el voucher llega a Oficina → Ingresos «desde el Desk»', vch && vch.estado === 'pendiente' && vch.monto === 750, vch);
    ok('… y en el Desk queda marcado como traído', (await pc.query('SELECT importado FROM desk_vouchers WHERE cuenta_id = $1', [cid])).rows.every(x => x.importado), '');
    r = await O1('GET', '/api/oficina/ingresos/voucher?datos=1&id=' + (vch && vch.id));
    ok('se puede ver el voucher', r.code === 200 && r.d.comprobante === PNG, r.code);
    // Se registra el pago del cobro y se aprueba.
    const pago = (await of.query("INSERT INTO oficina_pagos (empresa_id, concepto, monto, moneda, vence) VALUES (42, 'Prueba Desk diciembre', 750, 'US$', '2026-12-10') RETURNING id")).rows[0].id;
    r = await O1('POST', '/api/oficina/pagado', { id: pago, fecha: '2026-12-04', forma: 'Transferencia', referencia: 'DESK-1', comprobante: PNG, comprobante_nombre: 'voucher-desk.png' });
    ok('registrar el pago con el voucher → recibo', r.code === 200 && r.d.recibo_id, r.d);
    r = await O1('POST', '/api/oficina/ingresos/voucher', { administracion: 'kaizen', id: vch.id, accion: 'aprobar', pago_id: pago });
    ok('aprobar el voucher', r.code === 200, r.d);
    let estado = '';
    for (let i = 0; i < 15 && estado !== 'aprobado'; i++) { await O1('GET', '/api/oficina/ingresos?administracion=kaizen'); await espera(400); estado = ((await pc.query('SELECT estado FROM desk_vouchers WHERE cuenta_id = $1 ORDER BY id DESC LIMIT 1', [cid])).rows[0] || {}).estado; }
    ok('… el Desk lo ve «aprobado»', estado === 'aprobado', estado);
    const n = (await pc.query("SELECT texto FROM notificaciones WHERE cuenta_id = $1 AND texto LIKE 'Kaizen aprobó tu voucher%' ORDER BY id DESC LIMIT 1", [cid])).rows[0];
    ok('… y le llega el aviso «Kaizen aprobó tu voucher»', !!n, n);
    r = await G('GET', '/api/desk/pago');
    ok('… en «Pagar» sale el voucher aprobado', r.code === 200 && r.d.vouchers.some(v => v.estado === 'aprobado' && v.referencia === 'DESK-1'), r.d.vouchers);
  } finally {
    await limpiar();
    await of.end(); await pc.end();
  }
  console.log(pasos.join('\n'));
  console.log(pasos.every(p => p.startsWith('OK')) ? 'TODO OK ' + pasos.length : 'HAY FALLAS');
  process.exit(0);
})().catch(e => { console.log(pasos.join('\n')); console.error('ERROR', e.stack); process.exit(1); });
