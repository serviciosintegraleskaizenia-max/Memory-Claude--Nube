// Sello de autoría y verificación (4 dic): código ZEN-XXXX-XXXX + QR → página pública /v/<código>.
// Correr con: Desk de prueba en 3120 (base desk_prueba, cuenta kaizen), Oficina de prueba en 3301 (prog) y panel de correo de prueba en 3302 (prog).
const { Client } = require('pg');
const { qrMatriz } = require('./qr');
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (!c ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
function sesion(base) {
  const cookies = {};
  return async (metodo, ruta, cuerpo, crudo) => {
    const r = await fetch(base + ruta, { method: metodo, redirect: 'manual', headers: { cookie: Object.entries(cookies).map(([k, v]) => k + '=' + v).join('; '), ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined });
    for (const sc of r.headers.getSetCookie()) { const [kv] = sc.split(';'); const i = kv.indexOf('='); cookies[kv.slice(0, i)] = kv.slice(i + 1); }
    if (crudo) return { code: r.status, tipo: r.headers.get('content-type') || '', buf: Buffer.from(await r.arrayBuffer()) };
    const t = await r.text(); let d = {}; try { d = JSON.parse(t); } catch (e) { d = t; }
    return { code: r.status, d };
  };
}
const publico = async url => { const r = await fetch(url); return { code: r.status, html: await r.text(), robots: r.headers.get('x-robots-tag') }; };

(async () => {
  // ---------- QR propio (sin librerías) ----------
  const m = qrMatriz('https://consulting.kaizenia.app/v/ZEN-ABCD-EFGH');
  ok('QR: matriz cuadrada de una versión válida (21 + 4n)', m.length >= 21 && (m.length - 17) % 4 === 0 && m.every(f => f.length === m.length), m.length);
  ok('QR: esquinas con su cuadro (buscador) completo', [[0, 0], [0, m.length - 7], [m.length - 7, 0]].every(([y, x]) => m[y][x] && m[y][x + 6] && m[y + 6][x] && m[y + 6][x + 6] && !m[y + 1][x + 1] && m[y + 3][x + 3]), null);

  // ---------- Desk ----------
  const D = sesion('http://127.0.0.1:3120');
  let r = await D('POST', '/api/desk/sello', { tipo: 'Boleta' });
  ok('Desk: sin sesión no da códigos', r.code === 401, r);
  await D('POST', '/api/login', { usuario: 'kaizen', clave: 'ClaveKaizen123' });
  const doc = { tipo: 'Boleta', ref: 'venta:sello-prueba', numero: 'B-000123', fecha: '04/12/2026', total: 'S/ 118.00' };
  r = await D('POST', '/api/desk/sello', doc);
  ok('Desk: da código ZEN-XXXX-XXXX, dirección /v/ y QR en SVG', r.code === 200 && /^ZEN-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/.test(r.d.codigo) && /\/v\/ZEN-/.test(r.d.url) && /^<svg/.test(r.d.qr), r.d);
  ok('… con el aviso «© Kaizen Consulting IA · Zentralia App»', /© \d{4} Kaizen Consulting IA · Zentralia App/.test(r.d.aviso), r.d.aviso);
  const cod = r.d.codigo, url = r.d.url;
  r = await D('POST', '/api/desk/sello', doc);
  ok('Desk: el mismo documento repetido conserva su código', r.d.codigo === cod, r.d);
  r = await D('POST', '/api/desk/sello', { ...doc, total: 'S/ 999.00' });
  ok('Desk: si cambia el total, es otro código (el anterior sigue mostrando el total original)', r.d.codigo && r.d.codigo !== cod, r.d);
  let p = await publico(url);
  ok('Verificación pública (sin sesión): «Documento auténtico» con tipo, número, fecha y total', p.code === 200 && /Documento auténtico/.test(p.html) && p.html.includes('B-000123') && p.html.includes('S/ 118.00') && p.html.includes('04/12/2026'), p.html.slice(0, 300));
  ok('… y no la indexan los buscadores', p.robots === 'noindex' && /noindex/.test(p.html), p.robots);
  p = await publico('http://127.0.0.1:3120/v?c=' + cod.toLowerCase().replace(/-/g, ' '));
  ok('Verificación escribiendo el código a mano (minúsculas y espacios)', p.code === 200 && /Documento auténtico/.test(p.html), p.code);
  p = await publico('http://127.0.0.1:3120/v/ZEN-2222-2222');
  ok('Código inventado → «No encontramos ese código» (404)', p.code === 404 && /No encontramos ese código/.test(p.html), p.code);
  r = await D('POST', '/api/desk/sello', { tipo: '<script>alert(1)</script>', numero: '<img src=x onerror=alert(1)>', ref: 'xss' });
  p = await publico('http://127.0.0.1:3120/v/' + r.d.codigo);
  ok('La página escapa lo escrito (sin <script> ni <img> inyectados)', !p.html.includes('<script>alert') && !p.html.includes('<img src=x') && p.html.includes('&lt;script&gt;'), p.html.slice(0, 200));

  // PDF del cierre de caja con su sello
  const pc = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/desk_prueba' }); await pc.connect();
  const cuenta = (await pc.query("SELECT id FROM cuentas WHERE usuario = 'kaizen'")).rows[0].id;
  await pc.query(`INSERT INTO desk_datos (cuenta_id, coleccion, id, datos) VALUES ($1, 'cierres', 'sello-prueba', $2)
    ON CONFLICT (cuenta_id, coleccion, id) DO UPDATE SET datos = EXCLUDED.datos`, [cuenta, JSON.stringify({ f: '2026-12-04', caja: 'c1', cajaN: 'Caja principal', fondo: 100, contado: 250, esperado: 250, diferencia: 0, resumen: { total: 150, nVentas: 2, porForma: { Efectivo: 150 } } })]);
  r = await D('GET', '/api/desk/cierres/sello-prueba/pdf', undefined, true);
  const texto = r.buf.toString('latin1');
  const cpdf = (texto.match(/Verificable: (ZEN-[A-Z0-9]{4}-[A-Z0-9]{4})/) || [])[1];
  ok('PDF del cierre: lleva su código, autor y «© Kaizen Consulting IA · Zentralia App»', r.code === 200 && /application\/pdf/.test(r.tipo) && cpdf && /\/Author \(/.test(texto) && /Kaizen Consulting IA . Zentralia App/.test(texto), texto.slice(-400));
  ok('… y dibuja el QR (cuadritos en la hoja)', (texto.match(/ re/g) || []).length > 200, (texto.match(/ re/g) || []).length);
  p = await publico('http://127.0.0.1:3120/v/' + cpdf);
  ok('… y ese código se verifica como «Cierre de caja»', p.code === 200 && /Cierre de caja/.test(p.html) && /Caja principal/.test(p.html), p.html.slice(0, 200));
  await pc.query("DELETE FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'cierres' AND id = 'sello-prueba'", [cuenta]);
  await pc.query("DELETE FROM zentralia_sellos WHERE ref IN ('venta:sello-prueba', 'xss', 'sello-prueba')");
  await pc.end();

  // ---------- Oficina (3301) y panel de correo (3302) ----------
  for (const [nombre, base, db] of [['Oficina', 'http://127.0.0.1:3301', 'oficina_prueba'], ['Panel de correo', 'http://127.0.0.1:3302', 'panel_prueba']]) {
    const O = sesion(base);
    r = await O('POST', '/api/sello', { tipo: 'Recibo' });
    ok(nombre + ': sin sesión no da códigos', r.code === 401, r.code);
    await O('POST', '/api/login', { usuario: 'prog', password: 'ClaveDePrueba123' });
    r = await O('POST', '/api/sello', { tipo: 'Recibo', ref: 'recibo:sello-prueba', numero: 'R-0045', fecha: '4 dic 2026', total: 'US$ 750.00', emisor: 'Kaizen Consulting IA' });
    ok(nombre + ': da código y QR', r.code === 200 && /^ZEN-/.test(r.d.codigo) && /^<svg/.test(r.d.qr), r.d);
    p = await publico(base + '/v/' + r.d.codigo);
    ok(nombre + ': la verificación pública muestra el recibo y quién lo emitió', p.code === 200 && p.html.includes('R-0045') && p.html.includes('Kaizen Consulting IA') && p.html.includes('US$ 750.00'), p.html.slice(0, 200));
    const c = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/' + db }); await c.connect();
    await c.query("DELETE FROM zentralia_sellos WHERE ref = 'recibo:sello-prueba'"); await c.end();
  }

  console.log(pasos.join('\n'));
  const todo = pasos.every(x => x.startsWith('OK'));
  console.log(todo ? 'TODO OK ' + pasos.length : 'HAY FALLAS');
  process.exit(todo ? 0 : 1);
})().catch(e => { console.log('ERROR', e); process.exit(1); });
