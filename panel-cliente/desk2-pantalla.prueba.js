// Pantalla del paquete 2 (Playwright): node desk2-pantalla.prueba.js <carpeta-fotos> <precios.txt> <fondo.png> [escala]
const { chromium } = require('playwright');
const B = 'http://127.0.0.1:3120', [OUT, TXT, FONDO] = process.argv.slice(2), ESC = Number(process.argv[5] || 1);
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: ESC });
  const err = []; p.on('pageerror', e => err.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/401|favicon|fonts.g|foto.png|ERR_FAILED/.test(m.text())) err.push(m.text()); });
  const pasos = []; const ok = (t, c) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + t);
  let n = 1; const foto = async nom => { await p.waitForTimeout(400); await p.screenshot({ path: `${OUT}/${String(n++).padStart(2, '0')}-${nom}.png` }); };
  const ir = async v => { await p.evaluate(v => { location.hash = v; }, v); await p.waitForTimeout(700); };
  await p.goto(B + '/desk'); await p.fill('#lgUsuario', 'kaizen'); await p.fill('#lgClave', 'ClaveKaizen123'); await p.click('#entrar'); await p.waitForSelector('.hero'); await p.waitForTimeout(1200);
  // Foto de fondo
  await p.click('#cambiarPortada'); const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#subirPortada')]); await fc.setFiles(FONDO); await p.waitForTimeout(1200);
  ok('foto de fondo en el Inicio', await p.$('.hero.con-foto') !== null);
  // IA: documento, tarea programada y probar
  await ir('ia'); await p.waitForTimeout(800);
  await p.click('details:has([data-iam="ventas"]) summary'); const [fc2] = await Promise.all([p.waitForEvent('filechooser'), p.click('[data-subirdocia="ventas"]')]); await fc2.setFiles(TXT); await p.waitForTimeout(1500);
  ok('documento leído en la IA de Ventas', (await p.textContent('.v-ia')).includes('precios.txt'));
  await p.click('details:has([data-iam="inventario"]) summary'); await p.click('label.sw:has([data-tareaia="inventario"])'); await p.waitForTimeout(400);
  await p.click('[data-probartarea="inventario"]'); await p.waitForTimeout(1500);
  await p.evaluate(() => { document.querySelectorAll('.v-ia details').forEach(d => { d.open = d.querySelector('[data-iam="ventas"]') || d.querySelector('[data-iam="inventario"]'); }); });
  await foto('ia-documentos-y-avisos');
  await p.click('#btnAvisos'); await p.waitForTimeout(300); ok('el aviso de la IA sale en la campana', (await p.textContent('#dropAvisos')).includes('Inventario de hoy')); await foto('campana-aviso-ia'); await p.click('#btnAvisos');
  await ir('inicio'); await p.waitForTimeout(500); ok('el aviso sale en el Inicio', (await p.textContent('.v-inicio')).includes('Inventario de hoy')); await foto('inicio-fondo-y-aviso');
  await p.click('[data-leeraviso]'); await p.waitForTimeout(500); ok('Entendido lo quita', !(await p.$('[data-leeraviso]')));
  // Encuesta desde la bandeja
  await ir('bandeja'); await p.waitForTimeout(1500); const conv = await p.$('.conv'); if (conv) { await conv.click(); await p.waitForTimeout(700); await p.click('#btnEncuesta'); ok('el botón pega el enlace de la encuesta', (await p.inputValue('#txt')).includes('/encuesta/kaizen')); await foto('bandeja-encuesta'); }
  // Página pública
  const q = await b.newPage({ viewport: { width: 390, height: 760 }, deviceScaleFactor: ESC === 1 ? 1 : 2 }); await q.goto(B + '/encuesta/kaizen?n=Rosa&r=11'); await q.waitForTimeout(700);
  await q.click('[data-n="4"]'); await q.fill('#com', 'Rápidos y amables'); await q.screenshot({ path: `${OUT}/${String(n++).padStart(2, '0')}-encuesta-cliente.png` }); await q.click('#env'); await q.waitForTimeout(600);
  ok('el cliente envía la encuesta', (await q.textContent('h1')).includes('Gracias')); await q.screenshot({ path: `${OUT}/${String(n++).padStart(2, '0')}-encuesta-gracias.png` });
  await p.reload(); await p.waitForSelector('#side .nav'); await ir('reportes'); await p.evaluate(() => { const i = document.querySelector('#repCats input[value="encuestas"]'); if (!i.checked) i.click(); }); await p.waitForTimeout(800);
  ok('reporte de encuestas con el comentario', (await p.textContent('.v-reportes')).includes('Rápidos y amables')); await p.evaluate(() => { const c = [...document.querySelectorAll('.v-reportes .caja h3')].find(h => h.textContent.includes('Encuestas')); c && c.scrollIntoView(); }); await foto('reportes-encuestas');
  await ir('gerente'); await p.waitForTimeout(800); ok('indicador de encuestas en el gerente', (await p.textContent('.v-gerente')).includes('Encuestas de satisfacción'));
  console.log(pasos.join('\n')); console.log('errores', JSON.stringify(err)); console.log(pasos.some(x => x.startsWith('FALLA')) || err.length ? 'HAY FALLAS' : 'TODO OK ' + pasos.length);
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
