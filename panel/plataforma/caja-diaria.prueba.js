// 💵 Caja diaria del Desk (4 dic): abrir con fondo, venta con factura (IGV incluido) y vuelto, retiro, cierre con faltante,
// expediente con PDF, y un trabajador no puede cambiar un cierre ya cerrado. Correr con el Desk de prueba (3120) y la Oficina (3301).
const fs = require('fs');
const { Client } = require('pg');
const { chromium } = require('playwright');
const O = 'http://127.0.0.1:3301', D = 'http://127.0.0.1:3120';
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (!c ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
const cliente = base => { const cookies = {}; return async (m, ruta, cuerpo, crudo) => {
  const r = await fetch(base + ruta, { method: m, headers: { cookie: Object.entries(cookies).map(([k, v]) => k + '=' + v).join('; '), ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  for (const sc of r.headers.getSetCookie()) { const [kv] = sc.split(';'); const i = kv.indexOf('='); cookies[kv.slice(0, i)] = kv.slice(i + 1); }
  if (crudo) return { code: r.status, tipo: r.headers.get('content-type'), buf: Buffer.from(await r.arrayBuffer()) };
  return { code: r.status, d: await r.json().catch(() => ({})) }; }; };
(async () => {
  const pc = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/desk_prueba' }); await pc.connect();
  const c = (await pc.query("SELECT id FROM cuentas WHERE usuario = 'kaizen'")).rows[0];
  const respaldo = (await pc.query("SELECT coleccion, id, datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion IN ('cajas', 'cierres')", [c.id])).rows;
  const limpiar = async () => {
    await pc.query("DELETE FROM desk_datos WHERE cuenta_id = $1 AND coleccion IN ('cajas', 'cierres')", [c.id]);
    await pc.query("DELETE FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'ventas' AND datos->>'det' LIKE 'Prueba caja%'", [c.id]);
    await pc.query("DELETE FROM desk_sesiones WHERE usuario_id IN (SELECT id FROM desk_usuarios WHERE usuario = 'vendedor.caja')");
    await pc.query("DELETE FROM desk_usuarios WHERE usuario = 'vendedor.caja'");
  };
  await limpiar();
  let b;
  try {
    b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
    const err = []; p.on('pageerror', e => err.push(e.message)); p.on('dialog', d => d.accept());
    await p.goto(D + '/'); await p.evaluate(async () => { await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'kaizen', clave: 'ClaveKaizen123' }) }); });
    await p.goto(D + '/desk#ventas'); await p.waitForTimeout(2500);
    await p.click('#tabsVen [data-t="caja"]'); await p.waitForTimeout(500);
    ok('pestaña 💵 Caja: pide abrir la caja de hoy', !!(await p.$('#abrirCaja')), '');
    await p.fill('#fondoCaja', '100'); await p.click('#abrirCaja'); await p.waitForTimeout(1200);
    const hoy = await p.evaluate(() => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10));
    let cierre = (await pc.query("SELECT datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'cierres'", [c.id])).rows[0];
    ok('… se abre con fondo 100', cierre && cierre.datos.estado === 'abierta' && cierre.datos.fondo === 100, cierre);
    // Venta: factura, efectivo, paga con 100 una compra de 75 → vuelto 25
    await p.click('#nuevaVenta'); await p.waitForTimeout(500);
    await p.fill('#items .fitem [data-n]', 'Prueba caja producto'); await p.fill('#items .fitem [data-cant]', '1'); await p.fill('#items .fitem [data-precio]', '75');
    await p.fill('#vDet', 'Prueba caja venta');
    await p.selectOption('#vTipoComp', 'Factura'); await p.selectOption('#vForma', 'Efectivo'); await p.fill('#vRecibido', '100'); await p.waitForTimeout(200);
    const vuelto = await p.$eval('#vVuelto', x => x.value), igv = await p.$eval('#vIgv', x => x.textContent);
    ok('venta: con 100 por 75 el vuelto es 25', /25\.00/.test(vuelto), vuelto);
    ok('… factura con el IGV ya incluido (base 63,56 · IGV 11,44)', /IGV 18 %/.test(igv) && /63\.56/.test(igv) && /11\.44/.test(igv), igv);
    await p.click('#okVenta'); await p.waitForTimeout(500);
    const msg = await p.$eval('#avisoCorto', x => x.textContent).catch(() => '');
    ok('… factura sin el número fiscal del cliente: lo pide', /del cliente/.test(msg), msg);
    await p.fill('#vRuc', '20123456789'); await p.click('#okVenta'); await p.waitForTimeout(1500);
    const v = (await pc.query("SELECT datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'ventas' AND datos->>'det' = 'Prueba caja venta'", [c.id])).rows[0];
    ok('… la venta guarda comprobante, caja, recibido y vuelto', v && v.datos.comp.tipo === 'Factura' && v.datos.comp.ruc === '20123456789' && v.datos.comp.igv === 11.44 && v.datos.pagos[0].recibido === 100 && v.datos.pagos[0].vuelto === 25 && v.datos.caja, v && v.datos);
    // Retiro y cierre con faltante
    await p.click('#tabsVen [data-t="caja"]'); await p.waitForTimeout(500);
    const esperado1 = await p.$$eval('.caja h2', l => l.map(x => x.textContent));
    ok('caja: efectivo esperado 175 (fondo 100 + efectivo 75)', esperado1.some(t => /175\.00/.test(t)), esperado1);
    await p.click('[data-movcaja="retiro"]'); await p.waitForTimeout(300); await p.fill('#mcMonto', '10'); await p.fill('#mcNota', 'Bolsas'); await p.click('#okMov'); await p.waitForTimeout(800);
    const esperado2 = await p.$$eval('.caja h2', l => l.map(x => x.textContent));
    ok('… con un retiro de 10, esperado 165', esperado2.some(t => /165\.00/.test(t)), esperado2);
    if (process.env.FOTOS) await p.screenshot({ path: process.env.FOTOS + '/36-caja-abierta.png', fullPage: true });
    const paginas = []; p.context().on('page', pg => paginas.push(pg));
    await p.click('[data-cerrarcaja]'); await p.waitForTimeout(300); await p.fill('#ccContado', '160'); await p.waitForTimeout(100);
    const dif = await p.$eval('#ccDif', x => x.textContent);
    ok('cierre: contado 160 → faltante 5', /Faltante/.test(dif) && /5\.00/.test(dif), dif);
    await p.click('#okCerrarCaja'); await p.waitForTimeout(1500);
    cierre = (await pc.query("SELECT id, datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'cierres'", [c.id])).rows[0];
    ok('… queda cerrado con esperado, contado, diferencia y resumen', cierre.datos.estado === 'cerrada' && cierre.datos.esperado === 165 && cierre.datos.contado === 160 && cierre.datos.diferencia === -5 && cierre.datos.resumen.nVentas === 1, cierre.datos);
    ok('… sale en el expediente de cierres', (await p.$$eval('table', ts => ts.map(t => t.textContent).join(' '))).includes('Falta'), '');
    if (process.env.FOTOS) await p.screenshot({ path: process.env.FOTOS + '/37-caja-cerrada.png', fullPage: true });
    const G = cliente(D); await G('POST', '/api/login', { usuario: 'kaizen', clave: 'ClaveKaizen123' });
    const pdf = await G('GET', '/api/desk/cierres/' + encodeURIComponent(cierre.id) + '/pdf', null, true);
    const txt = pdf.buf.toString('latin1');
    ok('… PDF del cierre (con fondo, faltante y la venta)', pdf.code === 200 && /pdf/.test(pdf.tipo) && txt.startsWith('%PDF') && txt.includes('Cierre de caja') && txt.includes('faltante') && txt.includes('Factura'), [pdf.code, pdf.tipo]);
    if (process.env.FOTOS) fs.writeFileSync(process.env.FOTOS + '/38-cierre.pdf', pdf.buf);
    // Un vendedor no puede cambiar un cierre cerrado
    const O1 = cliente(O); await O1('POST', '/api/login', { usuario: 'prog', password: 'ClaveDePrueba123' });
    await O1('POST', '/api/central/panel-cliente/desk-usuario', { slug: 'kaizen', accion: 'crear', nombre: 'Vendedor Caja', nuevo_usuario: 'vendedor.caja', cargo: 'Ventas', rol: 'vendedor', clave: 'ClaveVendedor123' });
    const V = cliente(D); await V('POST', '/api/login', { usuario: 'vendedor.caja', clave: 'ClaveVendedor123' });
    let r = await V('PUT', '/api/desk/datos/cierres/' + encodeURIComponent(cierre.id), { ...cierre.datos, contado: 165, diferencia: 0 });
    ok('un vendedor no puede cambiar un cierre ya cerrado', r.code === 403, r);
    r = await V('DELETE', '/api/desk/datos/cierres/' + encodeURIComponent(cierre.id));
    ok('… ni borrarlo', r.code === 403, r.code);
    ok('sin errores en la página', !err.length, err);
  } finally {
    if (b) await b.close();
    await limpiar();
    for (const x of respaldo) await pc.query('INSERT INTO desk_datos (cuenta_id, coleccion, id, datos) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING', [c.id, x.coleccion, x.id, x.datos]);
    await pc.end();
  }
  console.log(pasos.join('\n'));
  console.log(pasos.every(x => x.startsWith('OK')) ? 'TODO OK ' + pasos.length : 'HAY FALLAS');
  process.exit(0);
})().catch(e => { console.log(pasos.join('\n')); console.error('ERROR', e.stack); process.exit(1); });
