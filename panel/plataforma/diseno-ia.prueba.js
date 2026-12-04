// ✨ Diseño completo con IA (4 dic): Oficina lista los modelos de imagen de OpenRouter y elige el de la empresa; el Desk crea varias opciones
// con ese modelo (título, frase y botón; franja de abajo libre) y en el navegador se elige una y se le pone el logo, teléfono y redes.
// Correr con Oficina (3301, OPENROUTER_MODELOS=http://127.0.0.1:3394/models) y el Desk (3120, PANEL_CLIENTE_OPENROUTER=http://127.0.0.1:3394/chat).
const http = require('http');
const fs = require('fs');
const { Client } = require('pg');
const { chromium } = require('playwright');
const O = 'http://127.0.0.1:3301', D = 'http://127.0.0.1:3120';
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (!c ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
const FOTO = process.env.FOTO_IA ? 'data:image/png;base64,' + fs.readFileSync(process.env.FOTO_IA).toString('base64') : 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const pedidos = [];
const ia = http.createServer((req, res) => { let t = ''; req.on('data', c => t += c); req.on('end', () => {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  if (req.url === '/models') return res.end(JSON.stringify({ data: [{ id: 'google/gemini-2.5-flash-image', name: 'Google: Nano Banana', architecture: { output_modalities: ['image', 'text'] }, pricing: { completion: '0.00003' } },
    { id: 'google/nano-banana-nueva', name: 'Google: Nano Banana (nueva)', architecture: { output_modalities: ['image', 'text'] }, pricing: { completion: '0.00012' } }, { id: 'texto/solo', name: 'Solo texto', architecture: { output_modalities: ['text'] } }] }));
  const b = JSON.parse(t || '{}'); pedidos.push(b);
  res.end(JSON.stringify({ choices: [{ message: { content: '', images: [{ image_url: { url: FOTO } }] } }] }));
}); });
const cliente = base => { const cookies = {}; return async (m, ruta, cuerpo) => {
  const r = await fetch(base + ruta, { method: m, headers: { cookie: Object.entries(cookies).map(([k, v]) => k + '=' + v).join('; '), ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  for (const sc of r.headers.getSetCookie()) { const [kv] = sc.split(';'); const i = kv.indexOf('='); cookies[kv.slice(0, i)] = kv.slice(i + 1); }
  return { code: r.status, d: await r.json().catch(() => ({})) }; }; };
(async () => {
  await new Promise(r => ia.listen(3394, '127.0.0.1', r));
  const pc = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/desk_prueba' }); await pc.connect();
  const c = (await pc.query("SELECT id, desk_config->'programas' AS prog FROM cuentas WHERE usuario = 'kaizen'")).rows[0];
  const antesEmp = (await pc.query("SELECT datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'config' AND id = 'empresa'", [c.id])).rows[0];
  const antesModelo = (await pc.query('SELECT ia_modelo_imagen, ia_clave FROM ajustes WHERE cuenta_id = $1', [c.id])).rows[0];
  await pc.query("UPDATE cuentas SET desk_config = jsonb_set(COALESCE(desk_config,'{}'::jsonb), '{programas}', COALESCE(desk_config->'programas','{}'::jsonb) || '{\"redes\": true, \"redes_publicar\": true}'::jsonb) WHERE id = $1", [c.id]);
  let b;
  try {
    const O1 = cliente(O);
    await O1('POST', '/api/login', { usuario: 'prog', password: 'ClaveDePrueba123' });
    if (!antesModelo.ia_clave) await O1('POST', '/api/central/panel-cliente/desk', { slug: 'kaizen', activo: true });
    let r = await O1('GET', '/api/central/panel-cliente/modelos-imagen');
    ok('Oficina lista solo los modelos que crean imágenes (de OpenRouter)', r.code === 200 && r.d.modelos.length === 2 && r.d.modelos.some(m => m.id === 'google/nano-banana-nueva'), r.d);
    r = await O1('POST', '/api/central/panel-cliente/desk-modelo-imagen', { slug: 'kaizen', modelo: 'mal modelo!' });
    ok('… un nombre raro no se guarda', r.code === 400, r.code);
    r = await O1('POST', '/api/central/panel-cliente/desk-modelo-imagen', { slug: 'kaizen', modelo: 'google/nano-banana-nueva' });
    const guardado = (await pc.query('SELECT ia_modelo_imagen FROM ajustes WHERE cuenta_id = $1', [c.id])).rows[0].ia_modelo_imagen;
    ok('… elige el modelo de la empresa', r.code === 200 && guardado === 'google/nano-banana-nueva', guardado);
    r = await O1('GET', '/api/central/panel-cliente/estado?slug=kaizen');
    // Datos de la empresa para la franja
    const G = cliente(D); await G('POST', '/api/login', { usuario: 'kaizen', clave: 'ClaveKaizen123' });
    const em = { ...(antesEmp ? antesEmp.datos.valor : {}), nombre: 'Kaizen Consulting IA', telefono: '+51 900 000 000', redes: { instagram: 'https://instagram.com/kaizenconsultor.ia', facebook: 'https://facebook.com/kaizenconsulting', web: 'https://kaizenia.app' } };
    await G('PUT', '/api/desk/datos/config/empresa', { valor: em });
    pedidos.length = 0;
    r = await G('POST', '/api/desk/redes/diseno', { titulo: 'Todo en un solo lugar', texto: 'WhatsApp, Instagram y Facebook en una sola bandeja', boton: 'Escríbenos hoy', visual: 'dueña de negocio con laptop', formato: '4:5', opciones: 3 });
    ok('el Desk crea 3 opciones', r.code === 200 && r.d.opciones.length === 3, r.d);
    ok('… con el modelo que eligió Kaizen', pedidos.length === 3 && pedidos.every(p => p.model === 'google/nano-banana-nueva'), pedidos.map(p => p.model));
    const pr = (pedidos[0] && pedidos[0].messages[0].content) || '';
    ok('… con el título, la frase y el botón exactos, y la franja de abajo libre', /"Todo en un solo lugar"/.test(pr) && /"Escríbenos hoy"/.test(pr) && /bottom 14%/.test(pr) && /Do not draw any logo, phone number/.test(pr), pr.slice(0, 200));
    ok('… y cada opción con otra composición', new Set(pedidos.map(p => p.messages[0].content)).size === 3, '');
    r = await G('POST', '/api/desk/redes/diseno', { titulo: '', visual: '' });
    ok('sin título ni idea: lo dice', r.code === 400, r.code);
    // En el navegador: elegir y poner la franja
    b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
    const err = []; p.on('pageerror', e => err.push(e.message));
    await p.goto(D + '/'); await p.evaluate(async () => { await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'kaizen', clave: 'ClaveKaizen123' }) }); });
    await p.goto(D + '/desk#redes'); await p.waitForTimeout(2500);
    await p.click('[data-rdchip="estilo"][data-v="diseno"]'); await p.waitForTimeout(400);
    await p.fill('#rdIdea', 'Zentralia Desk: todo en un solo lugar'); await p.fill('[data-rdlam="0"] [data-rdl="titulo"]', 'Todo en un solo lugar'); await p.fill('[data-rdlam="0"] [data-rdl="texto"]', 'WhatsApp, Instagram y Facebook en una sola bandeja');
    await p.selectOption('#rdOpc', '2');
    await p.click('[data-rddiseno="0"]'); await p.waitForTimeout(2500);
    const opciones = await p.$$('[data-rdelegir]');
    ok('en el Desk salen las opciones para elegir', opciones.length === 2, opciones.length);
    if (process.env.FOTOS) await p.screenshot({ path: process.env.FOTOS + '/34-disenos-opciones.png' });
    await opciones[0].click(); await p.waitForTimeout(2500);
    const media = await p.evaluate(() => [...document.querySelectorAll('.rd-medias img')].map(i => i.src));
    ok('al elegir, queda lista para publicar (con la franja de la marca)', media.length === 1, media);
    if (process.env.FOTOS && media[0]) { const g = await p.evaluate(async u => { const r = await fetch(u); const bl = await r.blob(); return await new Promise(ok2 => { const fr = new FileReader(); fr.onload = () => ok2(fr.result); fr.readAsDataURL(bl); }); }, media[0]); fs.writeFileSync(process.env.FOTOS + '/35-diseno-final.png', Buffer.from(g.split(',')[1], 'base64')); }
    ok('sin errores en la página', !err.length, err);
  } finally {
    if (b) await b.close();
    if (antesEmp) await pc.query("UPDATE desk_datos SET datos = $2 WHERE cuenta_id = $1 AND coleccion = 'config' AND id = 'empresa'", [c.id, antesEmp.datos]);
    await pc.query('UPDATE ajustes SET ia_modelo_imagen = $2 WHERE cuenta_id = $1', [c.id, antesModelo.ia_modelo_imagen || '']);
    if (c.prog) await pc.query("UPDATE cuentas SET desk_config = jsonb_set(desk_config, '{programas}', $2::jsonb) WHERE id = $1", [c.id, JSON.stringify(c.prog)]); else await pc.query("UPDATE cuentas SET desk_config = desk_config - 'programas' WHERE id = $1", [c.id]);
    await pc.end(); ia.close();
  }
  console.log(pasos.join('\n'));
  console.log(pasos.every(x => x.startsWith('OK')) ? 'TODO OK ' + pasos.length : 'HAY FALLAS');
  process.exit(0);
})().catch(e => { console.log(pasos.join('\n')); console.error('ERROR', e.stack); process.exit(1); });
